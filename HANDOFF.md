# Handoff

*Keep this short. Update it at the end of every session.*

## State (2026-12-08)

Agent Kit **1.24.0**. v1 was built on 2026-09-30 from `SPEC.md`; 1.0.1 to 1.24.0 follow reviews
and the first real-model runs (see `SPEC.md` §14). `SPEC.md` holds the spec with its change
log. (`C:\Users\toont\dev\agent-kit` no longer exists; the untracked `agent-kit-SPEC.md` in this
folder is a copy without the §14 log.)

- **No pretend mode** for learners (1.0.3): a real model is needed. Gemini Nano, built into desktop
  Chrome, is a free choice. The scripted stand-ins (`connection: "pretend"`) remain only for tests.
  Planned, not built: replays of recorded real runs.
- **Models on the computer** (1.23.0, from Harness Kit): the `nano` connection is the browser's own model, named by
  `builtIn()`: Gemini Nano in Chrome, **Aion Instruct** in Edge (same Prompt API; off until edge://flags “Prompt API”
  is Enabled). Edge 158 can't open a session that takes pictures, so `nanoPrepare` falls back to words only
  (`nanoSight`) and a picture gives a `cantsee` error. **Gemma 4 E2B** (`gemma`) runs in the page with LiteRT-LM on
  WebGPU: downloaded once (2.3 GB) from Settings' Test the connection into Cache Storage (Harness Kit's store counts
  too), never by a run; answers capped at 1,536 tokens; one call at a time. Not in the chat artifacts. Tests:
  `tests/localmodels.test.mjs`. Real checks: a scratch script in headless Chrome/Edge with temporary profiles; serve
  Gemma's file from `%LOCALAPPDATA%\hk-models` on 127.0.0.1:8479 and set `AK.Adapters.GEMMA.url` (never Documents).
