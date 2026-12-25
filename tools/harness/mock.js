// Mock of Tauri's IPC for the phone app: `invoke` answers mac.ts's commands with made-up data.
// Usage: addInitScript(mock source); scenario through `window.__SCN__` (set before) or ?m=...
(() => {
  const NOW = Date.now();
  const min = (n) => NOW - n * 60000;
  const q = new URLSearchParams(location.search);
  const scn = Object.assign({ level: 'manage', terminal: 'write', paired: true, status: 'up', lang: 'tr', via: '192.168.1.24', shells: true, delta: true }, window.__SCN__ || {});
  for (const [k, v] of q) if (k.startsWith('m_')) scn[k.slice(2)] = v === 'true' ? true : v === 'false' ? false : v;
  // `updLate`: GitHub answers after that many ms, a release found before still known.
  if (scn.updLate) localStorage.setItem('pitwall.update.latest', JSON.stringify({ version: '1.1.0', code: 1001000, apk: 'Pitwall-1.1.0-arm64.apk', size: 16777216, sha256: 'ab'.repeat(32) }));
  if (scn.updAuto === false) localStorage.setItem('pitwall.update.auto', '0');
  const hello = { mac: 'MacBook Pro', level: scn.level, terminal: scn.terminal, shells: scn.shells, grant: { idle: 5, max: 30 }, lang: scn.lang, voice: scn.voice !== false, asks: scn.asks, images: scn.images === false ? undefined : 1, seen: scn.seen === false ? undefined : 1 };
  const linkState = () => ({ paired: scn.paired, mac: scn.paired ? 'MacBook Pro' : null, device: 'dev1', status: scn.status, via: scn.status === 'up' ? scn.via : null, hello: scn.status === 'up' ? hello : null });
  // `oldMac`: a Mac from before the sessions' names, which sends no `name` key. The names are made up
  // in the language shown, for the site's pictures (`tr` written in the calls, the rest by its place).
  const NAMES = {
    en: ['VAT fix', 'Invoice numbering', 'Login screen shift', 'Date filter on the report screen', 'Role permissions table migration'],
    de: ['MwSt.-Korrektur', 'Rechnungsnummern', 'Verrutschte Anmeldeseite', 'Datumsfilter im Bericht', 'Migration der Rollenrechte'],
    es: ['Corrección del IVA', 'Numeración de facturas', 'Desplazamiento del inicio de sesión', 'Filtro de fecha en el informe', 'Migración de permisos de roles'],
    ru: ['Исправление НДС', 'Нумерация счетов', 'Сдвиг экрана входа', 'Фильтр по дате в отчёте', 'Миграция таблицы ролей'],
    ja: ['消費税の修正', '請求書の採番', 'ログイン画面のずれ', 'レポートの日付フィルター', 'ロール権限テーブルの移行'],
    'zh-Hans': ['增值税修正', '发票编号', '登录页面错位', '报表日期筛选', '角色权限表迁移'],
  };
  const TR = ['KDV düzeltmesi', 'Numaralandırma', 'Giriş ekranı kayması', 'Rapor ekranına tarih filtresi', 'Rol izinleri tablosu göçü'];
  const named = (name) => {
    if (scn.oldMac) return {};
    const at = TR.indexOf(name);
    const list = NAMES[scn.lang] || (scn.lang === 'tr' ? null : NAMES.en);
    return { name: at >= 0 && list ? list[at] : name ?? null };
  };
  const sess = (handle, agent, state, since, tool, place, card, tab, name) => ({ handle, agent, state, since, tool: tool || null, place, card: card || null, cardId: card ? 'k5' : null, tab: tab ?? null, ...named(name) });
  const view = {
    mac: 'MacBook Pro', lang: scn.lang, seq: 1, quiet: null, delta: scn.delta,
    projects: [
      { key: 'p1', name: 'kuzey-api', favourite: true, server: scn.busy ? 'busy' : 'running', port: 8000, startedAt: min(95), issue: null, branch: 'main', ahead: 2, behind: 0, changed: 3, sessions: [sess('h1', 'claude', 'permission', min(2), 'Bash', 'pitwall', null, 11, 'KDV düzeltmesi')], commands: [{ id: 'c1', name: 'queue:work', status: 'running', askFirst: false }, { id: 'c2', name: 'test', status: 'ok', askFirst: false }, { id: 'c3', name: 'migrate', status: 'idle', askFirst: true }], upNext: 3, atWork: 1, review: 1, tabs: 4, muted: false },
      { key: 'p2', name: 'fatura-servis', favourite: false, server: 'running', port: 8010, startedAt: min(300), issue: null, branch: 'fatura-no', ahead: 0, behind: 0, changed: 0, sessions: [sess('h2', 'codex', 'asking', min(6), null, 'chat', null, 14, 'Numaralandırma')], commands: [], upNext: 0, atWork: 0, review: 0, tabs: 1, muted: false },
      { key: 'p3', name: 'mobil-panel', favourite: false, server: 'crashed', port: 5000, startedAt: null, issue: 'Çıkış kodu 1', branch: 'main', ahead: 0, behind: 0, changed: 0, sessions: [sess('h3', 'claude', 'finished', min(11), null, 'pitwall', 'Giriş ekranı kayması', 12, 'Giriş ekranı kayması')], commands: [], upNext: 0, atWork: 0, review: 1, tabs: 0, muted: false },
      { key: 'p4', name: 'stok-takip', favourite: false, server: 'running', port: 5173, startedAt: min(40), issue: null, branch: 'rapor-filtre', ahead: 0, behind: 0, changed: 1, sessions: [sess('h4', 'claude', 'working', min(18), null, 'pitwall', 'Raporda tarih filtresi', 16, 'Rapor ekranına tarih filtresi'), sess('h6', 'claude', 'working', min(3), null, 'terminal', null, null, null)], commands: [], upNext: 0, atWork: 1, review: 0, tabs: 1, muted: false },
      { key: 'p5', name: 'admin-panel', favourite: false, server: 'stopped', port: null, startedAt: null, issue: null, branch: 'main', ahead: 0, behind: 1, changed: 0, sessions: [sess('h5', 'codex', 'working', min(4), null, 'vscode', null, null, 'Rol izinleri tablosu göçü')], commands: [], upNext: 0, atWork: 1, review: 0, tabs: 0, muted: false },
      { key: 'p6', name: 'odeme-gecidi', favourite: false, server: 'stopped', port: null, startedAt: null, issue: null, branch: 'main', ahead: 0, behind: 0, changed: 0, sessions: [], commands: [], upNext: 0, atWork: 0, review: 0, tabs: 0, muted: false },
      { key: 'p7', name: 'pazarlama-sitesi', favourite: false, server: 'stopped', port: null, startedAt: null, issue: null, branch: 'main', ahead: 0, behind: 0, changed: 0, sessions: [], commands: [], upNext: 0, atWork: 0, review: 0, tabs: 0, muted: false },
    ],
    waits: [
      { handle: 'h1', project: 'p1', projectName: 'kuzey-api', agent: 'claude', kind: 'permission', tool: 'Bash', since: min(2), tab: 11, ...named('KDV düzeltmesi') },
      { handle: 'h2', project: 'p2', projectName: 'fatura-servis', agent: 'codex', kind: 'question', tool: null, since: min(6), tab: 14, ...named('Numaralandırma') },
      { handle: 'h3', project: 'p3', projectName: 'mobil-panel', agent: 'claude', kind: 'finished', tool: null, since: min(11), tab: 12, ...named('Giriş ekranı kayması') },
      ...(scn.chatHandle ? [{ handle: 'h9', project: 'p1', projectName: 'kuzey-api', agent: 'claude', kind: 'permission', tool: 'ExitPlanMode', since: min(1), tab: 13 }] : []),
    ],
    fuel: [
      { agent: 'claude', account: 'Ana hesap', session: 42, sessionRefill: NOW + 3600e3, week: 61, weekRefill: NOW + 86400e3 * 2, read: min(3) },
      { agent: 'claude', account: 'İş hesabı', session: 8, sessionRefill: null, week: 22, weekRefill: null, read: min(3) },
      { agent: 'codex', account: 'Ana hesap', session: 5, sessionRefill: null, week: 18, weekRefill: NOW + 86400e3 * 4, read: min(12) },
    ],
    laps: { jobs: 5, running: 1, unread: 1, failed: 1 },
    tabs: [
      { id: 11, project: 'p1', projectName: 'kuzey-api', kind: 'claude', name: 'KDV düzeltmesi', pinned: false, state: 'finished', tool: null, byPhone: false, resting: false },
      { id: 12, project: 'p1', projectName: 'kuzey-api', kind: 'claude', name: 'Para paketi', pinned: false, state: 'permission', tool: 'Bash', byPhone: false, resting: false },
      { id: 13, project: 'p1', projectName: 'kuzey-api', kind: 'chat', name: 'Fatura listesi', pinned: false, state: 'idle', tool: null, byPhone: false, resting: false },
      { id: 15, project: 'p1', projectName: 'kuzey-api', kind: 'shell', name: 'zsh', pinned: false, state: null, tool: null, byPhone: true, resting: false },
      { id: 16, project: 'p4', projectName: 'stok-takip', kind: 'claude', name: 'Rapor filtresi', pinned: false, state: 'working', tool: null, byPhone: false, resting: false },
      { id: 14, project: 'p2', projectName: 'fatura-servis', kind: 'codex-chat', name: 'Numaralandırma', pinned: false, state: 'asking', tool: null, byPhone: false, resting: false },
    ],
    runs: [
      { project: 'p6', projectName: 'odeme-gecidi', host: 'github', run: 'failed', pull: 'none', hidden: false },
      { project: 'p1', projectName: 'kuzey-api', host: 'github', run: 'passed', pull: 'approved', hidden: false },
    ],
  };
  // `many`: that many more projects, for the lists that must scroll rather than run off the screen.
  for (let i = 1; i <= (Number(scn.many) || 0); i++) view.projects.push({ key: 'm' + i, name: 'proje-' + String(i).padStart(2, '0'), favourite: false, server: 'stopped', port: null, startedAt: null, issue: null, branch: 'main', ahead: 0, behind: 0, changed: 0, sessions: [], commands: [], upNext: 0, atWork: 0, review: 0, tabs: 0, muted: false });
  const dialogRows = [
    ' ──────────────────────────────────────────────', ' Bash command', '   Run the invoice tests', '╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌', '   php artisan test --filter=FaturaKdvTest', '╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌',
    ' Do you want to proceed?', ' ❯ 1. Yes', "   2. Yes, and always allow php artisan test", '   3. No', '', ' Esc to cancel · Tab to amend',
  ];
  const cards = [
    { id: 'k1', title: "Fatura PDF'inde KDV satırı", column: 'next', agent: 'claude', by: null, note: 'KDV oranı %10 ve %20 olan kalemler ayrı satırda gösterilsin. Toplamın altına KDV dökümü eklensin.', images: 0, state: null },
    { id: 'k2', title: 'Ödeme formunda 422 hatası', column: 'next', agent: 'claude', by: null, note: 'Sunucu çıktısından yazıldı: tutar alanı boş gidiyor.', images: 0, state: 'wait' },
    { id: 'k3', title: 'Müşteri aramasında Türkçe karakter', column: 'next', agent: 'codex', by: null, note: '', images: 0, state: null },
    { id: 'k4', title: 'Rol izinleri tablosu', column: 'work', agent: 'codex', by: null, note: '', images: 0, state: null },
    { id: 'k5', title: 'Müşteri listesinde sayfalama', column: 'review', agent: 'claude', by: null, note: "Liste 50'şer kayıtla gelsin, altta sayfa düğmeleri olsun.", images: 0, state: null },
  ];
  const jobs = [
    { id: 'j1', name: 'Gece bağımlılık taraması', project: 'pazarlama-sitesi', kind: 'agent', agent: 'claude', when: { kind: 'daily', at: '02:00', days: [] }, projectName: 'pazarlama-sitesi', paused: false, held: false, off: false, running: true, last: null, next: null },
    { id: 'j2', name: 'PR özetini çıkar', project: 'fatura-servis', kind: 'agent', agent: 'codex', when: { kind: 'every', minutes: 30, from: null, to: null, days: [] }, projectName: 'fatura-servis', paused: false, held: false, off: false, running: false, last: { at: min(30), result: 'ok', unread: true }, next: NOW + 30 * 60000 },
    { id: 'j3', name: 'Yedek kontrolü', project: null, kind: 'scriptAgent', agent: 'claude', when: { kind: 'every', minutes: 60, from: '09:00', to: '18:00', days: [1, 2, 3, 4, 5] }, projectName: null, paused: false, held: false, off: false, running: false, last: { at: min(50), result: 'failed', unread: false }, next: NOW + 10 * 60000 },
    { id: 'j4', name: 'Sabah özeti', project: 'kuzey-api', kind: 'agent', agent: 'claude', when: { kind: 'daily', at: '08:30', days: [1, 2, 3, 4, 5] }, projectName: 'kuzey-api', paused: false, held: false, off: false, running: false, last: { at: min(600), result: 'silent', unread: false }, next: null },
    { id: 'j5', name: 'Haftalık rapor', project: 'kuzey-api', kind: 'agent', agent: 'claude', when: { kind: 'cron', expr: '0 17 * * 5' }, projectName: 'kuzey-api', paused: true, held: false, off: false, running: false, last: null, next: null },
  ];
  const H = {};
  const log = [];
  window.__LOG__ = log;
  // `viewLate`: the first view takes that many ms, as over a slow line.
  const seen = JSON.parse(JSON.stringify(view));
  H['view.sub'] = async () => { if (!scn.viewLate) return view; await new Promise((r) => setTimeout(r, scn.viewLate)); return seen; };
  H['project.get'] = ({ project }) => ({ project: view.projects.find((p) => p.key === project), cards });
  H['output.tail'] = () => ({ lines: ['09:38:02', '  INFO  Server running on [http://127.0.0.1:8000].', '  GET /api/faturalar ......... 38ms', '  422 Unprocessable: tutar alanı zorunludur.', '  ErrorException: Undefined array key "kdv_orani"', '    at app/Services/FaturaKdv.php:58', '  GET /up ..................... 2ms'] });
  H['output.sub'] = () => ({}); H['output.unsub'] = () => ({});
  H['wait.get'] = ({ handle }) => {
    const w = view.waits.find((x) => x.handle === handle) || view.waits[0];
    // A chat's card waiting (Pitwall 1.43 on): the chat's own request, never a screen.
    const chat = scn.chatwait && w.handle === 'h2' ? { tab: 14, pending: [{ requestId: 'r2', request: { subtype: 'can_use_tool', tool_name: 'AskUserQuestion', input: { questions: [
      { question: 'KDV oranı boş olan faturalarda ne gösterilsin?', header: 'Boş oran', multiSelect: false, options: [{ label: 'Varsayılan %20', description: '' }, { label: 'Uyarı rozeti', description: '' }] },
      { question: 'Hangi listelerde sütun görünsün?', header: 'Listeler', multiSelect: true, options: [{ label: 'Fatura listesi', description: '' }, { label: 'Taslaklar', description: '' }] },
    ] } } }] } : null;
    return { handle: w.handle, kind: w.kind, agent: w.agent, project: w.project, projectName: w.projectName, tool: w.tool, tab: w.tab, chat, dialog: !chat && w.kind === 'permission' ? { tab: w.tab, rows: dialogRows, print: 'ab12', barred: [2] } : null, last: w.kind === 'finished' ? 'Giriş ekranındaki kayma düzeltildi. Klavye açılınca form artık yerinde kalıyor.\n\nÇıkış düğmesi için iki yol var:\n- Üst çubukta simge olarak dursun.\n- Profil menüsünün en altına taşınsın.\n\nHangisini istersin?' : null };
  };
  H['session.last'] = () => ({ text: 'Giriş ekranındaki kayma düzeltildi.' });
  H['board.list'] = () => ({ cards });
  H['card.get'] = ({ id }) => cards.find((c) => c.id === id);
  H['laps.list'] = () => ({ jobs });
  H['lap.result'] = () => ({ at: min(30), result: 'ok', text: '3 açık PR var, ikisi incelemeni bekliyor.\n\n- #58 Fatura numarası biçimi: testler geçti.\n- #57 PDF dökümü: CI kırmızı.' });
  H['fuel.get'] = () => view.fuel;
  H['day.get'] = () => ({ rows: [{ project: 'kuzey-api', agent: 'claude', work: 130, wait: 20, turns: 40, tokens: 640000, cost: 18 }, { project: 'stok-takip', agent: 'claude', work: 95, wait: 15, turns: 22, tokens: 510000, cost: 12 }, { project: 'fatura-servis', agent: 'codex', work: 58, wait: 10, turns: 14, tokens: 380000, cost: 11 }] });
  H['checkpoint.get'] = () => view.runs;
  H['delta.get'] = () => ({ messages: [{ role: 'user', text: 'Bugün neler bitti, ne bekliyor?', at: min(5) }, { role: 'delta', text: 'Bugün 4 kart bitti. Şu an seni üç şey bekliyor.', at: min(4) }], cards: [{ id: 'dc1', title: 'Öneri', acts: [{ n: 0, text: "Kırmızı CI'ı Claude'a ver", tool: 'checkpoint_give', project: 'odeme-gecidi', detail: 'checkpoint_give project=odeme-gecidi' }, { n: 1, text: "Giriş ekranı kartını Bitti'ye al", tool: 'board_move', project: 'mobil-panel', detail: 'board_move card=k5 column=done' }] }] });
  for (const v of ['wait.answer', 'question.answer', 'session.reply', 'session.seen', 'card.done', 'server.start', 'server.stop', 'server.restart', 'command.run', 'command.stop', 'card.give', 'run.give', 'lap.pause', 'lap.run', 'quiet.set', 'delta.send', 'delta.answer', 'push.set', 'unpair', 'tab.write', 'tab.input', 'tab.paste', 'tab.image', 'tab.fit', 'chat.send', 'chat.stop', 'chat.answer', 'tab.close', 'tab.rename', 'tab.pin', 'tab.unwatch', 'chat.unwatch']) H[v] = () => ({});
  H['card.add'] = ({ title, note }) => ({ id: 'kn' + Math.random(), title, column: 'next', agent: 'claude', by: null, note, images: 0, state: null });
  H['tab.new'] = () => ({ tab: 99 });
  // Voice typing: the Mac writes a take down as one made-up sentence (a dropped one as nothing).
  H['voice.begin'] = () => ({ take: 't1', rate: 16000, max: 120, piece: 65536 });
  H['voice.chunk'] = () => ({ full: false });
  H['voice.end'] = ({ drop }) => ({ text: drop ? null : 'sesle yazılan metin' });
  H['tabs.list'] = () => view.tabs;
  H['tab.write'] = ({ on }) => (on ? { idle: 5, max: 30 } : {});
  H['tab.watch'] = ({ tab }) => ({ data: 'kuzey-api main ↑2 $ git status\r\n M app/Services/FaturaKdv.php\r\n', seq: 1, cols: 120, rows: 36, kind: 'shell', answers: false });
  // The phone's notices (Ayarlar › Bildirimler): the native side's state, and what the Mac keeps of it.
  view.notices = scn.notices || { wake: false, events: [], news: false, names: false };
  const push = Object.assign({ available: true, distributors: [{ id: 'io.heckel.ntfy', name: 'ntfy' }], picked: null, registered: false, unsent: false, failed: null, permission: 'granted', names: false }, scn.pushState || {});
  H['news.set'] = () => ({});
  window.__MOCK__ = { H, view, cards, jobs, hello, scn, push };
  Object.assign(window.__MOCK__, { NOW });
  const cbs = {}; let cbn = 1; const subs = {};
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
  window.__MOCK__.emit = (event, payload) => (subs[event] || []).forEach((id) => cbs[id] && cbs[id]({ event, id, payload }));
  window.__MOCK__.emitMac = (ev, data) => window.__MOCK__.emit('link://ev', { ev, data });
  window.__TAURI_INTERNALS__ = {
    transformCallback(cb) { const id = cbn++; cbs[id] = cb; return id; },
    unregisterCallback(id) { delete cbs[id]; },
    convertFileSrc: (p) => p,
    invoke: async (cmd, args = {}) => {
      if (cmd === 'plugin:event|listen') { (subs[args.event] = subs[args.event] || []).push(args.handler); return args.handler; }
      if (cmd === 'plugin:event|unlisten') return;
      if (cmd.startsWith('plugin:app|')) { (window.__BACK__ = window.__BACK__ || []).push(cmd); return; }
      if (cmd === 'link_state') return linkState();
      if (cmd === 'bars') { window.__BARS__ = args.light; return; }
      if (cmd === 'link_connect') {
        // A locked app: the system's sheet (`unlockErr` its refusal), then the connection.
        if (scn.status === 'locked') {
          log.push({ verb: 'unlock', args: {} });
          if (scn.unlockErr) throw { err: scn.unlockErr, msg: '' };
          scn.status = 'up';
        }
        return linkState();
      }
      if (cmd === 'link_lock_after') { (window.__LOCK__ = window.__LOCK__ || []).push(args.seconds); return; }
      if (cmd === 'device_secure') return scn.secure !== false;
      if (cmd === 'link_pair') return { sas: '482913', mac: 'MacBook Pro' };
      if (cmd === 'link_forget') { log.push({ verb: 'unpair', args: {}, signed: true }); if (window.__FAIL__ && window.__FAIL__.unpair) throw { err: window.__FAIL__.unpair, msg: '' }; return; }
      if (cmd === 'link_pair_cancel' || cmd === 'link_disconnect') return;
      // The native microphone (`pitvoice`): a frame of 96 ms at a speaking level until stopped.
      if (cmd === 'plugin:pitvoice|check_permissions') return { microphone: scn.mic || 'granted' };
      if (cmd === 'plugin:pitvoice|request_permissions') {
        // Android's sheet hides the page while it is up (`micSheet`), then grants.
        if (scn.micSheet) {
          const was = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden');
          Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
          document.dispatchEvent(new Event('visibilitychange'));
          await new Promise((r) => setTimeout(r, 300));
          delete document.hidden;
          if (was) document.dispatchEvent(new Event('visibilitychange'));
          return { microphone: 'granted' };
        }
        return { microphone: scn.mic || 'granted' };
      }
      if (cmd === 'plugin:pitvoice|start') {
        log.push({ verb: 'mic.start', args: {} });
        const id = args.onFrame.id; let index = 0;
        const pcm = btoa(String.fromCharCode(...new Uint8Array(3072)));
        window.__MIC__ = { id, next: () => index++, timer: setInterval(() => cbs[id] && cbs[id]({ index: index++, message: { pcm, level: 0.2 } }), 96) };
        return;
      }
      if (cmd === 'plugin:pitvoice|stop') {
        log.push({ verb: 'mic.stop', args: {} });
        const mic = window.__MIC__; window.__MIC__ = null;
        if (mic) { clearInterval(mic.timer); setTimeout(() => cbs[mic.id] && cbs[mic.id]({ index: mic.next(), message: { end: 'stopped' } }), 20); }
        return;
      }
      if (cmd === 'plugin:barcode-scanner|scan') return { content: 'pitwall:xx', format: 'QR_CODE' };
      if (cmd === 'plugin:barcode-scanner|check_permissions' || cmd === 'plugin:barcode-scanner|request_permissions') return { camera: (window.__SCN__ || {}).camera || 'granted' };
      if (cmd.startsWith('plugin:barcode-scanner|')) return { granted: true };
      // The app's own updater (`pitupdate`): 1.0.0 installed; `upd` makes GitHub's newest 1.1.0
      // (`updManifest`: 'none' a release without one, 'net' out of reach), `updPerm: false` Android's
      // permission not given yet (`updPermDelay` ms before it answers), `updErr` the download's
      // refusal, `updAuto: false` the switch off. `__MOCK__.updEvent(status)` is Android's word on the
      // install (`waiting`, `cancelled`, `failed`).
      if (cmd.startsWith('plugin:pitupdate|')) {
        const name = cmd.slice('plugin:pitupdate|'.length);
        const fail = (code) => { throw { code, message: code }; };
        const latest = { version: scn.upd ? '1.1.0' : '1.0.0', code: scn.upd ? 1001000 : 1000000, apk: scn.upd ? 'Pitwall-1.1.0-arm64.apk' : 'Pitwall-1.0.0-arm64.apk', size: 16777216, sha256: 'ab'.repeat(32) };
        log.push({ verb: 'upd.' + name, args: Object.fromEntries(Object.entries(args).filter(([k]) => k !== 'channel' || name === 'install')) });
        if (name === 'installed') return { name: '1.0.0', code: 1000000 };
        if (name === 'manifest') {
          if (scn.updLate) await new Promise((r) => setTimeout(r, scn.updLate));
          if (scn.updManifest === 'none') fail('notFound');
          if (scn.updManifest === 'net') fail('network');
          return { text: JSON.stringify(latest) };
        }
        if (name === 'download') {
          const id = args.channel.id;
          for (const [i, got] of [0, 6e6, 12e6].entries()) cbs[id] && cbs[id]({ index: i, message: { got, size: latest.size } });
          await new Promise((r) => setTimeout(r, 150));
          if (scn.updErr) fail(scn.updErr);
          cbs[id] && cbs[id]({ index: 3, message: { got: latest.size, size: latest.size } });
          return { ok: true };
        }
        if (name === 'can_install') {
          if (scn.updPermDelay) await new Promise((r) => setTimeout(r, scn.updPermDelay));
          return { ok: scn.updPerm !== false };
        }
        if (name === 'open_install_settings') { scn.updPerm = true; return; }
        if (name === 'install') return { ok: true };
        if (name === 'register_listener') {
          window.__UPDL__ = args.handler.id;
          let n = 0;
          window.__MOCK__.updEvent = (status) => cbs[window.__UPDL__] && cbs[window.__UPDL__]({ index: n++, message: { status, code: 0 } });
          return;
        }
        return;
      }
      if (cmd === 'link_call' || cmd === 'link_act') {
        log.push({ verb: args.verb, args: args.args, signed: cmd === 'link_act', title: args.title, subtitle: args.subtitle });
        const f = H[args.verb];
        if (!f) throw { err: 'bad', msg: 'no mock for ' + args.verb };
        if (window.__FAIL__ && window.__FAIL__[args.verb]) throw { err: window.__FAIL__[args.verb], msg: '' };
        return f(args.args || {});
      }
      if (cmd.startsWith('push_')) {
        const told = (verb, a) => {
          log.push({ verb, args: a, signed: true, subtitle: args.subtitle });
          if (window.__FAIL__ && window.__FAIL__[verb]) throw { err: window.__FAIL__[verb], msg: '' };
        };
        const notices = (change) => { view.notices = { ...view.notices, ...change }; window.__MOCK__.emitMac('view', { ...view }); };
        if (cmd === 'push_state') return { ...push, distributors: push.distributors.slice() };
        if (cmd === 'push_strings') { window.__PUSHWORDS__ = args.strings; return; }
        if (cmd === 'push_on') { if (push.permission !== 'granted') throw { err: 'denied', msg: '' }; told('push.set', { endpoint: 'https://ntfy.example/upAbc', events: args.events }); Object.assign(push, { registered: true, picked: args.distributor, unsent: false }); notices({ wake: true, events: args.events }); return; }
        if (cmd === 'push_send') { told('push.set', { endpoint: 'https://ntfy.example/upAbc', events: args.events }); push.unsent = false; notices({ wake: true, events: args.events }); return; }
        if (cmd === 'push_off') { told('push.set', { events: [] }); push.registered = false; notices({ wake: false, events: [] }); return; }
        if (cmd === 'push_names') { if (!args.on) push.names = false; told('news.set', { key: args.on ? 'bmV3cyBrZXk=' : null }); push.names = args.on; notices({ news: args.on }); return; }
      }
      throw new Error('mock: unknown command ' + cmd);
    },
  };
})();
