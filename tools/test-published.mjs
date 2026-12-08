// Checks the published claude.ai build (artifact/agent-kit-published.html, from tools/build_artifact.py) in headless
// Chrome, inside a frame as on claude.ai, with a stand-in for claude.ai's runtime (window.claude.use):
// - the owner (or someone it is shared with by name): use("sample") and use("downloads") give functions. A whole
//   Telephone run goes through sample, with the Renderer's real picture as a PNG Blob; ⬇ Export and the trace page are
//   offered through downloads.save; nothing is fetched.
// - a visitor from the public link: both give null. The page says why, with Ken's address; a save says why it can't.
// A real Chrome draws the pictures, which the jsdom tests can't.
//   python tools/build_artifact.py && node tools/test-published.mjs [sv]   (screenshots: AK_SHOTS=folder)
import { launch, sleep } from "./cdp.mjs";
import { tmpdir } from "node:os";
import { rmSync, existsSync, statSync, createReadStream, readFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "..");
const SV = process.argv[2] === "sv";
const FILE = "/artifact/" + (SV ? "agent-kit-published-sv.html" : "agent-kit-published.html");
const PORT = 8433;
const site = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split("?")[0]).replace(/\/$/, "/index.html"));
  if (!existsSync(p) || statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": p.endsWith(".html") ? "text/html; charset=utf-8" : "application/octet-stream" });
  // The kit's frame (its address has ?who=) gets the stand-in as the first thing in its <head>, before the kit's own
  // scripts, as claude.ai's runtime is there first. (Page.addScriptToEvaluateOnNewDocument missed the frame at times.)
  if (/[?&]who=\w+/.test(req.url)) return res.end(readFileSync(p, "utf8").replace("<head>", () => "<head><script>" + FAKE + "</script>"));
  createReadStream(p).pipe(res);
}).listen(PORT, "127.0.0.1");

// The stand-in for claude.ai's runtime. Only the kit's frame (its address has ?who=) gets a window.claude.
const FAKE = String.raw`
(() => {
  const who = (/[?&]who=(\w+)/.exec(location.search) || [])[1];
  if (!who) return;
  const log = window.__claudeAi = { use: [], calls: [], saves: [], fetched: [] };
  const realFetch = window.fetch.bind(window);
  window.fetch = (url, init) => { log.fetched.push(String(url)); return realFetch(url, init); };
  const sample = async (input, o = {}) => {
    const pics = Array.from(o.images || []).map(b => ({ type: b.type, size: b.size }));
    log.calls.push({ tier: o.modelTier, cache: o.cache, turns: input.length, first: String(input[0].content).slice(0, 13), pics });
    if (!Array.isArray(input) || input[0].role !== "user" || input[input.length - 1].role !== "user") throw { code: "invalid_request", message: "turns" };
    await new Promise(r => setTimeout(r, 30));
    const sys = input[0].content;
    const text = /"ok": true/.test(sys) ? '{"ok": true}' : pics.length ? "A red square on a white background." : /Logo/.test(sys) ? 'SETPENCOLOR "red"\nREPEAT 4 [FORWARD 120 RIGHT 90]' : "A red square.";
    return { text, truncated: false, modelTierApplied: o.modelTier || "default" };
  };
  sample.limits = async () => ({ maxPromptBytes: 262144, images: { maxCount: 5, maxInputBytes: 20000000, mediaTypes: ["image/jpeg", "image/png", "image/webp", "image/gif"] } });
  const downloads = { save: async req => { log.saves.push({ filename: req.filename, kind: typeof req.data, length: String(req.data).length, start: String(req.data).slice(0, 40) }); return { status: "saved" }; } };
  window.claude = { use: async name => { log.use.push(name); await new Promise(r => setTimeout(r, 40)); return who === "owner" ? (name === "sample" ? sample : name === "downloads" ? downloads : null) : null; } };
})();`;

