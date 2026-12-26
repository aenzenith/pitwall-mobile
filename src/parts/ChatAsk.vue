<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import Icon from "@pw/components/Icon.vue";
import AgentMark from "@pw/components/AgentMark.vue";
import HoldButton from "./HoldButton.vue";
import { t } from "../lib/i18n";
import { md } from "../lib/md";
import { macTakesNotes } from "../lib/store";
import { alwaysOffer, formOptions, mcpOf, type FormOption } from "@pw/lib/chat/cards";
import type { ChatCard } from "../lib/term";

/**
 * A chat's card as the phone answers it, in the chat and on the waiting screen alike: a question
 * (its options, several or one, and the user's own words), Claude's or Codex's plan, any tool's
 * permission shown whole, an MCP server's form. What the phone may not pick ("always", a mode that
 * lets the agent go on unasked) is shown locked, as in a terminal's dialog (K3: nothing allowed
 * blind, nothing kept for later).
 */
const props = defineProps<{ card: ChatCard; tone?: "claude" | "codex" | "antigravity"; can: boolean; full: boolean; /** The modes an Antigravity chat offers; none named, all. */ modes?: string[]; layout?: "steps" | "stack"; /** On the Overview's card: its head and its lesser ways left to the wait's own page. */ brief?: boolean }>();
const emit = defineEmits<{ answer: [answer: Record<string, unknown>, title: string, detail: string]; more: [] }>();

const request = computed(() => props.card.request ?? {});
const codex = computed(() => request.value.agent === "codex" || props.tone === "codex");
const antigravity = computed(() => request.value.agent === "antigravity" || props.tone === "antigravity");
/** The word a sentence's key takes for the agent it names: none for Claude. */
const told = computed<"" | ".codex" | ".antigravity">(() => (codex.value ? ".codex" : antigravity.value ? ".antigravity" : ""));
const tool = computed(() => (request.value.subtype === "can_use_tool" ? String(request.value.tool_name ?? "") : ""));
const kind = computed<"question" | "plan" | "tool" | "form" | "dialog">(() => {
  if (tool.value === "AskUserQuestion") return "question";
  if (tool.value === "ExitPlanMode") return "plan";
  if (tool.value) return "tool";
  return request.value.subtype === "elicitation" ? "form" : "dialog";
});
const sent = ref(false);

function send(answer: Record<string, unknown>, title: string, detail = ""): void {
  if (sent.value || !props.can) return;
  emit("answer", answer, title, detail);
}

/* ---------- a question ---------- */

type Option = { label: string; description: string };
type Question = { question: string; header: string; options: Option[]; multi: boolean };

const questions = computed<Question[]>(() => {
  const list = request.value.input?.questions;
  if (!Array.isArray(list)) return [];
  return list.flatMap((raw: any) => {
    if (!raw || typeof raw.question !== "string") return [];
    const options = (Array.isArray(raw.options) ? raw.options : []).flatMap((one: any) => (one && typeof one.label === "string" ? [{ label: one.label, description: typeof one.description === "string" ? one.description : "" }] : []));
    return [{ question: raw.question, header: typeof raw.header === "string" ? raw.header : "", options, multi: raw.multiSelect === true }];
  });
});
const step = ref(0);
const picks = reactive<Record<number, string[]>>({});
const otherOn = reactive<Record<number, boolean>>({});
const other = reactive<Record<number, string>>({});
const picked = (at: number): string[] => picks[at] ?? [];
const answered = (at: number): boolean => picked(at).length > 0 || (!!otherOn[at] && !!other[at]?.trim());
const complete = computed(() => questions.value.length > 0 && questions.value.every((_, at) => answered(at)));
const shownQuestions = computed(() => (props.layout === "stack" ? questions.value.map((q, at) => ({ q, at })) : questions.value[step.value] ? [{ q: questions.value[step.value], at: step.value }] : []));

