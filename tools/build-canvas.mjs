// Builds the Gemini Canvas copy of Agent Kit from index.html:  node tools/build-canvas.mjs [out.html]
// Writes canvas/agent-kit-canvas.html: ONE file, to paste into a Gemini Canvas (Code view, select all, paste, Preview).
// Its differences from index.html:
// - the AI agents use Gemini with no key ("canvas"): inside Gemini Canvas, a request to Google's API address with an
//   empty key is answered by Gemini on the viewer's own Google account. Pictures go to it inside the request, as with a key;
// - Canvas's frame reaches no other site, so only that, Gemini with a key (the same address) and the browser's own model
//   are offered: no Claude, no OpenAI, and no Gemma 4 E2B (Ken, 6 December 2026, for Harness Kit: embedded copies have a
//   model with no key, and a 2.3 GB download kept in storage only this embedded copy can use isn't worth it);
// - a 🧪 Frame check in Settings reports what the frame allows, as text to copy;
// - links to the making-of page and the other languages go to the site.
// Every change replaces a piece of text that must occur exactly once, so a change to index.html that this script doesn't
// understand stops the build instead of producing a broken copy. The pieces are in tools/canvas-parts.js. The copy is
// minified like the claude.ai artifact (tools/minify_artifact.mjs, terser), and every script must still parse.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
const root = path.resolve(import.meta.dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8").replace(/\r\n/g, "\n");
const pieces = {};
for (const part of read("tools/canvas-parts.js").split(/^\/\/#piece /m).slice(1)) {
  const nl = part.indexOf("\n"); pieces[part.slice(0, nl).trim()] = part.slice(nl + 1).trimEnd() + "\n";
}
let html = process.env.AK_CANVAS_SRC ? fs.readFileSync(process.env.AK_CANVAS_SRC, "utf8").replace(/\r\n/g, "\n") : read("index.html");   // another page: the tests' changed copy
const done = [];
const swap = (what, from, to) => {
  const n = html.split(from).length - 1;
  if (n !== 1) throw new Error(what + ": expected the text once, found it " + n + " times:\n  " + from.slice(0, 140));
  html = html.replace(from, () => to);
  done.push(what);
};
const before = (what, anchor, text) => swap(what, anchor, text + anchor);
const grab = (what, re) => { const m = [...html.matchAll(re)]; if (m.length !== 1) throw new Error(what + ": expected once, found " + m.length); return m[0][0]; };

// ---- The model layer: Gemini with no key, and no Gemma: its code goes, so this copy can't download it.
const gemmaCode = grab("Gemma's code", /\/\/ Gemma 4 E2B: Google's small open model \(Apache 2\.0 license\)[\s\S]*?\n(?=function makeAdapter\(settings\) \{)/g);
if (!/async function gemmaOnce\(req\)/.test(gemmaCode) || /function callNano|function makeAdapter/.test(gemmaCode)) throw new Error("Gemma's code: the block has changed shape");
swap("no Gemma code", gemmaCode, "// The Gemini Canvas copy has no Gemma 4 E2B: these stand in for its code, so nothing here can download it.\n" +
  'const GEMMA = { name: "", size: 0 };\nconst gemmaStatus = async () => "none";\nconst gemmaPrepare = async () => { throw adapterError("The Gemini Canvas copy has no model to download.", "config", null); };\n');
before("no-key call", "function makeAdapter(settings) {", pieces.canvasCall);
swap("no Gemma, but Gemini with no key", grab("Gemma's adapter", /  if \(conn === "gemma"\) return \{[^\n]*\n/g),
  '  if (conn === "canvas") return { id: "canvas", label: "Gemini, no key (inside Gemini Canvas)", call: async req => finishCall(await callCanvas(req), req) };\n');
swap("its name", 'gemma: GEMMA.name, pretend: "Scripted stand-ins"', 'canvas: "Gemini, no key", pretend: "Scripted stand-ins"');
swap("one model", 'const ONE_MODEL = ["nano", "gemma", "pretend", "none"];', 'const ONE_MODEL = ["nano", "canvas", "pretend", "none"];');
swap("exports", "AK.Adapters = { makeAdapter,", "AK.Adapters = { CANVAS_MODELS, CANVAS, callCanvas, makeAdapter,");
swap("the Helper's facts", "Gemini Nano (built into Chrome), Aion Instruct (built into Edge) and Gemma 4 E2B (run by the page on the graphics card) are small models on the computer: free, and nothing leaves it, but they make more mistakes; Aion Instruct can't see pictures; Gemma's first answer each time the page opens is slow (about 20 seconds), and a grown-up downloads it once in Settings (2.3 GB).",
  "This is the Gemini Canvas copy: the main model is Gemini with no key, on the Google account of whoever opened the page. Gemini Nano (built into Chrome) and Aion Instruct (built into Edge) are small models on the computer: free, and nothing leaves it, but they make more mistakes, and Canvas's frame may not let the page use them; Aion Instruct can't see pictures.");

// ---- The screen.
swap("title", "<title>Agent Kit</title>", "<!-- The Gemini Canvas copy of Agent Kit, built from index.html by tools/build-canvas.mjs. Do not edit this file. -->\n<title>Agent Kit (Gemini Canvas copy)</title>");
swap("brand", "<span>Agent Kit</span></div><nav", '<span>Agent Kit</span><small class="muted" style="font-weight:400;margin-left:6px">Gemini Canvas copy</small></div><nav');
swap("where it runs", "return { inFrame, chatArtifact, codeArtifact, artifact: chatArtifact || codeArtifact,", "return { inFrame, canvas: true, chatArtifact: false, codeArtifact: false, artifact: false,");   // Canvas's frame may be about:srcdoc, like a chat artifact
swap("making-of link", "const MAKING_OF_URL = (ARTIFACT_BUILD ?", "const MAKING_OF_URL = (true ?");
swap("language links", 'esc((ARTIFACT_BUILD ? SITE_URL : PAGE_LANG === "en" ? "./" : "../") + l.path)', "esc(SITE_URL + l.path)");
swap("language links open a tab", "(ARTIFACT_BUILD ? ' target=\"_blank\" rel=\"noopener\"' : \"\") + '>' + esc(l.name)", "' target=\"_blank\" rel=\"noopener\"' + '>' + esc(l.name)");
swap("default model", 'connection: ARTIFACT_BUILD || ENV.chatArtifact ? "keyless" : "none",', 'connection: "canvas",');
before("saved settings", "    if (ARTIFACT_BUILD && st && ARTIFACT_CONNS.indexOf(st.connection) < 0)",
  '    if (st && ["none", "gemma", "keyless", "anthropic", "openai"].indexOf(st.connection) >= 0) st.connection = "canvas";   // saved by the full version: none of these work here\n' +
  '    if (st && Array.isArray(st.extra)) st.extra = st.extra.filter(x => x && ["gemma", "keyless", "anthropic", "openai"].indexOf(x.connection) < 0);\n');
swap("more models", 'const EXTRA_CONNS = ["nano", "gemma", "keyless", "anthropic", "gemini", "openai"];', 'const EXTRA_CONNS = ["canvas", "nano", "gemini"];');
swap("the choices", "  return (ARTIFACT_BUILD ? list => list.filter(c => c[0] === \"keyless\" || (c[0] === \"nano\" && nanoHere())) : list => list)([",
  '  return (list => list.filter(c => ["canvas", "nano", "gemini"].indexOf(c[0]) >= 0))([   // Canvas\'s frame reaches no other site\n' +
  '    ["canvas", "Gemini, no key", "On the Google account of whoever opened this page: works only inside Gemini Canvas, in Chrome, signed in to Google. Pictures go to it too. Free, with Google\'s own limits.", true],');
swap("no Gemma choice", grab("Gemma's choice", /    \["gemma", [^\n]*\n/g), "");
swap("test button", 'if (p === "nano" || p === "gemma") h +=', 'if (p === "nano" || p === "canvas") h +=');
swap("no Gemma in Settings", "  if (gpuHere() && !ENV.artifact) refreshGemmaState(renderSettings);\n", "");
swap("no Gemma at the start", grab("Gemma at the start", /  if \(modelRefs\(\)\.some\(r => r\.connection === "gemma"\)\) refreshGemmaState[^\n]*\n/g), "");
before("Settings says what this copy is", "  h += '<div class=\"section\"><h3>How programs run here</h3>", pieces.settingsSection);
before("frame check", "/* ===== SECTION: HELPER ===== */", pieces.frameCheck);
before("frame check buttons", '  "del-extra"(t) {', pieces.frameActions);
swap("mode chip", 'c === "gemma" ? Adapters.GEMMA.name + " · on this computer" :', 'c === "canvas" ? "Gemini · no key" :');
swap("no Gemma banner", grab("Gemma's banner", /  else if \(kind === "gemma"\) setBanner[^\n]*\n/g), "");
before("no-key banner", '  else if (kind === "auth") setBanner(',
  '  else if (kind === "auth" && conn === "canvas") setBanner("auth", "bad", "<b>Gemini isn\'t answering with no key.</b> Inside Gemini Canvas that usually means this browser isn\'t signed in to Google. Sign in, reload the Gemini page, and open Agent Kit from it again. Settings has a 🧪 Frame check.", [{ act: "settings", label: "Settings" }]);\n');

// ---- The guides: Gemini with no key, and no Gemma.
swap("learner's models", '" (free, built into " + BI().browser + "), Gemma 4 E2B (free, run by the page on this computer), or Claude, Gemini or OpenAI with a key.',
  '" (free, built into " + BI().browser + ", where Gemini Canvas lets the page use it), or Gemini with no key, here in Gemini Canvas.');
swap("teacher's models on the computer", "Three models cost nothing and send nothing away.", "Two models cost nothing and send nothing away, where Gemini Canvas lets the page use them.");
swap("no Gemma row", grab("Gemma's row", /    "<tr><td><b>Gemma 4 E2B<\/b>[^\n]*\n/g), "");
swap("teacher's table ends", "In Story Chain the writers began copying one sentence word for word.</td></tr>\" +", "In Story Chain the writers began copying one sentence word for word.</td></tr></table>\" +");
swap("which AI", " or Gemma 4 E2B on the graphics card; on claude.ai", "; on claude.ai");
swap("safety", "(Gemini Nano, Aion Instruct and Gemma 4 E2B)", "(Gemini Nano and Aion Instruct)");

// Every script must still parse.
for (const m of html.matchAll(/<script(?: id="[^"]*")?>([\s\S]*?)<\/script>/g)) new vm.Script(m[1]);
const out = process.argv[2] ? path.resolve(process.argv[2]) : path.join(root, "canvas", "agent-kit-canvas.html");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
execFileSync("node", [path.join(root, "tools", "minify_artifact.mjs"), out], { stdio: "ignore" });
const min = fs.readFileSync(out, "utf8");
for (const m of min.matchAll(/<script(?: id="[^"]*")?>([\s\S]*?)<\/script>/g)) new vm.Script(m[1]);
console.log(path.relative(root, out) + " written: " + Math.round(Buffer.byteLength(min) / 1000) + " KB, " + done.length + " changes, each matched once");
