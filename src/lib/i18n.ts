// A tiny translator: `t(key, params?)` with `{name}` parameters, and a key's plural forms picked by
// its `{n}` (`Intl.PluralRules`). The language is the Mac's (`hello.lang`) until the user picks one
// in Ayarlar; English is every key's fallback.

import { computed, ref, watch } from "vue";
import { setLang } from "./mac";

export const LANGUAGES = [
  { code: "en", name: "English" },
  { code: "tr", name: "Türkçe" },
  { code: "de", name: "Deutsch" },
  { code: "es", name: "Español" },
  { code: "ru", name: "Русский" },
  { code: "ja", name: "日本語" },
  { code: "zh-Hans", name: "简体中文" },
] as const;
export type Language = (typeof LANGUAGES)[number]["code"];

/** A key's words, or its plural forms (`one`, `few`, `many`, `other`) picked by its `n`. */
type Entry = string | Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
type Dict = Record<string, Entry>;

// A language's catalog is `<code>.json` and any `<code>.<area>.json` beside it, merged.
const files = import.meta.glob<Dict>("../locales/*.json", { import: "default" });
const english = import.meta.glob<Dict>("../locales/en.json", { import: "default", eager: true });
const englishParts = import.meta.glob<Dict>("../locales/en.*.json", { import: "default", eager: true });

const merge = (list: Dict[]): Dict => Object.assign({}, ...list);
const fallback: Dict = merge([...Object.values(english), ...Object.values(englishParts)]);

const known = (code: string): code is Language => LANGUAGES.some((each) => each.code === code);

/** "tr-TR" → "tr", "zh-CN" → "zh-Hans": the code of a language the app speaks, else null. */
export function languageOf(raw: string | null | undefined): Language | null {
  if (!raw) return null;
  if (known(raw)) return raw;
  const lower = raw.toLowerCase();
  if (lower.startsWith("zh")) return "zh-Hans";
  const short = lower.split(/[-_]/)[0];
  return known(short) ? short : null;
}

const KEY = "pitwall-lang";
const picked = ref<Language | null>(languageOf(safeGet()));
const macLang = ref<Language | null>(null);
const dict = ref<Dict>(fallback);

function safeGet(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** The language spoken now: the user's pick, else the Mac's, else the phone's own, else English. */
export const lang = computed<Language>(() => picked.value ?? macLang.value ?? languageOf(navigator.language) ?? "en");

async function load(code: Language): Promise<void> {
  if (code === "en") {
    dict.value = fallback;
    return;
  }
  const mine = Object.entries(files).filter(([path]) => {
    const name = path.slice(path.lastIndexOf("/") + 1);
    return name === `${code}.json` || name.startsWith(`${code}.`);
  });
  const parts = await Promise.all(mine.map(([, read]) => read()));
  if (lang.value === code) dict.value = { ...fallback, ...merge(parts) };
}

/** The Mac's language, followed while the user picked none. */
export function followMac(code: string | null | undefined): void {
  macLang.value = languageOf(code);
  void load(lang.value);
}

/** The user's pick in Ayarlar (null: follow the Mac again). */
export function pick(code: Language | null): void {
  picked.value = code;
  try {
    if (code) localStorage.setItem(KEY, code);
    else localStorage.removeItem(KEY);
  } catch {
    /* the pick stays for this run */
  }
  void load(lang.value);
}

export const userLang = picked;

const rules = new Map<string, Intl.PluralRules>();

/** The form `n` takes in the language spoken now ("one", "few", "other"…). */
function form(n: number): Intl.LDMLPluralRule {
  let rule = rules.get(lang.value);
  if (!rule) {
    rule = new Intl.PluralRules(lang.value);
    rules.set(lang.value, rule);
  }
  return rule.select(n);
}

/** The text of `key`, its `{name}` filled from `params` and its plural form picked by `n`; the key
 *  itself when no catalog has it. */
export function t(key: string, params?: Record<string, string | number>): string {
  const entry = dict.value[key] ?? fallback[key] ?? key;
  const text = typeof entry === "string" ? entry : (entry[form(Number(params?.n ?? 0))] ?? entry.other);
  return params ? text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in params ? String(params[name]) : whole)) : text;
}

/** A key's plural forms in the language spoken now, `{n}` left in: for the phone's notices, which
 *  the native side words while the app is closed (`lib/push.ts`). */
export function forms(key: string): Record<string, string> {
  const entry = dict.value[key] ?? fallback[key] ?? key;
  return typeof entry === "string" ? { other: entry } : { ...entry };
}

void load(lang.value);
// The system's sheets are written by the native side, in the language spoken here.
watch(
  lang,
  (code) => {
    // The page speaks it too: an upper-cased label ("CONNECTION") follows its language's rules.
    document.documentElement.lang = code;
    void Promise.resolve().then(() => setLang(code)).catch(() => undefined);
  },
  { immediate: true },
);
