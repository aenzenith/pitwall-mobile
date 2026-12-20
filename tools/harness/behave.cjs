const fs = require('fs');
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const T = [
  { n: 'permission allow', a: [['click', 'text="İzin istiyor · Bash"'], ['click', 'text="Bir kez izin ver"']], want: (l) => l.find((x) => x.verb === 'wait.answer' && JSON.stringify(x.args.keys) === '["1"]' && x.args.print === 'ab12' && x.args.tab === 11 && x.args.handle === 'h1' && x.signed), text: 'cevap gönderildi' },
  { n: 'permission deny', a: [['click', 'text="İzin istiyor · Bash"'], ['click', 'text="Reddet"']], want: (l) => l.find((x) => x.verb === 'wait.answer' && JSON.stringify(x.args.keys) === '["3"]') },
  { n: 'permission stale', a: [['eval', '__FAIL__={"wait.answer":"stale"}'], ['click', 'text="İzin istiyor · Bash"'], ['click', 'text="Bir kez izin ver"']], want: (l) => l.find((x) => x.verb === 'wait.answer'), text: 'Diyalog değişti' },
  { n: 'finished reply', a: [['click', 'text="Bitti · son sözünü oku"'], ['fill', 'textarea', 'devam et'], ['click', 'text="Yanıtla"']], want: (l) => l.find((x) => x.verb === 'session.reply' && x.args.text === 'devam et' && x.args.handle === 'h3') },
  { n: 'server stop', a: [['click', 'text="Projeler"'], ['click', 'text="kuzey-api"'], ['click', 'text="Durdur"'], ['click', '.bsheet >> text="Durdur"']], want: (l) => l.find((x) => x.verb === 'server.stop' && x.args.project === 'p1' && x.title === undefined && /kuzey-api/.test(x.subtitle)) },
  { n: 'command run', a: [['click', 'text="Projeler"'], ['click', 'text="kuzey-api"'], ['click', '[aria-label="Çalıştır"]']], want: (l) => l.find((x) => x.verb === 'command.run' && x.args.id === 'c2') },
  { n: 'card add', a: [['click', 'text="Pano"'], ['click', 'text="Kart ekle"'], ['fill', 'input[placeholder="Kart başlığı"]', 'Yeni iş'], ['click', 'text="Sıraya ekle"']], want: (l) => l.find((x) => x.verb === 'card.add' && x.args.title === 'Yeni iş' && x.args.project === 'p1') },
  { n: 'card give', a: [['click', 'text="Pano"'], ['click', 'text="Claude\'a ver"'], ['click', '.bsheet >> text="Claude\'a ver"']], want: (l) => l.find((x) => x.verb === 'card.give' && x.args.id === 'k1') },
  { n: 'lap run', a: [['click', 'text="Turlar"'], ['click', 'text="PR özetini çıkar"'], ['click', 'text="Şimdi çalıştır"']], want: (l) => l.find((x) => x.verb === 'lap.run' && x.args.id === 'j2') },
  { n: 'lap resume', a: [['click', 'text="Turlar"'], ['click', 'text="Sürdür"']], want: (l) => l.find((x) => x.verb === 'lap.pause' && x.args.id === 'j5' && x.args.paused === false) },
  { n: 'delta send', a: [['click', 'text="Delta"'], ['fill', 'input[placeholder="Delta\'ya yaz…"]', 'merhaba'], ['press', 'Enter']], want: (l) => l.find((x) => x.verb === 'delta.send' && x.args.text === 'merhaba') },
  { n: 'delta answer', a: [['click', 'text="Delta"'], ['click', 'text="Kırmızı CI\'ı Claude\'a ver"'], ['click', 'text="Giriş ekranı kartını Bitti\'ye al"'], ['click', 'text="Seçilenleri yap"']], want: (l) => l.find((x) => x.verb === 'delta.answer' && x.args.card === 'dc1' && JSON.stringify(x.args.picked) === '[0,1]') },
  { n: 'unpair', a: [['click', '[aria-label="Ayarlar"]'], ['click', 'text="Eşleşmeyi kaldır"'], ['click', '.bsheet >> text="Kaldır"']], want: (l) => l.find((x) => x.verb === 'unpair') },
  { n: 'output toCard', a: [['click', 'text="Projeler"'], ['click', 'text="kuzey-api"'], ['click', 'text="Çıktı"'], ['click', 'text="Hatayı karta yaz"']], want: (l) => l.find((x) => x.verb === 'card.add' && /kdv_orani/.test(x.args.title)) },
  { n: 'output live', a: [['click', 'text="Projeler"'], ['click', 'text="kuzey-api"'], ['click', 'text="Çıktı"'], ['eval', '__MOCK__.emitMac("output",{project:"p1",job:null,lines:["YENISATIR"]})']], want: (l) => l.find((x) => x.verb === 'output.sub'), body: 'YENISATIR' },
  { n: 'level watch disables', scn: { level: 'watch', terminal: 'watch' }, a: [['click', 'text="Projeler"'], ['click', 'text="kuzey-api"']], want: () => true, disabled: 'text="Durdur"' },

  { n: 'blind permission shows its lines and allows', pdlg: 'blind', a: [['click', 'text="İzin istiyor · Bash"'], ['click', 'text="Bir kez izin ver"']], want: (l) => l.find((x) => x.verb === 'wait.answer' && JSON.stringify(x.args.keys) === '["1"]' && x.args.print === 'pb1' && x.signed), text: 'cevap gönderildi' },
  { n: 'blind permission lines shown', pdlg: 'blind', a: [['click', 'text="İzin istiyor · Bash"']], want: () => true, body: 'KDVRAPORU', notbody: 'okuyamadı' },
  { n: 'bare permission offers no allow', pdlg: 'bare', a: [['click', 'text="İzin istiyor · Bash"']], want: () => true, body: 'okuyamadı', notbody: 'Bir kez izin ver' },
  { n: 'bare permission deny still works', pdlg: 'bare', a: [['click', 'text="İzin istiyor · Bash"'], ['click', 'text="Reddet"']], want: (l) => l.find((x) => x.verb === 'wait.answer' && JSON.stringify(x.args.keys) === '["2"]' && x.signed) },
  { n: 'wrapped question offers no allow', pdlg: 'wrapped', a: [['click', 'text="İzin istiyor · Bash"']], want: () => true, body: 'okuyamadı', notbody: 'Bir kez izin ver' },
  { n: 'cut command offers no allow', pdlg: 'cut', a: [['click', 'text="İzin istiyor · Bash"']], want: () => true, body: 'CUTTAIL', notbody: 'Bir kez izin ver' },
  { n: 'a first choice that is no plain yes is no allow', pdlg: 'odd', a: [['click', 'text="İzin istiyor · Bash"']], want: () => true, notbody: 'Bir kez izin ver' },
  { n: 'a command past a blank row is shown whole', pdlg: 'twoline', a: [['click', 'text="İzin istiyor · Bash"']], want: () => true, body: 'SECONDLINE' },
  { n: 'a question naming a folder is no operation', pdlg: 'askdir', a: [['click', 'text="İzin istiyor · Bash"']], want: () => true, notbody: 'Bir kez izin ver' },
  { n: 'a yes that keeps a rule is no allow', pdlg: 'project', a: [['click', 'text="İzin istiyor · Bash"']], want: () => true, notbody: 'Bir kez izin ver' },
  { n: 'a second command its first one holds is shown', pdlg: 'hidden', a: [['click', 'text="İzin istiyor · Bash"']], want: () => true, body: '$ echo npm publish' },
  { n: 'a tip that wrapped is no operation', pdlg: 'tipwrap', a: [['click', 'text="İzin istiyor · Bash"']], want: () => true, notbody: 'Bir kez izin ver' },
  { n: 'a rule in brackets is no allow', pdlg: 'parenrule', a: [['click', 'text="İzin istiyor · Bash"']], want: () => true, notbody: 'Bir kez izin ver' },
  { n: 'a bar inside a command stays', pdlg: 'boxchar', a: [['click', 'text="İzin istiyor · Bash"']], want: () => true, body: 'cat "a│b"', text: 'Bir kez izin ver' },
  { n: 'the Mac saying it saw no operation takes allow away', pdlg: 'macblind', a: [['click', 'text="İzin istiyor · Bash"']], want: () => true, body: 'okuyamadı', notbody: 'Bir kez izin ver' },
  { n: 'numbered body shown whole with allow', pdlg: 'numbered', a: [['click', 'text="İzin istiyor · Bash"']], want: () => true, body: 'MARKERLINE', text: 'Bir kez izin ver' },
  { n: 'chat empty bash on mac', scn: { perm: 'emptybash' }, a: [['click', '.nav button:nth-child(3)'], ['click', 'text="Fatura listesi"']], want: () => true, body: "Mac'te cevaplarsın", notbody: 'İzin ver' },
  { n: 'camera refused says where', scn: { paired: false, status: 'down', camera: 'denied' }, a: [['click', 'text="QR kodunu okut"']], want: (l) => !l.find((x) => x.verb === 'pair'), body: 'kamera izni ver', text: 'Ayarları aç' },
  { n: 'back is taken only on a page', a: [['click', 'text="Projeler"'], ['click', 'text="kuzey-api"'], ['eval', 'if (String(window.__BACK__) !== "plugin:app|register_listener" || !history.state) throw 1'], ['eval', 'history.back()']], want: () => true, probe: 'history.state === null && String(window.__BACK__) === "plugin:app|register_listener,plugin:app|remove_listener"' },
  { n: 'back closes a sheet, not the app', a: [['click', '.nav button:nth-child(4)'], ['click', 'text="Kart ekle"'], ['eval', 'if (!document.querySelector(".bsheet") || !history.state || !String(window.__BACK__).includes("register_listener")) throw 1'], ['eval', 'history.back()']], want: () => true, text: 'Kart ekle', probe: '!document.querySelector(".bsheet") && history.state === null && String(window.__BACK__).endsWith("remove_listener")' },
  { n: 'a sheet closed by hand gives back its entry', a: [['click', '.nav button:nth-child(4)'], ['click', 'text="Kart ekle"'], ['eval', 'document.querySelector(".sheet-dim").click()']], want: () => true, probe: '!document.querySelector(".bsheet") && history.state === null && String(window.__BACK__).endsWith("remove_listener")' },
  { n: 'a sheet that opens another leaves one entry', a: [['click', '.nav button:nth-child(3)'], ['click', '[aria-label="Yeni sekme"]'], ['click', 'text="Bu projenin geçmiş oturumları"'], ['eval', 'if (!document.querySelector(".bsheet")) throw 1; history.back()']], want: () => true, probe: '!document.querySelector(".bsheet") && history.state === null && String(window.__BACK__).endsWith("remove_listener")' },
  { n: 'a page opened from a sheet is one back away', a: [['click', '.nav button:nth-child(3)'], ['click', '[aria-label="Geçmiş oturumlar"]'], ['click', 'text="Fatura numaralandırma"'], ['eval', 'if (!history.state || history.state.depth !== 1) throw 1; history.back()']], want: (l) => l.find((x) => x.verb === 'tab.resume'), probe: 'history.state === null && String(window.__BACK__).endsWith("remove_listener") && !document.querySelector(".bsheet")' },
  { n: 'root switch drops the pages', a: [['click', 'text="Projeler"'], ['click', 'text="kuzey-api"'], ['click', '.nav button:nth-child(4)']], want: () => true, text: 'Kart ekle', probe: 'history.state === null && String(window.__BACK__).endsWith("remove_listener")' },
  { n: 'unpair leaves no page behind', a: [['click', '[aria-label="Ayarlar"]'], ['click', 'text="Eşleşmeyi kaldır"'], ['click', '.bsheet >> text="Kaldır"']], want: (l) => l.find((x) => x.verb === 'unpair'), probe: 'history.state === null && String(window.__BACK__).endsWith("remove_listener")' },
  { n: 'starts locked and asks nothing of the Mac', scn: { status: 'locked', unlockErr: 'cancelled' }, a: [['click', 'text="Kilidi aç"']], want: (l) => l.filter((x) => x.verb === 'unlock').length === 2 && !l.find((x) => x.verb === 'view.sub'), text: 'Pitwall kilitli', notbody: 'Telefonun güvenli' },
  { n: 'unlock opens the app', scn: { status: 'locked', unlockErr: 'cancelled' }, a: [['eval', '__MOCK__.scn.unlockErr = null'], ['click', 'text="Kilidi aç"']], want: (l) => l.find((x) => x.verb === 'view.sub'), notbody: 'Pitwall kilitli' },
  { n: 'a key gone offers pairing again', scn: { status: 'locked', unlockErr: 'keystore' }, a: [['click', 'text="Kilidi aç"']], want: () => true, text: 'Yeniden eşleştir', body: 'artık bu telefonda çalışmıyor' },
  { n: 'lock time is kept and told', a: [['click', '[aria-label="Ayarlar"]'], ['click', 'button:has-text("5 dk")']], want: () => true, probe: 'String(window.__LOCK__) === "0,300" && localStorage.getItem("pitwall.lockAfter") === "300"' },
  { n: 'camera granted reaches scan', scn: { paired: false, status: 'down' }, a: [['click', 'text="QR kodunu okut"']], want: () => true, notbody: 'kamera izni ver' },
  { n: 'permission esc', a: [['click', 'text="İzin istiyor · Bash"'], ['click', 'text="Durdur (Esc)"']], want: (l) => l.find((x) => x.verb === 'wait.answer' && JSON.stringify(x.args.keys) === '["esc"]' && x.signed) },
  { n: 'permission barred shown disabled', a: [['click', 'text="İzin istiyor · Bash"']], want: () => true, disabled: 'button:has-text("always allow")' },
  { n: 'single choice', dlg: 'single', a: [['click', 'text="Soru soruyor"'], ['click', 'text="Mavi"'], ['click', 'text="Cevabı gönder"']], want: (l) => l.find((x) => x.verb === 'wait.answer' && JSON.stringify(x.args.keys) === '["2"]' && x.args.print === 'q1') },
  { n: 'free text answer', dlg: 'single', a: [['click', 'text="Soru soruyor"'], ['click', 'text="Başka bir cevap"'], ['fill', 'input[placeholder="Başka bir cevap yaz…"]', 'turuncu'], ['click', 'text="Cevabı gönder"']], want: (l) => l.find((x) => x.verb === 'wait.answer' && JSON.stringify(x.args.keys) === '["3","text:turuncu"]') },
  { n: 'free needs words', dlg: 'single', a: [['click', 'text="Soru soruyor"'], ['click', 'text="Başka bir cevap"']], want: () => true, disabled: 'button:has-text("Cevabı gönder")' },
  { n: 'multi choice', dlg: 'multi', a: [['click', 'text="Soru soruyor"'], ['click', 'text="Kırmızı"'], ['click', 'text="Mavi"'], ['click', 'text="Yeşil"'], ['click', 'text="Cevabı gönder"']], want: (l) => l.find((x) => x.verb === 'wait.answer' && JSON.stringify(x.args.keys) === '["1","2","3","submit"]') },
  { n: 'multi free row is the Mac only', dlg: 'multi', a: [['click', 'text="Soru soruyor"'], ['click', 'text="Kırmızı"'], ['click', 'text="Cevabı gönder"']], want: (l) => l.find((x) => x.verb === 'wait.answer' && JSON.stringify(x.args.keys) === '["1","submit"]') },
  { n: 'multi free row shown barred', dlg: 'multi', a: [['click', 'text="Soru soruyor"']], want: () => true, body: "Yalnız Mac'te", notbody: 'Başka bir cevap yaz' },
  { n: 'delta nothing preselected', a: [['click', 'text="Delta"']], want: () => true, disabled: 'button:has-text("Seçilenleri yap")', body: 'board_move card=k5 column=done' },
  { n: 'delta shows tool and project', a: [['click', 'text="Delta"']], want: () => true, body: 'checkpoint_give', text: 'odeme-gecidi' },
  { n: 'unpair cancelled is silent', fail: { unpair: 'cancelled' }, a: [['click', '[aria-label="Ayarlar"]'], ['click', 'text="Eşleşmeyi kaldır"'], ['click', '.bsheet >> text="Kaldır"']], want: (l) => l.filter((x) => x.verb === 'unpair').length === 1, notbody: 'Bu olmadı' },
  { n: 'one unpair only', a: [['click', '[aria-label="Ayarlar"]'], ['click', 'text="Eşleşmeyi kaldır"'], ['click', '.bsheet >> text="Kaldır"']], want: (l) => l.filter((x) => x.verb === 'unpair').length === 1 },
  { n: 'cancelled prompt is silent', fail: { 'wait.answer': 'cancelled' }, a: [['click', 'text="İzin istiyor · Bash"'], ['click', 'text="Bir kez izin ver"']], want: (l) => l.find((x) => x.verb === 'wait.answer'), notbody: 'Bu olmadı' },
  { n: 'keystore code is a sentence', fail: { 'wait.answer': 'keystore' }, a: [['click', 'text="İzin istiyor · Bash"'], ['click', 'text="Bir kez izin ver"']], want: (l) => l.find((x) => x.verb === 'wait.answer'), text: 'güvenli deposu' },
  { n: 'laps schedule sentence', a: [['click', 'text="Turlar"']], want: () => true, body: '30 dakikada bir', text: 'Hafta içi, saat 08:30' },
  { n: 'laps script then agent', a: [['click', 'text="Turlar"']], want: () => true, body: 'Betik, sonra Claude' },
  { n: 'server busy word and disabled', scn: { busy: true }, a: [['click', 'text="Projeler"'], ['click', 'text="kuzey-api"']], want: () => true, body: 'Sunucu başlıyor ya da duruyor', disabled: 'button:has-text("Başlat")' },
  { n: 'revoked is told', scn: { paired: false, status: 'revoked' }, a: [], want: () => true, body: 'Eşleşme kaldırıldı' },
  { n: 'unsure is told', scn: { status: 'unsure' }, a: [], want: () => true, body: 'belli değil' },
  { n: 'no pair as watch button', scn: { paired: false, status: 'down' }, a: [], want: () => true, notbody: 'İzleyici', body: 'QR kodunu okut' },
  { n: 'chat long command whole', scn: { perm: 'long' }, a: [['click', '.nav button:nth-child(3)'], ['click', 'text="Fatura listesi"']], want: () => true, body: 'SONSATIR' },
  { n: 'chat edit whole', scn: { perm: 'edit' }, a: [['click', '.nav button:nth-child(3)'], ['click', 'text="Fatura listesi"']], want: () => true, text: 'ESKIMETIN', body: 'YENIMETIN' },
  { n: 'chat multiedit whole', scn: { perm: 'multi' }, a: [['click', '.nav button:nth-child(3)'], ['click', 'text="Fatura listesi"']], want: () => true, text: 'IKINCIESKI', body: 'IKINCIYENI' },
  { n: 'chat write whole', scn: { perm: 'write' }, a: [['click', '.nav button:nth-child(3)'], ['click', 'text="Fatura listesi"']], want: () => true, body: 'TUMICERIK' },
  { n: 'chat unknown tool on mac', scn: { perm: 'unknown' }, a: [['click', '.nav button:nth-child(3)'], ['click', 'text="Fatura listesi"']], want: () => true, body: "Mac'te cevaplarsın", notbody: 'İzin ver' },
  { n: 'chat extra input on mac', scn: { perm: 'extra' }, a: [['click', '.nav button:nth-child(3)'], ['click', 'text="Fatura listesi"']], want: () => true, body: "Mac'te cevaplarsın", notbody: 'İzin ver' },
  { n: 'chat allow whole', scn: { perm: 'edit' }, a: [['click', '.nav button:nth-child(3)'], ['click', 'text="Fatura listesi"'], ['click', 'text="İzin ver"']], want: (l) => l.find((x) => x.verb === 'chat.answer' && JSON.stringify(x.args.answer) === '{"kind":"allow"}' && x.signed) },
  { n: 'form not answered', dlg: 'form', a: [['click', 'text="Soru soruyor"']], want: () => true, body: 'cevaplanamaz' },
  { n: 'stale only on stale', dlg: 'single', a: [['eval', '__FAIL__={"wait.answer":"sig"}'], ['click', 'text="Soru soruyor"'], ['click', 'text="Mavi"'], ['click', 'text="Cevabı gönder"']], want: () => true, text: 'Parmak izi doğrulanmadı', notbody: 'Diyalog değişti' },
  { n: 'barred code is a sentence', dlg: 'single', a: [['eval', '__FAIL__={"wait.answer":"barred"}'], ['click', 'text="Soru soruyor"'], ['click', 'text="Mavi"'], ['click', 'text="Cevabı gönder"']], want: () => true, text: 'Telefon bu cevabı hiçbir zaman seçmez' },
  { n: 'history list', a: [['click', '.nav button:nth-child(3)'], ['click', '[aria-label="Geçmiş oturumlar"]']], want: (l) => l.find((x) => x.verb === 'tab.history' && x.args.project === 'p1'), body: 'KDV oranı boş gelince' },
  { n: 'history resume', a: [['click', '.nav button:nth-child(3)'], ['click', '[aria-label="Geçmiş oturumlar"]'], ['click', 'text="Fatura numaralandırma"']], want: (l) => l.find((x) => x.verb === 'tab.resume' && x.args.session === 's2' && x.args.project === 'p1' && x.args.cols > 20 && x.signed) },
  { n: 'history untitled fallback', a: [['click', '.nav button:nth-child(3)'], ['click', '[aria-label="Geçmiş oturumlar"]']], want: () => true, body: 'Adsız oturum' },
  { n: 'resume elsewhere sentence', fail: { 'tab.resume': 'elsewhere' }, a: [['click', '.nav button:nth-child(3)'], ['click', '[aria-label="Geçmiş oturumlar"]'], ['click', 'text="Fatura numaralandırma"']], want: (l) => l.find((x) => x.verb === 'tab.resume'), text: "Pitwall'ın dışında çalışıyor" },
  // Thirty projects: with its project list open, the new tab's sheet stays on the screen, the list
  // scrolls (its first project and its last reachable) and the open button stays in sight under it.
  { n: 'new tab sheet with many projects stays on screen', scn: { many: 30 }, a: [['click', '.nav button:nth-child(3)'], ['click', '[aria-label="Yeni sekme"]'], ['click', '.bsheet >> text="Proje"']], want: () => true, probe: '(() => { const s = document.querySelector(".bsheet"); if (!s) return false; const r = s.getBoundingClientRect(); const go = [...s.querySelectorAll("button")].pop().getBoundingClientRect(); const row = (n) => [...s.querySelectorAll("button")].find((b) => b.textContent.includes(n)); const reach = (n) => { const b = row(n); if (!b) return false; b.scrollIntoView({ block: "nearest" }); const x = b.getBoundingClientRect(); return x.top >= r.top && x.bottom <= r.bottom; }; return r.top >= 0 && r.bottom <= innerHeight && go.bottom <= innerHeight && go.top >= r.top && reach("kuzey-api") && reach("proje-30"); })()' },
  { n: 'new tab sheet picks a project from a long list', scn: { many: 30 }, a: [['click', '.nav button:nth-child(3)'], ['click', '[aria-label="Yeni sekme"]'], ['click', '.bsheet >> text="Proje"'], ['click', '.bsheet >> text="proje-30"'], ['click', '.bsheet >> text="Aç"']], want: (l) => l.find((x) => x.verb === 'tab.new' && x.args.project === 'm30') },
  { n: 'history from new sheet', a: [['click', '.nav button:nth-child(3)'], ['click', '[aria-label="Yeni sekme"]'], ['click', 'text="Bu projenin geçmiş oturumları"']], want: (l) => l.find((x) => x.verb === 'tab.history') },
  { n: 'history watch-only disabled', scn: { level: 'watch', terminal: 'watch' }, a: [['click', '.nav button:nth-child(3)'], ['click', '[aria-label="Geçmiş oturumlar"]']], want: () => true, disabled: 'button:has-text("Fatura numaralandırma")' },
  { n: 'voice fills the reply, never sends', a: [['click', 'text="Bitti · son sözünü oku"'], ['click', '[aria-label="Sesle yaz"]'], ['click', 'text="Kaydı bitir"']], want: (l) => l.find((x) => x.verb === 'voice.begin' && x.args.project && x.args.lang === 'tr') && l.find((x) => x.verb === 'voice.chunk' && x.args.seq === 0 && x.args.take === 't1') && l.find((x) => x.verb === 'voice.end' && !x.args.drop) && l.find((x) => x.verb === 'mic.stop') && !l.find((x) => x.verb === 'session.reply'), probe: 'document.querySelector("textarea").value === "sesle yazılan metin"' },
  { n: 'voice goes after the typed words', a: [['click', 'text="Bitti · son sözünü oku"'], ['fill', 'textarea', 'önce'], ['click', '[aria-label="Sesle yaz"]'], ['click', 'text="Kaydı bitir"']], want: (l) => !l.find((x) => x.verb === 'session.reply'), probe: 'document.querySelector("textarea").value === "önce sesle yazılan metin"' },
  { n: 'voice into a new card note', a: [['click', 'text="Pano"'], ['click', 'text="Kart ekle"'], ['click', '.bsheet [aria-label="Sesle yaz"]'], ['click', 'text="Kaydı bitir"']], want: (l) => l.find((x) => x.verb === 'voice.end') && !l.find((x) => x.verb === 'card.add'), probe: '[...document.querySelectorAll(".bsheet textarea")].some((a) => a.value === "sesle yazılan metin")' },
  { n: 'voice in the chat composer', a: [['click', '.nav button:nth-child(3)'], ['click', 'text="Fatura listesi"'], ['click', 'text="Yazmayı aç"'], ['click', '[aria-label="Sesle yaz"]'], ['click', 'text="Kaydı bitir"']], want: (l) => l.find((x) => x.verb === 'voice.end' && !x.args.drop) && !l.find((x) => x.verb === 'chat.send'), probe: 'document.querySelector("textarea").value === "sesle yazılan metin"' },
  { n: 'voice take goes with the lease', a: [['click', '.nav button:nth-child(3)'], ['click', 'text="Fatura listesi"'], ['click', 'text="Yazmayı aç"'], ['click', '[aria-label="Sesle yaz"]'], ['click', '.lease >> text="Bitir"']], want: (l) => l.find((x) => x.verb === 'voice.end' && x.args.drop === true) && l.find((x) => x.verb === 'mic.stop') && !l.find((x) => x.verb === 'chat.send') },
  { n: 'voice mic hidden for Bakar', scn: { level: 'watch', terminal: 'watch' }, a: [['click', 'text="Bitti · son sözünü oku"']], want: (l) => !l.find((x) => x.verb === 'voice.begin'), probe: '!document.querySelector("[aria-label=\\"Sesle yaz\\"]")' },
  { n: 'voice mic hidden when the Mac says off', scn: { voice: false }, a: [['click', 'text="Bitti · son sözünü oku"']], want: () => true, probe: '!!document.querySelector("textarea") && !document.querySelector("[aria-label=\\"Sesle yaz\\"]")' },
  { n: 'voice take lives through the permission sheet', scn: { mic: 'prompt', micSheet: true }, a: [['click', 'text="Bitti · son sözünü oku"'], ['click', '[aria-label="Sesle yaz"]'], ['eval', 'new Promise((r) => setTimeout(r, 600))'], ['click', 'text="Kaydı bitir"']], want: (l) => l.find((x) => x.verb === 'voice.begin') && l.find((x) => x.verb === 'voice.end' && !x.args.drop) && l.find((x) => x.verb === 'mic.start'), probe: 'document.querySelector("textarea").value === "sesle yazılan metin"' },
  { n: 'voice refused mic says where', scn: { mic: 'denied' }, a: [['click', 'text="Bitti · son sözünü oku"'], ['click', '[aria-label="Sesle yaz"]']], want: (l) => !l.find((x) => x.verb === 'voice.begin') && !l.find((x) => x.verb === 'mic.start'), body: 'mikrofon izni ver', text: 'Ayarları aç' },
  { n: 'voice missing model is a sentence', fail: { 'voice.begin': 'missing' }, a: [['click', 'text="Bitti · son sözünü oku"'], ['click', '[aria-label="Sesle yaz"]']], want: (l) => l.find((x) => x.verb === 'voice.begin') && !l.find((x) => x.verb === 'mic.start'), text: 'Sesli mesaj bölümünden' },
  { n: 'push no distributor says so', scn: { pushState: { distributors: [] } }, a: [['click', '[aria-label="Ayarlar"]']], want: (l) => !l.find((x) => x.verb === 'push.set'), body: 'UnifiedPush servisi yoktur', notbody: 'Telefonu uyandır' },
  { n: 'push register gives the Mac the address', a: [['click', '[aria-label="Ayarlar"]'], ['click', 'text="Telefonu uyandır"']], want: (l) => l.find((x) => x.verb === 'push.set' && /^https:\/\//.test(x.args.endpoint) && JSON.stringify(x.args.events) === '["asked","permission","finished","card","crashed","lapFailed","code"]' && x.signed), body: 'ntfy çalışıyor' },
  { n: 'push events change waits for the Mac', scn: { pushState: { registered: true, picked: 'io.heckel.ntfy' }, notices: { wake: true, events: ['asked', 'permission'], news: false, names: false } }, a: [['click', '[aria-label="Ayarlar"]'], ['click', 'text="Yeni posta"'], ['click', 'text="Mac\'e bildir"']], want: (l) => l.find((x) => x.verb === 'push.set' && JSON.stringify(x.args.events) === '["asked","permission","mail"]' && x.signed) },
  { n: 'push names on sends news.set', scn: { pushState: { registered: true, picked: 'io.heckel.ntfy' }, notices: { wake: true, events: ['asked'], news: false, names: true } }, a: [['click', '[aria-label="Ayarlar"]'], ['click', 'text="Kilit ekranında proje adı"']], want: (l) => l.find((x) => x.verb === 'news.set' && typeof x.args.key === 'string' && x.signed) },
  { n: 'push names off on the Mac is told', scn: { pushState: { registered: true, picked: 'io.heckel.ntfy', names: true }, notices: { wake: true, events: ['asked'], news: true, names: false } }, a: [['click', '[aria-label="Ayarlar"]']], want: () => true, body: "Mac'te Ayarlar › Telefon'da bu telefon için de aç" },
  { n: 'push off unregisters and tells the Mac', scn: { pushState: { registered: true, picked: 'io.heckel.ntfy' }, notices: { wake: true, events: ['asked'], news: false, names: false } }, a: [['click', '[aria-label="Ayarlar"]'], ['click', 'text="Telefonu uyandır"']], want: (l) => l.find((x) => x.verb === 'push.set' && JSON.stringify(x.args.events) === '[]' && !('endpoint' in x.args) && x.signed), notbody: 'Kilit ekranında proje adı' },
  { n: 'push off cancelled keeps it on', fail: { 'push.set': 'cancelled' }, scn: { pushState: { registered: true, picked: 'io.heckel.ntfy' }, notices: { wake: true, events: ['asked'], news: false, names: false } }, a: [['click', '[aria-label="Ayarlar"]'], ['click', 'text="Telefonu uyandır"']], want: (l) => l.find((x) => x.verb === 'push.set'), body: 'Kilit ekranında proje adı', notbody: 'Bu olmadı' },
  { n: 'push off the Mac missed is offered again', scn: { pushState: { registered: false }, notices: { wake: true, events: ['asked'], news: false, names: false } }, a: [['click', '[aria-label="Ayarlar"]'], ['click', 'text="Mac\'e bildir"']], want: (l) => l.find((x) => x.verb === 'push.set' && JSON.stringify(x.args.events) === '[]' && x.signed), notbody: 'Mac henüz duymadı' },
  { n: 'push refused permission is a sentence', scn: { pushState: { permission: 'denied' } }, a: [['click', '[aria-label="Ayarlar"]'], ['click', 'text="Telefonu uyandır"']], want: (l) => !l.find((x) => x.verb === 'push.set'), text: "bildirim göstermesine izin verilmedi" },
  { n: 'push words follow the language', a: [], want: () => true, probe: 'window.__PUSHWORDS__ && window.__PUSHWORDS__.lang === "tr" && window.__PUSHWORDS__.events["ci-failed"] === "CI kırmızıya döndü." && window.__PUSHWORDS__.count.other === "Pitwall\'da {n} yeni olay var"' },
  // Codex's fifth review: wherever the phone offers Allow, every row the dialog shows over its
  // choices is on the phone's screen as the Mac drew it (the `$ ` of Codex's command aside, and the
  // agent's own fixed question, from its first words to its question mark, which names nothing).
  ...['blind', 'bare', 'numbered', 'wrapped', 'cut', 'odd', 'macblind', 'twoline', 'askdir', 'project', 'hidden', 'tipwrap', 'parenrule', 'boxchar'].map((pdlg) => ({ n: 'allow shows every row: ' + pdlg, pdlg, a: [['click', 'text="İzin istiyor · Bash"']], want: () => true, inv: true })),
  { n: 'lang switch en', a: [['click', '[aria-label="Ayarlar"]'], ['click', 'text="Türkçe"'], ['click', 'text="English"']], want: () => true, body: 'Settings' },
  // The app's own updates: GitHub's newest release (1.1.0) over the installed 1.0.0, shown on Home's
  // strip, downloaded and checked by the plugin, then installed with the system's second yes left out
  // where Android allows it (`quiet`), the done notice's words handed over in the language spoken.
  { n: 'update strip downloads and installs quietly', scn: { upd: true }, a: [['click', '.body >> button:has-text("Güncelle")'], ['click', '.bsheet >> text="Kur"']], want: (l) => l.find((x) => x.verb === 'upd.download' && x.args.version === '1.1.0' && x.args.code === 1001000 && x.args.apk === 'Pitwall-1.1.0-arm64.apk' && x.args.sha256 === 'ab'.repeat(32)) && l.find((x) => x.verb === 'upd.install' && x.args.quiet === true && x.args.title === 'Pitwall güncellendi' && /1\.1\.0/.test(x.args.body) && x.args.channel === 'Güncellemeler'), body: 'Kuruluyor' },
  { n: 'update asks Android once, then is ready', scn: { upd: true, updPerm: false }, a: [['click', '.body >> button:has-text("Güncelle")'], ['click', '.bsheet >> text="Ayarı aç"'], ['eval', "Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'hidden'});document.dispatchEvent(new Event('visibilitychange'));Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'visible'});document.dispatchEvent(new Event('visibilitychange'))"]], want: (l) => l.find((x) => x.verb === 'upd.open_install_settings') && !l.find((x) => x.verb === 'upd.install'), text: '1.1.0 kurulmaya hazır' },
  { n: 'update: a late permission answer leaves Install going', scn: { upd: true }, a: [['click', '.body >> button:has-text("Güncelle")'], ['eval', '__MOCK__.scn.updPermDelay = 1200; history.back()'], ['click', '.body >> button:has-text("Güncelle")'], ['click', '.bsheet >> text="Kur"']], want: (l) => l.filter((x) => x.verb === 'upd.install').length === 1, body: 'Kuruluyor' },
  { n: 'update: a dialog gone unanswered gives Install back', scn: { upd: true }, a: [['click', '.body >> button:has-text("Güncelle")'], ['click', '.bsheet >> text="Kur"'], ['eval', '__MOCK__.updEvent("waiting")'], ['click', '.bsheet >> text="Kur"']], want: (l) => l.filter((x) => x.verb === 'upd.install').length === 2, body: 'Kuruluyor' },
  { n: 'update strip closes for that version', scn: { upd: true }, a: [['click', '[aria-label="Bu sürüm için kapat"]']], want: () => true, notbody: 'Pitwall 1.1.0 hazır', probe: 'localStorage.getItem("pitwall.update.dismissed") === "1.1.0"' },
  { n: 'update with a foreign key installs nothing', scn: { upd: true, updErr: 'signer' }, a: [['click', '.body >> button:has-text("Güncelle")']], want: (l) => l.find((x) => x.verb === 'upd.download') && !l.find((x) => x.verb === 'upd.install'), body: "Pitwall'ın anahtarıyla imzalanmamış", notbody: 'Yeniden dene' },
  { n: 'update cut by the network offers a retry', scn: { upd: true, updErr: 'network' }, a: [['click', '.body >> button:has-text("Güncelle")'], ['click', '.bsheet >> text="Yeniden dene"']], want: (l) => l.filter((x) => x.verb === 'upd.download').length === 2, body: 'İndirme yarıda kaldı' },
  { n: 'update in settings: up to date, checked by hand', a: [['click', '[aria-label="Ayarlar"]'], ['click', 'text="Şimdi denetle"']], want: (l) => l.filter((x) => x.verb === 'upd.manifest').length === 2, text: 'Pitwall 1.0.0 güncel', notbody: 'Pitwall 1.1.0 hazır' },
  { n: 'update in settings offers the newer one', scn: { upd: true }, a: [['click', '[aria-label="Ayarlar"]']], want: () => true, text: 'Pitwall 1.1.0 hazır', body: 'Telefondaki 1.0.0' },
  { n: 'update switch off asks GitHub nothing by itself', scn: { upd: true, updAuto: false }, a: [], want: (l) => !l.find((x) => x.verb === 'upd.manifest'), notbody: 'Pitwall 1.1.0 hazır' },
  { n: 'update switch is kept', a: [['click', '[aria-label="Ayarlar"]'], ['click', 'text="Güncellemeleri kendiliğinden denetle"']], want: () => true, probe: 'localStorage.getItem("pitwall.update.auto") === "0"' },
  { n: 'update release without a manifest is no error', scn: { updManifest: 'none' }, a: [['click', '[aria-label="Ayarlar"]']], want: () => true, notbody: 'ulaşılamadı', text: 'Pitwall 1.0.0 güncel' },
  { n: 'update check by hand out of reach says so', scn: { updManifest: 'net' }, a: [['click', '[aria-label="Ayarlar"]'], ['click', 'text="Şimdi denetle"']], want: () => true, text: "GitHub'a ulaşılamadı" },
  { n: 'update from the version screen', scn: { upd: true, status: 'version', updAuto: false }, a: [['click', 'button:has-text("Güncelle")']], want: (l) => l.find((x) => x.verb === 'upd.manifest') && l.find((x) => x.verb === 'upd.download'), body: '1.1.0' },
  { n: 'update never shows over the lock', scn: { upd: true, status: 'locked', unlockErr: 'cancelled' }, a: [], want: () => true, notbody: 'Pitwall 1.1.0 hazır', text: 'Pitwall kilitli' },
];
(async () => {
  const b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  // ONLY=<part of a name> runs those cases alone.
  for (const t of T.filter((each) => !process.env.ONLY || each.n.includes(process.env.ONLY))) {
    const p = await b.newPage({ viewport: { width: 412, height: 915 }, locale: 'tr-TR' });
    const errs = [];
    p.on('pageerror', (e) => errs.push('PAGEERR ' + e));
    if (t.fail) await p.addInitScript('window.__FAIL__=' + JSON.stringify(t.fail) + ';');
    await p.addInitScript('window.__SCN__=' + JSON.stringify(t.scn || {}) + ';');
    await p.addInitScript(fs.readFileSync(require('path').join(__dirname, 'mock.js'), 'utf8'));
    await p.addInitScript(fs.readFileSync(require('path').join(__dirname, 'mock-term.js'), 'utf8'));
    await p.addInitScript(fs.readFileSync(require('path').join(__dirname, 'mock-more.js'), 'utf8'));
    if (t.dlg) await p.addInitScript('window.__DLG__="' + t.dlg + '";');
    if (t.pdlg) await p.addInitScript('window.__PERMDLG__="' + t.pdlg + '";');
    await p.goto(process.env.HARNESS_URL || 'http://localhost:1460/'); await p.waitForTimeout(1500);
    let fail = '';
    for (const [k, a, v] of t.a) {
      try {
        if (k === 'click') await p.locator(a).first().click({ timeout: 3000 });
        else if (k === 'eval') await p.evaluate(a);
        else if (k === 'fill') await p.locator(a).first().fill(v, { timeout: 3000 });
        else if (k === 'press') await p.keyboard.press(a);
      } catch (e) { fail = 'STEP ' + k + ' ' + a; break; }
      await p.waitForTimeout(500);
    }
    await p.waitForTimeout(500);
    const log = await p.evaluate(() => window.__LOG__);
    const body = await p.evaluate(() => document.body.innerText);
    let ok = !fail && !!t.want(log);
    if (t.text && !body.includes(t.text)) ok = false, fail += ' text:' + t.text;
    if (t.notbody && body.includes(t.notbody)) ok = false, fail += ' notbody:' + t.notbody;
    if (t.body && !body.includes(t.body)) ok = false, fail += ' body:' + t.body;
    if (t.probe && !(await p.evaluate(t.probe))) ok = false, fail += ' probe:' + JSON.stringify(await p.evaluate(() => [history.state, String(window.__BACK__)]));
    if (t.inv && body.includes('Bir kez izin ver')) {
      const rows = (await p.evaluate(() => window.__PERMROWS__)) || [];
      const end = rows.findIndex((row) => /^\s*([❯›>]\s*)?1\.\s+\S/.test(row));
      const shown = rows.slice(0, end < 0 ? rows.length : end).map((row) => row.replace(/^\s*[│┃]/, '').replace(/[│┃]\s*$/, '').trim().replace(/^\$\s+/, '')).filter((row) => row && !/^[─━═╌┄┈╭╮╰╯\s]+$/.test(row));
      const asked = shown.findIndex((row) => /^(would you like|do you want|allow\b)/i.test(row));
      let askedEnd = asked;
      while (askedEnd >= 0 && askedEnd < shown.length - 1 && !shown[askedEnd].endsWith('?')) askedEnd++;
      const unseen = shown.filter((row, at) => !(asked >= 0 && at >= asked && at <= askedEnd) && !body.includes(row));
      if (unseen.length) ok = false, fail += ' unseen:' + JSON.stringify(unseen);
    }
    if (t.disabled) { const d = await p.locator(t.disabled).first().isDisabled(); if (!d) ok = false, fail += ' notdisabled'; }
    console.log(ok ? 'PASS' : 'FAIL', t.n, fail, errs.join('|'));
    await p.close();
  }
  await b.close();
})();
