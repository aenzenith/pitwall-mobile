<script setup lang="ts">
import Icon from "@pw/components/Icon.vue";
import AgentMark from "@pw/components/AgentMark.vue";
import Nav from "../parts/Nav.vue";
import Back from "../parts/Back.vue";
import Conn from "../parts/Conn.vue";
defineProps<{ s: string }>();
const P = [
  { n: "kuzey-api", l: "Çalışıyor · :8000 · main ↑2", t: "run", a: "claude", w: "İzin istiyor", wt: "claude-t" },
  { n: "fatura-servis", l: "Çalışıyor · :8010 · fatura-no", t: "run", a: "codex", w: "Soru", wt: "codex-t" },
  { n: "mobil-panel", l: "Düştü · 3 dk önce · main", t: "bad", a: "claude", w: "Bitti", wt: "faint-t" },
  { n: "stok-takip", l: "Çalışıyor · :5173 · rapor-filtre", t: "run", a: "claude", w: "18:42", wt: "claude-t" },
  { n: "admin-panel", l: "Durdu · main ↓1", t: "off", a: "codex", w: "04:10", wt: "codex-t" },
  { n: "odeme-gecidi", l: "Durdu · CI kırmızı", t: "off", a: "", w: "", wt: "" },
  { n: "pazarlama-sitesi", l: "Durdu · main", t: "off", a: "", w: "Tur", wt: "lap-t" },
];
const LOG = [
  ["d", "09:38:02"], ["", "  INFO  Server running on [http://127.0.0.1:8000]."], ["d", "09:38:14"], ["", "  GET /api/faturalar ......... 38ms"], ["", "  GET /api/musteri/41 ........ 12ms"], ["", "  POST /api/odeme ............ 9ms"],
  ["e", "  422 Unprocessable: tutar alanı zorunludur."], ["", "  GET /api/faturalar?sayfa=2 .. 31ms"], ["", "  GET /api/raporlar/kdv ....... 54ms"], ["d", "09:40:51"], ["", "  POST /api/faturalar ......... 71ms"],
  ["", "  GET /api/faturalar/1042 ..... 15ms"], ["e", "  ErrorException: Undefined array key \"kdv_orani\""], ["e", "    at app/Services/FaturaKdv.php:58"], ["", "  GET /up ..................... 2ms"], ["", "  GET /api/musteri ............ 22ms"], ["g", "  ✓ queue:work işledi: FaturaPdfOlustur"], ["", "  GET /api/faturalar .......... 29ms"],
];
</script>
<template>
  <template v-if="s === 'projects'">
    <div class="top"><div class="grow"><div class="ttl">Projeler</div><div class="sub">7 proje · 3 sunucu çalışıyor</div></div><Conn /></div>
    <div class="body">
      <label data-h="field" class="fld" data-cut="5"><Icon name="search" :size="16" /><input placeholder="Proje ara" /></label>
      <section data-h="card" data-cut="6" style="padding:4px 6px">
        <div data-h="list">
          <div v-for="p in P" :key="p.n" class="r" data-h="row" style="min-height:54px">
            <span class="mk"><span data-h="dot" :data-tone="p.t"></span></span>
            <span class="tx"><span class="nm">{{ p.n }}</span><span class="ln" :class="{ 'bad-t': p.t === 'bad' }">{{ p.l }}</span></span>
            <span v-if="p.a" style="display:flex;gap:6px;align-items:center" :class="p.wt"><AgentMark :agent="(p.a as any)" :size="13" /><span class="mt" :class="p.wt">{{ p.w }}</span></span>
            <span v-else-if="p.w" class="mt" :class="p.wt">{{ p.w }}</span>
          </div>
          <div class="r" data-h="row" style="min-height:46px;opacity:.75"><span class="mk faint-t"><Icon name="folder" :size="16" /></span><span class="tx"><span class="nm" style="font-weight:500">Projeler klasörü</span><span class="ln">Terminal yeri · oturum yok</span></span></div>
        </div>
      </section>
    </div>
    <Nav on="projects" />
  </template>

  <template v-else-if="s === 'project'">
    <Back title="kuzey-api" sub="main ↑2 · 3 değişiklik"><Conn via="tail" /></Back>
    <div class="body" style="gap:9px">
      <section data-h="card" data-cut="6" class="pad col" style="gap:10px">
        <div style="display:flex;align-items:center;gap:9px"><span data-h="dot" data-tone="run"></span><span class="strong-t" style="font-weight:600;flex:1">Sunucu çalışıyor</span><span class="mono faint-t" style="font-size:12px">localhost:8000</span></div>
        <div class="row2"><button type="button" data-h="btn" data-cut="5" style="height:40px"><Icon name="restart" :size="15" />Yeniden</button><button type="button" data-h="btn" data-tone="bad" data-cut="5" style="height:40px"><Icon name="stop" :size="14" />Durdur</button><button type="button" data-h="btn" data-cut="5" style="height:40px"><Icon name="terminal" :size="15" />Çıktı</button></div>
      </section>
      <div class="lbl"><span>Komutlar</span></div>
      <section data-h="card" data-cut="6" style="padding:2px 6px">
        <div data-h="list">
          <div class="r" data-h="row" style="min-height:46px"><span class="mk"><span data-h="dot" data-tone="run"></span></span><span class="tx"><span class="nm mono" style="font-size:13px">queue:work</span><span class="ln">Sunucuyla başladı</span></span><button type="button" data-h="btn" data-quiet data-cut="4" style="width:36px;height:36px"><Icon name="stop" :size="14" /></button></div>
          <div class="r" data-h="row" style="min-height:46px"><span class="mk"><span data-h="dot" data-tone="off"></span></span><span class="tx"><span class="nm mono" style="font-size:13px">test</span><span class="ln">Son: 2 sa önce · geçti</span></span><button type="button" data-h="btn" data-quiet data-cut="4" style="width:36px;height:36px"><Icon name="play" :size="15" /></button></div>
          <div class="r" data-h="row" style="min-height:46px;opacity:.7"><span class="mk faint-t"><Icon name="lock" :size="14" /></span><span class="tx"><span class="nm mono" style="font-size:13px">migrate</span><span class="ln">Önce sorar · yalnız Mac'te çalışır</span></span></div>
        </div>
      </section>
      <div class="lbl"><span>Sekmeler</span><b>4 · Terminal'de</b></div>
      <section data-h="card" data-cut="6" style="padding:2px 6px">
        <div data-h="list">
          <div class="r" data-h="row" style="min-height:46px"><span class="mk"><AgentMark agent="claude" :size="14" /></span><span class="tx"><span class="nm" style="font-size:13.5px">Claude · terminal</span><span class="ln claude-t">İzin istiyor · Bash</span></span><span class="chev"><Icon name="chevron" :size="15" /></span></div>
          <div class="r" data-h="row" style="min-height:46px"><span class="mk"><AgentMark agent="codex" :size="14" /></span><span class="tx"><span class="nm" style="font-size:13.5px">Codex · sohbet</span><span class="ln">Boşta · 40 dk</span></span><span class="chev"><Icon name="chevron" :size="15" /></span></div>
        </div>
      </section>
      <section data-h="card" data-cut="6" style="padding:2px 6px">
        <div data-h="list">
          <div class="r" data-h="row" style="min-height:44px"><span class="mk run-t"><Icon name="pull-request" :size="16" /></span><span class="tx"><span class="nm" style="font-size:13.5px">PR #41 · CI yeşil</span><span class="ln">1 onay · kontrol noktası</span></span><span class="chev"><Icon name="chevron" :size="15" /></span></div>
          <div class="r" data-h="row" style="min-height:44px"><span class="mk faint-t"><Icon name="board" :size="16" /></span><span class="tx"><span class="nm" style="font-size:13.5px">Pano</span><span class="ln">Sırada 3 · Ajanda 1 · İncelemede 1</span></span><span class="chev"><Icon name="chevron" :size="15" /></span></div>
        </div>
      </section>
    </div>
    <Nav on="projects" />
  </template>

  <template v-else-if="s === 'output'">
    <Back title="Sunucu çıktısı" sub="kuzey-api · son 200 satır">
      <span class="chip run" data-h="card" data-tone="run" data-cut="4"><span data-h="dot" data-tone="run" data-pulse></span>Canlı</span>
    </Back>
    <div class="body" style="gap:8px">
      <span data-h="seg" class="seg-wide" data-cut="5"><button type="button" class="on" aria-pressed="true">Sunucu</button><button type="button">queue:work</button><button type="button">vite</button></span>
      <div class="scr" data-h="screen" style="flex:1;font-size:11.5px;line-height:1.6;overflow:hidden"><div v-for="(l, i) in LOG" :key="i" :class="l[0]">{{ l[1] }}</div></div>
      <div class="row2" style="margin-bottom:12px"><button type="button" class="big" data-h="btn" data-cut="6"><Icon name="filter" :size="15" />Yalnız hatalar</button><button type="button" class="big" data-h="btn" data-primary data-tone="claude" data-cut="6"><Icon name="plus" :size="15" />Hatayı karta yaz</button></div>
    </div>
  </template>
</template>
