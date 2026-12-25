(() => {
  const M = window.__MOCK__; if (!M) return;
  const { H, view } = M; const NOW = M.NOW; const min = (n) => NOW - n * 60000;
  const rule = ' ────────────────────────────────────────────────';
  const dash = ' ╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌';
  const D = {
    single: { rows: [rule, ' ☐ Renk', ' Hangi rengi seversin?', ' ❯ 1. Kırmızı', '      Sıcak ve canlı.', '   2. Mavi', '      Sakin ve serin.', '   3. Type something.', rule, '   4. Chat about this', ' Enter to select · ↑/↓ to navigate · Esc to cancel'], barred: [4], free: 3, choices: 3, multi: false },
    multi: { rows: [rule, ' ☐ Renkler', ' Hangi renkleri seversin?', ' ❯ 1. [ ] Kırmızı', '      Sıcak ve canlı.', '   2. [✔] Mavi', '      Sakin ve serin.', '   3. [ ] Yeşil', '   4. [ ] Type something.', '      Submit', rule, '   5. Chat about this', ' Enter to select · ↑/↓ to navigate · Esc to cancel'], barred: [5], free: 4, choices: 4, multi: true },
  };
  const old = H['wait.get'];
  H['wait.get'] = (a) => {
    const r = old(a);
    const mode = window.__DLG__;
    if (mode && r.kind === 'question') r.dialog = { tab: r.tab, print: 'q1', ...D[mode] };
    if (mode === 'form' && r.kind === 'question') r.dialog = { tab: r.tab, print: 'q1', rows: [rule, ' ← ☐ Renk  ☐ Şekil  ✔ Submit →', ' Hangi rengi?', ' ❯ 1. Kırmızı', '   2. Mavi', rule, ' Enter to select'], barred: [], free: null, choices: 2, multi: false };
    if (r.kind === 'permission') r.dialog = { ...r.dialog, free: null, choices: 3, multi: false };
    const pd = window.__PERMDLG__;
    if (pd && r.kind === 'permission') {
      const P = {
        blind: [rule, ' Tool use', '   github - create_issue(title: "KDVRAPORU") (MCP)', '', ' Do you want to proceed?', ' ❯ 1. Yes', '   2. No', '', ' Esc to cancel'],
        long: [rule, ' Bash command', dash, '   npm run gonder', ...Array.from({ length: 14 }, (_, i) => '   --satir-' + i), dash, ' Do you want to proceed?', ' ❯ 1. Yes', '   2. No', '', ' Esc to cancel'],
        bare: [rule, ' Bash command', ' Do you want to proceed?', ' ❯ 1. Yes', '   2. No', '', ' Esc to cancel'],
        numbered: [rule, ' Tool use', '   plan - submit(steps)', '   1. first step', '   2. second step', '   MARKERLINE', ' Do you want to proceed?', ' ❯ 1. Yes', '   2. No', '', ' Esc to cancel'],
        // A narrow tab: the question wrapped, no command at all (Codex's final review, C1).
        wrapped: [rule, ' Bash command', ' Would you like to run the', ' following command?', ' ❯ 1. Yes', '   2. No', '', ' Esc to cancel'],
        // The dialog's top went off the screen: only the end of its command is left.
        cut: ['   --prod --force CUTTAIL', dash, ' Do you want to proceed?', ' ❯ 1. Yes', '   2. No', '', ' Esc to cancel'],
        // The first choice that isn't a "no" is no plain yes.
        odd: [rule, ' Bash command', dash, '   touch /tmp/x', dash, ' Do you want to proceed?', ' ❯ 1. Run it in the background', '   2. No', '', ' Esc to cancel'],
        // The Mac read a command but says it didn't see the operation whole.
        macblind: [rule, ' Bash command', dash, '   touch /tmp/x', dash, ' Do you want to proceed?', ' ❯ 1. Yes', '   2. No', '', ' Esc to cancel'],
        // Codex's final review, round 4: a command whose second line is past a blank row, a
        // question that names a folder, and a first choice that keeps a rule.
        twoline: ['Would you like to run the following command?', '', '$ echo ready', '', '  npm publish SECONDLINE', '› 1. Yes, proceed (y)', '  2. No, and tell Codex what to do differently (esc)', 'Press enter to confirm or esc to cancel'],
        askdir: [rule, ' Bash command', ' Would you like to run the', ' following command in /tmp?', ' ❯ 1. Yes', '   2. No', '', ' Esc to cancel'],
        project: [rule, ' Bash command', dash, '   touch /tmp/x', dash, ' Do you want to proceed?', ' ❯ 1. Allow for this project', '   2. No', '', ' Esc to cancel'],
        // Round 5: a second command that the first one's words hold, a tip that wrapped, a rule in
        // brackets, and a box's bar inside a command.
        hidden: ['Would you like to run the following command?', '', '$ echo npm publish', '', '  npm publish', '› 1. Yes, proceed (y)', '  2. No, and tell Codex what to do differently (esc)', 'Press enter to confirm or esc to cancel'],
        tipwrap: [rule, ' Bash command', ' Tip: see the guide at', ' /tmp/help', ' Do you want to proceed?', ' ❯ 1. Yes', '   2. No', '', ' Esc to cancel'],
        parenrule: [rule, ' Bash command', dash, '   touch /tmp/x', dash, ' Do you want to proceed?', ' ❯ 1. Allow (for this project)', '   2. No', '', ' Esc to cancel'],
        boxchar: ['Would you like to run the following command?', '', '$ cat "a│b"', '› 1. Yes, proceed (y)', '  2. No, and tell Codex what to do differently (esc)', 'Press enter to confirm or esc to cancel'],
      };
      window.__PERMROWS__ = P[pd];
      r.dialog = { tab: r.tab, print: 'pb1', rows: P[pd], barred: pd === 'macblind' ? [1] : [], free: null, choices: 2, multi: false, ...(pd === 'macblind' ? { seen: false } : {}) };
    }
    // `cut`: a Mac up to 1.45.0, whose rows end at the dialog's last choice, its foot left out.
    if (M.scn.cut && r.dialog) {
      const rows = r.dialog.rows;
      let end = rows.length - 1;
      while (end >= 0 && !new RegExp('^\\s*([❯›>]\\s*)?' + r.dialog.choices + '\\.\\s').test(rows[end])) end--;
      while (end + 1 < rows.length && rows[end + 1].trim() && !/^\s*[─━═]{8,}/.test(rows[end + 1]) && !/^\s*Press enter|Esc to cancel/i.test(rows[end + 1])) end++;
      r.dialog = { ...r.dialog, rows: rows.slice(0, end + 1) };
    }
    return r;
  };
  const hist = [
    { session: 's1', agent: 'claude', title: 'KDV oranı boş gelince varsayılan oran', at: min(25) },
    { session: 's2', agent: 'codex', title: 'Fatura numaralandırma', at: min(190) },
    { session: 's3', agent: 'claude', title: null, at: min(60 * 30) },
    { session: 's4', agent: 'claude', title: 'Müşteri aramasında Türkçe karakterlerin eşleşmesi için büyük küçük harf duyarsız arama', at: min(60 * 24 * 4) },
    { session: 's5', agent: 'codex', title: 'Rol izinleri tablosu', at: null },
  ];
  H['tab.history'] = ({ project }) => ({ sessions: project === 'p6' ? [] : hist });
  H['tab.resume'] = () => ({ tab: 11 });
})();
