<script setup lang="ts">
import Icon from "@pw/components/Icon.vue";
import AgentMark from "@pw/components/AgentMark.vue";
import Nav from "../parts/Nav.vue";
import Conn from "../parts/Conn.vue";
defineProps<{ s: string }>();
</script>
<template>
  <div class="top">
    <div class="grow"><div class="ttl">Genel bakış</div><div class="sub">MacBook Pro · 7 proje</div></div>
    <Conn :via="s === 'home-tail' ? 'tail' : 'lan'" />
    <button type="button" data-h="btn" data-quiet data-cut="4" style="width:40px;height:40px;position:relative"><Icon name="settings" :size="19" /><span v-if="s === 'upd-y1-home'" data-h="dot" data-tone="run" style="position:absolute;top:7px;right:7px"></span></button>
  </div>
  <div class="body">
    <section v-if="s === 'upd-y2'" data-h="card" data-cut="6" style="display:flex;gap:10px;align-items:center;padding:8px 8px 8px 14px">
      <span class="run-t"><Icon name="download" :size="18" /></span>
      <span style="flex:1;min-width:0"><span class="strong-t" style="font-weight:600;font-size:13.5px">Pitwall 1.1.0 hazır</span><br /><span class="hint">16 MB · eşleşme bozulmaz</span></span>
      <button type="button" data-h="btn" data-primary data-cut="4" style="height:34px;padding:0 14px">Güncelle</button>
      <button type="button" data-h="btn" data-quiet data-cut="4" style="width:34px;height:34px" aria-label="Kapat"><Icon name="close" :size="15" /></button>
    </section>
    <section v-if="s !== 'home-calm'" data-h="card" data-tone="claude" data-cut="6" class="pad" style="padding:8px 6px 6px">
      <div class="lbl" style="padding:4px 8px 6px"><span style="display:flex;gap:8px;align-items:center"><span data-h="dot" data-tone="claude" data-pulse></span>Seni bekleyenler</span><b>4</b></div>
      <div data-h="list">
        <div class="r" data-h="row"><span class="mk"><AgentMark agent="claude" :size="15" /></span><span class="tx"><span class="nm">KDV düzeltmesi</span><span class="ln"><span class="pj">kuzey-api</span> · <span class="claude-t">İzin istiyor · Bash</span></span></span><span class="mt2"><span class="mt">2 dk</span><span class="pl">Sekme</span></span></div>
        <div class="r" data-h="row"><span class="mk"><AgentMark agent="codex" :size="15" /></span><span class="tx"><span class="nm">Numaralandırma</span><span class="ln"><span class="pj">fatura-servis</span> · <span class="codex-t">Soru soruyor</span></span></span><span class="mt2"><span class="mt">6 dk</span><span class="pl">Sohbet</span></span></div>
        <div class="r" data-h="row"><span class="mk"><AgentMark agent="claude" :size="15" /></span><span class="tx"><span class="nm">Giriş ekranı kayması</span><span class="ln"><span class="pj">mobil-panel</span> · Bitti · son sözünü oku</span></span><span class="mt2"><span class="mt">11 dk</span><span class="pl">Sekme</span></span></div>
        <div class="r" data-h="row"><span class="mk bad-t"><Icon name="flag" :size="16" /></span><span class="tx"><span class="nm">odeme-gecidi</span><span class="ln bad-t">CI kırmızı · test (8.3)</span></span><span class="mt">24 dk</span></div>
      </div>
    </section>
    <section v-else data-h="card" data-cut="6" class="pad" style="display:flex;gap:12px;align-items:center">
      <span class="run-t"><Icon name="check" :size="20" /></span>
      <div><div class="strong-t" style="font-weight:600">Seni bekleyen bir şey yok</div><p class="p s" style="margin-top:2px">Bir ajan izin isteyince ya da işini bitirince burada görünür.</p></div>
    </section>

    <div class="lbl"><span>Yolda</span><b>2</b></div>
    <section data-h="card" data-cut="6" style="padding:4px 6px">
      <div data-h="list">
        <div class="r" data-h="row"><span class="mk"><span data-h="dot" data-tone="claude" data-state="work" data-agent="claude"></span></span><span class="tx"><span class="nm">Rapor ekranına tarih filtresi</span><span class="ln"><span class="pj">stok-takip</span> · <span class="ci"><Icon name="board" :size="12" /></span>Çalışıyor</span></span><span class="mt2"><span class="mt claude-t">18:42</span><span class="pl">Sekme</span></span></div>
        <div class="r" data-h="row"><span class="mk"><span data-h="dot" data-tone="codex" data-state="work" data-agent="codex"></span></span><span class="tx"><span class="nm">Rol izinleri tablosu göçü</span><span class="ln"><span class="pj">admin-panel</span> · Çalışıyor</span></span><span class="mt2"><span class="mt codex-t">04:10</span><span class="pl">VS Code</span></span></div>
      </div>
    </section>

    <div class="lbl"><span>Yakıt</span><b>3 dk önce</b></div>
    <section data-h="card" data-cut="6" style="padding:8px 12px">
      <div class="fuelrow"><span class="who"><AgentMark agent="claude" :size="13" />5 sa</span><span data-h="bar" data-max="100" data-v="42" data-tone="claude"></span><span class="v">%42</span></div>
      <div class="fuelrow"><span class="who"><AgentMark agent="claude" :size="13" />Hafta</span><span data-h="bar" data-max="100" data-v="61" data-tone="claude"></span><span class="v">%61</span></div>
      <div class="fuelrow"><span class="who"><AgentMark agent="codex" :size="13" />Hafta</span><span data-h="bar" data-max="100" data-v="18" data-tone="codex"></span><span class="v">%18</span></div>
    </section>

    <section data-h="card" data-cut="6" style="padding:2px 6px">
      <div data-h="list">
      <div class="r" data-h="row" style="min-height:46px"><span class="mk faint-t"><Icon name="server" :size="16" /></span><span class="tx"><span class="nm" style="font-size:13.5px">Sunucular</span><span class="ln">3 çalışıyor · <span class="bad-t">mobil-panel düştü</span></span></span><span class="chev"><Icon name="chevron" :size="16" /></span></div>
      <div class="r" data-h="row" style="min-height:46px"><span class="mk lap-t"><Icon name="laps" :size="16" /></span><span class="tx"><span class="nm" style="font-size:13.5px">Turlar</span><span class="ln">5 iş · <span class="lap-t">1 çalışıyor</span> · 1 yeni sonuç</span></span><span class="chev"><Icon name="chevron" :size="16" /></span></div>
      <div class="r" data-h="row" style="min-height:46px"><span class="mk faint-t"><Icon name="clock" :size="16" /></span><span class="tx"><span class="nm" style="font-size:13.5px">Bugün 5 sa 40 dk</span><span class="ln">1,8 M token · ≈ 41 $</span></span><span class="chev"><Icon name="chevron" :size="16" /></span></div>
      </div>
    </section>
  </div>
  <Teleport to="#ov">
  <div v-if="s === 'home-toast'" class="toast" data-hroot="menu" data-h="pane" data-cut="6"><span data-h="dot" data-tone="run"></span><span class="tx"><b class="strong-t">kuzey-api</b> · Bash'e bir kez izin verildi.<br><span class="hint">Mac'te iz bırakıldı.</span></span></div>
  </Teleport>
  <Nav on="home" />
</template>
