const fs = require('fs');
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
exports.launch = async () => pw.chromium.launch({ args: process.platform === 'darwin' && !process.env.SOFT ? ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
// opts: scn, lang ('tr'|'en'), pre (js to run before app), dlg
exports.page = async (b, o = {}) => {
  const lang = o.lang || 'tr';
  const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, locale: lang === 'tr' ? 'tr-TR' : 'en-US', permissions: ['clipboard-read', 'clipboard-write'] });
  const p = await ctx.newPage();
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push('PAGEERR ' + String(e)));
  p.on('console', (m) => { if ((m.type() === 'error') && !/GL Driver|Failed to load resource/.test(m.text())) p.errs.push(m.text()); });
  await p.addInitScript('window.__SCN__=' + JSON.stringify(Object.assign({ lang }, o.scn || {})) + ';');
  if (o.dlg) await p.addInitScript('window.__DLG__=' + JSON.stringify(o.dlg) + ';');
  if (o.fail) await p.addInitScript('window.__FAIL__=' + JSON.stringify(o.fail) + ';');
  for (const f of ['mock.js', 'mock-term.js', 'mock-more.js', 'mock-canvas.js']) await p.addInitScript(fs.readFileSync(require('path').join(__dirname, f), 'utf8'));
  await p.goto(process.env.HARNESS_URL || 'http://localhost:1460/');
  await p.waitForTimeout(1600);
  return p;
};
exports.log = (p) => p.evaluate(() => window.__LOG__.filter((x) => !/^(view|output)/.test(x.verb)));
