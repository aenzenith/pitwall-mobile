// How a lap's run ended, as the road's gates name it (./night/paint), from the desktop app's
// `src/lib/laps.ts`: the phone draws none of the gates' words.

export type RunResult = "ok" | "failed" | "skipped" | "silent" | "cut";
export const resultLabel = (result: RunResult | null): string => result ?? "";
