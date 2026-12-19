<script setup lang="ts">
import Icon from "@pw/components/Icon.vue";
import AgentMark from "@pw/components/AgentMark.vue";
import Back from "../parts/Back.vue";
defineProps<{ s: string }>();
const DAY = [
  { n: "kuzey-api", m: "2 sa 10 dk", t: "640 B", v: 82 },
  { n: "stok-takip", m: "1 sa 35 dk", t: "510 B", v: 64 },
  { n: "fatura-servis", m: "58 dk", t: "380 B", v: 47, c: true },
  { n: "mobil-panel", m: "41 dk", t: "220 B", v: 28 },
  { n: "Projeler klasörü", m: "16 dk", t: "50 B", v: 7 },
];
</script>
<template>
  <template v-if="s === 'fuel'">
    <Back title="Yakıt" sub="Son okuma 3 dk önce" />
    <div class="body">
      <div class="lbl"><span style="display:flex;gap:7px;align-items:center"><AgentMark agent="claude" :size="12" />Claude</span></div>
      <section data-h="card" data-tone="claude" data-cut="6" class="pad col" style="gap:4px">
        <div style="display:flex;justify-content:space-between"><span class="strong-t" style="font-weight:600">Ana hesap</span><span class="chip claude" style="height:22px;padding:0 7px;font-size:11px">Kullanılıyor</span></div>
        <div class="fuelrow"><span class="who">5 saat</span><span data-h="bar" data-max="100" data-v="42" data-tone="claude"></span><span class="v">%42</span><span class="w">16:20'de dolar</span></div>
        <div class="fuelrow"><span class="who">Hafta</span><span data-h="bar" data-max="100" data-v="61" data-tone="claude"></span><span class="v">%61</span><span class="w">Pazartesi 09:00'da dolar</span></div>
      </section>
      <section data-h="card" data-cut="6" class="pad col" style="gap:4px">
        <span class="strong-t" style="font-weight:600">İş hesabı</span>
        <div class="fuelrow"><span class="who">5 saat</span><span data-h="bar" data-max="100" data-v="8" data-tone="claude"></span><span class="v">%8</span></div>
        <div class="fuelrow"><span class="who">Hafta</span><span data-h="bar" data-max="100" data-v="22" data-tone="claude"></span><span class="v">%22</span></div>
      </section>
      <div class="lbl"><span style="display:flex;gap:7px;align-items:center"><AgentMark agent="codex" :size="12" />Codex</span><b>son istek 12 dk önce</b></div>
      <section data-h="card" data-tone="codex" data-cut="6" class="pad col" style="gap:4px">
        <span class="strong-t" style="font-weight:600">Ana hesap · Plus</span>
        <div class="fuelrow"><span class="who">5 saat</span><span data-h="bar" data-max="100" data-v="5" data-tone="codex"></span><span class="v">%5</span></div>
        <div class="fuelrow"><span class="who">Hafta</span><span data-h="bar" data-max="100" data-v="18" data-tone="codex"></span><span class="v">%18</span><span class="w">Çarşamba 14:10'da dolar</span></div>
      </section>
      <p class="hint" style="padding:0 6px">Telefon için Anthropic'e ya da OpenAI'a hiçbir şey sorulmaz. Burada Mac'teki Pitwall'ın son okuduğu değerler görünür.</p>
    </div>
  </template>

  <template v-else-if="s === 'checkpoint'">
    <Back title="Kontrol noktası" sub="2 kırmızı · 2 inceleme senden" />
    <div class="body">
      <section data-h="card" data-tone="bad" data-cut="6" class="pad col" style="gap:8px">
        <div style="display:flex;align-items:center;gap:9px"><span class="bad-t"><Icon name="flag" :size="16" /></span><span class="strong-t" style="font-weight:600;flex:1">odeme-gecidi · CI kırmızı</span><span class="mt faint-t" style="font-size:12.5px">24 dk</span></div>
        <p class="p s">main · a41c9e2 · GitHub Actions · <span class="bad-t">test (8.3)</span> adımı düştü.</p>
        <div class="scr" data-h="screen" style="font-size:11.5px"><span class="e">✗ OdemeTest › iade tutarı negatif olamaz</span>{{ '\n' }}<span class="e">✗ OdemeTest › taksitli iade</span>{{ '\n' }}<span class="d">2 test düştü, 148 test geçti.</span></div>
        <div class="row2"><button type="button" data-h="btn" data-primary data-tone="claude" data-cut="5" style="height:40px">Claude'a ver</button><button type="button" data-h="btn" data-cut="5" style="height:40px">Codex'e ver</button><button type="button" data-h="btn" data-quiet data-cut="5" style="height:40px;width:44px;flex:none" aria-label="Gizle"><Icon name="eye" :size="16" /></button></div>
      </section>
      <div class="lbl"><span>Açık PR'ler</span></div>
      <section data-h="card" data-cut="6" style="padding:2px 6px">
        <div data-h="list">
          <div class="r" data-h="row" style="min-height:48px"><span class="mk"><span data-h="dot" data-tone="run"></span></span><span class="tx"><span class="nm" style="font-size:13.5px">kuzey-api · #41</span><span class="ln">CI yeşil · 1 onay</span></span><span class="chev"><Icon name="arrow-up-right" :size="15" /></span></div>
          <div class="r" data-h="row" style="min-height:48px"><span class="mk"><span data-h="dot" data-tone="warn" data-pulse></span></span><span class="tx"><span class="nm" style="font-size:13.5px">stok-takip · #12</span><span class="ln warn-t">CI çalışıyor · 3 / 5 adım</span></span><span class="chev"><Icon name="arrow-up-right" :size="15" /></span></div>
        </div>
      </section>
      <div class="lbl"><span>Senden istenen incelemeler</span><b>2</b></div>
      <section data-h="card" data-cut="6" style="padding:2px 6px">
        <div data-h="list">
          <div class="r" data-h="row" style="min-height:48px"><span class="mk faint-t"><Icon name="pull-request" :size="16" /></span><span class="tx"><span class="nm" style="font-size:13.5px">fatura-servis · #58</span><span class="ln">2 sa önce istendi</span></span><span class="chev"><Icon name="arrow-up-right" :size="15" /></span></div>
          <div class="r" data-h="row" style="min-height:48px"><span class="mk faint-t"><Icon name="pull-request" :size="16" /></span><span class="tx"><span class="nm" style="font-size:13.5px">admin-panel · #9</span><span class="ln">Dün istendi</span></span><span class="chev"><Icon name="arrow-up-right" :size="15" /></span></div>
        </div>
      </section>
    </div>
  </template>

  <template v-else-if="s === 'today'">
    <Back title="Bugün" sub="19 Aralık Cumartesi" />
    <div class="body">
      <section data-h="card" data-cut="6" class="pad" style="display:grid;grid-template-columns:1fr 1fr;gap:12px 10px">
        <div><div class="hint">Çalışma</div><div class="strong-t" style="font-size:21px;font-weight:600">5 sa 40 dk</div></div>
        <div><div class="hint">Bekleme</div><div class="strong-t" style="font-size:21px;font-weight:600">1 sa 05 dk</div></div>
        <div><div class="hint">Token</div><div class="strong-t" style="font-size:21px;font-weight:600">1,8 M</div></div>
        <div><div class="hint">API karşılığı</div><div class="strong-t" style="font-size:21px;font-weight:600">≈ 41 $</div></div>
        <div style="grid-column:1/3"><div class="hint" style="margin-bottom:6px">Haftalık limitten bugün</div>
          <div class="fuelrow" style="grid-template-columns:64px 1fr auto;padding:2px 0"><span class="who"><AgentMark agent="claude" :size="12" />Claude</span><span data-h="bar" data-max="100" data-v="9" data-tone="claude"></span><span class="v">%9</span></div>
          <div class="fuelrow" style="grid-template-columns:64px 1fr auto;padding:2px 0"><span class="who"><AgentMark agent="codex" :size="12" />Codex</span><span data-h="bar" data-max="100" data-v="4" data-tone="codex"></span><span class="v">%4</span></div>
        </div>
      </section>
      <div class="lbl"><span>Projeler</span><b>çalışma · token</b></div>
      <section data-h="card" data-cut="6" style="padding:2px 6px">
        <div data-h="list">
          <div v-for="d in DAY" :key="d.n" class="r" data-h="row" style="min-height:52px;flex-wrap:wrap;row-gap:4px">
            <span class="tx"><span class="nm" style="font-size:13.5px">{{ d.n }}</span></span><span class="mt">{{ d.m }} · {{ d.t }}</span>
            <span data-h="bar" data-max="100" :data-v="d.v" :data-tone="d.c ? 'codex' : 'claude'" style="flex-basis:100%;height:4px"></span>
          </div>
        </div>
      </section>
    </div>
  </template>

  <template v-else-if="s === 'settings'">
    <Back title="Ayarlar" />
    <div class="body" style="gap:8px">
      <section data-h="card" data-cut="6" class="pad">
        <div style="display:flex;align-items:center;gap:10px"><span class="faint-t"><Icon name="monitor" :size="20" /></span><div style="flex:1"><div class="strong-t" style="font-weight:600">MacBook Pro</div><div class="hint mono">7F3A 91C2 0B4E D615</div></div><span class="col" style="gap:4px;align-items:flex-end"><span class="chip" style="height:24px;color:var(--strong)" data-h="card" data-cut="3">Yönetir</span><span class="chip" style="height:24px;color:var(--strong)" data-h="card" data-cut="3"><Icon name="terminal" :size="13" />Yazar</span></span></div>
      </section>
      <div class="lbl"><span>Bağlantı</span></div>
      <section data-h="card" data-cut="6" style="padding:2px 6px">
        <div data-h="list">
          <div class="r" data-h="row" style="min-height:46px"><span class="mk"><span data-h="dot" data-tone="run"></span></span><span class="tx"><span class="nm" style="font-size:13.5px">Yerel ağ</span><span class="ln mono">Bağlı · 192.168.1.24</span></span></div>
          <div class="r" data-h="row" style="min-height:46px"><span class="mk"><span data-h="dot" data-tone="idle"></span></span><span class="tx"><span class="nm" style="font-size:13.5px">Tailscale</span><span class="ln mono">Hazır · 100.101.7.12</span></span></div>
        </div>
      </section>
      <div class="lbl"><span>Güvenlik</span></div>
      <section data-h="card" data-cut="6" style="padding:2px 6px">
        <div data-h="list">
          <label class="r" data-h="row" style="min-height:46px"><span class="tx"><span class="nm" style="font-size:13.5px">Parmak iziyle kilitle</span><span class="ln">Yönetir yetkisinde zorunludur</span></span><input type="checkbox" role="switch" data-h="switch" checked /></label>
          <div class="r" data-h="row" style="min-height:46px"><span class="tx"><span class="nm" style="font-size:13.5px">Arka plandan dönünce</span></span><span data-h="seg" data-cut="4"><button type="button" class="on" aria-pressed="true">Hemen</button><button type="button">1 dk</button><button type="button">5 dk</button></span></div>
        </div>
      </section>
      <div class="lbl"><span>Bildirimler</span><b class="run-t">UnifiedPush · ntfy çalışıyor</b></div>
      <section data-h="card" data-cut="6" style="padding:2px 6px">
        <div data-h="list">
          <div class="opt" data-h="row" style="min-height:40px"><span data-h="check" aria-checked="true"></span>İzin ve soru</div>
          <div class="opt" data-h="row" style="min-height:40px"><span data-h="check" aria-checked="true"></span>İşini bitiren oturum</div>
          <div class="opt" data-h="row" style="min-height:40px"><span data-h="check" aria-checked="true"></span>Kırmızı CI ve başarısız tur</div>
          <div class="opt" data-h="row" style="min-height:40px"><span data-h="check"></span>Yakıt %90'ı geçti</div>
          <label class="r" data-h="row" style="min-height:52px"><span class="tx"><span class="nm" style="font-size:13.5px">Kilit ekranında proje adı</span><span class="ln" style="white-space:normal">Ayrı bir anahtar ister ve Mac'te de açılmalıdır.</span></span><input type="checkbox" role="switch" data-h="switch" /></label>
        </div>
      </section>
      <div class="sp"></div>
      <button type="button" class="big wide" data-h="btn" data-tone="bad" data-cut="6">Eşleşmeyi kaldır</button>
      <p class="hint" style="text-align:center;margin-bottom:10px">Pitwall telefon 1.0.0 · protokol 1 · Türkçe</p>
    </div>
  </template>
</template>
