import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "@pw/styles/tokens.css";
import "@pw/styles/night.css";
import "@pw/styles/hud.css";
import "./phone.css";

await Promise.all(['13px "Geist Variable"', '600 15px "Geist Variable"', '12px "Geist Mono Variable"'].map((f) => document.fonts.load(f, "Pitwall ➜ · … 0123 çğış")));
await document.fonts.ready;
document.documentElement.dataset.surface = "phone";
document.documentElement.dataset.platform = "linux";

const { createApp } = await import("vue");
const { mountBare } = await import("@pw/lib/hud/bare");
mountBare();

const query = new URLSearchParams(location.search);
const design = query.has("gallery") || query.has("s");
const root = design ? (await import("./Gallery.vue")).default : (await import("./App.vue")).default;
createApp(root).mount("#app");
