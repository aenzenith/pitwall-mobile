<script setup lang="ts">
const N = 29; let seed = 9137;
const r = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const cells: [number, number][] = [];
const fin = (x: number, y: number, fx: number, fy: number) => { const dx = x - fx, dy = y - fy; if (dx < 0 || dy < 0 || dx > 6 || dy > 6) return null; return dx === 0 || dy === 0 || dx === 6 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4); };
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  let v: boolean | null = null;
  for (const [fx, fy] of [[0, 0], [N - 7, 0], [0, N - 7]]) { const f = fin(x, y, fx, fy); if (f !== null) v = f; }
  if (v === null) { if ((x < 8 && y < 8) || (x > N - 9 && y < 8) || (x < 8 && y > N - 9)) v = false; else if (y === 6) v = x % 2 === 0; else if (x === 6) v = y % 2 === 0; else v = r() > 0.52; }
  if (v) cells.push([x, y]);
}
defineProps<{ size?: number }>();
</script>
<template>
  <svg :width="size ?? 150" :height="size ?? 150" viewBox="-2 -2 33 33" shape-rendering="crispEdges" style="background:#fff;border-radius:6px"><rect v-for="([x, y], i) in cells" :key="i" :x="x" :y="y" width="1" height="1" fill="#0b0d12" /></svg>
</template>
