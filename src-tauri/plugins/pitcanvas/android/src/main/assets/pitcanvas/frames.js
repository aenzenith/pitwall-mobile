// Runs in every frame of a canvas's web view before anything of the frame's own, a frame the canvas
// makes itself too (`PitcanvasPlugin.kt`). The desktop's `src-tauri/src/canvas/frames.js` without what
// is its window's: a change there comes here by hand.
(() => {
  // WebRTC goes past `connect-src`.
  for (const name of ["RTCPeerConnection", "webkitRTCPeerConnection"]) {
    try {
      delete window[name];
      if (window[name] !== undefined) Object.defineProperty(window, name, { value: undefined, configurable: false, writable: false });
    } catch {}
  }
  // A `preconnect` or `dns-prefetch` link goes past every policy the moment it is in the document (a
  // name looked up, a connection opened, nothing sent on it), so its `rel` is spoilt before it gets
  // there; the canvas's own file is served without them by the Mac. A page set on it can still
  // find a way to write one: this makes it rare, not impossible.
  const spoil = (text) => String(text).replace(/preconnect/gi, "xreconnect").replace(/dns-prefetch/gi, "xns-prefetch");
  const clean = (html) => (html === null || html === undefined ? html : String(html).replace(/<link\b[^>]*>/gi, spoil));
  const setter = (proto, name, fix) => {
    const held = proto && Object.getOwnPropertyDescriptor(proto, name);
    if (!held?.set) return;
    Object.defineProperty(proto, name, {
      ...held,
      set(value) {
        held.set.call(this, fix(value));
      },
    });
  };
  const method = (proto, name, fix) => {
    const held = proto?.[name];
    if (typeof held !== "function") return;
    proto[name] = function (...given) {
      return held.apply(this, fix(given, this));
    };
  };
  setter(HTMLLinkElement.prototype, "rel", spoil);
  const rels = new WeakSet();
  const listed = Object.getOwnPropertyDescriptor(HTMLLinkElement.prototype, "relList");
  if (listed?.get)
    Object.defineProperty(HTMLLinkElement.prototype, "relList", {
      ...listed,
      get() {
        const list = listed.get.call(this);
        rels.add(list);
        return list;
      },
    });
  for (const name of ["add", "replace", "toggle"]) method(DOMTokenList.prototype, name, (given, on) => (rels.has(on) ? given.map((each) => (typeof each === "string" ? spoil(each) : each)) : given));
  setter(HTMLIFrameElement.prototype, "srcdoc", clean);
  setter(Element.prototype, "innerHTML", clean);
  setter(Element.prototype, "outerHTML", clean);
  setter(ShadowRoot.prototype, "innerHTML", clean);
  method(Element.prototype, "insertAdjacentHTML", ([where, html, ...rest]) => [where, clean(html), ...rest]);
  method(Element.prototype, "setHTMLUnsafe", ([html, ...rest]) => [clean(html), ...rest]);
  method(Range.prototype, "createContextualFragment", ([html, ...rest]) => [clean(html), ...rest]);
  method(Document.prototype, "write", (given) => given.map(clean));
  method(Document.prototype, "writeln", (given) => given.map(clean));
  method(Element.prototype, "setAttribute", ([name, value, ...rest], on) => {
    const what = String(name).toLowerCase();
    if (what === "rel" && on instanceof HTMLLinkElement) return [name, spoil(value), ...rest];
    if (what === "srcdoc") return [name, clean(value), ...rest];
    return [name, value, ...rest];
  });
})();