- **Gemini Canvas copy** (1.23.0): `node tools/build-canvas.mjs` writes `canvas/agent-kit-canvas.html` (Gemini with
  no key, the browser's model, Gemini with a key; no Gemma, no Claude, no OpenAI; a 🧪 Frame check in Settings). To
  use it: open a Gemini Canvas, Code view, select all, paste the file, Preview. Each of its 33 changes must match
  index.html exactly once (pieces in `tools/canvas-parts.js`); `node tools/test-canvas.mjs` checks it in headless
  Chrome inside a frame (14 checks; `tools/cdp.mjs` is Harness Kit's). Rebuild it after a change to index.html.
  Not yet tried in a real Canvas; no Swedish Canvas copy.
- **Films** (1.13.0, the first step of the mini-Ani, a miniature of Ken's 1978 Ani built to test how expressive the
  kit is): Logo's `WAIT 15` keeps the picture so far as a frame (60ths of a second); the turtle returns `film`
  (240 frames, 100,000 ops at most; a closing frame if drawing follows the last WAIT); the Renderer adds `frames` to
  its data and says “It is a film of N frames (S seconds)”; the stage's player (`app.ui.film`: ▶ / ⏸, slider,
  “frame i of n”) survives repaints; at slow and normal speed the run waits for a film to end (30 s at most, 1.15.1),
  faster they queue; frames that all show nothing are no film, and a cut film ends on the finished picture; the
  exported trace page shows first, middle and last frames; vision models get the last frame; `LOGO_HELP` is
  unchanged. The start box grows with its lines up to 12. Plan: the ani-revival repo's `reports/chapter-x/PLAN.md`,
  Item 5, which corrects `design-mini-ani.md`. Never write in `C:\Users\toont\ani-revival`.
- **The Mini-Ani** (1.14.0, an example under ＋ New society, `examples/mini-ani.json`): eight programs and a Renderer, no
  model at all. Cast → Personality and Looks (one `ani-expert` type, two sets of slots), Relationships, Taste → Choice
  Points (collect 20) → Method Chooser → Director (one Logo film per scene, `TO C_NAME`, under 3,900 characters) →
  Renderer → Cast, plus Renderer → Cast “when data pass = false”. Two passes as in Ani (scene 1 chooses everyone once;
  later scenes re-choose only a stand-in like “Cinderella after”); settling, variety (glosug's medium = middle-most),
  deadly embrace, focus (Taste) apart from “explain {name}” (Choice Points); full reasons in `why` data. Knowledge in
  slots, cited in the seed's comment (dscrp.17, relate.22, glosug.41, cindy.46, disply.311, aninit.65; Looks is new).
  “Like Ani in 1978” = no Looks expert, so Ken's star, square, circle, triangle (inferred from `looksFrom`). Societies
  can carry one https `link` (the card links to toontalk.github.io/ani). Agrees with CP 29 on 17 of 28 compared
  choices (`tests/fixtures/cp29-cinderella.json`, floor 17, never tuned). Library: 32 types, the eight under their own
  heading in + Add an agent (1.15.1: the programs-only Choice Points are `ani-choices`, with no AI or You parts; the
  voices' `ani-choice-points` is made from them at load by `libExtend`).
- **Mini-Ani with AI voices** (1.15.0, `examples/mini-ani-with-ai-voices.json`): the same programs plus ✏️ AI Animator
  (stateless; lines “Name: …” in Ani's words, ≤ 4; asked when the Cast's words contain “suggest values”), 📖 Reader (the
  start “Your own story, in your own words” → Reader → Cast; the Cast's `understood: false` sends its complaint back),
  🎙️ Narrator (collects the Method Chooser's plans, speaks once after “The end.”) and 🙋 You behind “You suggest too”;
  switch “Only the AI Animator suggests”. The Choice Points read lines from messages with words and no data: {2} from an
  AI agent, {3} from {You} (slots `ai`, `you`, `person`, 30 params: the cap), first 4 suggestions only, the rest and
  unknown words named. Pretend personas `animator` and `reader` (tests only). A test pins the programs-only
  default run's hash (1.15.1 changed only its words). SPEC §14 1.15.0 has the notes on what mixing models with
  programs showed.
- **1.15.1** (a regression review of 1.13.0–1.15.0; all ten findings held): Pause then Run (or Step) in the middle of a
  model call or Worker program no longer ends the run and loses its messages (the engine remembers the delivery going
  on, `busy`); the 30 s film wait, blank films, cut films; the Choice Points say why first, their waiting lines and
  data-only messages and long program are folded in the trace (`app.ui.more`); Taste's focus and the Choice Points'
  “explain” fall back to the first one named; an unknown word is named once; “compared with”, “same … as”; the
  programs-only card has five questions; the Helper with no model lists its openers as questions; imports keep
  `{slot}` braces; a link keeps its label only to toontalk.github.io or github.com.
- The app is the single file `index.html` (960 KB): the `ak-model` script is DOM-free, and
  the `ak-ui` script is the interface. There is no build step.
- **Drawings are Logo.** The Artist, the Designer and the drawing pad write Logo
  (`REPEAT 4 [FORWARD 50 RIGHT 90]`), and a small interpreter in the model layer runs it.
  It never turns Logo into JavaScript, so drawings no longer need the sandbox.
- **Programmed agents** (judges, Dot Counter, library agents) are still pseudocode translated
  to JavaScript. They run in a Worker where one is allowed (GitHub Pages, local files), and
  otherwise in the page after the static check, with a step counter, a `[ ]` key guard and
  every global shadowed (Fallback A, for chat artifacts).
- **Telephone** is Artist → Renderer → Describer → Artist, 4 rounds. The Loop Spotter and
  the Tally are in the library ("+ Add an agent" in Look inside), not in the seed.
- **Pebble Challenge** has six agents and one **Judge**: each challenge gives the Judge a
  library program (edits are kept per challenge). Seven challenges are marked easy, medium and
  hard, starting on *Mystery rows*, where the Judge keeps a secret row count and says only
  which rows need more or fewer. *A big grid* (11 by 14) is there to be hard for a vision model
  to count. Variants: Dot Counter instead of Eyes, and No Critic. 5 rounds.
- **Secret Number** (1.0.5): Keeper (gate program, a new secret from 1 to 100 every run),
  Guesser (model, no memory), and variants Notebook on (a program that remembers the range) and
  the Guesser remembers. 10 rounds. **Lost and Found** (1.0.5): Drawer → Renderer → Finder, then
  rules with word lists send it to four shelves; the Mystery Box keeps what no shelf took.
  The other five designs in `agent-kit-microworlds.md` wait for their features (collecting
  messages, per-agent models and a call counter, You as an agent).
- **Examples on disk:** `node tools/export_examples.mjs` after a change to an example or to AK.VERSION (a test checks
  `examples/mini-ani.json`).
- **Artifact builds** (1.12.0): `python tools/build_artifact.py` after any change writes `artifact/*.html` (keyless Claude
  and the browser's own model only). Rebuild before committing a change to index.html or sv/index.html. Since 1.24.0
  it writes two kinds: the chat copy (`agent-kit-claude-artifact*.html`, pasted into a claude.ai chat) and the
  published copy (`agent-kit-published*.html`, the same with a `<meta name="claude:search">`), which is what the two
  public artifacts serve. `node tools/test-published.mjs [sv]` checks the published copy in headless Chrome, in a
  frame, with a stand-in for claude.ai's runtime (owner and public link; 17 checks).
- **Translated copies** (1.10.1): `sv/index.html` is a Swedish snapshot made by coding agents from `sv/GLOSSARY.md`
  (see TRANSLATING.md). It does not follow later changes: remake it, or patch both files with one script and two
  phrase tables (as 1.11.0 did). Check copies with `AK_HTML=sv/index.html node tests/run.mjs "any language"`.
  **In step with 1.23.0 (2026-12-07)**, ported from the English 1.22.1→1.23.0 diff with a phrase table per changed
  stretch (Swedish quotes ”…”). Before that, **in step with 1.22.1 (2026-11-08).** It was ported from 1.17.0 by aligning the English 1.17.0 and 1.22.1 lines:
  unchanged lines keep their Swedish, and the 1,400 new or changed lines were translated in four chunks (library,
  Helper and Teach, seeds and engine, the interface) with the glossary's new section “Added for 1.18.0–1.22.1”. Do
  the same next time: `git diff` from the last ported commit, and keep the Swedish copy line-aligned with the English.
- **Artifact size:** keep the English artifact under 950 KB (the build refuses more; `artifact.test` wants the chat
  copy under 800 KB, and 1.24.0's is 794 KB). The build minifies its scripts (terser: `npm install -g terser`). A
  published artifact's `sample` can send pictures now, where it declares `images: true` and `sample.limits()` reports
  them (1.24.0).
- **The published artifacts** (claude.ai/artifact/7nnFRyMsv4m83d4NagmC8g, Svenska 3Pi9DZ8fqvYNyVT7oD8QfA, both on
  public links; slugs 36fb2fea-b81e-4c74-9942-2f86c52cbef9 and 135dfea5-5a91-4770-9967-77087705ebf9) serve
  `artifact/agent-kit-published*.html` since 1.24.0 (versions 1796752396-f5b4 and 1796752398-8737, published 2026-12-08). The kit's own code now has the
  `sample` adapter (`callSample`) and saves through `claude.use("downloads")` (`saveThroughClaude`), both only where
  `window.claude.use` is a function (`ENV.published`). claude.ai lends `sample` and `downloads` only to the owner and
  people shared with by name; from the public link both are null (measured 2026-12-08), so the page says why, with
  Ken's address and the web version's link, and a save says it can't, with the text to copy. Capabilities declared:
  `{sample: {images: true}, downloads: true}`, at their runtime contract 0.2.67 (unchanged; the server prefers 0.2.107). There the keyless model's name only sets `sample`'s speed (Haiku = quick, the default there). **Not yet seen working for real:** as the owner, ▶ Run brought claude.ai's consent dialog (“Use Claude … can send images”), which Ken must allow himself; Save there asks him too. To republish after a change: build, then the
  artifacts tools' `publish_files` with each file as `index.html` (shared_live "public", the artifact's title). The
  1.12.0 pages they served before are kept in `artifact/published-1.12.0/` as the fallback.
- **First societies** (1.21.0, after a tester's sisters built a Joker and a Rater from scratch):
  `Helper.runNotes(soc, trace)` are plain checks after a run (an agent nothing reached, and why; a start that goes to
  the wrong agent; the leftover Agent; instructions never written), kept in `app.ui.notes` with `notesSig(s)` and shown
  on the stage only while the society is unchanged. Built-in worlds, with any switch flipped, stay quiet (tested):
  rules a variant switches, and conditions on a branch that went another way, aren't noted. **🧱 Build with me**
  (`app.ui.build`, `askBuilder`): the Helper as a guide, with `BUILD_GUIDE`, four goals (`buildProgress`), what changed
  since its last reply (`describeChanges`), a reply after each run, and `[[show: …]]` (`splitShow`, `showTarget`) that
  makes a button glow. With no model, or when a call fails, `builderScript` asks about the first goal not met. Your own
  society's start chooses its agent on the stage. 1.21.1: the **Repeat Catcher** (a memory gate for repeats), and the
  Helper's prompt knows the library, “It remembers”, and why scores change between runs.
- **🗺️ Map** (1.22.0, `societyMap`/`societyMapSVG`/`openSocietyMap`): columns by distance from the start (off rules
  count, so switching one off moves nobody), agencies as one box via `topAgencyOf`, counts from the trace's `fired`.
  1.22.1: `app.ui.mapPinned` puts a compact copy on the stage (`stageMapHTML`), lit by `rec.working` or the last answer.
- **`rule.sayWho`** (1.22.1): `buildMessage` marks the message; `composeUserText` puts `sayWhoText` first, for AI agents only.
- **Speech** (1.9.0, `SpeechUI`): 🔊 Read aloud, a 🎤 by the focused text box, the Helper by voice; when listening
  can't work, the 🎤 explains the OS's own dictation (Windows + H …). Number words aren't moves yet.
- **Yours** (1.8.0): the top row is the microworlds, then your four most recent societies (`app.used`), then
  ☰ All yours (open, or tick and delete several). Import asks replace/keep both on a name clash; an example made twice asks.
- **Contracts** (1.5.0): a programmed agent's Gets / Says / Remembers (`Scenarios.contractOf`, or
  `agent.contract`) is shown above its pseudocode and given to the translator with the installed JS.
- **Examples** (＋ New society, and `examples/*.json`): **Evolution** (1.4.0, the Logo Evolution
  Lab's core), **Two Answers** (1.4.1, the Contemplative AI demo), and from 1.6.0 **Tic-Tac-Toe** (a Referee
  program keeps the board) and **Trail Mix Barter** (a Ledger program keeps the books), from Ken's earlier agent projects, and from
  1.7.0 **Artist and Critic** (Ken's own society, improved from its trace). AI agents can collect (`collect`, `wait`) and see several pictures at
  once; the Renderer's data carries `program` and `by`; round cards show every picture; the trace
  has a Family tree tab (`lineageOf`). Not yet run with a real model.
- **1.2.0: free play.** ＋ New society (from scratch or a copy); your own society's card and start
  are editable in Look inside; + Add an agent adds a new AI agent or a Renderer. Rules can come from
  You (at the start) and can wait for the end of the run (`when: "end"`). Story Chain has a Book and
  an Editor.
- **1.1.0: all nine microworlds** (Telephone, Pebble, Lost and Found, Story Chain, Secret Number,
  Three Eyes, Fool the Eyes, Small Helper Big Helper, Joke Workshop). New features: collecting
  programs (`collect`, `params.wait`, `input.messages`), You as an agent (`human`), and a call
  counter on the stage. None of the five new worlds has been run with a real model yet.
- **Scenarios follow settings** (`"=param"`, `{=param}`), so changing a slot doesn't break them.
  Programmed agents' trace turns can be saved as scenarios. Model agents that see pictures and
  count have a **test bench** (five pictures, N looks each, logged in the Workshop).
- **A learner can play** the round agent ("You be the Designer", "You be the Artist"): the run
  waits for their answer. The Logo in any trace entry can be changed, redrawn, and used as
  Telephone's drawing start.
- **More than one model** (1.0.6): Settings → More models. With two or more, each AI agent
  picks its model in the stage's Models row or its editor (`agent.model`); one model behaves as
  before. Settings is for grown-ups; learners choose among the models without it. Each microworld's
  card says which model suits it (`Seeds.MODEL_ADVICE`).
- **Models:** with a key, each provider starts on its cheapest model that sees pictures
  (Claude Haiku 5.5, Gemini 3.5 Flash-Lite, GPT-6 Luna; checked November 2026; keyless Sonnet 5.5, falling back to Sonnet 4.6). A retired or
  mistyped Claude model falls back to Sonnet 5.5, and says so. Any model name can be typed.
- The trace shows the response (Markdown rendered, Logo highlighted, judges' pseudocode,
  data in plain words) and the rules by default; everything else is behind
  "Show full technical details".
- A microworld saved by an older version (each has its own, `SEED_VERSIONS`) is replaced by the new one at load. A banner offers
  to keep the old one as a copy. Other saved and imported societies have their JavaScript
  drawings and v1 instructions converted to Logo where that can be done safely.

**Tests:** `npm test` (or `node tests/run.mjs [filter]`). Latest:
**722 PASS, 0 FAIL · fingerprint `70e9852b6188`** (1.24.0) · model modules covered 20/20. `node tools/test-published.mjs` 17/17, and with `sv` 17/17;
`node tools/test-canvas.mjs` 14/14 (1.24.0).
Swedish copy (1.24.0): "any language" 5/5, the published tests 15/15, and no test that passed on the 1.23.0 copy fails.
Swedish copy (1.23.0): “any language” 5/5; 423 PASS, 275 FAIL, and no test that passed on the 1.22.1 copy fails (the
4 new failures compare English words). `node tools/test-canvas.mjs`: 14/14.
Swedish copy (1.22.1): `AK_HTML=sv/index.html node tests/run.mjs "any language"` 5/5; every library program passes its
scenarios; the whole suite on the copy has no test that passed on the 1.17.0 copy and fails now, and 34 of the 66 newer
tests pass (the rest compare English words); `node tests/leftovers.mjs sv/index.html` 43 sentences (of 1,337), all from
the scripted stand-ins, which stay English in the copy.

## Acceptance criteria (§11)

| # | Status |
|---|---|
| 1 | Scripted stand-ins (tests only since 1.0.3): both microworlds end to end, deterministic (tested). OpenAI gpt-5.6-terra has been run live by the user and by Claude in Chrome (1.0.2). OpenAI with a key has been run live by the user (v1, before Logo). Keyless and Anthropic-key paths are tested against a fake fetch only. |
| 2 | Every model call keeps its system prompt, messages, exact request body and raw reply, behind "Show full technical details" (tested). |
| 3 | All 36 library programs pass all their scenarios; line maps are complete; highlighting works both ways (tested, including in the page). |
| 4 | Dot Counter isn't fooled by labels, and is fooled by pebbles drawn with CIRCLE (both tested). |
| 5 | Look inside shows only ordinary agents and rules (schema-validated in tests). |
| 6 | Editing a shipped agent's pseudocode translates it (a pretend canned variant) and reruns the scenarios (tested). |
| 7 | Forbidden identifiers are rejected and runaway programs stopped by the step counter (tested) and the Worker timeout (checked by hand). Runaway Logo and endless recursion are stopped too (tested). |
| 8 | Tampered JavaScript, hostile names, `__proto__` keys and trace secrets in imports are neutralized (tested). |
| 9 | Pretend mode refuses "looks happy"-style lines with a question (tested). **The live-model check is still manual.** |
| 10 | The jsdom suite reports a fingerprinted PASS count; this file is updated. |
| 11 | Under 1.5 MB (tested); the English artifact builds minified at 795 KB (chat copy 794 KB, under the test's 800 KB), under 950 KB. |

## Open issues

- **Logo with live models is untested.** Run both microworlds with a real model and read the
  Artist's and Designer's Logo: do they use REPEAT, quote their colors, stay on the picture?
  The Renderer's errors go back to the Artist ("Your program did not run."), so a model can
  fix its own mistakes, but how often it needs to is unknown.
- **Mystery rows and A big grid** are meant to be hard for strong models (the user found the
  v1 challenges too easy for gpt-5.6-terra). Check that they are: a good Designer should
  need two to four tries on Mystery rows, and Eyes should sometimes miscount the big grid.
- Keyless (claude.ai chat artifact) and Anthropic-key runs still need a first live session.
- **First Nano run (Claude in Chrome, 1.0.5):** Nano is fine for Secret Number, but fails
  Telephone and Lost and Found before anything can be studied; hence per-agent models.
- **Secret Number and Lost and Found are barely tested with real models.** The guess in the design:
  no memory wanders, memory does OK, the Notebook gets close to halving (about 7 guesses).
  The review's advice: stop here and try them with children before building more.
- **Stray lines don't count** (Ken, 1.0.7): Judges ignore them; Dot Counter skips lines and Eyes
  is told to. The seven microworld designs are in `agent-kit-microworlds.md`.
- In Fallback A, a heavy built-in call that never loops (for example `new Array(1e9).fill(0)`)
  can't be interrupted. The Worker path handles it.
- **Films with live models:** no model has been asked to write a film yet (`LOGO_HELP` doesn't mention WAIT, on
  purpose). A model that sees pictures sees only a film's last frame, and judges and Dot Counter read only the final
  picture's data: nothing in the kit can watch a film except a person. The trace's “Change it and see it drawn”
  preview, the drawing pad and “You be the Artist” show a film's last frame, not the film.
- The model-only-when-reachable refinement (design §3) was not built: the mini-Ani's AI agents go in a separate
  example, so it isn't needed. Ken may still want it for societies with switched-off AI agents.
- **The Mini-Ani (1.14.0)** has had no learner and no model near it (it needs none). Its knowledge edits are slot
  edits; changing its pseudocode beyond the slots asks the translator to rewrite 7–18 KB of JavaScript, which small
  models can't do. (1.15.1: the Choice Points' “is waiting: 1 of 20 … 5 of 20” lines are left out of the trace once it
  runs.) The Cast's “The end.” blocks, so the stage marks the Cast ✗ after a good
  run (as Tic-Tac-Toe's Referee). “helps” is a word no expert knows in the default story, on purpose (a question asks
  the learner to fill Relationships' empty line). A default trace is 464 KB (50 KB gzipped). Not built yet: chapter
  marks on the film slider from the Director's `steps`. The revival's run-pass1 wasn't run
  (it may write there). A SHA-256 manifest of the revival (3,893 files) before and after: `original/` unchanged; 12
  files in app/, src/ and tools/ changed at 22:32 by the team working there, none by this work, which only read.
  films.test's “drawing the stage again doesn't restart the film” is timed: it failed once while headless Chrome ran
  alongside, and passes alone.
- **Mini-Ani with AI voices (1.15.0) has met no live model.** To try in the artifact build (keyless Claude) or with a
  key, then with Gemini Nano: ＋ New society → 🗣️ Mini-Ani with AI voices, speed normal.
  (1) Start “Cinderella, as Ani told it”. In the trace, the AI Animator's R1 reply should be one line per character,
  named as the Cast names them (“the Stepmother”), at most 4 suggestions, only Ani's words; scenes 3 and 4 should say
  “Cinderella after:”. The Choice Points' R1 answer: is “AI Animator” among Cinderella's reasons, and are “I couldn't
  read” and “Not used” short or absent? (On the stand-ins her speed meets in the middle: slow from shy and graceful
  against the AI's fast.) The Narrator's telling after “The end.”: does it keep to the plans, or does it read the
  collector's “Not every message you were waiting for came” as missing scenes?
  (2) Start “Your own story, in your own words”, then a story of your own with words outside Ani's (brave, wise,
  bossy): does the Cast read the Reader's sentences first time, are the words mapped to known ones (the Choice Points'
  “Words no expert knew”), and if the Cast's ✗ “There are no scenes” appears, does the second try recover?
  (3) Gemini Nano: expect format slips; watch “Not used” for chatter and whether the Reader's output parses at all.
  (4) “You suggest too”: answer “Cinderella: very fast” at scene 1; she should come out fast, with You among her
  reasons (unless the AI Animator said slow).
  Known: a Mini-Ani saved by 1.14.0 shows its Choice Points and Cast as changed (their shipped pseudocode changed; they
  still run the library programs); making the example again gives a clean copy (since 1.15.1 a saved programs-only
  Mini-Ani runs the voices' Choice Points, which behave the same with no voices). With your own story, the focus and
  the one explained are the first one the Cast names (1.15.1). The pretend AI Animator
  and Reader read only English, so in the Swedish copy they suggest nothing. The revival (read only, as before):
  `original/` unchanged; it is now a git repository, and its team changed 16 files and added 3 since 1.14.0.
- **1.15.1, left as they were:** the review's notes on the Helper prompt's size (for the Mini-Ani after a run, about
  37,500 characters, 8,100 of them the system prompt: too much for a small model such as Gemini Nano) and on films
  that play below the fold. Also found, not fixed: the static check's name collection stops at a property called `of`
  (`scene.of`), so a later name in the same `let` looks undeclared (the Choice Points declare `everyone` first, and
  `libExtend`'s tests would catch a slip). Step after Pause in the middle of a delivery finishes that delivery as the
  step (it doesn't start another). The voices' Choice Points are built from `ani-choices` at load: an edit to the
  programs-only Choice Points that adds or removes lines needs `libExtend`'s numbers checked (pseudocode line 13; code
  lines 40, 47, 52, 77 and 301), and its changed lines kept in step (the Mini-Ani tests check that the new line links to
  the new code, and run both programs' scenarios).
- Pretend-mode translation only knows the shipped pseudocode plus two variants. Anything else
  says it needs translation and keeps running the last good program, as §4.2 asks.

## Next steps

0. **The published artifacts (1.24.0)**: Ken opens claude.ai/artifact/7nnFRyMsv4m83d4NagmC8g, presses ▶ Run, allows
   claude.ai's “Use Claude” prompt, and checks that agents answer, that Telephone's Describer sees the picture (Test the
   connection says “Pictures: yes/NO”), and that ⬇ Export offers a file. 1.23.0 and 1.24.0 are committed, not pushed:
   pushing main republishes GitHub Pages, Ken's call.
0. **The mini-Ani** (Ken, 9 October: a test of expressiveness, no children involved, so it needn't wait for the
   pilot): films (1.13.0), programs only (1.14.0) and the AI voices (1.15.0) are built, with notes in SPEC §14 on what
   the kit expressed easily, what needed new features, and what it couldn't express. Next: the live runs above, with
   keyless Claude and Gemini Nano; then, if Ken wants, chapter marks on the film slider.
0. **The “next changes” document is done up to C** (1.5.0). **D, accessible dialogs** (focus, Tab trap, inert
   background, aria-labelledby, focus restored), comes after the pilot.
0. **Rewrite the guides after the first session with children** (Kay): they were brought up to date
   in 1.3.0, but “Sessions to try” and the misconceptions are guesses until then.
0. **Stop adding microworlds and try the kit with two or three children** (Claude in Chrome and
   the panel agree; all nine are built and none has met a child). Story Chain is a good first one:
   it works even on Gemini Nano. Watch whether the menu (nine microworlds, nine examples, 35 library agents) is
   more than one child's project needs.

1. Live runs (see Open issues), then tune the Artist, Designer, Eyes and Critic instructions
   from what real models do.
2. Try it with two learners at one society, using scenario files.
3. Roadmap items (§10) start at v1.1 Fact Checker.

## How to check the look

A headless-Chrome CDP script (`shoot.mjs` in the build session's scratchpad) captured the key
screens; the in-app browser pane was flaky for screenshots. For a quick look, serve the folder
(`python -m http.server 8420`) and open `http://localhost:8420/`.
