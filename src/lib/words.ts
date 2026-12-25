// Numbers said in words, as a sentence at a page's head has them: "Altı iş seni bekliyor". Beyond
// ten, and in a language that writes them so, in digits.

import { lang, t } from "./i18n";

export function word(n: number, inside = false): string {
  if (n < 1 || n > 10) return String(n);
  const said = t(`night.n.${n}`);
  return inside ? said.toLocaleLowerCase(lang.value) : said;
}