let pass = 0, failed = 0;
const ok = (c, name, extra) => { if (c) { pass++; console.log("PASS  " + name); } else { failed++; console.log("FAIL  " + name + (extra !== undefined ? "  got " + JSON.stringify(extra) : "")); } };
const profile = path.join(tmpdir(), "ak-published-test");
const page = await launch({ port: 9349, profile });
const F = "document.querySelector('#f').contentWindow";
const open = async who => {
  await page.goto("http://127.0.0.1:" + PORT + "/making-of.html");
  await page.eval(`document.body.innerHTML = '<iframe id="f" src="${FILE}?who=${who}" style="width:1400px;height:900px"></iframe>'`);
  for (let i = 0; i < 200 && !(await page.eval("!!(" + F + " && " + F + ".__akReady)")); i++) await sleep(250);   // up to 50 s on a busy computer
  await sleep(400);   // claude.use answers a little later
};
const lastModal = `[...${F}.document.querySelectorAll(".modal-body")].pop()`;
try {
  // ---- the owner
  await open("owner");
  const st0 = await page.eval("JSON.stringify({ ready: " + F + ".__akReady, pub: " + F + ".__ak && " + F + ".__ak.ENV.published, claude: typeof " + F + ".claude, href: " + F + ".location.href })").then(JSON.parse);
  ok(st0.ready === true && st0.pub === true, "owner: the published build starts inside a frame and knows it is published", st0);
  ok(await page.eval(F + ".__ak.app.settings.connection") === "keyless", "owner: the AI agents start on Claude through claude.ai");
  const banner = await page.eval(F + ".document.querySelector('#banners').textContent");
  ok(/(through your own claude\.ai account|via ditt eget claude\.ai-konto)/.test(banner) && !/(public link|offentliga länk|sign in|logga in)/i.test(banner), "owner: the banner says Claude answers through their own account", banner);
  const run = await page.eval(`(async () => { const ak = ${F}.__ak; ak.app.activeId = "telephone"; ak.app.settings.speed = "instant"; ak.renderAll(); const rec = await ak.runNow(); const acts = rec.api.run.trace.filter(e => e.kind === "activation" && e.call); return JSON.stringify({ status: rec.api.run.status, models: [...new Set(acts.map(e => e.call.model))], n: acts.length, errors: rec.api.run.trace.filter(e => e.error).map(e => e.error).slice(0, 3), log: ${F}.__claudeAi }); })()`).then(JSON.parse);
  ok(run.status === "done" && !run.errors.length && run.n >= 4, "owner: a Telephone run finishes", { status: run.status, errors: run.errors, n: run.n });
  ok(run.models.length === 1 && /^Claude \(quick( tier|-läge)\)$/.test(run.models[0]), "owner: every call went through sample, on the quick tier", run.models);
  ok(run.log.calls.length === run.n && run.log.calls.every(c => c.tier === "quick" && c.cache === false && c.first === "INSTRUCTIONS "), "owner: each call sent the instructions first, uncached", run.log.calls.slice(0, 2));
  const pics = run.log.calls.filter(c => c.pics.length).map(c => c.pics[0]);
  ok(pics.length >= 1 && pics.every(p => p.type === "image/png" && p.size > 500), "owner: the Describer's picture, drawn by the Renderer, went to Claude as a PNG", pics);
  ok(!run.log.fetched.length, "owner: nothing was fetched from anywhere", run.log.fetched);
  const shown = await page.eval(F + ".document.querySelectorAll('#colRight img, #colCenter img').length");
  ok(shown > 0, "owner: the stage and trace show the drawings", shown);
  // ⬇ Export, and the trace page, through downloads.save
  await page.eval(`(() => { ${F}.__ak.openSettings(); ${lastModal}.querySelector('[data-act="export-society"]').click(); ${lastModal}.querySelector("#doExport").click(); })()`);
  await sleep(600);
  await page.eval(`(() => { const b = ${F}.document.querySelector('[data-act="export-trace"]'); if (b) b.click(); })()`);
  for (let i = 0; i < 40 && (await page.eval(F + ".__claudeAi.saves.length")) < 2; i++) await sleep(250);
  const saves = await page.eval(F + ".__claudeAi.saves");
  ok(saves.length >= 1 && saves[0].filename === "agent-kit-telephone.json" && saves[0].kind === "string" && /^\{/.test(saves[0].start), "owner: ⬇ Export goes through downloads.save, as agent-kit-telephone.json", saves[0]);
  ok(saves.length >= 2 && saves[1].filename === "agent-kit-telephone-trace.html" && /<!DOCTYPE html>/i.test(saves[1].start), "owner: the trace page goes through downloads.save too", saves[1]);
  ok(!(await page.eval(`!!${F}.document.querySelector(".modal-body textarea.code[readonly]")`)), "owner: no copy-it-yourself box was needed");
  if (process.env.AK_SHOTS) await page.shot(path.join(process.env.AK_SHOTS, "published-owner" + (SV ? "-sv" : "") + ".png"), false);
  const ownerErrors = page.errors.splice(0);
  ok(!ownerErrors.length, "owner: no page errors", ownerErrors);

  // ---- the public link
  await open("public");
  const pub = await page.eval(`(() => { const b = ${F}.document.querySelector('#banners'); return JSON.stringify({ text: b.textContent, links: [...b.querySelectorAll("a")].map(a => a.getAttribute("href")) }); })()`).then(JSON.parse);
  ok(/(You opened this from its public link|Du öppnade den här sidan via dess offentliga länk)/.test(pub.text) && pub.links.includes("mailto:toontalk@gmail.com") && pub.links.some(h => /^https:\/\/toontalk\.github\.io\/agent-construction-kit\//.test(h)) && !/sign in|logga in/i.test(pub.text), "public link: the note, with Ken's address and the web version, and no \"sign in\"", pub);
  const t = await page.eval(`(async () => { const r = await ${F}.__ak.testConnection(); return JSON.stringify(r); })()`).then(JSON.parse);
  ok(!t.ok && t.kind === "withheld", "public link: Claude is withheld, and the kit says so", t);
  await page.eval(`(() => { ${F}.__ak.openSettings(); ${lastModal}.querySelector('[data-act="export-society"]').click(); ${lastModal}.querySelector("#doExport").click(); })()`);
  await sleep(600);
  const save = await page.eval(`(() => { const m = ${lastModal}; const n = m.querySelector(".needs-note"); return JSON.stringify({ note: n ? n.textContent : "", links: n ? [...n.querySelectorAll("a")].map(a => a.getAttribute("href")) : [], box: (m.querySelector("textarea") || {}).value || "", saves: ${F}.__claudeAi.saves.length }); })()`).then(JSON.parse);
  ok(/(only for people it is shared with by name|bara åt dem som den delas med vid namn)/.test(save.note) && /toontalk@gmail\.com/.test(save.note) && save.links.includes("mailto:toontalk@gmail.com") && /^\{/.test(save.box) && save.saves === 0, "public link: ⬇ Export says plainly why no file can be saved, shows Ken's address, and offers the text to copy", save);
  if (process.env.AK_SHOTS) await page.shot(path.join(process.env.AK_SHOTS, "published-public" + (SV ? "-sv" : "") + ".png"), false);
  ok(!page.errors.length, "public link: no page errors", page.errors);
} catch (e) { failed++; console.log("FAIL  " + e.message); }
finally { await page.close(); site.close(); await sleep(500); try { rmSync(profile, { recursive: true, force: true }); } catch (e) { /* Chrome may still hold it */ } }
console.log((failed ? "FAILED: " : "ALL PASS: ") + pass + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
