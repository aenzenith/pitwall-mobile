import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { fileURLToPath } from "node:url";

// `@pw` is the phone's copy of the desktop app's HUD kit and the few components it draws with
// (`src/pw`, laid out as the desktop's `src`): the phone keeps its own and needs no other tree.
const pw = fileURLToPath(new URL("./src/pw", import.meta.url));
const host = process.env.TAURI_DEV_HOST;

export default defineConfig({
  plugins: [vue()],
  clearScreen: false,
  resolve: {
    alias: { "@pw": pw },
  },
  server: {
    port: 1460,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: "ws", host, port: 1461 } : undefined,
    watch: { ignored: ["**/src-tauri/**"] },
  },
});
