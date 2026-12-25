// What the road (./night) needs of each agent: its light and its refill's words, from the desktop
// app's `src/lib/agentParts.ts`.

import type { Agent } from "./types";

type Part = {
  light: { night: string; day: string; core: number; arch: { height: number; side: -1 | 1 } };
  words: { refill: string; dry: string };
};

export const AGENT_PARTS: Record<Agent, Part> = {
  claude: { light: { night: "#f0883e", day: "#f0883e", core: 0.62, arch: { height: 2.6, side: -1 } }, words: { refill: "", dry: "" } },
  codex: { light: { night: "#c7ccd3", day: "#a9b1bd", core: 0.55, arch: { height: 2.1, side: 1 } }, words: { refill: "", dry: "" } },
  antigravity: { light: { night: "#5b9dff", day: "#1f6fe5", core: 0.55, arch: { height: 2.35, side: 1 } }, words: { refill: "", dry: "" } },
};