function toggle(at: number, label: string): void {
  const question = questions.value[at];
  if (!question) return;
  if (question.multi) {
    const now = picked(at);
    picks[at] = now.includes(label) ? now.filter((each) => each !== label) : question.options.map((each) => each.label).filter((each) => each === label || now.includes(each));
  } else {
    picks[at] = [label];
    otherOn[at] = false;
  }
}
function toggleOther(at: number): void {
  const question = questions.value[at];
  otherOn[at] = question?.multi ? !otherOn[at] : true;
  if (!question?.multi) picks[at] = [];
}
function answerOf(at: number): string {
  const words = otherOn[at] ? (other[at] ?? "").trim() : "";
  return [...picked(at), ...(words ? [words] : [])].join(", ");
}
function sendQuestions(): void {
  if (!complete.value) return;
  const said = questions.value.map((_, at) => answerOf(at)).join(" · ").slice(0, 120);
  if (props.full) {
    const answers = Object.fromEntries(questions.value.map((question, at) => [question.question, answerOf(at)]));
    // A shim gives its agent the user's own words in a field of their own: said apart, none of them is taken for a choice.
    const own = codex.value || antigravity.value ? questions.value.flatMap((question, at) => (question.multi && otherOn[at] && other[at]?.trim() ? [[question.question, { notes: other[at].trim() }] as const] : [])) : [];
    const notes = macTakesNotes.value && own.length ? { annotations: Object.fromEntries(own) } : {};
    send({ kind: "allow", input: { answers, ...notes } }, t("ask.bio.answer"), said);
    return;
  }
  // A Mac before the phone's answers (1.43.0) takes from it a yes or a no alone: Claude is given the
  // answers as the no's words, which it reads and goes on with. Codex's no takes no words.
  const words = [t("ask.viaNote"), ...questions.value.map((question, at) => `- ${question.question} → ${answerOf(at)}`)].join("\n");
  send({ kind: "deny", message: words, interrupt: false }, t("ask.bio.answer"), said);
}
/** A Codex question needs a Mac that takes the phone's answers. */
const questionBlocked = computed(() => !props.full && codex.value);
const last = computed(() => props.layout === "stack" || step.value >= questions.value.length - 1);

/* ---------- a plan ---------- */

