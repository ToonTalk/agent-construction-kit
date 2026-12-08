// The published claude.ai artifacts (artifact/published-1.12.0/: 1.12.0 with a `sample` adapter, as live at
// claude.ai/artifact/7nnFRyMsv4m83d4NagmC8g and its Swedish twin). claude.ai lends Claude (`sample`) only to the owner
// and people the page is shared with by name; from the public link window.claude.use("sample") gives null. Then, and
// only then, the page says why, with Ken's address and the web version's link, instead of "sign in".
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
export default function (T, { pageWindow }) {
  const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "artifact", "published-1.12.0");
  const en = join(dir, "agent-kit.html"), sv = join(dir, "agent-kit-sv.html");
  if (!existsSync(en) || !existsSync(sv)) return;
  const FAKES = {
    withheld: w => { w.claude = { use: async () => null }; },
    slow: w => { w.claude = { use: () => new Promise(r => setTimeout(() => r(null), 50)) }; },
    named: w => { const f = async () => ({ text: '{"ok": true}', modelTierApplied: "quick" }); w.claude = { use: async () => f }; },
    none: () => {}
  };
  const boot = async (file, fake) => {
    const { w } = await pageWindow({ html: readFileSync(file, "utf8"), before: FAKES[fake] });
    await w.AK.Adapters.getSample();
    await new Promise(r => setTimeout(r, fake === "slow" ? 100 : 0));
    return w;
  };
  const banners = w => w.document.querySelector("#banners").textContent;
  const settings = w => { w.__ak.openSettings(); return Array.from(w.document.querySelectorAll(".modal-body")).pop(); };
  const links = el => Array.from(el.querySelectorAll("a")).map(a => a.getAttribute("href"));
  const MAIL = "mailto:toontalk@gmail.com";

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
    await new Promise(r => setTimeout(r, 120));
    const m2 = Array.from(w.document.querySelectorAll(".modal-body")).pop();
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
