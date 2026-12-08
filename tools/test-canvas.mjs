// Checks the Gemini Canvas copy (canvas/agent-kit-canvas.html) in headless Chrome, inside a frame as in Canvas, with a
// stand-in for what Canvas does: Google's API address with an empty key answers. The stand-in refuses the first model name
// (as a real Canvas did) to check that the copy tries the next. A real Chrome draws the Renderer's pictures, so this checks
// what the jsdom tests can't: that the Describer's picture goes to Gemini with no key.
//   node tools/build-canvas.mjs && node tools/test-canvas.mjs
import { launch, sleep } from "./cdp.mjs";
import { tmpdir } from "node:os";
import { rmSync, existsSync, statSync, createReadStream } from "node:fs";
import http from "node:http";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "..");
const PORT = 8432;
const site = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split("?")[0]).replace(/\/$/, "/index.html"));
  if (!existsSync(p) || statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": p.endsWith(".html") ? "text/html; charset=utf-8" : "application/octet-stream" });
  createReadStream(p).pipe(res);
}).listen(PORT, "127.0.0.1");

const FAKE = String.raw`
window.__asked = [];
const realFetch = window.fetch.bind(window);
window.fetch = async (url, init) => {
  if (!/generativelanguage\.googleapis\.com/.test(String(url))) { window.__elsewhere = (window.__elsewhere || []).concat([String(url)]); return realFetch(url, init); }
  const model = /models\/([^:]+):/.exec(url)[1], body = JSON.parse(init.body);
  const sys = ((body.systemInstruction || {}).parts || [{}])[0].text || "", last = body.contents[body.contents.length - 1].parts;
  const words = last.map(p => p.text || "").join(""), pics = last.filter(p => p.inline_data || p.inlineData).length;
  window.__asked.push({ model, emptyKey: /\?key=$/.test(url), keyHeader: !!(init.headers || {})["x-goog-api-key"], pics, start: words.slice(0, 40) });
  const answer = t => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }] }), { status: 200 });
  if (model === "gemini-3-flash-preview") return new Response(JSON.stringify({ error: { message: "Permission denied" } }), { status: 403 });
  if (/"ok": true/.test(sys)) return answer('{"ok": true}');
  if (/pong/.test(words)) return answer("pong");
  if (pics) return answer("A red square on a white background.");
  if (/Logo/.test(sys)) return answer('SETPENCOLOR "red"\nREPEAT 4 [FORWARD 120 RIGHT 90]');
  return answer("A red square.");
};`;

let pass = 0, failed = 0;
const ok = (c, name, extra) => { if (c) { pass++; console.log("PASS  " + name); } else { failed++; console.log("FAIL  " + name + (extra !== undefined ? "  got " + JSON.stringify(extra) : "")); } };
const profile = path.join(tmpdir(), "ak-canvas-test");
const page = await launch({ port: 9348, profile });
try {
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: FAKE });
  await page.goto("http://127.0.0.1:" + PORT + "/making-of.html");
  await page.eval(`document.body.innerHTML = '<iframe id="f" src="/canvas/agent-kit-canvas.html" style="width:1400px;height:900px"></iframe>'`);
  const F = "document.querySelector('#f').contentWindow";
  for (let i = 0; i < 60 && !(await page.eval("!!(" + F + " && " + F + ".__akReady)")); i++) await sleep(250);
  ok(await page.eval(F + ".__akReady === true"), "the copy starts inside a frame");
  ok(await page.eval(F + ".document.title") === "Agent Kit (Gemini Canvas copy)", "its title says it is the Canvas copy");
  const conn = await page.eval(F + ".__ak.app.settings.connection");
  ok(conn === "canvas", "the AI agents start on Gemini with no key", conn);
  ok(/Gemini · no key/.test(await page.eval(F + ".document.querySelector('#modeChip').textContent")), "the chip says Gemini, no key");
  const run = await page.eval(`(async () => { const ak = ${F}.__ak; ak.app.activeId = "telephone"; ak.app.settings.speed = "instant"; ak.renderAll(); const rec = await ak.runNow(); const acts = rec.api.run.trace.filter(e => e.kind === "activation" && e.call); return JSON.stringify({ status: rec.api.run.status, models: [...new Set(acts.map(e => e.call.model))], errors: rec.api.run.trace.filter(e => e.error).map(e => e.error).slice(0, 3), asked: ${F}.__asked, elsewhere: ${F}.__elsewhere || [] }); })()`).then(JSON.parse);
  ok(run.status === "done" && !run.errors.length, "a Telephone run finishes", run);
  ok(run.models.length === 1 && run.models[0] === "gemini-2.5-flash-preview-09-2025 (no key)", "every call names the model that answered, with no key", run.models);
  ok(run.asked[0].model === "gemini-3-flash-preview" && run.asked.slice(1).every(a => a.model === "gemini-2.5-flash-preview-09-2025"), "the refused model is passed over once, then the one that answered is kept", run.asked.map(a => a.model));
  ok(run.asked.every(a => a.emptyKey && !a.keyHeader), "every request has an empty key and no key header");
  ok(run.asked.some(a => a.pics >= 1), "the Describer's picture, drawn by the Renderer, goes to Gemini inside the request", run.asked.map(a => a.pics));
  ok(!run.elsewhere.length, "nothing else is fetched from any other site", run.elsewhere);
  const shown = await page.eval(F + ".document.querySelectorAll('#colRight img, #colCenter img').length");
  ok(shown > 0, "the stage and trace show the drawings", shown);
  // Settings: what is offered, and the frame check
  await page.eval(F + ".__ak.openSettings()");
  const set = await page.eval(`(() => { const m = [...${F}.document.querySelectorAll(".modal-body")].pop(); return JSON.stringify({ conns: [...m.querySelectorAll('input[name="conn"]')].map(i => i.value), text: m.textContent }); })()`).then(JSON.parse);
  ok(set.conns.join() === "canvas,nano,gemini" && !/Gemma/.test(set.text) && /Gemini Canvas copy of Agent Kit/.test(set.text), "Settings offers Gemini with no key, the browser's own model and Gemini with a key, and no Gemma", set.conns);
  await page.eval(F + ".document.querySelector('[data-act=\"frame-check\"]').click()");
  let report = "";
  for (let i = 0; i < 60 && !/In short/.test(report); i++) { await sleep(250); report = await page.eval(`(${F}.document.querySelector("#frameReport") || {}).value || ""`); }
  ok(/inside a frame/.test(report) && /\[yes\] Gemini with no key, as gemini-2\.5-flash-preview-09-2025/.test(report) && /\[no\] Gemini with no key, as gemini-3-flash-preview/.test(report), "the frame check runs inside the frame", report.split("\n").slice(0, 6));
  console.log("errors:", JSON.stringify(page.errors));
  ok(!page.errors.length, "no page errors", page.errors);
} catch (e) { failed++; console.log("FAIL  " + e.message); }
finally { await page.close(); site.close(); await sleep(500); try { rmSync(profile, { recursive: true, force: true }); } catch (e) { /* Chrome may still hold it */ } }
console.log((failed ? "FAILED: " : "ALL PASS: ") + pass + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
