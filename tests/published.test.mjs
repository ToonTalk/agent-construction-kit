// The published claude.ai artifacts. Two generations are tested here:
// - artifact/published-1.12.0/: 1.12.0 with a `sample` adapter, as it was live at claude.ai/artifact/7nnFRyMsv4m83d4NagmC8g
//   and its Swedish twin until 1.24.0, kept as the fallback.
// - artifact/agent-kit-published*.html (1.24.0, tools/build_artifact.py): the current kit, whose own code asks Claude
//   through claude.use("sample") and saves files through claude.use("downloads"), only where window.claude.use is a
//   function. claude.ai lends both only to the owner and people the page is shared with by name; from the public link
//   window.claude.use(...) gives null. Then, and only then, the page says why, with Ken's address and the web version's
//   link, instead of "sign in". Pages, files, the chat build and the Canvas copy behave as before.
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
export default function (T, { pageWindow, HTML_PATH }) {
  const art = join(dirname(fileURLToPath(import.meta.url)), "..", "artifact");
  const MAIL = "mailto:toontalk@gmail.com";
  const tick = (ms = 0) => new Promise(r => setTimeout(r, ms));
  const banners = w => w.document.querySelector("#banners").textContent;
  const settings = w => { w.__ak.openSettings(); return Array.from(w.document.querySelectorAll(".modal-body")).pop(); };
  const lastModal = w => Array.from(w.document.querySelectorAll(".modal-body")).pop();
  const links = el => Array.from(el.querySelectorAll("a")).map(a => a.getAttribute("href"));

  // ---------- 1.12.0, as it was live (the fallback) ----------
  const dir = join(art, "published-1.12.0");
  const en = join(dir, "agent-kit.html"), sv = join(dir, "agent-kit-sv.html");
  if (existsSync(en) && existsSync(sv)) {
    const FAKES = {
      withheld: w => { w.claude = { use: async () => null }; },
      slow: w => { w.claude = { use: () => new Promise(r => setTimeout(() => r(null), 50)) }; },
      named: w => { const f = async () => ({ text: '{"ok": true}', modelTierApplied: "quick" }); w.claude = { use: async () => f }; },
      none: () => {}
    };
    const boot = async (file, fake) => {
      const { w } = await pageWindow({ html: readFileSync(file, "utf8"), before: FAKES[fake] });
      await w.AK.Adapters.getSample();
      await tick(fake === "slow" ? 100 : 0);
      return w;
    };

    T.test("published artifact, public link: the page says why Claude can't answer, with Ken's address and the web version", ["Adapters"], async () => {
      const w = await boot(en, "withheld");
      const b = w.document.querySelector("#banners");
      const m = settings(w);
      const note = m.querySelector(".needs-note");
      const r = await w.__ak.testConnection();
      const after = banners(w);
      return /You opened this from its public link/.test(b.textContent) && /Ken Kahn will share it with you/.test(b.textContent) &&
        links(b).includes(MAIL) && links(b).includes("https://toontalk.github.io/agent-construction-kit/") &&
        note && links(note).includes(MAIL) && /Not from this public link/.test(m.textContent) && !/through your own claude\.ai account/.test(m.textContent) &&
        !r.ok && r.kind === "withheld" && /public link/.test(r.error) && !/sign in/i.test(after) && /public link/.test(after);
    });
    T.test("published artifact, public link: a probe that answers late still brings the note, into Settings too", ["Adapters"], async () => {
      const { w } = await pageWindow({ html: readFileSync(en, "utf8"), before: FAKES.slow });
      const m = settings(w);
      const early = /public link/.test(banners(w) + m.textContent);
      await tick(120);
      const m2 = lastModal(w);
      return !early && /You opened this from its public link/.test(banners(w)) && !!m2.querySelector(".needs-note");
    });
    T.test("published artifact (Svenska), public link: the note is in Swedish and links the Swedish web version", ["Adapters"], async () => {
      const w = await boot(sv, "withheld");
      const b = w.document.querySelector("#banners");
      return /Du öppnade den här sidan via dess offentliga länk/.test(b.textContent) && /mejla honom/.test(b.textContent) &&
        links(b).includes(MAIL) && links(b).includes("https://toontalk.github.io/agent-construction-kit/sv/") && /Inte via den här offentliga länken/.test(settings(w).textContent);
    });
    T.test("published artifact, shared by name or not on claude.ai: no note, nothing changed", ["Adapters"], async () => {
      const ok = [];
      for (const file of [en, sv]) {
        const w = await boot(file, "named");
        const m = settings(w);
        const r = await w.__ak.testConnection();
        ok.push(r.ok && !/public link|offentliga länk/.test(banners(w) + m.textContent) && !m.querySelector(".needs-note") && /claude\.ai/.test(banners(w)));
        const w2 = await boot(file, "none");
        ok.push(!/public link|offentliga länk|toontalk@gmail/.test(banners(w2) + settings(w2).textContent));
      }
      return ok.every(Boolean);
    });
  }

  // ---------- 1.24.0: the current kit, published ----------
  // A stand-in for claude.ai's runtime. who: "owner" (sample and downloads lent), "public" (both null).
  // opts.pictures: what sample.limits() reports; opts.save: how downloads.save answers ("ok", or an error code).
  const claudeAi = (who, opts = {}) => w => {
    const log = { use: [], calls: [], saves: [] };
    const sample = async (input, o = {}) => {
      log.calls.push({ input, opts: o });
      if (!Array.isArray(input) || input[0].role !== "user" || input[input.length - 1].role !== "user" || input.some(t => !String(t.content).trim())) throw { code: "invalid_request", message: "turns" };
      const sys = input[0].content, words = input.slice(1).map(t => t.content).join("\n");
      const text = /"ok": true/.test(sys) ? '{"ok": true}' : /What color/.test(words) ? "Red." : /- guess \(/.test(sys) ? 'I guess 7.\n{"guess": 7}' : /Logo/.test(sys) ? "REPEAT 4 [FORWARD 60 RIGHT 90]" : "A square, drawn in black.";
      return { text, truncated: false, modelTierApplied: o.modelTier || "default" };
    };
    sample.limits = async () => Object.assign({ maxPromptBytes: 262144 }, opts.pictures === false ? {} : { images: { maxCount: 5, maxInputBytes: 20e6, mediaTypes: ["image/jpeg", "image/png", "image/webp", "image/gif"] } });
    const downloads = { save: async req => { log.saves.push(req); if (opts.save && opts.save !== "ok") throw { code: opts.save, message: opts.save }; return { status: "saved" }; } };
    w.claude = { use: async name => { log.use.push(name); await tick(5); return who === "owner" ? (name === "sample" ? sample : name === "downloads" ? downloads : null) : null; } };
    w.__claudeAi = log;
  };
  const pub = { en: join(art, "agent-kit-published.html"), sv: join(art, "agent-kit-published-sv.html") };
  const bootPub = async (lang, who, opts) => {
    const { w, errors } = await pageWindow({ html: readFileSync(pub[lang], "utf8"), before: who ? claudeAi(who, opts) : undefined });
    await w.AK.Adapters.getSample();
    await tick(20);
    return { w, errors, log: w.__claudeAi };
  };
  const waitFor = async (f, n = 100) => { for (let i = 0; i < n && !f(); i++) await tick(20); return f(); };
  const haveBuild = existsSync(pub.en) && existsSync(pub.sv);

  if (haveBuild) {
    T.test("1.24.0 published build: the current kit, minified, with claude.ai's search description after its title, under 950 KB", ["Adapters"], async () => {
      const ok = [];
      for (const lang of ["en", "sv"]) {
        const html = readFileSync(pub[lang], "utf8");
        const chat = readFileSync(join(art, lang === "en" ? "agent-kit-claude-artifact.html" : "agent-kit-claude-artifact-sv.html"), "utf8");
        const { w, errors } = await bootPub(lang, null);
        const meta = w.document.querySelector('meta[name="claude:search"]');
        ok.push(!errors.length && Buffer.byteLength(html) < 950000 && !/SECTION: /.test(html) && /<title>Agent Kit<\/title>\n<meta name="claude:search" content="[^"]{200,599}">/.test(html) &&
          meta && /Agent Kit/.test(meta.getAttribute("content")) && html.replace(/\n<meta name="claude:search"[^>]*>/, "") === chat && /callSample|claude\.use|"sample"/.test(html));
      }
      return ok.every(Boolean);
    });
    T.test("1.24.0 published, owner: Claude answers through claude.use(\"sample\"), on the quick tier, instructions first, nothing fetched", ["Adapters"], async () => {
      const { w, log } = await bootPub("en", "owner");
      let fetched = 0; w.fetch = async () => { fetched++; throw new Error("no fetch in an artifact"); };
      const ak = w.__ak, m = settings(w);
      const conns = Array.from(m.querySelectorAll('input[name="conn"]')).map(i => i.value);
      const r = await ak.testConnection();
      await tick(20);
      const out = (m.querySelector("#connResult") || {}).textContent || "";
      const c = log.calls[0];
      return ak.ENV.published && ak.app.settings.connection === "keyless" && conns.join() === "keyless" && /through your claude\.ai account/.test(m.textContent) &&
        r.ok && /quick tier/.test(r.model) && /Pictures: yes \(up to 5\)/.test(out) && c.opts.modelTier === "quick" && c.opts.cache === false &&
        /^INSTRUCTIONS/.test(c.input[0].content) && /\{"ok": true\}/.test(c.input[0].content) && fetched === 0 &&
        /through your own claude\.ai account/.test(banners(w)) && !/public link|sign in/i.test(banners(w));
    });
    T.test("1.24.0 published, owner: a whole Telephone run goes through sample, and a picture goes with a call as a PNG Blob", ["Engine"], async () => {
      const { w, log } = await bootPub("en", "owner");
      const ak = w.__ak;
      ak.app.activeId = "telephone"; ak.app.settings.speed = "instant"; ak.renderAll();
      const rec = await ak.runNow();
      const calls = rec.api.run.trace.filter(e => e.kind === "activation" && e.call);
      const n = log.calls.length, red = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFTEMLQkAZvA/wbNUCmEAAAAASUVORK5CYII=";   // jsdom draws no pictures, so one is given
      const said = await ak.getAdapter().call({ system: "SYS", messages: [{ role: "user", content: "What color is this picture?" }], images: [red], outputFields: [], replyKind: "prose", meta: {} });
      const pic = (log.calls[n].opts.images || [])[0];
      return rec.api.run.status === "done" && calls.length >= 4 && calls.every(e => /^Claude \(quick tier\)$/.test(e.call.model) && /sample/.test(e.call.endpoint)) &&
        n === calls.length && pic instanceof w.Blob && pic.type === "image/png" && pic.size === 74 && said.text === "Red." && /yes, up to 5/.test(said.request.pictureSupport);
    });
    T.test("1.24.0 published, owner: settings saved on the full version's keyless default move to Haiku (the quick tier); a typed model stays", ["Adapters"], async () => {
      const saved = async model => {
        const full = await pageWindow({});
        full.w.__ak.app.settings.connection = "keyless"; full.w.__ak.app.settings.models.keyless = model;
        await full.w.__ak.saveNow();
        const storage = {};
        for (let i = 0; i < full.w.localStorage.length; i++) { const k = full.w.localStorage.key(i); storage[k] = full.w.localStorage.getItem(k); }
        const { w } = await pageWindow({ html: readFileSync(pub[/[\\/]sv[\\/]/.test(HTML_PATH) ? "sv" : "en"], "utf8"), storage, before: claudeAi("owner") });   // the same language, so the same storage key
        return w.__ak.app.settings.models.keyless;
      };
      return (await saved("claude-sonnet-5-5")) === "claude-haiku-5-5" && (await saved("claude-opus-5-5")) === "claude-opus-5-5";
    });
    T.test("1.24.0 published, owner: a view that can't send pictures says so plainly; words still work", ["Adapters"], async () => {
      const { w } = await bootPub("en", "owner", { pictures: false });
      const a = w.__ak.getAdapter();
      let err = null;
      try { await a.call({ system: "SYS", messages: [{ role: "user", content: "What is in the picture?" }], images: ["data:image/png;base64,QUJD"], outputFields: [], replyKind: "prose", meta: {} }); } catch (e) { err = e; }
      const r = await a.call({ system: "SYS", messages: [{ role: "user", content: "Hello." }], images: [], outputFields: [], replyKind: "prose", meta: {} });
      return err && err.kind === "nopictures" && /can't send pictures/.test(err.message) && r.text === "A square, drawn in black.";
    });
    T.test("1.24.0 published, owner: ⬇ Export saves through claude.use(\"downloads\") with the file's name and its JSON", ["Adapters"], async () => {
      const { w, log } = await bootPub("en", "owner");
      const ak = w.__ak, id = ak.soc().id;
      settings(w).querySelector('[data-act="export-society"]').click();
      lastModal(w).querySelector("#doExport").click();
      await waitFor(() => log.saves.length);
      const s = log.saves[0];
      const r = await ak.saveThroughClaude("agent-kit-" + id + "-trace.html", "<!DOCTYPE html><p>trace</p>");
      const toastText = w.document.querySelector("#toasts").textContent;
      return log.use.includes("downloads") && s.filename === "agent-kit-" + id + ".json" && typeof s.data === "string" && s.data.includes(JSON.stringify(ak.soc().title)) &&
        r === "saved" && log.saves[1].filename === "agent-kit-" + id + "-trace.html" && /Saved agent-kit-/.test(toastText) && !w.document.querySelector(".modal-body textarea.code[readonly]");
    });
    T.test("1.24.0 published, owner: a save the viewer turns down is not retried and opens nothing; a refused file falls back to copying", ["Adapters"], async () => {
      const a = await bootPub("en", "owner", { save: "declined" });
      const modals = a.w.document.querySelectorAll(".modal-body").length;
      const r1 = await a.w.__ak.saveThroughClaude("x.json", "{}");
      const declinedOk = r1 === "declined" && a.log.saves.length === 1 && a.w.document.querySelectorAll(".modal-body").length === modals && /Not saved/.test(a.w.document.querySelector("#toasts").textContent);
      const b = await bootPub("en", "owner", { save: "extension_not_enabled" });
      const r2 = await b.w.__ak.saveThroughClaude("x.html", "<p>hi</p>");
      const m = lastModal(b.w);
      return declinedOk && r2 === "failed" && /couldn't save this file/.test(m.textContent) && /extension_not_enabled/.test(m.textContent) && m.querySelector("textarea").value === "<p>hi</p>";
    });
    T.test("1.24.0 published, public link: the note (Ken's address, the web version), no \"sign in\", and a save says plainly why it can't", ["Adapters"], async () => {
      const { w, log } = await bootPub("en", "public");
      const b = w.document.querySelector("#banners");
      const m = settings(w);
      const r = await w.__ak.testConnection();
      const saved = await w.__ak.saveThroughClaude("agent-kit-x.json", '{"a": 1}');
      const sm = lastModal(w), note = sm.querySelector(".needs-note");
      return /You opened this from its public link/.test(b.textContent) && links(b).includes(MAIL) && links(b).includes("https://toontalk.github.io/agent-construction-kit/") &&
        /Not from this public link/.test(m.textContent) && !!m.querySelector(".needs-note") && !r.ok && r.kind === "withheld" && !/sign in/i.test(banners(w)) &&
        saved === "public" && log.saves.length === 0 && note && /only for people it is shared with by name/.test(note.textContent) && links(note).includes(MAIL) && /toontalk@gmail\.com/.test(note.textContent) &&
        sm.querySelector("textarea").value === '{"a": 1}' && /agent-kit-x\.json/.test(sm.querySelector(".hint").textContent);
    });
    T.test("1.24.0 published (Svenska): the public link's notes are in Swedish; the owner's calls go through sample", ["Adapters"], async () => {
      const p = await bootPub("sv", "public");
      await p.w.__ak.saveThroughClaude("x.json", "{}");
      const pub = /Du öppnade den här sidan via dess offentliga länk/.test(banners(p.w)) && links(p.w.document.querySelector("#banners")).includes("https://toontalk.github.io/agent-construction-kit/sv/") &&
        /bara åt dem som den delas med vid namn/.test(lastModal(p.w).textContent) && /Inte via den här offentliga länken/.test(settings(p.w).textContent);
      const o = await bootPub("sv", "owner");
      const r = await o.w.__ak.testConnection();
      return pub && r.ok && /quick-läge/.test(r.model) && o.log.calls.length === 1 && /via ditt claude\.ai-konto/.test(settings(o.w).textContent);
    });
    T.test("1.24.0 published build opened outside claude.ai (no window.claude): the chat build's behavior, no sample, no note", ["Adapters"], async () => {
      const { w } = await bootPub("en", null);
      const ak = w.__ak;
      return !ak.ENV.published && !w.AK.Adapters.isPublishedArtifact() && (await w.AK.Adapters.getSample()) === null && !w.AK.Adapters.sampleWithheld() &&
        ak.getAdapter().label === "Claude (keyless, inside a claude.ai chat)" && !/public link|toontalk@gmail/.test(banners(w) + settings(w).textContent);
    });
  }

  // The page itself (GitHub Pages, a file): nothing of this engages without window.claude.use.
  T.test("1.24.0 on GitHub Pages: no claude.use, so no sample, no note, keyless still fetches, and Export saves as before", ["Adapters"], async () => {
    const { w } = await pageWindow({});
    const ak = w.__ak, A = w.AK.Adapters;
    const asked = [];
    w.fetch = async (url, o) => { asked.push(url); return { ok: true, status: 200, text: async () => JSON.stringify({ content: [{ type: "text", text: "Hi." }], model: "claude-sonnet-5-5" }) }; };
    const r = await A.makeAdapter({ connection: "keyless", models: {} }).call({ system: "S", messages: [{ role: "user", content: "Hello." }], images: [], outputFields: [], replyKind: "prose", meta: {} });
    ak.offerFile("agent-kit-x.json", "{}", "application/json");
    const m = lastModal(w);
    return !ak.ENV.published && !A.isPublishedArtifact() && (await A.getSample()) === null && !A.sampleWithheld() && asked[0] === "https://api.anthropic.com/v1/messages" && r.text === "Hi." &&
      !/through your claude\.ai account|via ditt claude\.ai-konto/.test(A.makeAdapter({ connection: "keyless" }).label) && ak.app.settings.models.keyless === A.DEFAULT_MODELS.keyless &&
      !/public link|toontalk@gmail|shared with by name|delas med vid namn/.test(banners(w) + settings(w).textContent) &&
      (!m || !m.querySelector(".needs-note"));
  });
}
