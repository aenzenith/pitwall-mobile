// The xterm that shows a tab. Apart from `term.ts`, so that the app comes up without it: it is read
// with the tab's own page, right after the first screen.

import { Terminal, type ITheme } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import { FONT_SIZE } from "./term";

// The desktop's dark theme (`THEMES.dark` in the app's `src/lib/terminals.ts`), as plain values.
export const THEME: ITheme = {
  background: "#0b0c0f",
  foreground: "#c9ced6",
  cursor: "#e6e8eb",
  cursorAccent: "#0b0c0f",
  selectionBackground: "rgba(115, 201, 145, 0.28)",
  black: "#1c1f25",
  red: "#f28b8b",
  green: "#73c991",
  yellow: "#e5c07b",
  blue: "#7aa2f7",
  magenta: "#c49ef0",
  cyan: "#6fc6d9",
  white: "#c7ccd3",
  brightBlack: "#5c626c",
  brightRed: "#ff9e9e",
  brightGreen: "#8fdcaa",
  brightYellow: "#f0d08e",
  brightBlue: "#94b6ff",
  brightMagenta: "#d6b4ff",
  brightCyan: "#8ad9e8",
  brightWhite: "#f2f3f5",
};

const FONT = '"Geist Mono Variable", monospace';
const LINE = 1.2;

/** A terminal that only shows: nothing typed into it, a carriage return never turned into a line feed. */
export function makeTerm(el: HTMLElement, cols: number, rows: number, fontSize = FONT_SIZE): Terminal {
  const term = new Terminal({
    cols,
    rows,
    disableStdin: true,
    convertEol: false,
    cursorBlink: false,
    fontFamily: FONT,
    fontSize,
    lineHeight: LINE,
    scrollback: 5000,
    theme: THEME,
    allowProposedApi: false,
  });
  term.open(el);
  return term;
}
