<script setup lang="ts">
import Icon from "@pw/components/Icon.vue";
import AgentMark from "@pw/components/AgentMark.vue";
import Nav from "../parts/Nav.vue";
import Back from "../parts/Back.vue";
defineProps<{ s: string }>();
</script>
<template>
  <template v-if="s === 'laps'">
    <Back title="Turlar" sub="5 iş · 1'i şu an çalışıyor" />
    <div class="body">
      <section data-h="card" data-tone="lap" data-cut="6" class="pad col" style="gap:8px">
        <div style="display:flex;align-items:center;gap:9px"><span data-h="dot" data-tone="lap" data-pulse></span><span class="strong-t" style="font-weight:600;flex:1">Gece bağımlılık taraması</span><span class="mono lap-t" style="font-size:12.5px">02:15</span></div>
        <p class="p s">pazarlama-sitesi · Claude · arka planda, yalnız okur</p>
        <div class="row2"><button type="button" data-h="btn" data-cut="5" style="height:38px">Sonucu izle</button><button type="button" data-h="btn" data-tone="bad" data-cut="5" style="height:38px"><Icon name="stop" :size="14" />Durdur</button></div>
      </section>
      <section data-h="card" data-cut="6" style="padding:4px 6px">
        <div data-h="list">
          <div class="r" data-h="row" style="min-height:58px"><span class="mk"><AgentMark agent="codex" :size="14" /></span><span class="tx"><span class="nm">PR özetini çıkar</span><span class="ln">Her 30 dk · sonraki 10:00</span></span><span style="display:flex;gap:6px;align-items:center"><span data-h="dot" data-tone="claude"></span><span class="mt">Yeni sonuç</span></span></div>
          <div class="r" data-h="row" style="min-height:58px"><span class="mk faint-t"><Icon name="terminal" :size="15" /></span><span class="tx"><span class="nm">Yedek kontrolü</span><span class="ln">Her saat · betik</span></span><span class="mt bad-t">Başarısız</span></div>
          <div class="r" data-h="row" style="min-height:58px"><span class="mk"><AgentMark agent="claude" :size="14" /></span><span class="tx"><span class="nm">Sabah özeti</span><span class="ln">Hafta içi 08:30 · dolumda</span></span><span class="mt">Sessiz</span></div>
          <div class="r" data-h="row" style="min-height:58px;opacity:.7"><span class="mk faint-t"><Icon name="pause" :size="15" /></span><span class="tx"><span class="nm">Haftalık rapor</span><span class="ln">Cuma 17:00 · duraklatıldı</span></span><button type="button" data-h="btn" data-cut="5" style="height:34px">Sürdür</button></div>
        </div>
      </section>
      <p class="hint" style="padding:0 6px">Telefon yeni tur yazmaz ve betik değiştirmez. Bir işi duraklatır, sürdürür ya da şimdi çalıştırır.</p>
    </div>
    <Nav on="home" />
  </template>

  <template v-else-if="s === 'lap'">
    <Back title="PR özetini çıkar" sub="fatura-servis · Codex · her 30 dk" />
    <div class="body">
      <div class="row2"><button type="button" class="big" data-h="btn" data-primary data-cut="6"><Icon name="play" :size="15" />Şimdi çalıştır</button><button type="button" class="big" data-h="btn" data-cut="6"><Icon name="pause" :size="15" />Duraklat</button></div>
      <div class="lbl"><span>Son sonuç</span><b>09:30 · 1 dk 48 sn</b></div>
      <section data-h="card" data-cut="6" class="pad md">
        <p><b>3 açık PR</b> var, ikisi incelemeni bekliyor.</p>
        <ul><li><b>#58 Fatura numarası biçimi:</b> testler geçti, 1 onay var.</li><li><b>#57 PDF dökümü:</b> CI kırmızı, <code>test (8.3)</code> düşüyor.</li><li><b>#55 Bağımlılık güncellemesi:</b> bekliyor.</li></ul>
        <p style="margin:0">Dünden beri yeni yorum gelmedi.</p>
      </section>
      <div class="lbl"><span>Son koşular</span></div>
      <section data-h="card" data-cut="6" style="padding:2px 6px">
        <div data-h="list">
          <div class="r" data-h="row" style="min-height:42px"><span class="mk"><span data-h="dot" data-tone="run"></span></span><span class="tx"><span class="ln" style="color:var(--ink)">09:30 · bitti</span></span><span class="mt">1 dk 48 sn</span></div>
          <div class="r" data-h="row" style="min-height:42px"><span class="mk"><span data-h="dot" data-tone="idle"></span></span><span class="tx"><span class="ln" style="color:var(--ink)">09:00 · sessiz, sonuç aynı</span></span><span class="mt">1 dk 12 sn</span></div>
          <div class="r" data-h="row" style="min-height:42px"><span class="mk"><span data-h="dot" data-tone="bad"></span></span><span class="tx"><span class="ln" style="color:var(--ink)">08:30 · yakıt sınırında atlandı</span></span><span class="mt">—</span></div>
        </div>
      </section>
    </div>
  </template>
</template>
