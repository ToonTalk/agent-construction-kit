// The models that run on the computer (1.23.0): Gemma 4 E2B, run by the page on the graphics card (with a stand-in for
// Google's LiteRT-LM library and the browser's Cache Storage), and the browser's own model, named for the browser it is
// in: Gemini Nano in Chrome, Aion Instruct in Edge.
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
export default function (T, { modelWindow, pageWindow, HTML_PATH }) {
  const english = !/[\\/]sv[\\/]/.test(HTML_PATH);
  const EDGE_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0";
  const define = (o, k, v) => Object.defineProperty(o, k, { value: v, configurable: true, writable: true });
  // A stand-in for LiteRT-LM: it keeps what the kit asked for, and answers with the words of the last message.
  const fakeLiteRT = log => ({
    Backend: { GPU_ARTISAN: "artisan", GPU: "gpu" },
    Engine: { async create(opts) {
      log.engines.push(opts);
      return { async createConversation(cfg) {
        const conv = { cfg, cancelled: false, deleted: false };
        log.convs.push(conv);
        return {
          async sendMessage(msg) { log.busy++; log.most = Math.max(log.most, log.busy); conv.msg = msg; await new Promise(r => setTimeout(r, 15)); log.busy--; const words = typeof msg.content === "string" ? msg.content : msg.content.filter(c => c.type === "text").map(c => c.text).join(""); return { role: "assistant", content: [{ type: "text", text: "Gemma heard: " + words }] }; },
          cancel() { conv.cancelled = true; }, async delete() { conv.deleted = true; }
        };
      } };
    } }
  });
  // Cache Storage with the model already in one store (or none).
  const fakeCaches = (w, has) => {
    const stores = {};
    define(w, "caches", { async open(name) { stores[name] = stores[name] || new Map(has && has[name] ? [[has[name], { blob: async () => new w.Blob(["model"]) }]] : []); const m = stores[name]; return { async match(u) { return m.get(u) || undefined; }, async put(u, r) { if (r && r.arrayBuffer) await r.arrayBuffer(); m.set(u, r); } }; } });
    return stores;
  };
  const gemmaWindow = has => {
    const w = modelWindow();
    define(w.navigator, "gpu", {});
    const log = { engines: [], convs: [], busy: 0, most: 0 };
    const stores = fakeCaches(w, has);
    w.AK.Adapters.GEMMA.library = fakeLiteRT(log);
    return { w, log, stores, A: w.AK.Adapters };
  };
  const req = extra => Object.assign({ system: "SYS", messages: [{ role: "user", content: "a" }, { role: "assistant", content: "b" }, { role: "user", content: "hello" }], images: [], outputFields: [], replyKind: "prose", maxTokens: 500, meta: {} }, extra || {});

  T.test("Gemma 4 E2B: the system prompt and earlier turns go first, the picture goes with the message, and the trace says it ran in this page", ["Adapters"], async () => {
    const { log, A } = gemmaWindow({ "agent-kit-gemma": "https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm/resolve/main/gemma-4-E2B-it-gpu.litertlm" });
    const r = await A.makeAdapter({ connection: "gemma" }).call(req({ images: ["data:image/png;base64,QUJD"] }));
    const c = log.convs[0], pre = c.cfg.preface.messages, msg = c.msg, e = log.engines[0];
    return pre[0].role === "system" && pre[0].content === "SYS" && pre[1].role === "user" && pre[1].content === "a" && pre[2].role === "assistant" && pre[2].content === "b" &&
      msg.content[0].type === "image" && msg.content[0].data.type === "image/png" && msg.content[1].text === "hello" && c.deleted &&
      e.backend === "artisan" && e.visionBackend === "gpu" && e.mainExecutorSettings.maxNumImages === A.GEMMA.maxImages && r.text === "Gemma heard: hello" &&
      r.model === "gemma-4-e2b (in this page)" && /runs in this page, on this computer's graphics card/.test(r.endpoint) && r.request.message.content[0].data === "[PNG picture, shown as a thumbnail]" &&
      A.modelLabel("gemma", "") === "Gemma 4 E2B";
  });
  T.test("Gemma 4 E2B: the graphics card answers one call at a time, so calls at once wait their turn; one engine for all", ["Adapters"], async () => {
    const { log, A } = gemmaWindow({ "agent-kit-gemma": "https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm/resolve/main/gemma-4-E2B-it-gpu.litertlm" });
    const a = A.makeAdapter({ connection: "gemma" }), b = A.makeAdapter({ connection: "gemma" });
    const rs = await Promise.all([a.call(req()), b.call(req()), a.call(req({ messages: [{ role: "user", content: "third" }] }))]);
    return log.most === 1 && log.engines.length === 1 && log.convs.length === 3 && rs[2].text === "Gemma heard: third";
  });
  T.test("Gemma 4 E2B: not downloaded yet: a run never starts the 2.3 GB download, and says a grown-up does it in Settings", ["Adapters"], async () => {
    const { w, log, A } = gemmaWindow(null);
    let fetched = 0; w.fetch = async () => { fetched++; throw new Error("no"); };
    const before = await A.gemmaStatus();
    try { await A.makeAdapter({ connection: "gemma" }).call(req()); return false; }
    catch (e) { return before === "downloadable" && e.kind === "gemma" && /isn't on this computer yet/.test(e.message) && /Settings/.test(e.message) && /2\.3 GB/.test(e.message) && fetched === 0 && !log.engines.length && !!e.trace; }
  });
  T.test("Gemma 4 E2B: Test the connection downloads it once, with progress, into the browser's store; Harness Kit's copy on the same site counts too", ["Adapters"], async () => {
    const { w, stores, A } = gemmaWindow(null);
    for (const k of ["TransformStream", "ReadableStream", "Response"]) w[k] = globalThis[k];
    let fetched = 0;
    w.fetch = async () => { fetched++; return new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array(1000)); c.enqueue(new Uint8Array(1000)); c.close(); } }), { status: 200 }); };
    const seen = [];
    await A.gemmaPrepare(f => seen.push(f));
    const after = await A.gemmaStatus();
    await A.gemmaPrepare(() => {});   // already there: no second download
    const hk = gemmaWindow({ "harness-kit-gemma": A.GEMMA.url });
    return fetched === 1 && seen.length === 2 && seen[1] > seen[0] && stores["agent-kit-gemma"].has(A.GEMMA.url) && after === "available" && await hk.A.gemmaStatus() === "available";
  });
  T.test("Gemma 4 E2B: no WebGPU, no Gemma: its status says so, and getting it ready says why", ["Adapters"], async () => {
    const A = modelWindow().AK.Adapters;
    const s = await A.gemmaStatus();
    try { await A.gemmaPrepare(); return false; } catch (e) { return s === "none" && e.kind === "config" && /WebGPU/.test(e.message); }
  });

  // The browser's own model: Edge answers to the same API as Chrome, with Microsoft's model behind it.
  const edgeLM = (w, log) => define(w, "LanguageModel", {
    async availability() { return "available"; },
    async create(o) {   // Edge 158: a session that expects pictures can't start (tried 7 December 2026)
      log.push(o);
      if ((o.expectedInputs || []).some(x => x.type === "image")) throw new Error("The device is unable to create a session to run the model.");
      return { async prompt() { return "Edge answered."; }, destroy() {} };
    }
  });
  T.test("Edge: the built-in model is Aion Instruct; Test the connection works though it can't see; a picture gets a plain answer", ["Adapters"], async () => {
    const w = modelWindow();
    define(w.navigator, "userAgent", EDGE_UA);
    const log = []; edgeLM(w, log);
    const A = w.AK.Adapters, B = A.builtIn();
    await A.nanoPrepare(() => {});
    const r = await A.makeAdapter({ connection: "nano" }).call(req());
    let blind = null;
    try { await A.makeAdapter({ connection: "nano" }).call(req({ images: ["data:image/png;base64,QUJD"] })); } catch (e) { blind = e; }
    const chrome = modelWindow().AK.Adapters.builtIn();
    return B.model === "Aion Instruct" && B.browser === "Edge" && /edge:\/\/flags/.test(B.setup) && /Prompt API/.test(B.setup) && A.modelLabel("nano", "") === "Aion Instruct" &&
      r.model === "aion-instruct (built into Edge)" && /Aion Instruct runs inside Edge/.test(r.endpoint) && A.makeAdapter({ connection: "nano" }).label === "Aion Instruct (built into Edge)" &&
      blind && blind.kind === "cantsee" && /Aion Instruct can't look at pictures in Edge/.test(blind.message) && /Models row/.test(blind.message) &&
      chrome.model === "Gemini Nano" && chrome.browser === "Chrome";
  });
  T.test("Edge with the Prompt API off: the kit names Aion Instruct and gives Edge's own steps to turn it on", ["Adapters"], async () => {
    const w = modelWindow();
    define(w.navigator, "userAgent", EDGE_UA);
    try { await w.AK.Adapters.makeAdapter({ connection: "nano" }).call(req()); return false; }
    catch (e) { return e.kind === "config" && /Aion Instruct, the AI built into Edge, isn't turned on/.test(e.message) && /edge:\/\/flags/.test(e.message) && /restart Edge/.test(e.message); }
  });
  if (!english) return;   // the page tests below read the English words

  T.test("page in Edge: Settings, the chip, the question card's advice and warning, the guides and the safety lines all say Aion Instruct", ["Seeds"], async () => {
    const { w, errors } = await pageWindow({ before: w => { define(w.navigator, "userAgent", EDGE_UA); edgeLM(w, []); } });
    const ak = w.__ak;
    ak.app.settings.connection = "nano"; ak.app.activeId = "lost"; ak.renderAll();
    const chip = w.document.querySelector("#modeChip").textContent, card = w.document.querySelector(".qcard").textContent;
    ak.openSettings();
    const m = Array.from(w.document.querySelectorAll(".modal-body")).pop(), settings = m.textContent;
    m.querySelector('[data-act="guide"][data-id="learner"]').click();
    const learner = Array.from(w.document.querySelectorAll(".modal-body")).pop().textContent;
    m.querySelector('[data-act="guide"][data-id="teacher"]').click();
    const teacher = Array.from(w.document.querySelectorAll(".modal-body")).pop().textContent;
    return !errors.length && /Aion Instruct · in Edge/.test(chip) && /Something stronger than Aion Instruct/.test(card) && /The Drawer and the Finder are using Aion Instruct, a small model/.test(card) && !/Gemini Nano/.test(card) &&
      /Aion Instruct, built into Edge/.test(settings) && /can't see pictures/.test(settings) && /Aion Instruct \(free, built into Edge\)/.test(learner) &&
      /edge:\/\/flags/.test(teacher) && /Aion Instruct/.test(teacher) && /Gemini Nano, Aion Instruct and Gemma 4 E2B/.test(teacher) &&
      /Gemini Nano in Chrome, Aion Instruct in Edge/.test(teacher);
  });
  T.test("page: Gemma 4 E2B can be added as a model and chosen per agent in the Models row, with its download and speed said plainly", ["Seeds"], async () => {
    const { w, errors } = await pageWindow({ before: w => { define(w.navigator, "gpu", {}); fakeCaches(w, null); } });
    const ak = w.__ak;
    ak.openSettings();
    let m = Array.from(w.document.querySelectorAll(".modal-body")).pop();
    const offered = Array.from(m.querySelectorAll('input[name="conn"]')).find(i => i.value === "gemma");
    const about = offered && offered.closest("label").textContent;
    ak.app.settings.connection = "pretend"; ak.app.settings.extra = [{ connection: "gemma", model: "" }];
    ak.app.activeId = "secret"; ak.renderAll();
    await new Promise(r => setTimeout(r, 30));   // the store is asked whether it's downloaded
    ak.renderAll();
    const sel = w.document.querySelector('[data-bind="stage-model"]');
    const opts = Array.from(sel.options).map(o => o.textContent);
    sel.value = Array.from(sel.options).find(o => /Gemma/.test(o.textContent)).value;
    sel.dispatchEvent(new w.Event("change", { bubbles: true }));
    await new Promise(r => setTimeout(r, 10));
    const note = w.document.querySelector(".gemma-note");
    return !errors.length && !!offered && !offered.disabled && /2\.3 GB/.test(about) && /20 seconds/.test(about) && opts.indexOf("Gemma 4 E2B") >= 0 &&
      !!note && /first answer is slow/.test(note.querySelector("summary").textContent) && /isn't downloaded yet/.test(note.textContent) && /2\.3 GB/.test(note.textContent) && /about 20 seconds/.test(note.textContent) && /one agent at a time/.test(note.textContent) &&
      ak.adapterFor(ak.soc().agents.find(a => a.kind === "model" && !a.human)).id === "gemma";
  });
  const artifact = join(dirname(fileURLToPath(import.meta.url)), "..", "artifact", "agent-kit-claude-artifact.html");
  if (existsSync(artifact)) T.test("artifact build: no Gemma to choose (it would download 2.3 GB from another site), even where the graphics card could run it", ["Adapters"], async () => {
    const { w } = await pageWindow({ html: readFileSync(artifact, "utf8"), before: w => define(w.navigator, "gpu", {}) });
    w.__ak.openSettings();
    const m = Array.from(w.document.querySelectorAll(".modal-body")).pop();
    return !/Gemma/.test(m.textContent) && !m.querySelector('option[value="gemma"]');
  });
}
