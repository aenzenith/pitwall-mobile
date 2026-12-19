// An agent's words as plain HTML: paragraphs, bullet lists, `code` and **bold**, nothing else.
// The text is escaped first, so only the tags made here reach the page.

const esc = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const inline = (text: string): string =>
  esc(text)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");

export function md(text: string): string {
  const out: string[] = [];
  let list: string[] = [];
  const flush = (): void => {
    if (list.length) out.push(`<ul>${list.map((item) => `<li>${inline(item)}</li>`).join("")}</ul>`);
    list = [];
  };
  let para: string[] = [];
  const close = (): void => {
    if (para.length) out.push(`<p>${inline(para.join(" "))}</p>`);
    para = [];
  };
  for (const line of text.split(/\r?\n/)) {
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
    if (bullet) {
      close();
      list.push(bullet[1]);
    } else if (!line.trim()) {
      close();
      flush();
    } else {
      flush();
      para.push(line.trim());
    }
  }
  close();
  flush();
  return out.join("");
}
