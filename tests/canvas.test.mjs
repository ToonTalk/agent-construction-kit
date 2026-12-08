// The Gemini Canvas copy (tools/build-canvas.mjs): built here, into a temporary folder, from the page as it is now. Every
// change must find its text exactly once; the copy uses Gemini with no key (pictures included), and has no Gemma at all.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
export default function (T, { pageWindow, HTML, HTML_PATH }) {
  if (!/index\.html$/.test(HTML_PATH) || /[\\/]sv[\\/]/.test(HTML_PATH)) return;   // the copy is made from the English page only
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const dir = mkdtempSync(join(tmpdir(), "ak-canvas-"));
  const build = (out, src) => execFileSync("node", [join(root, "tools", "build-canvas.mjs"), out], { env: Object.assign({}, process.env, src ? { AK_CANVAS_SRC: src } : {}), stdio: ["ignore", "pipe", "pipe"] }).toString();
  let built = null;
  const copy = () => { if (!built) { const out = join(dir, "canvas.html"); const said = build(out); built = { said, html: readFileSync(out, "utf8") }; } return built; };
  // A stand-in for what Canvas does: Google's API address with an empty key answers, except for the first model name,
  // which it refuses (as a real Canvas did on 6 December 2026), so the copy has to try the next.
  const gemini = w => {
    const asked = [];
    w.fetch = async (url, opts) => {
      const body = JSON.parse(opts.body), model = (/models\/([^:]+):/.exec(url) || [])[1];
      asked.push({ url, model, headers: opts.headers || {}, body });
      const reply = (status, json) => ({ ok: status === 200, status, text: async () => JSON.stringify(json) });
      if (!/generativelanguage\.googleapis\.com/.test(url)) return reply(404, { error: { message: "not here" } });
      if (model === "gemini-3-flash-preview") return reply(403, { error: { message: "Permission denied" } });
      const sys = ((body.systemInstruction || {}).parts || [{}])[0].text || "";
      const words = body.contents.map(c => c.parts.map(x => x.text || "").join("")).join("\n");
      const text = /"ok": true/.test(sys) ? '{"ok": true}' : /pong/.test(words) ? "pong" : /What color/.test(words) ? "Red." : /- guess \(/.test(sys) ? 'I guess 7.\n{"guess": 7}' : /Logo/.test(sys) ? "REPEAT 4 [FORWARD 60 RIGHT 90]" : "A square, drawn in black.";
      return reply(200, { candidates: [{ content: { parts: [{ text }] } }] });
    };
    return asked;
  };
  let asked = [];   // what the page sent to Gemini, in the page booted last
  const boot = async (opts = {}) => pageWindow({ html: copy().html, storage: opts.storage, before: w => { asked = gemini(w); } });

  T.test("Canvas copy: it builds from the page, every change matching its text exactly once; a change it doesn't understand stops it", ["Adapters"], async () => {
    const { said } = copy();
    const n = +((/(\d+) changes, each matched once/.exec(said) || [])[1] || 0);
    // A page where one anchor is there twice: the build must refuse, not guess.
    const twice = join(dir, "twice.html");
    writeFileSync(twice, HTML.replace("<title>Agent Kit</title>", "<title>Agent Kit</title><title>Agent Kit</title>"));
    let refused = "";
    try { build(join(dir, "broken.html"), twice); } catch (e) { refused = String(e.stderr || e.message); }
    return n >= 30 && /title: expected the text once, found it 2 times/.test(refused);
  });
  T.test("Canvas copy: minified, under 950 KB, with the Canvas title, and no Gemma anywhere: no code, no download address, no choice, no guide row", ["Adapters"], async () => {
    const { html } = copy();
    const { w, errors } = await boot();
    const ak = w.__ak;
    ak.openSettings();
    const m = Array.from(w.document.querySelectorAll(".modal-body")).pop();
    const conns = Array.from(m.querySelectorAll('input[name="conn"]')).map(i => i.value);
    const adds = Array.from(m.querySelectorAll('[data-bind="add-conn"] option')).map(o => o.value).filter(Boolean);
    const helper = w.AK.Helper.helperRequest(ak.soc(), [], "which model?", [], { available: ["Gemini, no key"], uses: {} }).system;
    return !errors.length && Buffer.byteLength(html) < 950000 && !/SECTION: /.test(html) && w.document.title === "Agent Kit (Gemini Canvas copy)" &&
      !/huggingface|litert/i.test(html) && conns.join() === "canvas,nano,gemini" && adds.indexOf("gemma") < 0 && adds.indexOf("canvas") >= 0 &&
      !/Gemma/.test(m.textContent) && /Gemini Canvas copy of Agent Kit/.test(m.textContent) && !!m.querySelector('[data-act="frame-check"]') &&
      w.AK.Adapters.makeAdapter({ connection: "gemma" }).id === "none" && !/Gemma/.test(helper) && /Gemini Canvas copy/.test(helper) &&
      ["learner", "teacher"].every(id => { const b = m.querySelector('[data-act="guide"][data-id="' + id + '"]'); if (!b) return false; b.click(); const g = Array.from(w.document.querySelectorAll(".modal-body")).pop(); return g !== m && /Gemini/.test(g.textContent) && !/Gemma/.test(g.textContent); });
  });
  T.test("Canvas copy: the agents use Gemini with no key: an empty key, no key header, the picture inside the request, a refused model passed over", ["Adapters"], async () => {
    const { w } = await boot();
    const ak = w.__ak;
    const a = ak.getAdapter();
    const r = await a.call({ system: "SYS", messages: [{ role: "user", content: "What is in the picture?" }], images: ["data:image/png;base64,QUJD"], outputFields: [], replyKind: "prose", maxTokens: 300, meta: {} });
    const n = asked.length;
    await a.call({ system: "SYS", messages: [{ role: "user", content: "Again." }], images: [], outputFields: [], replyKind: "prose", maxTokens: 300, meta: {} });
    const first = asked[0], ok = asked[1], again = asked[n];
    const parts = ok.body.contents[0].parts;
    const chip = w.document.querySelector("#modeChip").textContent;
    return ak.app.settings.connection === "canvas" && a.id === "canvas" && first.model === "gemini-3-flash-preview" && ok.model === "gemini-2.5-flash-preview-09-2025" &&
      asked.every(x => /:generateContent\?key=$/.test(x.url) && !x.headers["x-goog-api-key"]) && parts[0].inline_data && parts[0].inline_data.data === "QUJD" && parts[1].text === "What is in the picture?" &&
      ok.body.systemInstruction.parts[0].text === "SYS" && r.model === "gemini-2.5-flash-preview-09-2025 (no key)" && /\(no key\)$/.test(r.endpoint) &&
      asked.length === n + 1 && again.model === "gemini-2.5-flash-preview-09-2025" && /Gemini · no key/.test(chip);
  });
  T.test("Canvas copy: a whole Telephone run with Gemini, no key, and the trace names it", ["Engine"], async () => {
    const { w } = await boot();
    const ak = w.__ak;
    ak.app.activeId = "telephone"; ak.app.settings.speed = "instant"; ak.renderAll();
    const rec = await ak.runNow();
    const calls = rec.api.run.trace.filter(e => e.kind === "activation" && e.call);
    return rec.api.run.status === "done" && calls.length >= 4 && calls.every(e => /\(no key\)$/.test(e.call.model)) && asked.every(x => /\?key=$/.test(x.url)) && calls.some(e => /Describer/.test(e.agentName || e.agentId || "")) &&
      /no key/.test(w.document.querySelector("#colRight").textContent);
  });
  T.test("Canvas copy: settings saved by the full version (Gemma, a key-only provider) become Gemini with no key", ["Adapters"], async () => {
    const full = await pageWindow({});
    const fa = full.w.__ak;
    fa.app.settings.connection = "gemma";
    fa.app.settings.extra = [{ connection: "gemma", model: "" }, { connection: "nano", model: "" }, { connection: "anthropic", model: "claude-haiku-5-5" }];
    await fa.saveNow();
    const storage = {};
    for (let i = 0; i < full.w.localStorage.length; i++) { const k = full.w.localStorage.key(i); storage[k] = full.w.localStorage.getItem(k); }
    const { w } = await boot({ storage });
    const st = w.__ak.app.settings;
    return st.connection === "canvas" && st.extra.map(x => x.connection).join() === "nano" && w.__ak.modelRefs().every(r => r.connection !== "gemma");
  });
  T.test("Canvas copy: the frame check asks each model with no key, shows a picture, and writes a report to copy", ["Adapters"], async () => {
    const { w } = await boot();
    w.__ak.openSettings();
    w.document.querySelector('[data-act="frame-check"]').click();
    for (let i = 0; i < 50 && !/In short/.test((w.document.querySelector("#frameReport") || {}).value || ""); i++) await new Promise(r => setTimeout(r, 40));
    const report = (w.document.querySelector("#frameReport") || {}).value || "";
    rmSync(dir, { recursive: true, force: true });
    return /\[no\] Gemini with no key, as gemini-3-flash-preview/.test(report) && /\[yes\] Gemini with no key, as gemini-2\.5-flash-preview-09-2025/.test(report) &&
      /\[yes\] …shown a picture/.test(report) && /\[yes\] …with an answer in JSON/.test(report) && /Gemini with no key works \(gemini-2\.5-flash-preview-09-2025\)/.test(report);
  });
}
