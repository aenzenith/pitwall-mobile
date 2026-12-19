<script setup lang="ts">
import Icon from "@pw/components/Icon.vue";
import ChatIcon from "@pw/window/chat/ChatIcon.vue";
import AgentMark from "@pw/components/AgentMark.vue";
import Nav from "../parts/Nav.vue";
import Back from "../parts/Back.vue";
defineProps<{ s: string }>();

type Seg = [string, string];
const BOX = "─".repeat(116);
const PAD = (t: string) => t + " ".repeat(Math.max(0, 114 - t.length));
const INPUT = (t: string): Seg[] => [["td", "│ "], ["", t], ["cur", " "], ["", " ".repeat(Math.max(0, 113 - t.length))], ["td", "│"]];
// Claude Code, KDV düzeltmesi sekmesi: iş bitti, istem kutusu boş.
const AGENT: Seg[][] = [
  [["td", "> "], ["", "Fatura PDF'inde KDV satırı iki kez yuvarlanıyor, tek yerde topla."]],
  [],
  [["tw", "● "], ["", "Yuvarlamayı FaturaKdv::tutar() içine taşıdım. PDF artık hazır"]],
  [["", "  tutarı basıyor, iki yerde ayrı hesap kalmadı."]],
  [],
  [["td", "> "], ["", "Fatura KDV testleri düşüyor, bak ve düzelt."]],
  [],
  [["tw", "● "], ["", "Testleri çalıştırıp hangi durumun düştüğüne bakıyorum."]],
  [],
  [["tg", "● "], ["tw", "Bash"], ["", "(php artisan test --filter=FaturaKdvTest)"]],
  [["td", "  ⎿  "], ["tfail", " FAIL "], ["", " Tests\\Feature\\FaturaKdvTest"]],
  [["", "     "], ["tr", "✗"], ["", " kdv oranı boş gelince varsayılan oran kullanılır"]],
  [["", "     "], ["tg", "✓"], ["", " kdv tutarı iki basamağa yuvarlanır"]],
  [["", "     Tests:  "], ["tr", "1 failed"], ["", ", 11 passed (0.84s)"]],
  [],
  [["tw", "● "], ["", "Hata FaturaKdv.php'nin 58. satırında: kdv_orani alanı boş gelince dizide o anahtar yok. Varsayılan oranı"]],
  [["", "  config/fatura.php'den okuyacağım."]],
  [],
  [["tg", "● "], ["tw", "Update"], ["", "(app/Services/FaturaKdv.php)"]],
  [["td", "  ⎿  "], ["", "Updated app/Services/FaturaKdv.php with "], ["tg", "3 additions"], ["", " and "], ["tr", "1 removal"]],
  [],
  [["tg", "● "], ["tw", "Bash"], ["", "(php artisan test --filter=FaturaKdvTest)"]],
  [["td", "  ⎿  "], ["", "Tests:  "], ["tg", "12 passed"], ["", " (0.79s)"]],
  [],
  [["tw", "● "], ["", "Testlerin hepsi geçti. Değişiklik tek dosyada; config'te oran yoksa %20 kullanılıyor."]],
  [],
  [["td", "╭" + BOX + "╮"]],
  INPUT("> "),
  [["td", "╰" + BOX + "╯"]],
  [["td", "  ? for shortcuts"]],
];
// Aynı sekme yan çevrilmiş telefonda: Tuş kipinde istem kutusuna doğrudan yazılıyor.
const LAND: Seg[][] = [
  ...AGENT.slice(14, 26),
  [["td", "╭" + BOX + "╮"]],
  INPUT("> config'teki oran .env'den de okunabilsin, FATURA_KDV yoksa yine %20 olsun"),
  [["td", "╰" + BOX + "╯"]],
  [["td", "  ? for shortcuts"]],
];
// Para paketi sekmesi: Claude Code'un kendi izin diyaloğu ekranda.
const DIALOG: Seg[][] = [
  [["td", "> "], ["", "Tutar hesaplarını brick/money ile yap."]],
  [],
  [["tw", "● "], ["", "Önce paketi kuracağım, sonra Odeme servisindeki float"]],
  [["", "  hesapları Money nesnesine taşıyacağım."]],
  [],
  [["to", "● "], ["tw", "Bash"], ["", "(composer require brick/money)"]],
  [],
  [["td", "╭" + BOX + "╮"]],
  [["td", "│ "], ["tw", PAD("Bash command")], ["td", "│"]],
  [["td", "│ "], ["", PAD("")], ["td", "│"]],
  [["td", "│ "], ["", PAD("  composer require brick/money")], ["td", "│"]],
  [["td", "│ "], ["td", PAD("  Para hesapları için brick/money paketini kurar")], ["td", "│"]],
  [["td", "│ "], ["", PAD("")], ["td", "│"]],
  [["td", "│ "], ["", PAD("Do you want to proceed?")], ["td", "│"]],
  [["td", "│ "], ["tc", PAD("❯ 1. Yes")], ["td", "│"]],
  [["td", "│ "], ["", PAD("  2. Yes, and don't ask again for composer require commands")], ["td", "│"]],
  [["td", "│ "], ["", PAD("  3. No, and tell Claude what to do differently (esc)")], ["td", "│"]],
  [["td", "╰" + BOX + "╯"]],
];
// Telefondan açılan kabuk: telefonun boyutunda, 53 sütun.
const P: Seg[] = [["tc", "kuzey-api"], ["", " "], ["tm", "main ↑2"], ["", " "], ["tg", "$"]];
const SHELL: Seg[][] = [
  [...P, ["", " git status --short"]],
  [["ty", " M"], ["", " app/Services/FaturaKdv.php"]],
  [["ty", " M"], ["", " tests/Feature/FaturaKdvTest.php"]],
  [["tr", "??"], ["", " config/fatura.php"]],
  [...P, ["", " php artisan test --filter=Kdv"]],
  [],
  [["", "   "], ["tpass", " PASS "], ["", " Tests\\Feature\\FaturaKdvTest"]],
  [["tg", "  ✓"], ["", " kdv oranı boş gelince varsayılan   "], ["td", "0.21s"]],
  [["tg", "  ✓"], ["", " kdv tutarı iki basamağa yuvarlanır "], ["td", "0.04s"]],
  [["tg", "  ✓"], ["", " iade faturasında kdv eksi olur     "], ["td", "0.03s"]],
  [],
  [["td", "  Tests:    "], ["tg", "12 passed"], ["", " (31 assertions)"]],
  [["td", "  Duration: "], ["", "0.79s"]],
  [],
  [...P, ["", " "], ["cur", " "]],
];
const KB = [["q", "w", "e", "r", "t", "y", "u", "ı", "o", "p", "ğ", "ü"], ["a", "s", "d", "f", "g", "h", "j", "k", "l", "ş", "i"], ["z", "x", "c", "v", "b", "n", "m", "ö", "ç"]];
const TABS = [
  { a: "claude", k: "t", n: "KDV düzeltmesi", l: "Claude · terminal · Bitti", m: "1 dk", c: "" },
  { a: "claude", k: "t", n: "Para paketi", l: "Claude · terminal · İzin istiyor · Bash", m: "2 dk", c: "claude-t" },
  { a: "claude", k: "c", n: "Fatura listesi", l: "Claude · sohbet · Boşta", m: "12 dk", c: "" },
  { a: "", k: "s", n: "zsh", l: "Kabuk · telefondan açıldı", m: "", c: "", ph: true },
];
const OTHER = [
  { a: "claude", k: "t", n: "stok-takip · Rapor filtresi", l: "Claude · terminal · Çalışıyor", m: "18:42", c: "claude-t" },
  { a: "codex", k: "c", n: "fatura-servis · Numaralandırma", l: "Codex · sohbet · Soru soruyor", m: "6 dk", c: "codex-t" },
  { a: "", k: "s", n: "Projeler klasörü · zsh", l: "Kabuk · boşta", m: "", c: "" },
];
</script>

