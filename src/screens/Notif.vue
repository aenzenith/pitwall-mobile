<script setup lang="ts">
import PitwallGlyph from "@pw/components/PitwallGlyph.vue";
defineProps<{ s: string }>();
</script>
<template>
  <div style="position:absolute;inset:0;background:radial-gradient(90% 60% at 30% 20%,#1c2b45 0%,#0c1220 55%,#05070b 100%);z-index:3;font-family:Roboto,'Geist Variable',sans-serif">
    <div style="text-align:center;margin-top:92px;color:#e8eaed;font-size:84px;font-weight:300;letter-spacing:-2px;line-height:1">09<br>41</div>
    <div style="text-align:center;color:#c4c7cc;font-size:15px;margin-top:14px">Cumartesi, 19 Aralık</div>
    <div style="position:absolute;left:12px;right:12px;top:400px;display:flex;flex-direction:column;gap:8px">
      <template v-if="s === 'notif'">
      <div style="background:rgba(40,44,52,.92);border-radius:22px;padding:14px 16px;display:flex;gap:12px">
        <span style="width:34px;height:34px;border-radius:50%;background:#14171d;color:#f0f2f5;display:flex;align-items:center;justify-content:center;flex:none"><PitwallGlyph :size="18" /></span>
        <div style="flex:1;min-width:0"><div style="font-size:12px;color:#a8adb5">Pitwall · şimdi</div><div style="color:#eceef1;font-size:15px;font-weight:500;margin-top:2px">Pitwall'dan 2 yeni bildirim var</div><div style="color:#c4c7cc;font-size:14px">Ne olduğunu görmek için Pitwall'ı aç.</div></div>
      </div>
      </template>
      <template v-else>
      <div style="background:rgba(40,44,52,.92);border-radius:22px;padding:14px 16px;display:flex;gap:12px">
        <span style="width:34px;height:34px;border-radius:50%;background:#14171d;color:#f0f2f5;display:flex;align-items:center;justify-content:center;flex:none"><PitwallGlyph :size="18" /></span>
        <div style="flex:1;min-width:0"><div style="font-size:12px;color:#a8adb5">Pitwall · şimdi</div><div style="color:#eceef1;font-size:15px;font-weight:500;margin-top:2px">kuzey-api</div><div style="color:#c4c7cc;font-size:14px">Claude izin istiyor (Bash).</div></div>
      </div>
      <div style="background:rgba(40,44,52,.92);border-radius:22px;padding:14px 16px;display:flex;gap:12px">
        <span style="width:34px;height:34px;border-radius:50%;background:#14171d;color:#f0f2f5;display:flex;align-items:center;justify-content:center;flex:none"><PitwallGlyph :size="18" /></span>
        <div style="flex:1;min-width:0"><div style="font-size:12px;color:#a8adb5">Pitwall · 24 dk</div><div style="color:#eceef1;font-size:15px;font-weight:500;margin-top:2px">odeme-gecidi</div><div style="color:#c4c7cc;font-size:14px">CI kırmızıya döndü.</div></div>
      </div>
      </template>
    </div>
    <div style="position:absolute;left:0;right:0;bottom:40px;text-align:center;color:#8b9099;font-size:12px">{{ s === 'notif' ? 'Android kilit ekranı · varsayılan' : 'Android kilit ekranı · adlar açıkken' }}</div>
  </div>
</template>
