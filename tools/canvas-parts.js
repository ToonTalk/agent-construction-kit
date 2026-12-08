// The pieces that tools/build-canvas.mjs adds to index.html to make the Gemini Canvas copy of Agent Kit.
// Each piece starts at a "//#piece name" line. Nothing loads this file as it stands.

//#piece canvasCall
// ── Gemini Canvas copy: Gemini with no key ── Inside Gemini Canvas, a request to Google's API address with an empty
// key is answered by Gemini on the viewer's own Google account. Which model names it takes is not written down anywhere
// official, so these are tried in turn and the first that answers is kept. In a real Canvas on 6 December 2026 (Harness
// Kit's and Nano Chat's copies) only the first two answered; gemini-4-hydrogen, gemini-3.6-flash and
// gemini-3.5-flash-lite were refused (403). The refused ones stay at the end in case Canvas takes them later.
// Pictures go to Gemini too, inside the request, as they do with a key. Nothing else leaves the page: Canvas lets it
// reach no other site.
const CANVAS_MODELS = ["gemini-3-flash-preview", "gemini-2.5-flash-preview-09-2025", "gemini-4-hydrogen", "gemini-3.6-flash", "gemini-3.5-flash-lite"];
const CANVAS = { model: "", last: null };
const inCanvas = () => { try { return G.self !== G.top; } catch (e) { return true; } };
async function canvasOnce(model, body, signal, timeoutMs) {
  const url = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent?key=";
  // No signal goes to fetch: Canvas passes the request to its own page as a message, and a signal can't travel that way.
  const t0 = now();
  const ask = (async () => {
    let res, text = "", json = null;
    try { res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); text = await res.text(); }
    catch (e) { throw adapterError("Could not reach Gemini (" + String((e && e.message) || e).slice(0, 120) + ").", "network", null); }
    try { json = JSON.parse(text); } catch (e) { json = null; }
    return { res, text, json, url, ms: now() - t0 };
  })();
  const waits = [ask, new Promise((_, rej) => setTimeout(() => rej(adapterError("Gemini took too long to answer.", "timeout", null)), timeoutMs || 90000))];
  if (signal) waits.push(new Promise((_, rej) => { const stop = () => rej(adapterError("Stopped.", "stopped", null)); if (signal.aborted) stop(); else signal.addEventListener("abort", stop, { once: true }); }));
  return Promise.race(waits);
}
// The same request as Gemini with a key (callGemini), sent with no key: the model chosen last time first, then the rest.
async function callCanvas(req, cfg) {
  cfg = cfg || {};
  const system = req.system + outputInstruction(req.outputFields);
  const contents = req.messages.map((m, i) => {
    const parts = [{ text: m.content }];
    if (i === req.messages.length - 1 && m.role === "user") parts.unshift.apply(parts, (req.images || []).map(img => ({ inline_data: { mime_type: "image/png", data: String(img).split(",")[1] || "" } })));
    return { role: m.role === "assistant" ? "model" : "user", parts };
  });
  const list = cfg.only ? [cfg.model] : Array.from(new Set([CANVAS.model].concat(CANVAS_MODELS).filter(Boolean)));
  const trace = { endpoint: "", headers: { "Content-Type": "application/json" }, request: null, system };
  let last = null;
  for (const m of list) {
    const gen = { maxOutputTokens: req.maxTokens || 8000 };
    if (/^gemini-2\.5-flash/.test(m)) gen.thinkingConfig = { thinkingBudget: 0 }; else if (/^gemini-[3-9]/.test(m)) gen.thinkingConfig = { thinkingLevel: "low" };
    const body = { contents, systemInstruction: { parts: [{ text: system }] }, generationConfig: gen };
    let r;
    try { r = await canvasOnce(m, body, req.signal, cfg.timeout); }
    catch (e) { e.trace = Object.assign(trace, { endpoint: "https://generativelanguage.googleapis.com/v1beta/models/" + m + ":generateContent?key= (no key)", request: redactImages(body) }); throw e; }
    Object.assign(trace, { endpoint: r.url + " (no key)", request: redactImages(body), ms: r.ms });
    CANVAS.last = r.json;
    if (!r.res.ok) {
      last = { status: r.res.status, detail: errorDetail(r.json, r.text) };
      if ([400, 401, 403, 404].indexOf(r.res.status) >= 0) continue;   // a model name Canvas doesn't take: try the next
      throw adapterError(statusHelp(r.res.status, last.detail), "http", trace, { status: r.res.status });
    }
    const parts = (((r.json && r.json.candidates || [])[0] || {}).content || {}).parts || [];
    const raw = parts.filter(p => !p.thought).map(p => p.text || "").join("").trim();
    if (!raw) throw adapterError("Gemini sent back an empty answer.", "empty", trace);
    CANVAS.model = m;
    return Object.assign(trace, { raw, model: m + " (no key)", stopReason: "", warning: "" });
  }
  const said = last ? " (" + last.status + (last.detail ? ": " + last.detail : "") + ")" : "";
  throw adapterError(!inCanvas()
    ? "Gemini did not take a request with no key" + said + ". This works only when Agent Kit is opened from Gemini Canvas."
    : /Edg\//.test(G.navigator ? G.navigator.userAgent : "")
      ? "Gemini refused the request" + said + ". In Microsoft Edge, Gemini Canvas doesn't pass these requests on to your Google account. Open the Gemini link in Chrome."
      : "Gemini refused the request" + said + ". Inside Gemini Canvas that usually means this browser isn't signed in to Google, as in a private window. Sign in to Google, reload the Gemini page, and open Agent Kit from it again.", "auth", trace, { status: last ? last.status : 0 });
}

