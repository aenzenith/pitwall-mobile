// The canvases of the made-up Mac (`m_canvas=false`: a Mac before them), and the native web view that
// shows one: a plain box laid where the page asks for it (`__CV__`), its events sent by hand
// (`__CV__.say({...})`). `cvStand` puts the first one in that state.
(() => {
  const M = window.__MOCK__; const { H, view, scn, hello, NOW } = M;
  if (scn.canvas === false) return;
  hello.canvases = 1;
  const min = (n) => NOW - n * 60000;
  const row = (id, title, project, projectName, agent, stand, answered, questions, at) => ({ id, title, project, projectName, agent, stand, answered, questions, at });
  view.canvases = [
    row('c1', 'Fatura listesi düzeni', 'p1', 'kuzey-api', 'claude', scn.cvStand || 'waiting', scn.cvStand === 'sent', 5, min(4)),
    row('c2', 'Rapor filtresi taslağı', 'p4', 'stok-takip', 'codex', 'waiting', false, 0, min(31)),
    row('c3', 'Giriş ekranı önerileri', 'p3', 'mobil-panel', 'claude', 'sent', true, 3, min(190)),
    row('c4', 'Renk denemeleri', 'p2', 'fatura-servis', 'codex', 'past', false, 2, min(1500)),
  ];
  const questions = [
    { id: 'duzen', type: 'single', title: 'Düzen', question: 'Fatura listesi hangi düzende dursun?', options: [{ id: 'y1', label: 'Y1 · Tablo, altta toplam', anchor: 'y1' }, { id: 'y2', label: 'Y2 · Kartlar', anchor: 'y2' }], recommended: 'y1' },
    { id: 'sutun', type: 'multi', title: 'Sütunlar', question: 'Hangi sütunlar görünsün?', options: [{ id: 'kdv', label: 'KDV' }, { id: 'vade', label: 'Vade' }], recommended: ['kdv', 'vade'] },
    { id: 'baski', type: 'yesno', title: 'Yazdırma', question: 'Yazdırma düğmesi olsun mu?', recommended: true },
    { id: 'satir', type: 'number', title: 'Satır sayısı', question: 'Bir sayfada kaç satır dursun?', unit: 'satır', min: 10, max: 100, recommended: 25 },
    { id: 'baslik', type: 'text', title: 'Başlık', question: 'Sayfanın başlığı ne olsun?', recommended: 'Faturalar' },
  ];
  H['canvas.get'] = ({ id }) => {
    const canvas = view.canvases.find((c) => c.id === id);
    if (!canvas) throw { err: 'gone', msg: '' };
    const reply = { canvas, questions: id === 'c1' || id === 'c3' ? questions.slice(0, canvas.questions) : [] };
    return scn.cvRefusal ? { ...reply, refusal: scn.cvRefusal } : { ...reply, page: 'w' + id };
  };
  H['canvas.close'] = () => ({});
  const stand = (id, now, answered) => { view.canvases = view.canvases.map((c) => (c.id === id ? { ...c, stand: now, answered } : c)); M.emitMac('view', { ...view }); };
  H['canvas.send'] = ({ id }) => { const now = scn.cvSent || 'sent'; setTimeout(() => stand(id, now, now === 'sent'), 30); return { stand: now }; };
  H['canvas.takeBack'] = ({ id }) => { stand(id, 'waiting', false); return {}; };
  H['canvas.resume'] = ({ id }) => { stand(id, 'starting', false); return {}; };
  const T = window.__TAURI_INTERNALS__; const was = T.invoke;
  const cbs = {}; const made = T.transformCallback;
  T.transformCallback = (cb, once) => { const id = made(cb, once); cbs[id] = cb; return id; };
  const cv = (window.__CV__ = { open: null, said: [], at: null, n: 0, say: (message) => cbs[cv.id] && cbs[cv.id]({ index: cv.n++, message }) });
  T.invoke = async (cmd, args = {}) => {
    if (!cmd.startsWith('plugin:pitcanvas|')) return was(cmd, args);
    const name = cmd.slice(17);
    if (name === 'open') {
      if (scn.cvOpen) throw scn.cvOpen;
      cv.open = args.page; cv.id = args.onEvent.id; cv.n = 0;
      cv.box?.remove(); cv.box = document.createElement('div');
      cv.box.style.cssText = 'position:fixed;z-index:99;pointer-events:none;background:#f4f1ea;color:#333;font:14px sans-serif;overflow:hidden;visibility:hidden';
      cv.box.innerHTML = '<div style="padding:18px"><h2 style="margin:0 0 12px">Fatura listesi</h2>' + '<div style="height:120px;border:2px solid #c96;border-radius:8px;margin:0 0 14px;padding:10px">Y1</div>'.repeat(5) + '</div>';
      document.body.append(cv.box);
      setTimeout(() => { cv.say({ t: 'drawn' }); cv.say({ t: 'ready' }); }, scn.cvLate || 60);
    } else if (name === 'place') { cv.at = args; Object.assign(cv.box?.style ?? {}, { left: args.x + 'px', top: args.y + 'px', width: args.width + 'px', height: args.height + 'px', visibility: args.visible ? 'visible' : 'hidden' }); }
    else if (name === 'say') cv.said.push(JSON.parse(args.message));
    else if (name === 'close') { cv.open = null; cv.box?.remove(); cv.box = null; }
    else if (name === 'link') M.scn.linked = args.url;
  };
})();