const plan = computed(() => String(request.value.input?.plan ?? ""));
type PlanMode = "default" | "acceptEdits" | "auto";
const ACP_WORDS: Record<PlanMode, string> = { auto: "normal", acceptEdits: "edits", default: "asks" };
const planModes = computed<PlanMode[]>(() => {
  if (codex.value) return ["default", "auto"];
  const every: PlanMode[] = ["default", "acceptEdits", "auto"];
  return antigravity.value && props.modes?.length ? every.filter((mode) => props.modes!.includes(ACP_WORDS[mode])) : every;
});
const pickedMode = ref<PlanMode>("default");
const planMode = computed<PlanMode>({ get: () => (planModes.value.includes(pickedMode.value) ? pickedMode.value : (planModes.value[0] ?? "default")), set: (mode) => (pickedMode.value = mode) });
const planModeName = (mode: PlanMode): string => (mode === "acceptEdits" ? t("ask.plan.mode.acceptEdits") : t(`ask.plan.mode.${mode}${told.value}`));
function startPlan(): void {
  // Asking before each edit is the plan's yes with no mode: every Mac takes it.
  const answer = planMode.value === "default" ? { kind: "allow" } : { kind: "allow", mode: planMode.value };
  send(answer, t("ask.bio.start"), planModeName(planMode.value));
}
// Its headings bold, each numbered step a paragraph of its own (the phone's Markdown has no ordered list).
const planHtml = computed(() => md(plan.value.replace(/^#{1,6}\s+(.+)$/gm, "**$1**").replace(/\n(?=\d+\.\s)/g, "\n\n")));
const note = ref("");

/* ---------- a tool, shown whole ---------- */

type Part = { label: string; text: string };

/** Every field of the input, its nested ones by their path; null when there is nothing to show. */
function flatten(value: unknown, label: string, out: Part[]): boolean {
  if (out.length > 200) return false;
  if (value === null || typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    out.push({ label, text: String(value) });
    return true;
  }
  if (Array.isArray(value)) {
    if (!value.length) out.push({ label, text: "[]" });
    return value.every((each, at) => flatten(each, `${label}[${at + 1}]`, out));
  }
  if (typeof value === "object") {
    const keys = Object.keys(value as object);
    if (!keys.length) out.push({ label, text: "{}" });
    return keys.every((key) => flatten((value as Record<string, unknown>)[key], label ? `${label}.${key}` : key, out));
  }
  return false;
}
const parts = computed<Part[] | null>(() => {
  const input = request.value.input;
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const out: Part[] = [];
  return flatten(input, "", out) && out.length ? out : null;
});
/** All of it, for the question a tap asks. */
const allOf = computed(() => (parts.value ?? []).map((each) => (each.label && parts.value!.length > 1 ? `${each.label}: ${each.text}` : each.text)).join("\n") || toolName.value);
const COMMAND_TOOLS = new Set(["Bash", "Shell", "shell", "local_shell", "exec_command"]);
const blind = computed(() => {
  if (!COMMAND_TOOLS.has(tool.value)) return false;
  const input = request.value.input ?? {};
  return !String(input.command ?? input.cmd ?? "").trim();
});
const mayAllow = computed(() => !!parts.value && !blind.value);
const toolName = computed(() => {
  const match = /^mcp__(.+?)__(.+)$/.exec(tool.value);
  return match ? `${match[1]} · ${match[2]}` : tool.value;
});
const offer = computed(() => (kind.value === "tool" ? alwaysOffer(request.value) : null));
const place = ref<string>("");
const placeNow = computed(() => place.value || offer.value?.initial || "session");
const alwaysLabel = computed(() => {
  const mode = offer.value?.mode;
  if (mode === "acceptEdits") return t("ask.alwaysEdits");
  if (mode) return t("ask.alwaysMode", { mode: t(`ask.mode.${mode}`) });
  return t("ask.always");
});
const alwaysRules = computed(() => [...(offer.value?.rules ?? []), ...(offer.value?.directories ?? [])]);
/** A place in words: an "always" Codex keeps itself goes into its own rules, or an MCP tool's into its settings. */
const placeName = (each: string): string => t(codex.value && each === "userSettings" ? (mcpOf(request.value) ? "ask.place.codexSettings" : "ask.place.codexRules") : `ask.place.${each}`);
function sendAlways(): void {
  if (!offer.value) return;
  send({ kind: "allow", always: { suggestions: offer.value.suggestions, destination: placeNow.value } }, t("ask.bio.always"), `${toolName.value} · ${placeName(placeNow.value)}`);
}

/* ---------- a form ---------- */

type Field = { name: string; label: string; description: string; kind: "text" | "number" | "integer" | "boolean" | "enum" | "many"; options: FormOption[]; required: boolean; least: number; most: number };
const isUrl = computed(() => request.value.mode === "url");
const fields = computed<Field[]>(() => {
  const schema = request.value.requested_schema ?? {};
  const required = new Set(Array.isArray(schema.required) ? schema.required : []);
  return Object.entries(schema.properties ?? {}).map(([name, spec]: [string, any]) => {
    const options = formOptions(spec);
    const kind: Field["kind"] = options.length ? (spec?.type === "array" ? "many" : "enum") : spec?.type === "boolean" ? "boolean" : spec?.type === "number" ? "number" : spec?.type === "integer" ? "integer" : "text";
    return { name, label: spec?.title || name, description: spec?.description ?? "", kind, options, required: required.has(name), least: Math.max(spec?.minItems ?? 0, required.has(name) ? 1 : 0), most: spec?.maxItems ?? Infinity };
  });
});
const texts = reactive<Record<string, string>>({});
const flags = reactive<Record<string, boolean>>({});
const lists = reactive<Record<string, string[]>>({});
for (const each of fields.value) {
  const given = request.value.requested_schema?.properties?.[each.name]?.default;
  if (each.kind === "boolean") flags[each.name] = given === true;
  else if (each.kind === "many") lists[each.name] = Array.isArray(given) ? given.map(String).filter((one) => each.options.some((option) => option.value === one)) : [];
  else texts[each.name] = given === undefined || given === null ? "" : String(given);
}
const chosen = (each: Field, value: string): boolean => (each.kind === "many" ? lists[each.name].includes(value) : texts[each.name] === value);
function choose(each: Field, value: string): void {
  if (each.kind !== "many") texts[each.name] = value;
  else lists[each.name] = lists[each.name].includes(value) ? lists[each.name].filter((one) => one !== value) : [...lists[each.name], value];
}
function problem(each: Field): boolean {
  if (each.kind === "boolean") return false;
  if (each.kind === "many") return (lists[each.name].length > 0 || each.required) && (lists[each.name].length < each.least || lists[each.name].length > each.most);
  const text = String(texts[each.name] ?? "").trim();
  if (!text) return each.required;
  if (each.kind === "number") return !Number.isFinite(Number(text));
  if (each.kind === "integer") return !Number.isInteger(Number(text));
  return false;
}
const valid = computed(() => fields.value.every((each) => !problem(each)));
function sendForm(action: "accept" | "decline" | "cancel"): void {
  if (action === "accept" && !valid.value) return;
  const content: Record<string, unknown> = {};
  for (const each of fields.value) {
    if (each.kind === "boolean") content[each.name] = flags[each.name] === true;
    else if (each.kind === "many") {
      if (lists[each.name].length) content[each.name] = each.options.map((option) => option.value).filter((value) => lists[each.name].includes(value));
    } else {
      const text = String(texts[each.name] ?? "").trim();
      if (text) content[each.name] = each.kind === "number" || each.kind === "integer" ? Number(text) : text;
    }
  }
  send(action === "accept" ? { kind: "elicitation", action, content } : { kind: "elicitation", action }, t(`ask.bio.form.${action}`), String(request.value.mcp_server_name ?? ""));
}
</script>

<template>
  <div class="col ask" style="gap:10px">
    <div v-if="!brief" style="display:flex;align-items:center;gap:9px">
      <AgentMark v-if="tone" :agent="tone" :size="15" />
      <span class="strong-t" style="font-weight:600;flex:1">
        <template v-if="kind === 'question'">{{ t("term.dialog.asking") }}</template>
        <template v-else-if="kind === 'plan'">{{ t(`ask.plan.title${told}`) }}</template>
        <template v-else-if="kind === 'form'">{{ t("ask.form.title", { server: request.mcp_server_name ?? "MCP" }) }}</template>
        <template v-else-if="kind === 'tool'">{{ t("term.dialog.permission") }} · <span lang="en">{{ toolName }}</span></template>
        <template v-else>{{ t("term.dialog.asking") }}</template>
      </span>
      <span v-if="kind === 'question' && layout !== 'stack' && questions.length > 1" class="mono faint-t" style="font-size:calc(var(--fs)*12px)">{{ step + 1 }}/{{ questions.length }}</span>
    </div>

    <!-- a question: one at a time (its steps) or all of them in one scroll -->
    <template v-if="kind === 'question'">
      <span v-if="layout !== 'stack' && questions.length > 1" data-h="seg" class="seg-wide steps" data-cut="5"><button v-for="(q, at) in questions" :key="at" type="button" :class="{ on: at === step }" :aria-pressed="at === step" @click="step = at"><Icon v-if="answered(at)" name="check" :size="12" />{{ q.header || t("ask.q", { n: at + 1 }) }}</button></span>
      <div v-for="{ q, at } in shownQuestions" :key="at" class="col" style="gap:8px">
        <div v-if="layout === 'stack' && questions.length > 1" class="lbl" style="padding:4px 0 0"><span>{{ q.header || t("ask.q", { n: at + 1 }) }}</span><b v-if="answered(at)" class="run-t">✓</b></div>
        <p class="p" style="color:var(--ink);font-size:calc(var(--fs)*15px);margin:0">{{ q.question }}</p>
        <p v-if="q.multi" class="hint" style="margin:0">{{ t("wait.multiHint") }}<template v-if="picked(at).length + (otherOn[at] ? 1 : 0)"> · {{ t("wait.pickedN", { n: picked(at).length + (otherOn[at] ? 1 : 0) }) }}</template></p>
        <div data-h="list" style="margin:0 -6px">
          <div v-for="option in q.options" :key="option.label" class="opt" data-h="row" data-press :data-sel="picked(at).includes(option.label) ? 1 : undefined" @click="can && toggle(at, option.label)">
            <span data-h="check" :aria-checked="picked(at).includes(option.label)"></span>
            <span class="optx"><span>{{ option.label }}</span><span v-if="option.description" class="optd">{{ option.description }}</span></span>
          </div>
          <div class="opt" data-h="row" data-press :data-sel="otherOn[at] ? 1 : undefined" @click="can && toggleOther(at)">
            <span data-h="check" :aria-checked="!!otherOn[at]"></span>
            <span class="optx"><span>{{ t("wait.other") }}</span></span>
          </div>
        </div>
        <label v-if="otherOn[at]" data-h="field" class="fld" data-cut="5"><input v-model="other[at]" :placeholder="t('wait.otherHint')" autocomplete="off" /></label>
      </div>
      <p v-if="questionBlocked" class="hint" style="margin:0">{{ t("ask.newerCodex") }}</p>
      <div v-if="can && !questionBlocked" class="row2">
        <button v-if="layout !== 'stack' && step > 0" type="button" class="big" data-h="btn" data-cut="6" @click="step--">{{ t("ask.back") }}</button>
        <button v-else type="button" class="big" data-h="btn" data-cut="6" @click="send({ kind: 'deny', message: '', interrupt: false }, t('ask.bio.decline'))">{{ t("ask.decline") }}</button>
        <button v-if="!last" type="button" class="big" data-h="btn" data-primary :data-tone="tone" data-cut="6" :disabled="!answered(step)" @click="step++">{{ t("ask.next") }}<Icon name="chevron" :size="15" /></button>
        <button v-else type="button" class="big" data-h="btn" data-primary :data-tone="tone" data-cut="6" :disabled="!complete" @click="sendQuestions"><Icon name="send" :size="16" />{{ t("wait.sendAnswer") }}</button>
      </div>
    </template>

    <!-- a plan: started in the mode picked, or planned on with the user's words -->
    <template v-else-if="kind === 'plan'">
      <div class="scr md plan" data-h="card" data-cut="4" v-html="planHtml"></div>
      <div v-if="can" class="lbl" style="padding:2px 0 0"><span>{{ t("ask.plan.modes") }}</span></div>
      <div v-if="can" data-h="list" style="margin:0 -6px">
        <template v-for="mode in planModes" :key="mode">
          <div v-if="full || mode === 'default'" class="opt" data-h="row" data-press :data-sel="planMode === mode ? 1 : undefined" @click="planMode = mode">
            <span data-h="check" :aria-checked="planMode === mode"></span>
            <span class="optx"><span>{{ planModeName(mode) }}</span></span>
          </div>
          <button v-else type="button" class="r barred" data-h="row" disabled style="min-height:44px"><span class="faint-t" style="display:flex"><Icon name="lock" :size="15" /></span><span class="tx"><span class="nm" style="font-weight:500;font-size:calc(var(--fs)*13.5px)">{{ planModeName(mode) }}</span></span><span class="mt">{{ t("ask.newerShort") }}</span></button>
        </template>
      </div>
      <label v-if="can" data-h="field" class="fld" data-cut="5"><input v-model="note" :placeholder="t(`ask.plan.note${told}`)" autocomplete="off" /></label>
      <div v-if="can" class="row2">
        <button type="button" class="big" data-h="btn" data-cut="6" @click="send({ kind: 'deny', message: note.trim(), interrupt: false }, t('ask.bio.keep'))">{{ t("ask.plan.keep") }}</button>
        <button type="button" class="big" data-h="btn" data-primary :data-tone="tone" data-cut="6" :disabled="!!note.trim()" @click="startPlan"><Icon name="play" :size="15" />{{ t("ask.plan.start") }}</button>
      </div>
      <p v-if="can && !full" class="hint" style="margin:0">{{ t("ask.newer") }}</p>
    </template>

    <!-- any tool: every field whole, allowed once or refused -->
    <template v-else-if="kind === 'tool'">
      <template v-if="parts">
        <div v-for="(part, at) in parts" :key="at" class="col" style="gap:3px">
          <div class="mono faint-t" style="font-size:calc(var(--fs)*11.5px)"><span lang="en">{{ part.label }}</span></div>
          <div class="scr" data-h="card" data-cut="4" style="font-size:calc(var(--fs)*12px);white-space:pre-wrap;overflow-wrap:anywhere">{{ part.text }}</div>
        </div>
      </template>
      <p v-if="request.decision_reason || request.description" class="p s" style="color:var(--ink);margin:0">{{ request.decision_reason || request.description }}</p>
      <p v-if="!mayAllow" class="hint" style="margin:0">{{ t("wait.unreadable") }}</p>
      <template v-if="can && offer && mayAllow && !brief">
        <div v-if="!full" data-h="list" style="margin:0 -6px">
          <button type="button" class="r barred" data-h="row" disabled style="min-height:44px"><span class="faint-t" style="display:flex"><Icon name="lock" :size="15" /></span><span class="tx"><span class="nm" style="font-weight:500;font-size:calc(var(--fs)*13.5px)">{{ alwaysLabel }}</span></span><span class="mt">{{ t("ask.newerShort") }}</span></button>
        </div>
        <template v-else>
          <div v-if="alwaysRules.length" class="col" style="gap:3px">
            <div class="mono faint-t" style="font-size:calc(var(--fs)*11.5px)">{{ t("ask.rule") }}</div>
            <div class="scr" data-h="card" data-cut="4" style="font-size:calc(var(--fs)*12px);white-space:pre-wrap;overflow-wrap:anywhere">{{ alwaysRules.join("\n") }}</div>
          </div>
          <div v-if="offer.places.length > 1" data-h="list" style="margin:0 -6px">
            <div v-for="each in offer.places" :key="each" class="opt" data-h="row" data-press :data-sel="placeNow === each ? 1 : undefined" style="min-height:40px" @click="place = each">
              <span data-h="check" :aria-checked="placeNow === each"></span><span class="optx"><span>{{ placeName(each) }}</span></span>
            </div>
          </div>
        </template>
      </template>
      <label v-if="can && !codex && !brief" data-h="field" class="fld" data-cut="5"><input v-model="note" :placeholder="t(antigravity ? 'ask.tell.antigravity' : 'ask.tell')" autocomplete="off" /></label>
      <div v-if="can && brief" class="acts hand">
        <button type="button" data-h="btn" data-cut="6" @click="send({ kind: 'deny', message: '', interrupt: false }, t('term.chat.bio.deny'), toolName)">{{ t("wait.deny") }}</button>
        <HoldButton v-if="mayAllow" class="most" :tone="tone" :held="t('night.holdAllow')" :tapped="t('wait.allowOnce')" :title="t('night.allowAsk')" :body="allOf" @fire="send({ kind: 'allow' }, t('term.chat.bio.allow'), toolName)"><Icon name="shield" :size="17" /></HoldButton>
        <button type="button" class="ib" data-h="btn" data-cut="6" :aria-label="t('night.more')" @click="emit('more')"><Icon name="more" :size="18" /></button>
      </div>
      <div v-else-if="can" class="col">
        <HoldButton v-if="mayAllow" class="big wide" :tone="tone" :disabled="!!note.trim()" :held="t('night.holdAllowOnce')" :tapped="t('wait.allowOnce')" :title="t('night.allowAsk')" :body="allOf" @fire="send({ kind: 'allow' }, t('term.chat.bio.allow'), toolName)"><Icon name="shield" :size="16" /></HoldButton>
        <HoldButton v-if="mayAllow && offer && full" class="big wide extra" plain :disabled="!!note.trim()" :held="alwaysLabel" :tapped="alwaysLabel" :title="t('night.allowAsk')" :body="alwaysRules.join('\n') || allOf" @fire="sendAlways" />
        <div class="row2">
          <button type="button" class="big" data-h="btn" data-cut="6" @click="send({ kind: 'deny', message: codex ? '' : note.trim(), interrupt: false }, t('term.chat.bio.deny'), toolName)">{{ t("wait.deny") }}</button>
          <button type="button" class="big" data-h="btn" data-cut="6" @click="send({ kind: 'deny', message: '', interrupt: true }, t('ask.bio.stop'), toolName)">{{ t("term.chat.stop") }}</button>
        </div>
      </div>
    </template>

    <!-- an MCP server's form -->
    <template v-else-if="kind === 'form'">
      <p class="p" style="color:var(--ink);font-size:calc(var(--fs)*15px);margin:0">{{ request.message }}</p>
      <p v-if="!full" class="hint" style="margin:0">{{ t("ask.newer") }}</p>
      <template v-if="isUrl">
        <div class="scr" data-h="card" data-cut="4" style="user-select:text;overflow-wrap:anywhere">{{ request.url }}</div>
        <p class="hint" style="margin:0">{{ t("ask.form.url") }}</p>
      </template>
      <template v-for="each in isUrl ? [] : fields" :key="each.name">
        <div v-if="each.kind !== 'boolean'" class="lbl" style="padding:2px 0 0"><span>{{ each.label }}<template v-if="each.required"> *</template></span></div>
        <div v-if="each.kind === 'enum' || each.kind === 'many'" data-h="list" style="margin:0 -6px">
          <div v-for="option in each.options" :key="option.value" class="opt" data-h="row" data-press :data-sel="chosen(each, option.value) ? 1 : undefined" @click="can && choose(each, option.value)">
            <span data-h="check" :aria-checked="chosen(each, option.value)"></span><span class="optx"><span>{{ option.label }}</span></span>
          </div>
        </div>
        <label v-else-if="each.kind === 'boolean'" class="r" data-h="row" style="min-height:48px;margin:0 -6px"><span class="tx"><span class="nm" style="font-size:calc(var(--fs)*14px)">{{ each.label }}</span></span><input v-model="flags[each.name]" type="checkbox" role="switch" data-h="switch" :disabled="!can" /></label>
        <label v-else data-h="field" class="fld" data-cut="5"><input v-model="texts[each.name]" :inputmode="each.kind === 'text' ? 'text' : 'decimal'" autocomplete="off" :disabled="!can" /></label>
        <p v-if="each.description" class="hint" style="margin:-4px 0 0">{{ each.description }}</p>
      </template>
      <div v-if="can && full" class="row2">
        <button type="button" class="big" data-h="btn" data-cut="6" @click="sendForm('decline')">{{ t("wait.deny") }}</button>
        <button type="button" class="big" data-h="btn" data-primary :data-tone="tone" data-cut="6" :disabled="!isUrl && !valid" @click="sendForm('accept')"><Icon name="send" :size="16" />{{ isUrl ? t("ask.form.done") : t("ask.form.send") }}</button>
      </div>
    </template>

    <p v-else class="hint" style="margin:0">{{ t("ask.dialog") }}</p>
  </div>
</template>

<style scoped>
.steps button { display: inline-flex; align-items: center; justify-content: center; gap: 5px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.plan { max-height: 38vh; overflow-y: auto; font: calc(var(--fs) * 13.5px)/1.55 "Geist Variable", sans-serif; color: var(--ink); white-space: normal; }
</style>