<template>
  <!-- Terminal sekmesi: sekmelerin listesi -->
  <template v-if="s === 'terms' || s === 'term-new'">
    <div class="top">
      <div class="grow"><div class="ttl">Terminal</div><div class="sub">Pitwall'ın sekmeleri · 7 sekme</div></div>
      <button type="button" data-h="btn" data-primary data-cut="5" style="height:40px;padding:0 14px" aria-label="Yeni sekme"><Icon name="plus" :size="16" />Yeni</button>
    </div>
    <div class="body">
      <div class="lbl"><span>kuzey-api</span><b>4 sekme</b></div>
      <section data-h="card" data-cut="6" style="padding:4px 6px">
        <div data-h="list">
          <div v-for="t in TABS" :key="t.n" class="r" data-h="row" style="min-height:56px">
            <span class="mk"><AgentMark v-if="t.a" :agent="(t.a as any)" :size="15" /><span v-else class="faint-t"><Icon name="terminal" :size="16" /></span></span>
            <span class="tx"><span class="nm" style="display:flex;gap:6px;align-items:center">{{ t.n }}<span v-if="t.k === 'c'" class="faint-t" style="display:flex"><Icon name="chat" :size="13" /></span></span><span class="ln" :class="t.c">{{ t.l }}</span></span>
            <span v-if="t.ph" class="warn-t" style="display:flex" title="Bu telefonda açık"><Icon name="phone" :size="15" /></span>
            <span v-else class="mt">{{ t.m }}</span>
          </div>
        </div>
      </section>
      <div class="lbl"><span>Diğer projeler</span><b>3 sekme</b></div>
      <section data-h="card" data-cut="6" style="padding:4px 6px">
        <div data-h="list">
          <div v-for="t in OTHER" :key="t.n" class="r" data-h="row" style="min-height:54px">
            <span class="mk"><AgentMark v-if="t.a" :agent="(t.a as any)" :size="15" /><span v-else class="faint-t"><Icon name="terminal" :size="16" /></span></span>
            <span class="tx"><span class="nm" style="font-size:14px">{{ t.n }}</span><span class="ln" :class="t.c">{{ t.l }}</span></span>
            <span class="mt" :class="t.c">{{ t.m }}</span>
          </div>
        </div>
      </section>
      <p class="hint" style="padding:0 6px">Turların sekmeleri ve Delta'nın sohbeti burada görünmez. Bir sekmeye dokunmak onu izlemeye açar; yazmak ayrıca parmak izi ister.</p>
    </div>
    <Nav on="terminal" />
    <Teleport v-if="s === 'term-new'" to="#ov">
      <div class="bsheet" data-hroot="dialog" data-modal data-h="pane" data-cut="10">
        <div class="grab"></div>
        <p class="h2">Yeni sekme</p>
        <span data-h="seg" class="seg-wide" data-cut="5"><button type="button" class="on" aria-pressed="true"><AgentMark agent="claude" :size="13" />Claude</button><button type="button"><AgentMark agent="codex" :size="13" />Codex</button><button type="button"><Icon name="terminal" :size="14" />Kabuk</button></span>
        <div data-h="list" style="margin:0 -4px">
          <div class="r" data-h="row" style="min-height:44px"><span class="tx"><span class="nm" style="font-size:13.5px;font-weight:500">Yer</span></span><span class="mt" style="color:var(--soft)">kuzey-api</span><span class="chev"><Icon name="chevron" :size="14" /></span></div>
          <div class="r" data-h="row" style="min-height:44px"><span class="tx"><span class="nm" style="font-size:13.5px;font-weight:500">Model ve kip</span></span><span class="mt" style="color:var(--soft)">Opus · Normal</span><span class="chev"><Icon name="chevron" :size="14" /></span></div>
          <label class="r" data-h="row" style="min-height:44px"><span class="tx"><span class="nm" style="font-size:13.5px;font-weight:500">Sohbet olarak aç</span></span><input type="checkbox" role="switch" data-h="switch" /></label>
        </div>
        <label data-h="field" class="fld area" data-cut="5" style="min-height:76px"><textarea style="height:56px" placeholder="İlk mesaj">Fatura listesine KDV oranı sütunu ekle, testlerini de yaz.</textarea></label>
        <button type="button" class="big wide" data-h="btn" data-primary data-tone="claude" data-cut="6"><Icon name="shield" :size="17" />Parmak iziyle aç</button>
        <p class="hint" style="margin:-2px 2px 0">Model, kip ve hesap Mac'teki sabit listelerden seçilir. Telefon komut satırı yazmaz; kabuk sekmesi Mac'te ayrıca açılmışsa seçilebilir.</p>
      </div>
    </Teleport>
  </template>

  <template v-else-if="s === 'term-off'">
    <div class="top"><div class="grow"><div class="ttl">Terminal</div><div class="sub">Bu telefon için kapalı</div></div></div>
    <div class="center">
      <span class="faint-t"><Icon name="terminal" :size="44" /></span>
      <div class="ttl" style="font-size:20px">Terminal kapalı</div>
      <p class="p">Bu telefon sekmeleri göremez. Mac'te Ayarlar › Telefon'da bu telefonun Terminal hakkını İzler ya da Yazar yaparsın.</p>
      <p class="hint">Terminal hakkı yalnız Mac'te açılır. Ekran kilidi olmayan bir telefona hiç açılmaz, Yazar ise yalnız Yönetir yetkisinde seçilebilir.</p>
    </div>
    <Nav on="terminal" />
  </template>

  <!-- Ajanın terminal sekmesi: izleme, kilit penceresi, menü, kesilen yazma -->
  <template v-else-if="s === 'term-watch' || s === 'term-bio' || s === 'term-menu' || s === 'term-ended'">
    <Back title="KDV düzeltmesi" sub="kuzey-api · Claude · terminal">
      <button type="button" data-h="btn" data-quiet data-cut="4" style="width:40px;height:40px" aria-label="Sekme"><Icon name="more" :size="20" /></button>
    </Back>
    <div class="body" style="padding:0 10px 12px;gap:8px">
      <div class="scr term" data-h="screen" style="flex:1"><div v-for="(l, i) in AGENT" :key="i"><span v-for="(g, j) in l" :key="j" :class="g[0]">{{ g[1] }}</span>&#8203;</div><span class="hbar"></span></div>
      <div style="display:flex;gap:8px;align-items:center;padding:0 2px">
        <span class="chip" data-h="card" data-cut="4" style="height:24px"><Icon name="window" :size="13" />Mac'in boyutu · 120 × 36</span>
        <span class="hint">Kaydır ya da yana çevir.</span>
      </div>
      <div style="display:flex;gap:8px;align-items:center">
        <span style="display:flex;align-items:center;gap:7px;color:var(--muted);font-size:13px;padding:0 6px;flex:1"><Icon name="eye" :size="16" />İzliyorsun</span>
        <button type="button" class="big" data-h="btn" data-primary data-tone="claude" data-cut="6" style="flex:1.4"><Icon name="shield" :size="16" />Yazmayı aç</button>
      </div>
    </div>
    <template v-if="s === 'term-bio'">
      <div class="sheet-dim"></div>
      <div style="position:absolute;left:0;right:0;bottom:0;z-index:4;background:#1b1e24;border-radius:26px 26px 0 0;padding:26px 24px 34px;display:flex;flex-direction:column;align-items:center;gap:8px;font-family:Roboto,'Geist Variable',sans-serif">
        <div style="font-size:19px;color:#e8eaed">Sekmeye yazmayı aç</div>
        <div style="font-size:14px;color:#a8adb5;text-align:center">kuzey-api · KDV düzeltmesi<br>Yazma 5 dakika dokunulmazsa kapanır.</div>
        <svg width="62" height="62" viewBox="0 0 24 24" fill="none" stroke="#8ab4f8" stroke-width="1.3" stroke-linecap="round" style="margin:18px 0"><path d="M6.5 5.5a8 8 0 0 1 11 0"/><path d="M4.5 9.5a9 9 0 0 1 15 0"/><path d="M8 19c-.8-1.6-1.2-3.4-1.2-5.2a5.2 5.2 0 0 1 10.4 0"/><path d="M12 13.5c0 2.8.8 5.2 2.2 7"/><path d="M9.6 20.6c-.6-1.8-.9-3.6-.9-5.6a3.3 3.3 0 0 1 6.6 0c0 .9.1 1.8.3 2.6"/><path d="M17.4 18.4c-.2-1.2-.3-2.4-.3-3.7"/></svg>
        <div style="font-size:14px;color:#8ab4f8">Vazgeç</div>
        <div style="font-size:11px;color:#7d828a;margin-top:10px">Android sistem penceresi</div>
      </div>
    </template>
    <Teleport v-if="s === 'term-menu'" to="#ov">
      <div class="bsheet" data-hroot="dialog" data-modal data-h="pane" data-cut="10">
        <div class="grab"></div>
        <p class="h2">KDV düzeltmesi</p>
        <div data-h="list" style="margin:0 -4px">
          <label class="r" data-h="row" style="min-height:58px"><span class="tx"><span class="nm" style="font-size:14px;font-weight:500">Telefona uydur</span><span class="ln" style="white-space:normal">Sekme 53 sütuna geçer ve Mac'te de öyle görünür. Telefon bırakınca ya da sekmeyi Mac'te açınca Mac'in boyutuna döner.</span></span><input type="checkbox" role="switch" data-h="switch" /></label>
          <div class="r" data-h="row" style="min-height:50px"><span class="mk faint-t"><Icon name="copy" :size="16" /></span><span class="tx"><span class="nm" style="font-size:14px;font-weight:500">Seçip kopyala</span><span class="ln">Panoya gizli olarak işaretlenip girer.</span></span></div>
          <div class="r" data-h="row" style="min-height:50px"><span class="mk faint-t"><Icon name="window" :size="16" /></span><span class="tx"><span class="nm" style="font-size:14px;font-weight:500">Son sözünü oku</span><span class="ln">Ajanın son cevabı düz metin olarak açılır.</span></span></div>
        </div>
        <button type="button" class="big wide" data-h="btn" data-tone="bad" data-cut="6"><Icon name="close" :size="15" />Sekmeyi kapat</button>
        <p class="hint" style="margin:-2px 2px 0">Kapatmak parmak izi ister. Sabitlenmiş sekme telefondan kapatılmaz, ajanı çalışan sekme için ayrıca onay istenir.</p>
      </div>
    </Teleport>
    <Teleport v-if="s === 'term-ended'" to="#ov">
      <div class="toast" data-hroot="menu" data-h="pane" data-cut="6" style="bottom:84px"><span data-h="dot" data-tone="warn"></span><span class="tx">Yazma kapandı. Mac'te <b class="strong-t">Telefonu çıkar</b>'a basıldı.<br><span class="hint">Sekmeyi izlemeye devam ediyorsun.</span></span></div>
    </Teleport>
  </template>

  <!-- Diyalog ekrandayken: ham tuş yazılmaz, cevap kartından -->
  <template v-else-if="s === 'term-dialog'">
    <Back title="Para paketi" sub="kuzey-api · Claude · terminal">
      <button type="button" data-h="btn" data-quiet data-cut="4" style="width:40px;height:40px" aria-label="Sekme"><Icon name="more" :size="20" /></button>
    </Back>
    <div class="body" style="padding:0 10px 12px;gap:8px">
      <div class="scr term" data-h="screen" style="flex:1"><div v-for="(l, i) in DIALOG" :key="i"><span v-for="(g, j) in l" :key="j" :class="g[0]">{{ g[1] }}</span>&#8203;</div><span class="hbar"></span></div>
      <section data-h="card" data-tone="claude" data-cut="6" class="pad col" style="gap:8px">
        <div style="display:flex;align-items:center;gap:9px"><AgentMark agent="claude" :size="15" /><span class="strong-t" style="font-weight:600;flex:1">İzin istiyor · <span lang="en">Bash</span></span><span class="lease mono" style="height:auto;padding:0;font-size:12px;color:var(--faint)">Yazma açık · 3:12</span></div>
        <p class="p s" style="color:var(--ink)">Diyalog açıkken bu sekmeye tuş yazılmaz. Cevabı kartından verirsin; "Bir daha sorma" yalnız Mac'tedir.</p>
        <button type="button" class="big wide" data-h="btn" data-primary data-tone="claude" data-cut="6">İzin kartını aç</button>
      </section>
    </div>
  </template>

  <!-- Kabuk, yazma açık, Satır kipi, sistem klavyesi -->
  <template v-else-if="s === 'term-write'">
    <Back title="zsh" sub="kuzey-api · kabuk · 53 × 15 · telefonun boyutu">
      <button type="button" data-h="btn" data-quiet data-cut="4" style="width:40px;height:40px" aria-label="Sekme"><Icon name="more" :size="20" /></button>
    </Back>
    <div class="body" style="padding:0 10px 6px;gap:6px">
      <div class="lease" data-h="card" data-tone="run" data-cut="5"><span data-h="dot" data-tone="run" data-pulse></span><span style="flex:1;color:var(--ink)">Yazma açık</span><span class="mono">4:52</span><button type="button" data-h="btn" data-quiet data-cut="4" style="height:30px">Bitir</button></div>
      <div class="scr term" data-h="screen" style="flex:1"><div v-for="(l, i) in SHELL" :key="i"><span v-for="(g, j) in l" :key="j" :class="g[0]">{{ g[1] }}</span>&#8203;</div></div>
      <div style="display:flex;gap:6px">
        <label data-h="field" class="fld" data-cut="5" style="flex:1;height:42px!important"><span class="tg mono" style="color:#73c991">$</span><input class="mono" style="font-size:13px!important" value="php artisan route:list --path=fatura" /></label>
        <button type="button" data-h="btn" data-primary data-cut="5" style="width:46px;height:42px;padding:0;justify-content:center" aria-label="Gönder">↵</button>
      </div>
      <div class="xk"><button type="button" data-h="btn" data-cut="3">Esc</button><button type="button" data-h="btn" data-cut="3">Tab</button><button type="button" data-h="btn" data-cut="3">Ctrl</button><button type="button" data-h="btn" data-cut="3">Alt</button><button type="button" data-h="btn" data-cut="3">^C</button><button type="button" data-h="btn" data-cut="3">←</button><button type="button" data-h="btn" data-cut="3">↑</button><button type="button" data-h="btn" data-cut="3">↓</button><button type="button" data-h="btn" data-cut="3">→</button></div>
      <div class="xk"><span data-h="seg" data-cut="3"><button type="button" class="on" aria-pressed="true">Satır</button><button type="button">Tuş</button></span><button type="button" data-h="btn" data-cut="3">|</button><button type="button" data-h="btn" data-cut="3">/</button><button type="button" data-h="btn" data-cut="3">~</button><button type="button" data-h="btn" data-cut="3">-</button><button type="button" data-h="btn" data-cut="3" style="flex:2;font-family:inherit!important">Yapıştır</button></div>
    </div>
    <div class="kbd">
      <div class="tbar">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="#9aa0a6" aria-label="Gizli kip"><path d="M4 11h16l-1.6-5.2a1.5 1.5 0 0 0-1.9-1L12 6.3 7.5 4.8a1.5 1.5 0 0 0-1.9 1z"/><path d="M2.5 12.5h19v1.2h-19z"/><circle cx="7.5" cy="17.5" r="2.6" fill="none" stroke="#9aa0a6" stroke-width="1.6"/><circle cx="16.5" cy="17.5" r="2.6" fill="none" stroke="#9aa0a6" stroke-width="1.6"/><path d="M10.1 17.2c1.2-.7 2.6-.7 3.8 0" fill="none" stroke="#9aa0a6" stroke-width="1.6"/></svg>
        <span style="flex:1"></span>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#9aa0a6" stroke-width="1.8"><rect x="6" y="4" width="12" height="16" rx="2"/><path d="M9 4V3h6v1"/></svg>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#9aa0a6" stroke-width="1.8"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#9aa0a6" stroke-width="1.8"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>
      </div>
      <div class="kr"><span v-for="k in KB[0]" :key="k" class="k">{{ k }}</span></div>
      <div class="kr mid"><span v-for="k in KB[1]" :key="k" class="k">{{ k }}</span></div>
      <div class="kr"><span class="k f">⇧</span><span v-for="k in KB[2]" :key="k" class="k">{{ k }}</span><span class="k f">⌫</span></div>
      <div class="kr"><span class="k f">?123</span><span class="k">,</span><span class="k sp"></span><span class="k">.</span><span class="k ent">↵</span></div>
    </div>
  </template>

  <!-- Yan çevrilmiş telefon: Mac'in boyutu sığar, Tuş kipi -->
  <template v-else-if="s === 'term-land'">
    <div style="display:flex;align-items:center;gap:10px;padding:0 12px 6px 6px;height:42px;flex:none">
      <button type="button" data-h="btn" data-quiet data-cut="4" style="width:36px;height:36px" aria-label="Geri"><Icon name="back" :size="18" /></button>
      <span class="strong-t" style="font-weight:600;font-size:15px">KDV düzeltmesi</span><span class="hint" style="font-size:12.5px">kuzey-api · Claude · Mac'in boyutu 120 × 36</span>
      <span class="sp"></span>
      <div class="lease" data-h="card" data-tone="run" data-cut="5" style="height:34px"><span data-h="dot" data-tone="run" data-pulse></span><span style="color:var(--ink)">Yazma açık</span><span class="mono">3:40</span><button type="button" data-h="btn" data-quiet data-cut="4" style="height:26px">Bitir</button></div>
    </div>
    <div class="body" style="padding:0 12px 10px;gap:6px">
      <div class="scr term" data-h="screen" style="flex:1;font-size:11.4px"><div v-for="(l, i) in LAND" :key="i"><span v-for="(g, j) in l" :key="j" :class="g[0]">{{ g[1] }}</span>&#8203;</div></div>
      <div class="xk"><span data-h="seg" data-cut="3"><button type="button">Satır</button><button type="button" class="on" aria-pressed="true">Tuş</button></span><button type="button" data-h="btn" data-cut="3">Esc</button><button type="button" data-h="btn" data-cut="3">Tab</button><button type="button" data-h="btn" data-cut="3">Ctrl</button><button type="button" data-h="btn" data-cut="3">Alt</button><button type="button" data-h="btn" data-cut="3">^C</button><button type="button" data-h="btn" data-cut="3">←</button><button type="button" data-h="btn" data-cut="3">↑</button><button type="button" data-h="btn" data-cut="3">↓</button><button type="button" data-h="btn" data-cut="3">→</button><button type="button" data-h="btn" data-cut="3" style="flex:1.6;font-family:inherit!important">Klavye</button></div>
    </div>
  </template>

  <!-- Sohbet sekmesi -->
  <template v-else-if="s === 'chat'">
    <Back title="Fatura listesi" sub="kuzey-api · Claude · sohbet · Opus">
      <button type="button" data-h="btn" data-quiet data-cut="4" style="width:40px;height:40px" aria-label="Sekme"><Icon name="more" :size="20" /></button>
    </Back>
    <div class="body" style="gap:9px">
      <div class="msg-u" data-h="card" data-cut="6">Fatura listesine KDV oranı sütunu ekle, testlerini de yaz.</div>
      <section data-h="card" data-cut="6" style="padding:4px 2px">
        <div class="tl"><ChatIcon name="file" :size="14" /><span>Read</span><span class="mono">resources/js/FaturaListesi.vue</span></div>
        <div class="tl"><ChatIcon name="edit" :size="14" /><span>Edit</span><span class="mono">FaturaListesi.vue</span><span class="run-t mono" style="flex:none">+18</span><span class="bad-t mono" style="flex:none">−2</span></div>
        <div class="tl"><ChatIcon name="file-plus" :size="14" /><span>Write</span><span class="mono">tests/Feature/FaturaListesiTest.php</span></div>
        <div class="tl"><ChatIcon name="terminal" :size="14" /><span>Bash</span><span class="mono">php artisan test --filter=FaturaListesi</span><span class="run-t" style="flex:none">geçti</span></div>
      </section>
      <div class="md" style="padding:0 4px">
        <p>KDV oranı sütunu eklendi. Oran boşsa varsayılan <b>%20</b> gösteriliyor ve sütun sıralanabiliyor.</p>
        <p style="margin:0">Yeni testte üç durum var; fatura testlerinin hepsi geçti.</p>
      </div>
      <div class="sp"></div>
      <div class="lease" data-h="card" data-tone="run" data-cut="5"><span data-h="dot" data-tone="run" data-pulse></span><span style="flex:1;color:var(--ink)">Yazma açık</span><span class="mono">4:31</span><button type="button" data-h="btn" data-quiet data-cut="4" style="height:30px">Bitir</button></div>
      <label data-h="field" class="fld area" data-cut="5" style="min-height:70px"><textarea style="height:50px">Sütun başlığı "KDV %" olsun, mobilde gizlensin.</textarea></label>
      <div class="row2" style="margin-bottom:12px">
        <button type="button" class="big" data-h="btn" data-cut="6" style="flex:none;width:52px;padding:0!important" aria-label="Sesle yaz"><ChatIcon name="mic" :size="18" /></button>
        <button type="button" class="big" data-h="btn" data-cut="6" style="flex:none;width:auto">Opus · Normal</button>
        <button type="button" class="big" data-h="btn" data-primary data-tone="claude" data-cut="6"><Icon name="send" :size="16" />Gönder</button>
      </div>
    </div>
  </template>
</template>
