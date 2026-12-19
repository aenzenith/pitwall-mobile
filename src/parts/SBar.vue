<script setup lang="ts">
defineProps<{ dim?: boolean }>();
</script>
<template>
  <div class="sbar" :style="dim ? 'opacity:.55' : ''">
    <span>09:41</span>
    <span class="ic">
      <svg width="16" height="12" viewBox="0 0 16 12"><path d="M8 11.5 0.8 4.2a10.2 10.2 0 0 1 14.4 0z" fill="currentColor" opacity=".9"/></svg>
      <svg width="16" height="12" viewBox="0 0 16 12"><rect x="0" y="8" width="3" height="4" rx=".6" fill="currentColor"/><rect x="4.3" y="5.5" width="3" height="6.5" rx=".6" fill="currentColor"/><rect x="8.6" y="3" width="3" height="9" rx=".6" fill="currentColor"/><rect x="12.9" y="0" width="3" height="12" rx=".6" fill="currentColor" opacity=".35"/></svg>
      <svg width="24" height="12" viewBox="0 0 24 12"><rect x=".5" y=".5" width="20" height="11" rx="3" fill="none" stroke="currentColor" opacity=".6"/><rect x="2" y="2" width="14" height="8" rx="1.6" fill="currentColor"/><rect x="21.5" y="4" width="1.8" height="4" rx=".8" fill="currentColor" opacity=".6"/></svg>
    </span>
  </div>
</template>
