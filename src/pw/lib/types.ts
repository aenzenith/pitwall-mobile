// The types the kit's components (../components, ../window) name, from the desktop app's
// `src/lib/types.ts`: the phone's own types are in `src/lib/types.ts`.

export const AGENT_IDS = ["claude", "codex", "antigravity"] as const;
export type Agent = (typeof AGENT_IDS)[number];
