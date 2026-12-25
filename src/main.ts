import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "@pw/styles/tokens.css";
import "@pw/styles/night.css";
import "@pw/styles/hud.css";
import "./phone.css";

document.documentElement.dataset.surface = "phone";
document.documentElement.dataset.platform = "linux";

// Everything the first screen needs is asked for at once, beside its fonts.
const query = new URLSearchParams(location.search);
const design = query.has("gallery") || query.has("s");
const parts = Promise.all([import("vue"), import("./lib/road"), import("./lib/comfort"), design ? import("./Gallery.vue") : import("./App.vue")]);

await Promise.all(['13px "Geist Variable"', '600 15px "Geist Variable"', '12px "Geist Mono Variable"'].map((f) => document.fonts.load(f, "Pitwall ➜ · … 0123 çğış")));
await document.fonts.ready;

const [{ createApp }, { mountRoad }, { followComfort }, { default: root }] = await parts;
followComfort();
mountRoad();
createApp(root).mount("#app");