//#piece frameCheck
// ── Gemini Canvas copy: what does this frame allow? ── Each thing the kit depends on is tried once, and the answers are
// written as text to copy and send back.
async function frameCheck() {
  const rows = [], why = e => String((e && e.message) || e).slice(0, 200);
  const text = () => ["Agent Kit frame check (Gemini Canvas copy " + AK.VERSION + "), " + new Date().toISOString()].concat(rows.map(r => "[" + (r.ok === true ? "yes" : r.ok === false ? "no" : "??") + "] " + r.name + (r.detail ? ": " + r.detail : ""))).join("\n");
  const m = openModal({ title: "🧪 Frame check" });
  const draw = busy => {
    m.body.innerHTML = '<p class="hint">This copy checks what the frame it runs in allows. Copy the report and send it back.</p><p class="small">' + (busy ? "⏳ " + esc(busy) : "Done.") + '</p><ul class="frame-check">' +
      rows.map(r => '<li>' + (r.ok === true ? "✅ " : r.ok === false ? "❌ " : "❔ ") + esc(r.name) + (r.detail ? '<br><span class="small muted">' + esc(r.detail) + '</span>' : "") + '</li>').join("") +
      '</ul><textarea class="field" id="frameReport" readonly rows="8" style="width:100%;font:12px/1.45 ui-monospace,Consolas,monospace">' + esc(text()) + '</textarea><div class="row" style="margin-top:8px"><button class="btn" data-act="frame-copy">Copy the report</button><span class="small" id="frameCopied"></span></div>';
  };
  const say = (name, ok, detail, busy) => { rows.push({ name, ok, detail: String(detail || "") }); draw(busy); };
  draw("Looking around…");
  const above = []; try { for (const o of location.ancestorOrigins || []) above.push(o); } catch (e) { /* not listed */ }
  say("Where this page is running", null, (self.origin === "null" ? "an origin with no name" : self.origin) + "; " + (ENV.inFrame ? "inside a frame" + (above.length ? " of " + above.join(" › ") : "") : "not in a frame") + "; " + ((navigator.userAgent.match(/(Edg|Chrome)\/(\d+)/) || [""])[0] || "not Chrome or Edge"), "Checking the browser's own model…");
  const B = BI();
  try { const a = await Promise.race([Adapters.nanoStatus(false), new Promise((_, rej) => setTimeout(() => rej(new Error("no answer after 10 seconds")), 10000))]); say(B.model + " (the browser's own model)", a === "available" ? true : a === "none" || a === "unavailable" ? false : null, B.browser + " says “" + a + "”", "Asking Gemini with no key…"); }
  catch (e) { say(B.model + " (the browser's own model)", false, why(e), "Asking Gemini with no key…"); }
  const ask = (model, words, images, fields) => Adapters.callCanvas({ system: "You answer briefly.", messages: [{ role: "user", content: words }], images: images || [], outputFields: fields || [], maxTokens: 200 }, { model, only: true, timeout: 30000 });
  let works = "";
  for (const model of Adapters.CANVAS_MODELS) {
    const t0 = performance.now();
    try { const r = await ask(model, "Reply with the one word: pong"); const ok = /pong/i.test(r.raw); if (ok && !works) works = model; say("Gemini with no key, as " + model, ok, (ok ? "answered" : "answered something else: " + r.raw.slice(0, 60)) + " in " + ((performance.now() - t0) / 1000).toFixed(1) + " s", "Asking Gemini with no key…"); }
    catch (e) { say("Gemini with no key, as " + model, false, why(e), "Asking Gemini with no key…"); }
  }
  if (works) {
    Adapters.CANVAS.model = works;
    const red = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFTEMLQkAZvA/wbNUCmEAAAAASUVORK5CYII=";   // 8 by 8 pixels, all red
    try { const r = await ask(works, "What color is this picture? Answer with one word.", [red]); say("…shown a picture (what Eyes and the Describer need)", /red/i.test(r.raw), "it said: " + r.raw.slice(0, 60), "Checking the rest…"); }
    catch (e) { say("…shown a picture (what Eyes and the Describer need)", false, why(e), "Checking the rest…"); }
    try { const r = await ask(works, "Guess a number from 1 to 10.", [], [{ name: "guess", type: "number" }]); const ok = typeof Adapters.parseReply(r.raw, [{ name: "guess", type: "number" }]).data.guess === "number"; say("…with an answer in JSON (what agents with data need)", ok, r.raw.replace(/\s+/g, " ").slice(0, 80), "Checking the rest…"); }
    catch (e) { say("…with an answer in JSON (what agents with data need)", false, why(e), "Checking the rest…"); }
  }
  try { localStorage.setItem("agentkit.check", "1"); const ok = localStorage.getItem("agentkit.check") === "1"; localStorage.removeItem("agentkit.check"); say("Societies and settings can be kept (localStorage)", ok, "", "Checking the rest…"); }
  catch (e) { say("Societies and settings can be kept (localStorage)", false, why(e), "Checking the rest…"); }
  say("How programs run here", null, Runtime.note, "Checking the rest…");
  say("Saving a society as a file", null, "can't be checked without a click: try ⬇ Export");
  rows.push({ name: "In short", ok: null, detail: "Gemini with no key " + (works ? "works (" + works + ")" : "does not work") + "; " + B.model + " " + (rows[1] && rows[1].ok ? "works here" : "does not work here") + "." });
  draw("");
}

//#piece frameActions
  "frame-check"() { frameCheck(); },
  "frame-copy"() { const t = $("#frameReport"); if (!t) return; t.focus(); t.select(); let ok = false; try { ok = document.execCommand("copy"); } catch (x) { ok = false; } const c = $("#frameCopied"); if (c) c.textContent = ok ? "Copied." : "Could not copy here. The text is selected: press Ctrl+C."; },

//#piece settingsSection
  h += '<div class="section"><h3>The Gemini Canvas copy</h3><p class="hint">This is the Gemini Canvas copy of Agent Kit. Its AI agents use Gemini with no key, on the Google account of whoever opened it, and their pictures go to Gemini too. It can\'t reach other sites, so Claude and OpenAI aren\'t offered, and the free models the full version can download aren\'t either. The full version is at <a href="' + esc(SITE_URL) + '" target="_blank" rel="noopener">toontalk.github.io/agent-construction-kit</a>.</p><button class="btn tiny" data-act="frame-check">🧪 Frame check: what this frame allows</button></div>';
