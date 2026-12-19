import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

// The phone app draws with Pitwall's own HUD kit and components: they are read from the desktop
// app's tree beside this one (`../pitwall/src`), never copied, so both apps keep one kit.
const pitwall = process.env.PITWALL_SRC ?? resolve(fileURLToPath(new URL(".", import.meta.url)), "../pitwall/src");
const host = process.env.TAURI_DEV_HOST;

export default defineConfig({
  plugins: [vue()],
  clearScreen: false,
  resolve: {
    alias: { "@pw": pitwall },
    // The desktop tree's files import Vue and Tauri from its own node_modules: one copy of each.
    dedupe: ["vue", "@tauri-apps/api", "@xterm/xterm"],
  },
  server: {
    port: 1460,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: "ws", host, port: 1461 } : undefined,
    fs: { allow: [".", pitwall] },
    watch: { ignored: ["**/src-tauri/**"] },
  },
});
