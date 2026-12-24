// Times and sizes as the phone says them: relative to now, in the language spoken.

import { lang, t } from "./i18n";
import type { LapRow, LapWhen } from "./types";

/** A share of 0-100 as the language writes a percentage: "42%" in English, "%42" in Turkish, "42 %" in German. */
export function percent(n: number): string {
  return new Intl.NumberFormat(lang.value, { style: "percent", maximumFractionDigits: 0 }).format(Math.round(n) / 100);
}

/** "now", "3 min", "2 h", "4 d" since `ms` (ms since the epoch). */
export function ago(ms: number | null | undefined, now = Date.now()): string {
  if (!ms) return "";
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 45) return t("time.now");
  const m = Math.round(s / 60);
  if (m < 60) return t("time.min", { n: m });
  const h = Math.round(m / 60);
  if (h < 48) return t("time.hour", { n: h });
  return t("time.day", { n: Math.round(h / 24) });
}

/** A duration of `ms` as `m:ss` (or `h:mm:ss` from an hour). */
export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}

/** A long duration as "5 h 40 min". */
export function span(ms: number): string {
  const m = Math.round(ms / 60000);
  if (m < 60) return t("time.spanMin", { n: m });
  return t("time.spanHour", { h: Math.floor(m / 60), m: String(m % 60).padStart(2, "0") });
}

/** The time of day of `ms`, in the language's own form. */
export function hm(ms: number): string {
  return new Date(ms).toLocaleTimeString(lang.value, { hour: "2-digit", minute: "2-digit" });
}

/** "today 16:20", "Mon 09:00": when a limit refills or a job runs next. */
export function when(ms: number | null | undefined): string {
  if (!ms) return "";
  const d = new Date(ms);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return hm(ms);
  return `${d.toLocaleDateString(lang.value, { weekday: "short" })} ${hm(ms)}`;
}

/** 1 800 000 → "1,8 M". */
export function count(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toLocaleString(lang.value, { maximumFractionDigits: 1 })} B`;
  if (n >= 1e6) return `${(n / 1e6).toLocaleString(lang.value, { maximumFractionDigits: 1 })} M`;
  if (n >= 1e3) return `${(n / 1e3).toLocaleString(lang.value, { maximumFractionDigits: 1 })} K`;
  return String(Math.round(n));
}

/** Days 1 (Monday) to 7 as a short list in the language spoken: "Mon, Wed"; "" for every day. */
function days(list: number[] | undefined): string {
  const set = [...new Set((list ?? []).filter((d) => d >= 1 && d <= 7))].sort();
  if (!set.length || set.length === 7) return "";
  if (set.join() === "1,2,3,4,5") return t("laps.when.weekdays");
  return set.map((d) => new Date(2024, 0, d).toLocaleDateString(lang.value, { weekday: "short" })).join(", ");
}

/** The events a laps job may wait for, as the Mac names them. */
type LapEvent = "card" | "ci" | "commit" | "server" | "vulnerability" | "meeting";
const EVENTS = new Set<string>(["card", "ci", "commit", "server", "vulnerability", "meeting"] satisfies LapEvent[]);

/** When a laps job runs, as a sentence ("Every 15 minutes", "Every day at 09:00"). */
export function lapWhen(when: LapWhen | string | null | undefined): string {
  if (!when) return "";
  if (typeof when === "string") return when;
  const on = days("days" in when ? when.days : undefined);
  switch (when.kind) {
    case "daily":
      return on ? t("laps.when.dailyOn", { days: on, at: when.at }) : t("laps.when.daily", { at: when.at });
    case "every": {
      const base = when.from && when.to ? t("laps.when.everyWindow", { n: when.minutes, from: when.from, to: when.to }) : t("laps.when.every", { n: when.minutes });
      return on ? t("laps.when.everyOn", { base, days: on }) : base;
    }
    case "once":
      return t("laps.when.once", { at: `${new Date(when.at).toLocaleDateString(lang.value, { day: "numeric", month: "short" })} ${hm(when.at)}` });
    case "refill":
      return t("laps.when.refill");
    case "cron":
      return t("laps.when.cron", { expr: when.expr });
    case "event":
      return EVENTS.has(when.event) ? t(`laps.event.${when.event as LapEvent}`) : t("laps.when.event");
    default:
      return "";
  }
}

/** What a laps job runs: an agent, a script, or a script and then an agent. */
export function lapKind(job: Pick<LapRow, "kind" | "agent">): string {
  if (job.kind === "script") return t("laps.script");
  if (job.kind === "scriptAgent") return t(`laps.scriptAgent.${job.agent}`);
  return agentName(job.agent);
}

/** An agent's name, a brand, the same in every language; one this app doesn't know yet as the Mac
 *  names it. */
export function agentName(agent: string): string {
  return ({ claude: "Claude", codex: "Codex", antigravity: "Antigravity" } as Record<string, string>)[agent] ?? agent;
}
