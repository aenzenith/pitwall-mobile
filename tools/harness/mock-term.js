(() => {
  const M = window.__MOCK__; if (!M) return;
  const { H, view } = M;
  const scn = M.scn;
  // scrollback of a 120-wide agent tab, as the terminal would send it
  const R = '\x1b[0m', D = '\x1b[90m', G = '\x1b[32m', Rd = '\x1b[31m', W = '\x1b[1;97m', C = '\x1b[36m', Y = '\x1b[33m';
  const agent = [
    `${D}> ${R}Fatura PDF'inde KDV satırı iki kez yuvarlanıyor, tek yerde topla.`, '',
    `${W}● ${R}Yuvarlamayı FaturaKdv::tutar() içine taşıdım. PDF artık hazır`, `  tutarı basıyor, iki yerde ayrı hesap kalmadı.`, '',
    `${G}● ${W}Bash${R}(php artisan test --filter=FaturaKdvTest)`,
    `${D}  ⎿  ${R}\x1b[41;30m FAIL ${R} Tests\\Feature\\FaturaKdvTest`, `     ${Rd}✗${R} kdv oranı boş gelince varsayılan oran kullanılır`, `     ${G}✓${R} kdv tutarı iki basamağa yuvarlanır`,
    `     Tests:  ${Rd}1 failed${R}, 11 passed (0.84s)`, '',
    `${W}● ${R}Hata FaturaKdv.php'nin 58. satırında: kdv_orani alanı boş gelince dizide o anahtar yok. Varsayılan oranı config/fatura.php'den okuyacağım.`, '',
    `${G}● ${W}Update${R}(app/Services/FaturaKdv.php)`, `${D}  ⎿  ${R}Updated app/Services/FaturaKdv.php with ${G}3 additions${R} and ${Rd}1 removal${R}`, '',
    `${W}● ${R}Testlerin hepsi geçti. Değişiklik tek dosyada; config'te oran yoksa %20 kullanılıyor.`, '',
    `${D}╭${'─'.repeat(116)}╮${R}`, `${D}│ ${R}> ${' '.repeat(113)}${D}│${R}`, `${D}╰${'─'.repeat(116)}╯${R}`, `${D}  ? for shortcuts${R}`,
  ].join('\r\n');
  const shell = [`${C}kuzey-api${R} \x1b[35mmain ↑2${R} ${G}$${R} git status --short`, ` ${Y}M${R} app/Services/FaturaKdv.php`, ` ${Y}M${R} tests/Feature/FaturaKdvTest.php`, `${Rd}??${R} config/fatura.php`, `${C}kuzey-api${R} \x1b[35mmain ↑2${R} ${G}$${R} php artisan test --filter=Kdv`, '', `   \x1b[42;30m PASS ${R} Tests\\Feature\\FaturaKdvTest`, `${G}  ✓${R} kdv oranı boş gelince varsayılan   ${D}0.21s${R}`, `${G}  ✓${R} kdv tutarı iki basamağa yuvarlanır ${D}0.04s${R}`, '', `${D}  Tests:    ${R}${G}12 passed${R} (31 assertions)`, `${C}kuzey-api${R} \x1b[35mmain ↑2${R} ${G}$${R} `].join('\r\n');
  const dialog = [`${D}> ${R}Tutar hesaplarını brick/money ile yap.`, '', `${W}● ${R}Önce paketi kuracağım.`, '', `\x1b[38;5;208m● ${W}Bash${R}(composer require brick/money)`, '', `${D}╭${'─'.repeat(116)}╮${R}`, `${D}│ ${W}Bash command${R}`, `${D}│ ${R}  composer require brick/money`, `${D}│ ${R}Do you want to proceed?`, `${D}│ ${C}❯ 1. Yes${R}`, `${D}│ ${R}  2. Yes, and don't ask again for composer require commands`, `${D}│ ${R}  3. No, and tell Claude what to do differently (esc)`, `${D}╰${'─'.repeat(116)}╯${R}`].join('\r\n');
  M.size = { 11: [120, 36], 12: [120, 36], 15: [53, 20], 16: [120, 36] };
  H['tab.watch'] = ({ tab }) => {
    const [cols, rows] = M.size[tab] || [120, 36];
    return { data: tab === 15 ? shell : tab === 12 ? dialog : agent, seq: 1, cols, rows, kind: 'claude', answers: false };
  };
  H['session.last'] = () => ({ text: 'Yuvarlama tek yere toplandı.\n\nDeğişiklik FaturaKdv.php içinde; config\'te oran yoksa %20 kullanılıyor.' });
  // chat frames
  const chatFrames = [
    { type: 'user', uuid: 'u1', message: { role: 'user', content: 'Fatura listesine KDV oranı sütunu ekle, testlerini de yaz.' } },
    { type: 'assistant', uuid: 'a1', message: { id: 'm1', content: [{ type: 'tool_use', id: 't1', name: 'Read', input: { file_path: 'resources/js/FaturaListesi.vue' } }] } },
    { type: 'assistant', uuid: 'a2', message: { id: 'm1', content: [{ type: 'tool_use', id: 't2', name: 'Edit', input: { file_path: 'FaturaListesi.vue' } }] } },
    { type: 'assistant', uuid: 'a3', message: { id: 'm1', content: [{ type: 'tool_use', id: 't3', name: 'Write', input: { file_path: 'tests/Feature/FaturaListesiTest.php' } }] } },
    { type: 'assistant', uuid: 'a4', message: { id: 'm1', content: [{ type: 'tool_use', id: 't4', name: 'Bash', input: { command: 'php artisan test --filter=FaturaListesi' } }] } },
    { type: 'user', uuid: 'u2', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't4', content: 'ok' }] } },
    { type: 'assistant', uuid: 'a5', message: { id: 'm2', content: [{ type: 'text', text: 'KDV oranı sütunu eklendi. Oran boşsa varsayılan **%20** gösteriliyor ve sütun sıralanabiliyor.\n\nYeni testte üç durum var; `FaturaListesiTest` hepsi geçti.' }] } },
  ];
  const PERMS = {
    long: { tool_name: 'Bash', input: { command: Array.from({ length: 14 }, (_, i) => `echo satir ${i + 1} ` + 'x'.repeat(80)).join('\n') + '\necho SONSATIR' } },
    edit: { tool_name: 'Edit', input: { file_path: 'app/Fatura.php', old_string: 'ESKIMETIN', new_string: 'YENIMETIN' } },
    multi: { tool_name: 'MultiEdit', input: { file_path: 'app/Fatura.php', edits: [{ old_string: 'BIRINCIESKI', new_string: 'BIRINCIYENI' }, { old_string: 'IKINCIESKI', new_string: 'IKINCIYENI' }] } },
    write: { tool_name: 'Write', input: { file_path: 'app/Yeni.php', content: 'TUMICERIK' } },
    unknown: { tool_name: 'Task', input: { prompt: 'baska is' } },
    extra: { tool_name: 'Bash', input: { command: 'ls', env: { A: 'b' } } },
    emptybash: { tool_name: 'Bash', input: { command: '   ' } },
    huge: { tool_name: 'mcp__depo__toplu_yaz', input: { satirlar: Array.from({ length: 250 }, (_, i) => 'satir ' + i) } },
    question: { tool_name: 'AskUserQuestion', input: { questions: [
      { question: 'KDV oranı boş olan faturalarda ne gösterilsin?', header: 'Boş oran', multiSelect: false, options: [{ label: 'Varsayılan %20', description: 'Config\'teki oranı kullanır, satırda işaret yoktur.' }, { label: 'Boş bırak', description: 'Hücre boş kalır, toplam da hesaplanmaz.' }, { label: 'Uyarı rozeti', description: 'Varsayılanı gösterir, yanına sarı rozet koyar.' }] },
      { question: 'Hangi listelerde sütun görünsün?', header: 'Listeler', multiSelect: true, options: [{ label: 'Fatura listesi', description: '' }, { label: 'Taslaklar', description: '' }, { label: 'İade faturaları', description: '' }] },
    ] } },
    plan: { tool_name: 'ExitPlanMode', input: { plan: '# KDV oranı sütunu\n\n1. `FaturaKdv` sınıfı yuvarlamayı tek yerde toplar.\n2. Liste bileşenine sıralanabilir **KDV** sütunu eklenir.\n3. `FaturaListesiTest` üç durumu sınar: boş oran, %10, %20.\n\nVeritabanına dokunulmaz.' } },
    mcp: { tool_name: 'mcp__clickup__create_task', input: { list_id: '901204', name: 'KDV sütunu testleri', assignees: [8412], tags: ['fatura', 'test'] } },
    patch: { tool_name: 'ApplyPatch', agent: 'codex', input: { changes: [{ path: 'app/Fatura/FaturaKdv.php', kind: 'update', diff: '@@ -12,3 +12,4 @@\n-        return round($tutar * $oran, 2);\n+        $oran ??= config(\'fatura.kdv\', 0.20);\n+        return round($tutar * $oran, 2);' }] } },
    always: { tool_name: 'Bash', input: { command: 'npm run test -- --filter fatura' }, permission_suggestions: [{ type: 'addRules', behavior: 'allow', rules: [{ toolName: 'Bash', ruleContent: 'npm run test:*' }], destination: 'localSettings' }] },
    form: { subtype: 'elicitation', mcp_server_name: 'clickup', message: 'Görev hangi listeye açılsın?', mode: 'form', requested_schema: { type: 'object', properties: { liste: { type: 'string', title: 'Liste', enum: ['Sprint 42', 'Bekleyenler'] }, oncelik: { type: 'integer', title: 'Öncelik', description: '1 en acil, 4 en düşük önceliktir.' }, bana: { type: 'boolean', title: 'Bana ata' } }, required: ['liste'] } },
    titled: { subtype: 'elicitation', mcp_server_name: 'clickup', message: 'Hangi etiketler?', mode: 'form', requested_schema: { type: 'object', properties: { liste: { type: 'string', title: 'Liste', oneOf: [{ const: 'l1', title: 'Sprint 42' }, { const: 'l2', title: 'Bekleyenler' }] }, etiket: { type: 'array', title: 'Etiketler', items: { anyOf: [{ const: 'a', title: 'Acil' }, { const: 'b', title: 'Hata' }] } } }, required: ['liste', 'etiket'] } },
  };
  if (scn.perm) chatFrames.push({ type: 'control_request', request_id: 'r1', request: Object.assign({ subtype: 'can_use_tool' }, ['question', 'plan', 'form', 'titled'].includes(scn.perm) ? {} : { decision_reason: 'Para hesapları için brick/money paketini kurar.' }, scn.permAgent ? { agent: scn.permAgent } : {}, PERMS[scn.perm] || { tool_name: 'Bash', input: { command: 'composer require brick/money' } }) });
  if (scn.frames) chatFrames.push(...scn.frames);
  if (scn.phase) chatFrames.push({ type: 'assistant', uuid: 'a9', message: { id: 'm9', content: [{ type: 'tool_use', id: 't9', name: 'Task', input: { description: 'Testleri gözden geçir' } }] } }, { type: 'stream_event', event: { type: 'content_block_start', content_block: { type: scn.phase === 'writing' ? 'text' : scn.phase } } });
  // The cards still open, named as the Mac names them (`ChatPending`): `requestId`, not the frame's `request_id`.
  const open = chatFrames.filter((f) => f.type === 'control_request').map((f) => ({ requestId: f.request_id, request: f.request }));
  H['chat.open'] = () => ({ frames: chatFrames, pending: open, seq: 5, title: 'Fatura listesi', agent: 'claude', cursor: scn.older ? 'c1' : null, state: scn.state, turnBegan: scn.asks ? Date.now() - 707000 : undefined });
  H['chat.older'] = () => ({ frames: [{ type: 'user', uuid: 'o1', message: { role: 'user', content: 'Önce listeyi oku.' } }], cursor: null });
})();
