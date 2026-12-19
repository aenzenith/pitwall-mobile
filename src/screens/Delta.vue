<script setup lang="ts">
import Icon from "@pw/components/Icon.vue";
import ChatIcon from "@pw/window/chat/ChatIcon.vue";
import DeltaMark from "@pw/window/assistant/DeltaMark.vue";
import Nav from "../parts/Nav.vue";
defineProps<{ s: string }>();
</script>
<template>
  <div class="top">
    <DeltaMark :size="30" state="idle" />
    <div class="grow"><div class="ttl" style="font-size:19px">Delta</div><div class="sub">Claude · Opus · telefon konuşması</div></div>
    <button type="button" data-h="btn" data-quiet data-cut="4" style="width:40px;height:40px" aria-label="Geçmiş"><Icon name="clock" :size="18" /></button>
  </div>
  <div class="body" style="gap:10px">
    <div style="align-self:flex-end;max-width:80%" data-h="card" data-cut="6" class="pad"><span style="color:var(--strong)">Bugün neler bitti, ne bekliyor? Bekleyenleri toparla.</span></div>
    <div class="md" style="padding:2px 4px">
      <p>Bugün <b>4 kart</b> bitti, en çok kuzey-api'de çalışıldı. Şu an seni dört şey bekliyor:</p>
      <ul><li>kuzey-api'de Claude, <code>Bash</code> için izin istiyor.</li><li>odeme-gecidi'nde CI kırmızı, iki iade testi düşüyor.</li><li>mobil-panel'in kartı incelemede, testleri geçti.</li></ul>
    </div>
    <section data-h="card" data-tone="claude" data-cut="6" class="pad col" style="gap:6px">
      <div class="strong-t" style="font-weight:600">Delta bunları yapmak istiyor</div>
      <div data-h="list" style="margin:0 -6px">
        <div class="opt" data-h="row" style="align-items:flex-start"><span data-h="check" aria-checked="true" style="margin-top:2px"></span><span><span style="color:var(--strong)">Kırmızı CI'ı Claude'a ver</span><br><span class="hint mono">checkpoint_give · odeme-gecidi · Opus</span></span></div>
        <div class="opt" data-h="row" style="align-items:flex-start"><span data-h="check" aria-checked="true" style="margin-top:2px"></span><span><span style="color:var(--strong)">Giriş ekranı kartını Bitti'ye al</span><br><span class="hint mono">board_move · mobil-panel · İnceleme › Bitti</span></span></div>
      </div>
      <div class="row2" style="margin-top:4px"><button type="button" data-h="btn" data-cut="5" style="height:40px">Vazgeç</button><button type="button" data-h="btn" data-primary data-tone="claude" data-cut="5" style="height:40px"><Icon name="shield" :size="15" />Seçilenleri yap</button></div>
    </section>
    <div class="sp"></div>
    <div style="display:flex;gap:8px;align-items:center">
      <label data-h="field" class="fld" data-cut="5" style="flex:1"><input placeholder="Delta'ya yaz…" /></label>
      <button type="button" data-h="btn" data-cut="5" style="width:44px;height:44px;padding:0" aria-label="Sesle yaz"><ChatIcon name="mic" :size="18" /></button>
    </div>
  </div>
  <Nav on="delta" />
</template>
