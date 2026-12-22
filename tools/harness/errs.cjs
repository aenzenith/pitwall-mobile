const h = require('./h.cjs');
const fs = require('fs');
(async () => {
  const b = await h.launch();
  const codes = ['stale','barred','level','grant','sig','limit','busy','refused','gone','elsewhere','unsure','off','bad'];
  let bad = 0;
  for (const lang of process.env.LANGS ? process.env.LANGS.split(',') : ['tr', 'en']) {
    const loc = JSON.parse(fs.readFileSync(require('path').join(__dirname, '../../src/locales', `${lang}.json`), 'utf8'));
    for (const code of codes) {
      const p = await h.page(b, { lang, fail: { 'card.add': code } });
      await p.evaluate(() => 0);
      // drive a signed verb: Board > add card
      await p.locator('.nav button').nth(3).click(); await p.waitForTimeout(400);
      await p.getByText(loc['board.add'], { exact: true }).first().click(); await p.waitForTimeout(500);
      await p.locator('input').first().fill('x'); await p.getByText(loc['board.addButton'], { exact: true }).first().click(); await p.waitForTimeout(700);
      const body = await p.evaluate(() => document.body.innerText);
      const want = loc['err.' + code];
      const ok = body.includes(want);
      if (!ok) bad++;
      console.log(ok ? 'PASS' : 'FAIL', lang, code);
      await p.context().close();
    }
  }
  console.log('bad', bad);
  await b.close();
})();
