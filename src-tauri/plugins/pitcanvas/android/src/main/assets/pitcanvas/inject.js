// Runs in a canvas before anything of the canvas's own (`PitcanvasPlugin.kt`). It stands in for the
// storage a page with no origin lacks and marks the picked boards. It speaks to the app over the one
// port the app hands it, and says only that a board or a link was pressed, or how far it scrolled:
// the app believes none of it (`src/lib/canvas.ts`). The desktop's `src-tauri/src/canvas/inject.js`
// without its keys, its scroll bar and its pointer.
(() => {
  const own = document.currentScript;
  const storage = () => {
    const kept = new Map();
    return {
      getItem: (key) => (kept.has(String(key)) ? kept.get(String(key)) : null),
      setItem: (key, value) => void kept.set(String(key), String(value)),
      removeItem: (key) => void kept.delete(String(key)),
      clear: () => kept.clear(),
      key: (at) => [...kept.keys()][at] ?? null,
      get length() {
        return kept.size;
      },
    };
  };
  for (const name of ["localStorage", "sessionStorage"]) {
    try {
      Object.defineProperty(window, name, { value: storage(), configurable: true });
    } catch {}
  }

  const page = document.documentElement;
  // A picture that names its size and is then made wider or narrower alone keeps its shape: its
  // `height` held it at the old one and it was drawn stretched. Any height the canvas's own styles
  // give wins, in a layer of theirs too: this one is named before them all.
  const shape = document.createElement("style");
  shape.textContent = `@layer __pitwall{:where(img[width][height]:not([style*="object-fit"])){height:auto}}`;
  (document.head || page).append(shape);

  let port = null;
  const say = (message) => port?.postMessage(JSON.stringify(message));

  let anchors = [];
  const boxes = new Map();
  const find = (id) => document.getElementById(id);
  const layer = () => {
    let held = document.getElementById("__pitwall");
    if (!held) {
      held = document.createElement("div");
      held.id = "__pitwall";
      held.style.cssText = "all:initial;position:absolute;left:0;top:0;width:0;height:0;z-index:2147483000;pointer-events:none";
      page.append(held);
    }
    return held;
  };
  const GLOW = 12;
  const corner = (x, y) => {
    const mark = document.createElement("i");
    mark.style.cssText = `position:absolute;${x}:${-GLOW}px;${y}:${-GLOW}px;padding:${GLOW}px;filter:drop-shadow(0 0 1px rgba(10,16,28,.8)) drop-shadow(0 0 3px rgba(150,190,255,.8))`;
    const lines = document.createElement("i");
    lines.style.cssText = `display:block;width:16px;height:16px;border:0 solid #fff;border-${x}-width:2px;border-${y}-width:2px`;
    mark.append(lines);
    return mark;
  };
  const frame = (key, board) => {
    let box = boxes.get(key);
    if (!box) {
      box = document.createElement("div");
      box.append(corner("left", "top"), corner("right", "top"), corner("left", "bottom"), corner("right", "bottom"));
      layer().append(box);
      boxes.set(key, box);
    }
    const at = board.getBoundingClientRect();
    box.style.cssText = `position:absolute;left:${at.left + scrollX - 9}px;top:${at.top + scrollY - 9}px;width:${at.width + 18}px;height:${at.height + 18}px`;
  };
  const draw = () => {
    const keep = new Set();
    for (const anchor of anchors) {
      const board = anchor.on && find(anchor.id);
      if (!board) continue;
      const key = `${anchor.q}/${anchor.o}`;
      keep.add(key);
      frame(key, board);
    }
    for (const [key, box] of boxes) {
      if (keep.has(key)) continue;
      box.remove();
      boxes.delete(key);
    }
  };
  // The innermost board under the finger: one drawn inside another is its own.
  const under = (target) => {
    let best = null;
    for (const anchor of anchors) {
      const board = anchor.pick && find(anchor.id);
      if (board && board.contains(target) && (!best || best.board.contains(board))) best = { ...anchor, board };
    }
    return best;
  };

  let wanted = null;
  const heard = (event) => {
    let said = null;
    try {
      said = JSON.parse(event.data);
    } catch {}
    if (!said) return;
    if (said.t === "anchors" && Array.isArray(said.list)) {
      anchors = said.list;
      draw();
    } else if (said.t === "go") find(said.id)?.scrollIntoView({ behavior: said.still ? "instant" : "smooth", block: "center" });
    else if (said.t === "scroll") {
      // Still being read, it may not be that tall yet: it goes there again once it is.
      if (document.readyState !== "complete") wanted = said.y;
      scrollTo({ top: said.y, behavior: "instant" });
    }
  };
  // The app's port comes once the page shows, before any listener of the page's own hears of it.
  addEventListener("message", (event) => {
    if (event.data !== "pitwall-port" || !event.ports[0] || event.source) return;
    event.stopImmediatePropagation();
    // A page that is drawn and done at once is handed two: the app let go of the first.
    port = event.ports[0];
    port.onmessage = heard;
    say({ t: "ready" });
  });

  addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const link = target?.closest("a[href]");
    if (link) {
      const href = link.getAttribute("href") ?? "";
      event.preventDefault();
      if (href.startsWith("#")) {
        if (href.length > 1) find(decodeURIComponent(href.slice(1)))?.scrollIntoView({ behavior: "smooth" });
      } else say({ t: "link", url: String(link.href) });
      return;
    }
    // The canvas's own controls stay its own.
    if (!target || target.closest("button,input,select,textarea,label,summary")) return;
    const board = under(target);
    if (board && !String(getSelection())) say({ t: "pick", q: board.q, o: board.o });
  });
  let rolling;
  addEventListener(
    "scroll",
    () => {
      clearTimeout(rolling);
      rolling = setTimeout(() => say({ t: "scroll", y: scrollY }), 150);
    },
    { passive: true },
  );
  addEventListener("DOMContentLoaded", () => new ResizeObserver(draw).observe(page));
  addEventListener("touchstart", () => (wanted = null), { passive: true });
  addEventListener("load", () => {
    draw();
    if (wanted !== null) scrollTo({ top: wanted, behavior: "instant" });
    wanted = null;
  });
  own?.remove();
})();
