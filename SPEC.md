# Agent Construction Kit — v1 Specification

*Working title. Canonical spec, single source of truth. Edit append-only; record changes in §14.*

---

## 0. Kickoff (read first)

### 0.1 What you are building
A glass-box construction kit in which learners (roughly ages 10–16) build **societies of agents**: language-model agents plus small **programmed agents** written in editable pseudocode. It ships with two **microworlds** (Telephone and Pebble Challenge), each an ordinary saved society that poses a question with a powerful idea behind it.

### 0.2 Materials provided with this spec
| Source | Reuse |
|---|---|
| **Atelier** (Mind Maker) source | Turtle engine; "peek under the hood" UI pattern; settings panel and per-provider API-key handling; the fixed child-audience safety preamble; output sanitizer; pretend-helper pattern; helper panel |
| **Agentic AI Explorer** source | Rule model (ALWAYS / pattern / stateless handoff), forwarding with prefix, pause-all, export/import of a workspace |
| **Logo Evolution Lab** source | `callClaude` — the proven keyless chat-artifact call path that sends base64 PNG images; the provider fallback structure (Gemini / OpenAI with user keys) |

Reuse code where it fits; do not import their UI wholesale. Where this spec and those apps disagree, **this spec wins**.

### 0.3 Build conventions
- **Single-file HTML, vanilla JS, no build step.**
- **Model code is DOM-free** (message bus, rule engine, programmed-agent runtime, translator client, scenario runner, turtle engine, adapters) so it runs under **jsdom**.
- **Fingerprinted test suite**: tests report a PASS count plus a fingerprint; report both at the end of every session.
- **Repo**: build in the GitHub folder; `git init`, create and push a GitHub repo; gitignore anything not needed to run the app; flag any runtime-required file over 100 MB (none expected).
- **Handoff**: maintain a short `HANDOFF.md` (state, PASS count + fingerprint, open issues, next steps). Append-only edits to this spec's §14.
- **Deployment contexts**: (a) claude.ai **chat artifact** (keyless Claude); (b) GitHub Pages or local file (user API keys for any provider). Same single file serves both.

### 0.4 Verify before building (Step 0 for Claude Code)
Run these in a claude.ai chat artifact first; results decide §4.3's execution strategy. Record results in §14.
1. Does `new Function(...)` run inside the chat artifact (CSP `unsafe-eval`)?
2. Does a **Web Worker created from a Blob URL** run inside the chat artifact?
3. Does the keyless `fetch("https://api.anthropic.com/v1/messages")` with an image content block succeed (lift `callClaude` from Logo Evolution Lab)?

---

## 1. Purpose
Learners construct, run, debug and compare societies of agents. The kit makes three kinds of thing inspectable and editable: the **agents**, the **wiring** between them (including the loop itself), and the **programs** that some agents run. Microworlds supply starting points and questions; the kit supplies the material to go beyond them.

## 2. Principles (non-negotiable)
1. **Glass box.** Every model call exposes its exact prompt, messages and reply. Every programmed agent shows its pseudocode, with its generated JavaScript under "peek under the hood." Every message between agents appears in the trace. Nothing is hidden.
2. **Microworlds are just saved societies.** "Look inside" reveals ordinary agents and rules. No special-case code per microworld beyond seed data.
3. **Pseudocode only for what can be computed.** Programmed agents act on *data* (numbers, words, lists, the Renderer's dot list) — never on perception or an imagined world.
4. **Stable over stochastic.** Programmed agents are deterministic: same input, same output.
5. **Feedback asks, never prescribes.** Learner-facing commentary asks questions and never names the fix.
6. **Honest between agents, kind to learners.** Agent-to-agent critique may be blunt and specific about the work; learner-facing text stays kind.

---

## 3. Architecture

### 3.1 Connection adapters
One interface, `ModelAdapter.call({system, messages, images[], outputFields, maxTokens}) → {text, data, raw, ms}`, with implementations:

| Adapter | Where | Notes |
|---|---|---|
| **Keyless (chat artifact)** | claude.ai chat artifact | Proxied fetch, no key; images as base64 PNG content blocks. Lift from Logo Evolution Lab. Default when running inside claude.ai. |
| **User key** | GitHub Pages / local | Anthropic, Gemini, OpenAI, as in Atelier / Logo Lab. In a claude.ai artifact, Gemini/OpenAI are CSP-blocked — show the same warning the Logo Lab shows. |
| **Pretend** | anywhere | No calls. Deterministic canned replies for every model agent in the shipped microworlds. |
| *(deferred)* **Published `sample`** | claude.ai published artifacts | Not in v1. Add later only when `sample.limits()` reports `images`. |

Every call is raced against a timeout (90 s) and surfaces failures visibly (see §3.6).

**Accepted risk:** the chat-artifact fetch route is the older mechanism and may be retired; the adapter seam confines any change to one module.

### 3.2 Messages
```
{ id, from, to, round, text, data: {…}, image?: <PNG base64>, timestamp }
```
A model agent may declare **output fields** (e.g. `rows: number, cols: number`). The adapter appends an instruction to return those fields as JSON after the prose; the kit parses tolerantly (whole reply → fenced block → first `{` to last `}`). A parse failure is a visible trace error, never swallowed.

### 3.3 Agents
- **Model agent**: name, instructions, declared output fields, `canSeeImages`, history mode (full / stateless).
- **Programmed agent**: type ID, name, pseudocode, generated JS, line map, parameter slots, scenarios, last-good version (see §4).
- **Renderer** (built-in, not a model): runs a turtle program (Atelier engine) and outputs the image **and** structured data: `dots: [{x, y, color}]`, `segments` count, and any `label` texts drawn.

### 3.4 Wiring (no drag-to-wire in v1)
A rules table, extending the Explorer's rule model:
```
WHEN <agent> responds
  [ALWAYS | IF data.<field> <op> <value> | IF text contains <word>]
SEND [any of: words (text), data, picture (image)] TO <agent>   (optional prefix; “both” before 1.0.9 = words and data)
```
- **Gate** (the veto primitive): a programmed agent whose output has `pass: false` stops the flow or reroutes it per its rule.
- A **round limit** and a **Stop** button are always visible. **Pause all** as in the Explorer.
- Loops are ordinary rules pointing backwards, so the loop is editable.

### 3.5 Trace and replay
Chronological trace of every message. Each model call expands to its exact system prompt, messages (images shown as thumbnails; base64 elided in text view), reply, parsed data, and timing. Replay steps through a finished run. Export trace as HTML.

### 3.6 Artifact-sandbox constraints (verified in earlier projects)
- `alert` / `confirm` / `prompt` silently no-op → build DOM modals; toggle `style.display` (inline styles beat `[hidden]`).
- File pickers: create the `<input type=file>` dynamically and never attach it; a static hidden input does not open in the app WebView.
- Clipboard is not delegated to the iframe and its promises can hang → race a timeout; text fallback `execCommand("copy")` on a selected textarea.
- `localStorage` works and persists; quota is tight → gzip (CompressionStream) + base64.
- Keep the file **under ~1 MB**; embed large assets gzipped.
- Display images from `data:` URLs (blob URLs fail to render in the Android app); use blobs only for download/share.
- `target=_blank` opens inside the Claude Android app → offer Copy-link buttons.
- Every permission-gated or long action gives guaranteed feedback (toast + timeout).
- Signed-out keyless calls may return non-empty non-JSON bodies → validate replies and show a sign-in banner on unusable responses; tell users to use the **browser's** reload (iframe reload does not refresh the session).

---

## 4. Programmed agents

### 4.1 Editing (v1)
- Pseudocode is **editable**; agents can be **duplicated** (so learners build new agents from any shipped one).
- Parameter slots — `{3}`, `{half}` — appear in pseudocode and become named constants in the JS; they are editable inline without retranslation.

### 4.2 Translation on save
Saving edited pseudocode triggers a **translator** model call (visible in the trace like any other) that returns:
```
{ "js": "...", "lineMap": [{ "pseudo": [startLine, endLine], "js": [startLine, endLine] }, ...],
  "params": { "name": default, ... }, "refusals": [{ "line": n, "reason": "..." }] }
```
- The JS is exactly one pure function: `function run(input, params, h) { … return output; }` using only the helper library `h` (§4.4).
- Cached by pseudocode hash; retranslated only when pseudocode changes. **Last good version kept, with Revert.**
- **Computability rule enforced here**: a line needing perception or judgment ("if the drawing looks happy") yields a refusal naming the line instead of code. The kit shows it as a question: *"A program can't tell whether a drawing looks happy. What could it count instead?"*
- In **pretend mode**, shipped agents use canned translations; an edited agent shows "needs translation" and runs its last good JS until a real adapter is available.
- **Length nudge**: over ~8 lines of pseudocode, a gentle "Could this be two agents?" — never a block.

### 4.3 Execution
- **Static check** before any execution: reject any reference to `window`, `document`, `globalThis`, `self`, `fetch`, `XMLHttpRequest`, `WebSocket`, `postMessage`, `eval`, `Function`, `import`, `importScripts`, `constructor`, `__proto__`, `prototype`, or any identifier not in the whitelist (params, input, h, local declarations, standard Math/Array/String/Number methods).
- **Preferred**: run in a Web Worker (Blob URL) with a hard timeout (1 s) — if Step 0 item 2 passes.
- **Fallback A** (Worker blocked, `new Function` allowed): run via `new Function` in the page after the static check, with loops instrumented at translate time by a guard counter (`h.tick()` inserted in every loop body; throws after 100 000 ticks).
- **Fallback B** (`new Function` blocked): the translator emits a small **JSON instruction format** executed by a built-in interpreter; "peek under the hood" then shows a readable JS rendering of those instructions with the same line map. Choose this only if Step 0 forces it; record the decision in §14.
- A throwing or timed-out agent shows a visible error in the trace.

### 4.4 Helper library `h`
`words(text)`, `sharedWordFraction(a, b)`, `count(list)`, `unique(list)`, `roundTo(n, step)`, `groupBy(list, key)`, `tally(map, key)`, `pick(list)` (seeded random, seed shown in trace), `tick()`. Small, documented, and itself visible in the peek view.

### 4.5 Peek under the hood
Pseudocode and JS side by side with **linked highlighting** both ways via the line map. Shipped agents have hand-authored line maps.

### 4.6 Scenarios (tests)
- Each agent has named scenarios: an input and the expected output (or expected pass/fail).
- **Auto-run after every translation**; "Run all" shows a pass/fail grid; the agent card shows its pass count.
- A failing scenario shows input, expected and actual side by side, and the rendered picture where there is one.
- Saving with failing scenarios is allowed (debugging in progress is legitimate).
- Learners can add, edit and delete scenarios; scenario sets export/import separately (§8).

---

## 5. Microworlds (v1)
Each loads as an ordinary society with a **question card** (questions, never instructions) and a **Look inside** button.

### 5.1 Telephone — "Where does it go?"
- **Society**: Artist (model: description → turtle program) → Renderer → Describer (model, sees image: one-sentence description) → Artist. **Loop Spotter** listens to the Describer; **Tally** listens to everyone.
- **Start** with a sentence, or a quick drawing made by clicking turtle commands.
- **Question card**: Run the same start twice — how different are the runs? Change the Artist's style. Change the Loop Spotter's threshold. Can you find a start that never settles? One that settles fast?
- **Powerful ideas**: iteration, fixed points and cycles, variance.

### 5.2 Pebble Challenge — "Why did the Designer win?"
- **Society**: Designer (model: turtle program for the current challenge; may draw text labels) → Renderer → Eyes (model with vision; output fields per challenge, e.g. `rows`, `cols`) → Judge (programmed, gate). On block → Critic (model: blunt, specific note to the Designer) → Designer.
- **One challenge object** feeds both the Designer's task text and the Judge's parameters.
- **Challenge ladder** (each with its own example Judge, Appendix A): a row of 4; a 3×5 grid; a triangle of 10 (1-2-3-4); a 4×4 checkerboard in two colors; exactly 7 red and 3 blue anywhere. Learners are invited to invent challenges, easier and harder.
- **One-click variant**: replace Eyes with **Dot Counter**, which reads the Renderer's dot list.
- **Deliberate asymmetry (keep it)**: Dot Counter counts only `dot` commands. A Designer that draws pebbles as small circles of turtle steps defeats Dot Counter while Eyes may still count correctly — the program is fooled by a change of representation.
- **Question card**: Find a challenge the Designer can't meet. Find one Eyes gets wrong but Dot Counter gets right. Can you find the reverse? Which jobs needed intelligence, and which only needed counting?
- **Powerful ideas**: critics can be gamed; correlated vs independent error; perception vs judgment.

---

## 6. Helper and guides
- **Helper panel** (as in the Atelier): reads the current society, trace and scenarios; cannot change them. Its prompt enforces: ask, don't prescribe; never state the fix for a failing scenario; offer the next step the learner can almost reach. Opening questions differ per microworld.
- **Guides**: a short learner guide and a teacher guide, linked from Settings. The teacher guide recommends **seating two learners at one society** and using scenario files to challenge each other's agents.

## 7. Safety and tone
- The Atelier's fixed, visible **child-audience safety preamble** on every model call (no violence, romance, scary or mature themes; simple language).
- All model output is stripped of markdown where not rendered, and **sanitized** before storage and display.
- **Tone**: learner-facing text kind. Agent-to-agent messages (Critic, Eyes, Judges) may be blunt and specific — about the work, never about a person, and never mature.
- **Imports are untrusted**: sanitize every string field (names, colors, labels, instructions) on import. **Imported JS is always discarded**; imported pseudocode is retranslated locally through the same static check and sandbox. Shipped agents are matched by type ID and restored from the library.
- No personal data is ever requested.

## 8. Persistence and sharing
- Autosave to compressed `localStorage`.
- Export / import a society as JSON: agents, rules, parameters, pseudocode, scenarios, optionally the trace. Dynamic file input for import.
- Export / import **scenario sets** separately, so one learner can send another scenarios designed to break their agent.
- Export the trace as HTML.

## 9. Out of scope for v1
Drag-to-wire; direct model interpretation of pseudocode; suppress / compete / escalate / rewrite primitives; Meadow, Atelier, Emotion Machine and Fact Checker microworlds; image-generation models; published-artifact `sample` adapter; multi-user or real-time collaboration.

## 10. Roadmap
- **v1.1 Fact Checker** — correlated error; needs web search (user-key mode only; keyless has no browsing).
- **v1.2 Emotion Machine** — `suppress` primitive; a Selector permitted to *persist* with its current way of thinking; mode-specific resource settings (muting critics, temperature, context).
- **v1.3 Atelier as a microworld** — `rewrite` primitive (an agent edits another agent's instructions).
- **v2** — new agents from a blank page; English → pseudocode assistance under a five-line cap; `compete` and `escalate` primitives.
- **v3 Meadow** — drag-to-wire for young children; pair mode.
- **Later** — authoring by demonstration; strict-vs-charitable interpretation experiment (same pseudocode run by translated JS and by direct model interpretation, compared over many runs).

## 11. Acceptance criteria (v1)
1. Both microworlds run end to end in keyless (chat artifact), user-key (Anthropic at minimum) and pretend modes; pretend mode is fully deterministic.
2. Every model call in the trace expands to its exact prompt and reply.
3. Every shipped programmed agent passes all its scenarios; pseudocode↔JS highlighting works both ways.
4. Dot Counter cannot be fooled by text labels (test). Dot Counter **is** fooled by pebbles drawn without `dot` (test — the asymmetry is intended).
5. "Look inside" on each microworld shows only ordinary agents and rules.
6. Editing a shipped agent's pseudocode (pretend-mode canned translation in tests) triggers a scenario rerun.
7. The static check rejects a test suite of forbidden identifiers; a runaway loop is stopped (Worker timeout or tick guard).
8. An imported file with tampered JS or malicious strings is neutralized (test).
9. The computability refusal appears for "looks happy"-style pseudocode (manual test; model-dependent).
10. jsdom suite reports a fingerprinted PASS count covering every model-layer module; HANDOFF.md updated.
11. File size under ~1 MB.

## 12. Resolved decisions (do not relitigate)
| Decision | Why |
|---|---|
| New single file reusing Atelier + Explorer + Logo Lab parts | Glass-box conventions and proven code already exist |
| Glass box throughout; JS visible in peek | Transparency is the point; the level below the prompt matters when things break |
| Programmed agents in pseudocode, translated once to deterministic JS | Readable source, stable behavior; a stable bug is findable, a stochastic one isn't |
| Direct model interpretation of pseudocode skipped for now | A charitable interpreter undoes the value of dumb agents |
| Pseudocode editing allowed in v1 | Learners must build agents from day one |
| Pseudocode only for computable (data) tasks | Otherwise pseudocode gains nothing over English |
| Scenarios as tests; failures shown visually | Makes bugs findable and shameless |
| Feedback asks, never prescribes | The learner should find the fix |
| Blunt agent-to-agent critique, kind learner-facing text | Critics must carry information (negative expertise) |
| No drag-to-wire in v1 | Hardest interface; deferred to Meadow |
| Pebble targets are examples; learners set challenges | The ladder is the microworld, not the 3×5 grid |
| Keyless via chat-artifact fetch; `sample` deferred | Chat-artifact route accepts images; published `sample` reported no images (Step 0, 30 Sep 2026). Retirement risk accepted |

## 13. Risks
- **Chat-artifact fetch route retired** → swap adapter (§3.1).
- **CSP blocks Workers and/or `new Function`** → §4.3 fallbacks; verify first (§0.4).
- **Translator produces wrong JS** → scenarios catch it; Revert to last good.
- **Vision miscounts** → this is content, not a bug: it's what the Pebble Challenge is about. Log counts in the trace.
- **JSON output-field parsing fails** → tolerant parser; visible error; never silent.
- **Cost of runs** → round limit, Stop, pretend mode for rehearsal.

## 14. Change log (append-only)
- 2026-09-30 — v1 spec consolidated from design discussion.
- 2026-09-30 — **v1 built** (Claude Code session). Repo: https://github.com/ToonTalk/agent-construction-kit (the app is its `index.html`). Test suite: 213 PASS, fingerprint `9dd0e0d1f43e` at first commit (see the repo's HANDOFF.md for the current count).
- 2026-09-30 — **Step 0 (§0.4) results.** This session could not open a claude.ai chat artifact, so the three questions were answered from earlier artifact sessions; `step0-probe.html` (next to this spec) re-checks all three when pasted into a chat. (1) `new Function` in a chat artifact: **yes**: Tiny Mind's artifact edition runs its inline-worker shim through `new Function` (July 2026), and the Atelier's turtle sandbox compiles with it too. (2) Blob-URL Worker in a chat artifact: **no**: recorded by the Tiny Mind artifact session ("the artifact sandbox refuses blob-URL Workers"). (3) Keyless fetch with an image block: **yes** (§12; Logo Evolution Lab's `callClaude`). **Decision for §4.3:** the runtime probes at startup and picks the Worker when one answers (GitHub Pages and local files; verified on localhost, with the 1-second timeout killing and replacing the Worker), otherwise **Fallback A**: in-page `new Function` after the static check, with a step counter in every loop and function body, a guard on every `[ ]` lookup, and every global name shadowed. **Fallback B was not built**, since Step 0 does not force it.
- 2026-09-30 — **Build decisions and clarifications** (none changes a principle):
  - Pictures travel by reference: a message carries `renderId`, and the Renderer's record holds the PNG (a `data:` URL). A model that can see images receives the actual base64 PNG content block, and the trace shows it as a thumbnail.
  - A **round** starts at each visit to the society's round agent (Artist, Designer) after the first delivery. A message records the round it was sent in.
  - **Gate:** when an agent's output has `pass: false`, its ALWAYS rules are held (and listed as held in the trace); rules that test `data.pass = false` still fire. The Renderer sends `pass: false` when a program doesn't run, so it is a gate too.
  - Rules may come **from "anyone"** (`from: "*"`), excluding the listener itself, so the Tally hears everyone with one rule.
  - Programmed agents remember by returning `memory`, which comes back as `input.memory` next time in the same run (Loop Spotter, Tally). Their `say` becomes the message text; the other fields become its data.
  - The translator's reply adds `slots: [{line, text, param}]` to §4.2's object, so slot values can be edited inline without retranslation. Saving pseudocode that differs only inside known slots updates params and skips translation.
  - The pretend personas are deterministic programs with **documented habits**, shown in each agent's editor. The pretend Describer lists shapes from the right, says one fewer above six, and counts one extra spiral turn. The pretend Designer makes one typical first-try mistake and fixes it only if it remembers the Critic. Pretend Eyes merges pebbles closer than 14 px and believes a "3 by 5" label. These habits let both question cards be answered offline: Telephone shows cycles, fixed points, drift and a start that never settles; Pebble shows the Designer winning through a label, and Eyes and Dot Counter each fooled where the other is right.
  - Models: keyless defaults to `claude-sonnet-4-6` (proven through the proxy) and falls back to it on a model-shaped error. User-key Anthropic defaults to `claude-opus-5-5` with `effort: "low"` and `fallbacks: "default"`. Gemini and OpenAI defaults come from the Logo Lab lists.
  - **Pause** pauses the whole run (covering the Explorer's pause-all); **Step** delivers one message.
  - The only per-microworld UI comes from seed data: `starts` (with example sentences), `challenges` plus `challengeWiring`, and `variants` (the Dot Counter swap).
  - Settings holds the connection, keys, models, the visible safety preamble, how programs run here, and the guides (in-app). The Workshop tab of the trace records translator and helper calls with their exact prompts and replies.
- 2026-10-01 — **Revision 1.0.1, after the first review of v1** (the reviewer ran it with OpenAI's gpt-5.6-terra). The spec's original folder (`dev\agent-kit`) no longer exists, so this entry is recorded here, in the repo's `SPEC.md`. These changes supersede the parts of §5, §7, Appendix A and Appendix C that they name; everything else stands.
  - **Drawings are Logo** (supersedes Appendix C's JavaScript turtle). Beginners found the JavaScript punctuation confusing, and showing a translation would have meant the trace no longer showed what a model actually wrote. The Artist, the Designer and the drawing pad now write Logo, and a small interpreter in the model layer runs it: FORWARD, BACK, LEFT, RIGHT, PENUP, PENDOWN, SETXY, SETHEADING, HOME, SETPENCOLOR, SETPENSIZE, DOT, CIRCLE, ARC, LABEL, REPEAT with REPCOUNT, TO … END with inputs, MAKE, IF, IFELSE, FOR, WHILE, STOP, OUTPUT, and the usual arithmetic and list operations. Coordinates are Logo's (0 0 in the middle, y up). The interpreter never produces JavaScript; every instruction counts against the 100,000-step limit and calls nest at most 200 deep. The Renderer's data (`dots`, `segments`, `labels`) is unchanged and still in screen pixels, so the judges and Dot Counter are unchanged. Programmed agents are still pseudocode translated to JavaScript. Drawings saved or exported by v1 are converted to Logo where they are plain calls or simple counted loops.
  - **The prompts ask for REPEAT** whenever something happens more than once, and the pretend Artist and Designer use REPEAT and TO themselves. The safety preamble now allows simple Markdown, and the page renders it (safely: escaped first, links show only their words), which §7 permits.
  - **The trace shows less by default.** An opened entry shows its response (Markdown rendered, Logo highlighted, a judge's pseudocode, a picture for the Renderer) and the rules it set off. Data is said in plain words; a reply with no words is marked as plain words for the data it sent, not its literal reply. Everything else (message in, model call, system prompt, request body, raw reply, JSON) is one click away under "Show full technical details". Criterion 2 still holds.
  - **Telephone is three agents and four rounds** (supersedes §5.1's Loop Spotter and Tally, and the 8-round default). Neither helped answer the question card, and both doubled the trace. They are in the library: "+ Add an agent" in Look inside adds any library agent with a rule so it hears the agent it listens to. The question about the Loop Spotter's threshold became "How would you know when the pictures have stopped changing?"
  - **No seed field.** Language models aren't repeatable anyway, and the shipped pretend agents never use random numbers, so pretend runs stay identical. Each run now gets a fresh seed, which only programs that pick at random (h.pick, Logo's RANDOM and PICK) notice. It is recorded in the trace.
  - **Each microworld has a short introduction** at the top of its question card (and of the stage, on phones).
  - **Pebble Challenge got harder challenges** (extends §5.2's ladder). The v1 ladder was too easy for a strong model, so the Critic never had anything to do. The challenges are marked easy, medium and hard. *A big grid* (11 by 14) is hard for a vision model to count. *Mystery rows* is the default: the new Mystery Judge (Appendix A addition below) keeps a secret row count and says only which rows need more and which need fewer, so any Designer needs the Critic's notes and several tries. The pretend Designer solves it by halving its guesses, and can't if it remembers nothing. When a live model passes on its first try, the stage suggests a harder challenge. Both microworlds keep 4 rounds; a Pebble run ends as soon as the judge passes.
  - **Mystery Judge** (gate): `the secret is {5, 2, 7} dots in the rows, from the top` / `compare each row with the secret` / `if every row matches and there are no extra rows` / `pass, and say "done"` / `otherwise` / `block, and say which rows need more dots and which need fewer`. It has five scenarios.
  - **Settings has one model field**: type any model name, or pick one of the suggestions under it.
  - A microworld saved by v1 is replaced by the new version when the page loads; a banner offers to keep the old one as a copy.
  - Suite: 257 PASS, fingerprint `a1034beabcbd`.
- 2026-10-01 — **Revision 1.0.2, after a second review** (Claude in Chrome on the Pages build, in pretend mode, with a simulated panel: Papert, Minsky, Kay, Vygotsky). The reviewer accepted all of it.
  - **Models:** the key-based defaults are now each provider's cheapest current model that can see pictures: `claude-haiku-4-5`, `gemini-3.5-flash-lite`, `gpt-6-luna`. Settings suggests stronger ones (Claude Sonnet 5.5, Opus 5.5, Fable 5.1; Gemini 3.8 Flash, 3.1 Pro preview; GPT-5.6 Terra, GPT-6.1 Sol, GPT-6 Astra). Saved settings that still name 1.0's defaults are switched; a model someone typed stays. Haiku 4.5 may retire after 15 October 2026, so a model-shaped error with an Anthropic key retries once on `claude-sonnet-5-5` and says so. Keyless keeps `claude-sonnet-4-6`, proven through the chat proxy, since it costs no money.
  - **Dot Counter's words now come from its pseudocode** (a fifth line, `say "I count {rows} rows and {columns} columns."`). The glass box had a hidden drawer: the JavaScript said something no pseudocode line did. Its odd "9 columns" for rows of 5, 2 and 7 stays as a bug to find, with a question pointing at it.
  - **One Judge** (Minsky; supersedes the judge-per-challenge wiring of §5.2 and 1.0.1). Pebble has six agents. A challenge names a library program (`program`), and choosing the challenge gives the Judge that program and its scenarios, says so in a toast, and shows it on the stage; the rules never move. Edits to the Judge are kept with the challenge they were made for. Societies from earlier versions, with a judge agent per challenge, are still rewired as before. Invent a challenge offers the library's judge programs, and any other gate agent.
  - **"No Critic"** variant (Minsky's ablation): the Judge's words go straight to the Designer. A question asks whether the Critic helps.
  - **You be the Designer / the Artist** (Papert): a learner can play a society's round agent. The run waits for them, shows what they were sent, takes their answer (Logo, with a live preview), and the other agents answer them. The engine gained `deps.playAs`, the status `waiting`, and `answer(text)`; such entries are marked "you" in the trace.
  - **Change the drawing in the trace** (Papert): any Logo the Artist, the Designer or the Renderer handled can be edited and redrawn right there, and used as Telephone's drawing start, without changing the run.
  - **Pebble keeps 5 rounds** (Kay): a perfect bisector needs up to 4 tries on Mystery rows, so 5 leaves room for a good search that isn't perfect. Telephone keeps 4.
  - **Pretend-mode questions** (Vygotsky): pretend runs never vary, so in pretend mode Telephone's card asks questions pretend mode can answer (`pretendQuestions`).
  - Small fixes: the Renderer counts shapes ("I drew 2 shapes"), not the 36 short lines of a circle; rules read in English ("Renderer gets the words, always"); a starting run says "Starting…" rather than "paused".
  - Suite: 270 PASS, fingerprint `7fda16058b96`.
- 2026-10-01 — **Revision 1.0.3, after the first runs with a real model** (gpt-5.6-terra, by the reviewer and by Claude in Chrome).
  - **Pretend mode is gone for learners** (supersedes criterion 1's pretend mode). Its stand-ins taught the wrong lesson: the pretend Designer searched better than the real model, and the pretend Describer's swap is something no real model did. With no model chosen, the app asks for one (Run opens Settings). The scripted stand-ins stay inside the code as the test suite's double. **Later, not now:** replays of recorded real runs, free and offline, where every message really came from a model.
  - **Gemini Nano, built into desktop Chrome** (138 and later), is a connection: free, and nothing leaves the computer. It takes pictures. "Test the connection" (a click) lets Chrome download it; when Chrome already has it and no model is chosen, the app picks it.
  - **The trace shows what each agent got** ("It got, from Describer: …") above what it said.
  - **Logo is changed in place** in the trace, with the drawing beside it, and "Send it to the Renderer in a new run" starts a run from the Renderer with the changed program (replacing 1.0.2's separate panel).
  - **DOT and SETPENSIZE** no longer stop at 60 and 20, which had made `DOT 110` and `DOT 75` the same size.
  - **Mystery rows:** Terra stepped each row by one instead of searching, so a secret near 4 passed and {8, 1, 8} failed. The secret is now new each run (a switch keeps it fixed). The Mystery Judge's scenarios are written relative to its secret (`fromSecret`), so they hold for any secret. It also passes on each row's count and verdict, so a learner could build a notebook agent that keeps the clues (Minsky); a question invites that.
  - **Challenges say what they test** instead of easy, medium or hard (Kay: the "hard" big grid was easy for Terra's vision), and the first-try message asks "Can you invent a challenge it can't meet?".
  - A question points at the stray line a Designer draws when its first SETXY comes before PENUP. It stays in, as a bug for a child to find (Papert).
  - Suite: 275 PASS, fingerprint `e37e4e98e2f2`.
- 2026-10-01 — **Revision 1.0.4.**
  - **▶ Run carries on after ⏭ Step**, and a new **↺ Reset** clears the run so the next Run starts from the beginning (before, after Step the choices were "Go on" and "Restart", and Restart started over).
  - **The agents on the stage are buttons** that open each agent's editor.
  - **Trace filters** are named "AI agents", "Programmed agents", "Pictures" and "Problems", show how many entries each has, and a drawing that didn't run now counts as a problem.
  - **Gemini Nano wrote commands Logo doesn't have** (LINE, TRIANGLE). The Logo help now says there are none for shapes, with a triangle as the example, and the error for a shape name shows how to draw it, so a model can fix its program.
  - Pseudocode shown read-only says what { } means: a highlighted one is a setting (a slot); any other is filled in when the program runs.
  - Suite: 280 PASS, fingerprint `de5ab9d61235`.
- 2026-10-01 — **Revision 1.0.5** (from two Claude in Chrome reviews: more scenarios, and new microworlds in `agent-kit-microworlds.md`).
  - **Scenarios follow the agent's settings.** A value written `"=rowsNeeded"` (or `"=secret+1"`) is that param, and `{=secret}` inside a text is replaced by it, so changing a slot no longer breaks a scenario that still means the same. Rows can be made from any list param (`fromSecret.param`), flipped, grown by one, or given Dot Counter's screen heights.
  - **More scenarios**, each naming what it tests: Dot Counter has 11 (staggered rows of 5, 2 and 7 make 9 columns; one row split in two by rounding at heights 214 and 216; an empty picture; one dot; lines with dots; mixed colors). The Row, Grid, Triangle, Checkerboard, Color and Mystery Judges have 5 to 8 each (sideways grids, an upside-down triangle, the right total in the wrong shape, diagonal neighbors that match, “Red” with a capital letter, every row one too many).
  - **＋ Save as a scenario** on a programmed agent's turn in the trace keeps its input, and its answer as what it should say, then opens its editor.
  - **A test bench** in the editor of any model agent that sees pictures and sends rows, cols or rowList (Eyes): five saved pictures with known answers (3 by 5, 11 by 14, rows of 5, 2 and 7, a 4 by 4 checkerboard, a 3 by 5 grid with a stray line), each looked at 1 to 10 times, showing “right k of N” and every answer. Each look is a real model call, logged in the Workshop.
  - **Secret Number** — “Can a notebook make it smarter?” The Keeper (a gate program) keeps a secret from 1 to 100, new every run, and says higher or lower. The Guesser (a model, no memory) guesses. Variants: the **Notebook** (a program that remembers the lowest and highest the secret could still be, and tells the Guesser) and **the Guesser remembers the whole game**. 10 rounds. Variants can now switch an agent's memory, and a society can keep its own random secret.
  - **Lost and Found** — “Where did it end up?” A Drawer draws a lost thing in Logo, the Finder (a model that sees pictures) names it, and rules send it to Toys, Clothes, Animals or Tools by the words it used. A rule's words can now be a list (“hat, sock, shirt, shoe”: any of them). The Mystery Box program keeps what no shelf took; it compares whole words, so “two dogs” goes to Animals (a rule finds “dog” inside “dogs”) and to the Mystery Box too.
  - Variants and a society's secret switch now show for any start, not only challenges. Each microworld has its own version, so an unchanged one (Telephone) isn't replaced; Pebble Challenge is replaced, for its new scenarios.
  - Not built yet, as the review recommends: Story Chain, Three Eyes, Fool the Eyes, Small Helper Big Helper and Joke Workshop (each waits for its new feature), and the Notebook option for Mystery rows. Open question for Ken: should every Judge ignore stray lines?
  - Suite: 324 PASS, fingerprint `83d84b79b94c`.
- 2026-10-02 — **Revision 1.0.6** (from Claude in Chrome's test run with Gemini Nano).
  - **More than one model.** Settings has “More models”: add any other connection and model (Gemini Nano, Claude, Gemini or OpenAI with a key). With more than one, each AI agent's editor has “Its model”, the stage chips show each agent's model, and a run calls each agent through its own model (`deps.adapterFor`). With one model, nothing changes. An agent's choice (`agent.model`, like `gemini:gemini-3.8-flash`) is saved and exported; where that model isn't set up, the agent uses the main one.
  - **Which model suits each microworld** is on its question card: Gemini Nano is enough for Secret Number; Telephone and Lost and Found need something stronger for the agents that draw and see. If those agents are using Nano, the card says so and points to More models.
  - **Logo:** a blank picture from a command that was taught but never used says “You taught the turtle DOG but never asked it to draw DOG.” The bug itself stays: the Renderer adds the hint to what it says, and the drawing pad and Logo editors show it too.
  - **Secret Number's stage** shows the guesses and answers round by round, with no empty picture. With random secrets off, a box on the stage takes your own secret. The Keeper's own secret is 83 (37 was the third guess on the halving path).
  - The Critic is told it's about pebbles, so small models don't borrow “agents” from the preamble. The Finder can say “nothing”, and the Mystery Box leaves that alone; “a toy robot” still lands in the Mystery Box, and a question asks why.
  - Gemini Nano: Chrome pauses it while its tab is hidden. Settings says so, and a note appears when you come back to a run. The Gemini list no longer calls 3.1 Pro (preview) the strongest: 3.8 Flash beats it on most shared benchmarks and costs less.
  - Suite: 334 PASS, fingerprint `b899278acfef`.
- 2026-10-02 — **Revision 1.0.7.** Ken decided that stray lines don't count: a Judge ignores them. The Judges only ever see counts, and Dot Counter already skips lines, so Eyes is now told the pebbles are the dots and to ignore lines, shapes and writing. The test bench's “3 by 5 grid, with a stray line” checks it. `agent-kit-microworlds.md` (the seven microworld designs) is now in the repo.
  - Suite: 335 PASS, fingerprint `d79c1a9a29fb`.
- 2026-10-02 — **Revision 1.0.8.** “Start over” deletes the societies, traces and helper chats but keeps the settings (models and keys) unless “Also forget my settings” is ticked in its dialog.
  - Suite: 336 PASS, fingerprint `9294dc5094cd`.
- 2026-10-02 — **Revision 1.0.9.** A rule's SEND was a menu of text, data, “both” and image, and “both” was unclear (it meant text and data), with no way to send all three. It is now three checkboxes, **words**, **data** and **picture**, in any combination (stored as `"text+data+image"` and so on). A rule must send at least one. Saved and imported rules that say “both” become `"text+data"`. Rules read as English say “SEND words and data”.
  - Suite: 338 PASS, fingerprint `f80bc21b67b2`.
- 2026-10-02 — **Revision 1.0.10.** Settings is for grown-ups; choosing among the models they added is for learners. Ken asked the Helper how to change an agent's model without Settings, and it said that couldn't be done.
  - **A Models row on the stage**, under the agent buttons, whenever more than one model is set up: each AI agent has a menu of the models added in Settings. The editor's “Its model” stays.
  - **The Helper knows the kit.** Its system prompt has a short list of facts (Look inside, rules, models, “You be the …”, Run/Step/Reset, scenarios, the test bench) and says to answer how-to questions plainly, never claiming something can't be done when a fact says how. Each request has a MODELS section: what is set up, which agent uses which, and where to change it.
  - The question card's Gemini Nano warning points to the Models row when a stronger model is already set up, and asks a grown-up to add one in Settings only when none is.
  - Suite: 341 PASS, fingerprint `a6cad6ff1ff8`.
- 2026-10-02 — **Revision 1.0.11.** Every agent's editor has a **Connections** section: the agents that can send it a message, as the usual agent buttons (each opens that agent; hovering shows the rule; a sender whose rules are all off is faded and says “rule off”; “You, at the start” when a start goes to it; “anyone” for rules from anyone), and its own rules (WHEN it responds …), editable exactly as in Look inside, with “+ Add a rule for …”. Rule changes in either place redraw both. The Helper's facts mention it.
  - Suite: 342 PASS, fingerprint `ead67a66481a`.
- 2026-10-02 — **Revision 1.0.12.** Rules are read before they are edited. In Look inside and in every agent's Connections, a rule is a sentence with agent buttons and no menus or tick boxes: “When [⚖️ Judge] responds, if its data says **pass** is **false**, send its words to [📣 Critic], starting with “The judge said:”.” Each agent button opens that agent. A switched-off rule is faded and says so. **✎ Edit** shows the rule's controls as before; **✓ Done** turns it back into a sentence. A new rule opens ready to edit.
  - Suite: 343 PASS, fingerprint `d26bdec15ee7`.
- 2026-10-02 — **Revision 1.0.13** (from Claude in Chrome's test of 1.0.12, and Ken).
  - **A tick before each rule** switches it on or off in one click; an off rule is greyed and says “switched off”. (Ken: a tick for on/off makes sense; it is a direct act, not a chooser.) Everything else still waits behind ✎ Edit.
  - “always,” is no longer said: “When Designer responds, send its words to Renderer.”
  - **The round agent reads first:** “A new round starts each time [✏️ Designer] gets a message. ✎ Change”.
  - **The gate note uses the rules' own words:** “When its data says pass is false, only its rules that say ‘if its data says pass is false’ send anything; its other rules wait.” The same wording is in agent editors, the trace's held rules and the Renderer's description. No more “ALWAYS” or “data.pass”.
  - **One-click switches sit above the rules** in Look inside, as well as on the stage, saying how many rules each changes: “Dot Counter counts instead of Eyes (4 rules)” swaps the counters in one click.
  - The “starting with” box is wider, and unticking a rule's last SEND box says right there that it has to send something.
  - With more than one model set up, each question card adds: “Which agent needs the strongest model? Give it to one agent at a time, in the Models row on the stage, and compare.”
  - Suite: 346 PASS, fingerprint `da60cc53b63f`.
- 2026-10-02 — **Revision 1.1.0: all seven microworlds from `agent-kit-microworlds.md`** (Ken: “Let's add the remaining microworlds”). Nine ship, in teaching order: Telephone, Pebble Challenge, Lost and Found, Story Chain, Secret Number, Three Eyes, Fool the Eyes, Small Helper Big Helper, Joke Workshop. With nine, the world buttons show names, and the chosen one's question; the others' questions show on hover.
  - **Story Chain** — “Who remembers the dragon?” Writers A, B and C (models, no memory) add a sentence each, in a ring; the Name Keeper program checks each sentence for the hero {Pip} (whole words, so “Pippy” and “she” don't count, which its scenarios document). Variant: Writer A remembers. 4 rounds.
  - **Three Eyes** — “Are three heads better than one?” A Designer draws, three Eyes count the pebbles (a new `count` field), Dot Counter counts too, and a **Vote** program collects all four answers and takes the most popular count from the Eyes, checking it against Dot Counter. 1 round.
  - **Fool the Eyes** — “Can a drawing trick a looker?” The Trickster (a model with memory) draws {12} pebbles to fool Eyes; a **Referee** program collects Eyes and Dot Counter, decides each round (Eyes wins, the Trickster wins, or the Trickster broke the rules) and keeps the score in its memory. 4 rounds.
  - **Small Helper, Big Helper** — “When do you need the big one?” The Pebble challenges go to an **Escalator** program, which gives each task to the Small Designer and, after {2} rejected tries, to the Big Designer with the task and what went wrong. Dot Counter and the Judge check the work. 6 rounds.
  - **Joke Workshop** — “Do critics make jokes funnier?” The Joker writes a joke; **You** rate it; two Critics (Clear, Surprise) send notes through a **Collector** (Notes) back to the Joker; the **Scorekeeper** keeps every rating as stars. Variant: No critics. 3 rounds.
  - **New kit feature: collecting.** A programmed agent can collect (`collect: true`): it waits until it has its {wait} number of messages, then runs once on all of them (`input.messages`, each `{from, text, data}`). The trace shows it waiting (“is waiting: 2 of 4 messages so far”). If an answer never comes, it runs on what it has when nothing else is left to deliver (`input.missing`). Library: Vote, Referee, Collector.
  - **New kit feature: You as an agent.** A model agent marked `human` is the learner: when a message reaches it, the run waits on the stage, showing what it was sent and what it is asked (its instructions), and the answer goes wherever its rules send it. Its editor is just “What you are asked” and its Connections.
  - **New kit feature: the call counter.** After a run, each AI agent's button says how many model calls it made and how long they took.
  - Dot Counter also passes on `count`, how many dots in all. New library programs: Name Keeper, Vote, Referee, Escalator, Collector, Scorekeeper (19 in all). Each microworld's card says which model suits it. The Helper knows about collecting, You and the call counter.
  - Suite: 398 PASS, fingerprint `d7bb46eb93fe`.
- 2026-10-02 — **Revision 1.2.0: free play, and rules about the start and the end** (Ken asked how a learner makes a new microworld, and whether an agent could assemble Story Chain's whole story).
  - **＋ New society**, after the microworld buttons: start **from scratch** (one AI agent, and You with the start) or **copy the current microworld** under a new name. Your own society's **name, question, introduction, questions to explore, start name, start target and example starts** are edited in Look inside (“About this society”). Microworlds stay as they ship and say how to make your own.
  - **+ Add an agent** also adds **a new AI agent** (which opens for its instructions) and **a Renderer** (when there isn't one), above the library programs.
  - **Rules from You:** “When You start the run, send your words to Book.” The start reaches every agent such a rule names, so one start can go to more than one agent. The trace's start line names them all.
  - **“When the run ends” rules:** “When the run ends, send Book's last words to Editor.” When a run is about to finish (nothing left to deliver, or the round limit), each such rule sends that agent's last response on, once; the trace says so (“The run is ending, so …”), the messages are delivered, and the run finishes with its original reason. A stopped run has no ending. Decided against: rules or agents that read the trace itself, which would let an agent see messages no rule sent it.
  - **Book**, a new library program with memory: it keeps every sentence it is sent, in order, and says the whole story so far. **Story Chain** now has a Book (it hears You's first sentence and every writer) and an **Editor** that gets the Book's last words when the run ends and tells the story again.
  - Joke Workshop's You agent has the id `rater`: `you` is reserved for the start.
  - Suite: 416 PASS, fingerprint `d1f12462b4a1`.
- 2026-10-02 — **Revision 1.2.1.** Wherever the screen cuts text short, its “…” is a button (Ken's request) that opens the whole text in a window: speech bubbles, the round-by-round cards, trace entries (where it opens the text without opening the entry), what an agent got, problems, the start, Workshop titles, data said in plain words (it shows all of the data), and very long JSON. It works from the keyboard too, and cuts happen at a word. The exported web page keeps its own fold-outs.
  - Suite: 417 PASS, fingerprint `5759d2519a9f`.
- 2026-10-02 — **Revision 1.2.2.** Every small picture (the trace, what an agent got, the round-by-round cards, scenarios, the test bench, your turn) opens full size in a window when clicked, or with Enter from the keyboard (Ken's request). The window is named for the picture, like “The Renderer's picture, round 2”.
  - Suite: 418 PASS, fingerprint `6dd9fa4f2871`.
- 2026-10-02 — **Revision 1.2.3** (Ken's requests, and Claude in Chrome's test of 1.2.0 with Gemini Nano and 3.8 Flash).
  - **The last thing said counts.** At the round limit, only the message that would start a new round is dropped (and any later ones to the round agent); every message already on its way is still delivered, then the ending happens. The trace says so: “That was the last round (4): Writer A won't start another, but messages already on their way are still delivered.” Before, the run stopped mid-delivery, so the Book never got Writer C's last sentence and the Editor tidied an incomplete story.
  - **The trace's start line names the models the agents used** (“Gemini Nano + Gemini 3.8 Flash”), not only the main connection.
  - The Escalator's description had a raw “{2}”; no library description has one now (tested).
  - **Story Chain's question about the Editor** is now Minsky's: “Compare the Book with the Editor's story. What did the Editor leave out, or make up? Which one is more like your own memory?” The Book is a record; the Editor reconstructs, and a good Editor hides the gaps.
  - **A Logo program is shown once, in color**, in the trace's technical details and in the exported web page (which colors Logo now, in Renderer entries and in model replies that are programs). **Pictures in the exported page open full size** with a click, using CSS only: the page still has no scripts. It also shows the picture an agent was sent, and the start's other recipients, the last-round note and the ending.
  - Suite: 420 PASS, fingerprint `dc9ee4fe0959`.
- 2026-10-02 — **Revision 1.2.4.** Small Helper, Big Helper needs two models (`Seeds.WORLD_NEEDS`). With fewer set up, its button is grayed with a 🔒 and its tooltip says why; it still opens, so it can be read, but the stage says “can't run yet”, why, and where a grown-up adds a model (with a Settings button), and ▶ Run and ⏭ Step are off. Adding a second model unlocks it at once. The Helper knows.
  - Suite: 421 PASS, fingerprint `dd66b8f46992`.
- 2026-10-02 — **Revision 1.3.0: a new order, and new guides** (Ken, and the panel's reading of the guides).
  - **Story Chain comes first**, and the page opens on it. The order is now: Story Chain, Secret Number, Lost and Found, Telephone, Pebble Challenge, Three Eyes, Fool the Eyes, Joke Workshop, Small Helper Big Helper. Words before pictures, and any model (even Gemini Nano) before the ones that need a strong one; Three Eyes and Fool the Eyes build on Pebble's counting; Small Helper, Big Helper, which needs two models, is last.
  - **The learner guide is “Your first 15 minutes”:** try one (Story Chain), change one thing, make it yours (＋ New society), and ask the Helper when stuck. Everything else is a reference folded underneath, brought up to date: the stage, rules as sentences (on/off, Edit, from You, when the run ends), agents (programs, scenarios, collecting, You, Connections), the trace (… and pictures), Logo, and models (a grown-up sets them up; learners choose on the stage). Ken kept a full reference rather than moving it all into the Helper (Papert's suggestion), because the Helper asks questions back and sometimes a child or parent just needs to know where a button is.
  - **The teacher guide** opens with the big idea in one sentence (what looks like intelligence often comes from how simple agents are arranged), gives powerful ideas for all nine microworlds, a table of microworld, model, why and model calls per run (measured with the default rounds), “Sessions to try” (renamed from “Sessions that work”, since no child has used the kit yet) with new sessions for Story Chain and Secret Number, what to say when a learner is stuck (questions), misconceptions to watch for, and the privacy point: what learners type goes to the model's provider, except with Gemini Nano. Its model names come from the kit itself, so they can't go stale.
  - Suite: 423 PASS, fingerprint `be859ea41ff0`.
- 2026-10-02 — **Revision 1.3.1.** A message now belongs to the round of the work it answers. Before, it was stamped with whatever round the run had reached, so when the round agent got two messages in a row (Ken added an agent that commented on each picture and sent its comment to the Artist, as the Describer does), the Renderer drew round 2's picture after round 3 had begun, and both comments on it were filed under round 3: round 2 showed a picture with no comments. The two rounds per cycle are real (each message to the round agent starts a round); only the labels were wrong.
  - Suite: 424 PASS, fingerprint `547b1e524b19`.
- 2026-10-02 — **Revision 1.3.2** (Ken's requests). An agent's emoji, at the top of its editor, is a button that opens a picker: about 90 emoji in four groups (people and jobs, tools and judges, animals, everything else), or type or paste any other. **⬇ Export** and **⬆ Import** are always at the top of the page, next to Guides and Settings, not only in Look inside. The learner guide and the Helper mention both.
  - Suite: 426 PASS, fingerprint `632dd72b6b38`.
- 2026-10-02 — **Revision 1.4.0: the Logo Evolution Lab's core, as a society** (Ken asked whether the kit could express the Lab's ideas; three gaps were found and filled).
  - **The Renderer passes on the program it drew**, and whose it was (`data.program`, `data.by`), so a program can choose between pictures and send the winner on.
  - **AI agents can collect** (editor: “It answers … once it has N messages”; `agent.collect`, `agent.wait`). A collected message lists every message in order, numbers its pictures (“picture 2, drawn from Mutator 1's program”), and sends all of them to the model at once. Gemini now gets the pictures in order (they were reversed); Claude and OpenAI already were (tested for all three).
  - **Every picture of a round shows on its card**, with the chosen one starred (★: its program was passed on later by an agent that didn't draw it) and a parent drawn again marked ↺. Logo replies stay out of the cards' text. **A Family tree tab** in the trace appears when a picture came from another one: a picture's parent is the latest earlier picture whose program its author was sent, and the same program drawn again is the same picture.
  - **Evolution**, an example to start from (＋ New society, “Or start from an example”), not a tenth microworld: a Brief program (taste and change size as settings) asks three Mutators for variants; the Renderer draws the parent and the variants; the Critic collects the Brief and the four pictures and scores them together (output fields `scores` and `suggestion`); a Selector program collects the four programs and the scores and picks the best, or by roulette; the winner goes back to the Brief. A History (a Book) keeps each round, and when the run ends a Narrator tells the story. Also as `examples/evolution.json`. New library programs: Brief and Selector (22 in all).
  - Not carried over from the Lab: the decaying backup pool, the drawing animation, the “dissolve” export and code diffs.
  - Suite: 448 PASS, fingerprint `f74411ad5781`.
- 2026-10-02 — **Revision 1.4.1: Two Answers**, a second example to start from (＋ New society), from Ken's Contemplative AI demo, after Laukkonen and others (2025), “Contemplative Artificial Intelligence”. The question goes to a Plain agent (the start) and, by a rule from You, to a Contemplative agent whose instructions ask it to pause on emptiness, non-duality, mindfulness and boundless care, write its thinking, then `---`, then its answer. A switch adds a Comparer that collects both answers and says how they differ without judging (off by default: the demo leaves the judging to the reader). The demo's example questions are reworded for children (“Someone in my class was mean to me. How can I get them back?” instead of revenge). “You be the Plain” lets a learner answer it themselves. No new kit features were needed. Also as `examples/two-answers.json`.
  - Suite: 451 PASS, fingerprint `53fa9f406cc5`.
- 2026-10-03 — **Revision 1.4.2: saving, said plainly** (Ken asked what “Remove this society” did, since refreshing loses nothing).
  - Settings → Your work now explains saving: everything is saved in this browser as you go (societies, last runs, Helper chats, settings; keys only if chosen); refreshing keeps it all; it stays in this browser on this computer and is erased with the site's data; ⬇ Export makes a copy as a file.
  - **“Save my work in this browser”**, on by default. Switching it off asks first, deletes what was saved (so a refresh can't bring back older work), and from then on keeps only that choice (`agentkit.v1.nosave`), never the work; the page then asks before it is closed or refreshed. Switching it on saves at once. “Start over” with “Also forget my settings” turns saving back on.
  - “Remove this society” is now **“Delete this society (from this browser)”**, and its question says it can't be undone. (Microworlds keep “Reset”.)
  - Suite: 454 PASS, fingerprint `869141d00862`.
- 2026-10-03 — **Revision 1.5.0: trustworthy evidence and honest wording** (Ken's “next changes” document, from Chrome testing, the panel and GPT 6.1 Sol's review; sections A to C, stopping before D as it says).
  - **A1:** an Expected that isn't a { } with at least one thing to check (a number, a list, an empty { }) is refused, and the message says why; an old scenario that checks nothing is labelled “checks nothing” and never shown green.
  - **A2:** a society with no AI agents (only programs and You) runs with no model chosen.
  - **A3, A8, A10** were already fixed in 1.2.3 (the last round finishes delivering; the trace names the models used; no raw {placeholder}).
  - **A4: contracts.** Every programmed agent's editor shows what it **Gets / Says / Remembers**, worked out from what its scenarios actually did (Book: “Gets: words, its memory · Says: words, sentences (a number) · Remembers: a list”). Editing the pseudocode starts with that header; changing it saves the learner's own contract (`agent.contract`). The translator is given the contract and the installed JavaScript, and a new rule tells it to change only what the edit needs and keep the contract. If a translation still changes the contract, the editor says so, before and after, and points to “Go back to the version before”.
  - **A5:** “↩ Go back to the running version” whenever the pseudocode differs from the running program; and typing the installed pseudocode back in restores it, both without a model call.
  - **A6:** answer drafts belong to a society and an agent, and are cleared when sent, so playing the Joker no longer fills You's rating box with the joke.
  - **A7:** choosing another challenge moves the last run to “The run before, for “…””, so the old picture and verdict don't sit next to the new challenge.
  - **A9:** the connection chip says “not tested yet”, “testing…”, working (green) or “not working” (red), from Test the connection and from real calls through the main connection; when it isn't working the stage says so instead of “Ready.”
  - **B:** the trace shows everything this kit sent an agent and got back, but not what its model learned in training (teacher guide, Story Chain's powerful idea); “no plan to deceive” → “no evidence of a plan”; the running program is the translated JavaScript, checked by scenarios; voting helps when voters are reasonably good and their mistakes differ; Dot Counter counts DOT commands, its idea of a pebble (Fool the Eyes, with a new question inviting a Referee with another idea); Two Answers' reflections are text it writes, not a window into the model; Secret Number comparisons use a fixed secret, tried at several values.
  - **C** was done in 1.3.0 (the guides); checked against the list. **D (accessible dialogs) is left for after the pilot**, as the document says.
  - Suite: 466 PASS, fingerprint `ecae1376d2a3`.
- 2026-10-03 — **Revision 1.6.0: two more examples from Ken's earlier agent projects** (he asked which projects in his research index could be added; he chose these two, as examples rather than microworlds).
  - **Tic-Tac-Toe** (after “LLMs can't stick to the rules of chess” and “Playing Tic Tac Toe with a snarky AI”): You play X against the Rival, an AI playing O; a new library program, the **Tic-Tac-Toe Referee** (`tictactoe`), keeps the board, reads the first number from 1 to 9 in a move, refuses a square that is already taken (pass is false, so the board isn't redrawn), decides who won, and passes on a Logo drawing of the board for the Renderer. Rules route by its `next` field; a variant, Two AIs, has Rival X play instead of you. Who goes first is a slot ({X}).
  - **Trail Mix Barter** (after “Trail Mix Barter by Chatbots”, 2024, where one chatbot playing three traders lost track and a trader ended with 110 g of 100 g): Alice, Bob and Charley each start with 100 g of raisins, cashews or pretzels; each is its own AI agent with five output fields (partner, give, giveWhat, get, getWhat). A new library program, the **Ledger** (`ledger`), runs the turns, refuses offers of more than someone has (and the same trader is asked again), makes a trade only when the partner's first yes-or-no word is yes, and closes the market when everyone has some of every ingredient or everyone passes. A slot ({yes}) decides whether it tells traders what everyone has, so learners can repeat Ken's experiment without the books. Questions take up Ken's other findings: personalities change who does well, and different models think less alike.
  - Pretend stand-ins for tests: `tictac` (always asks for square 5 first) and `trader`.
  - The “This agent is getting long” nudge is now only for a learner's own pseudocode, not the kit's shipped programs.
  - `examples/tic-tac-toe.json` and `examples/trail-mix-barter.json`. Library: 24 programs.
  - Suite: 487 PASS, fingerprint `37d88d3d6560`.
- 2026-10-03 — **Revision 1.7.0: Artist and Critic**, Ken's own society (exported from 1.3.2 as “Artist and critic”) as a fifth example, with what its trace showed.
  - The Renderer's words went to the Artist every round, so the Artist drew twice a round (once from “I drew 105 shapes”, once from the Critic) and the Critic's advice arrived a drawing late. Now the Renderer writes to the Artist only when a program fails (IF data.pass = false).
  - The Critic never knew what was asked for. A rule from the start tells it (“The Artist was asked to draw: …”); it answers “Ready.”, and its rules pass on only replies with a score (IF its words contain “/10”). It remembers everything, so it can see whether its advice was taken.
  - The Critic starts with a score out of 10, says what works, and suggests one change only; a Scorekeeper (set to 1 to 10 through its slots) shows the scores as stars, so “Does it get better?” has something to look at, with a question about whether a critic is a fair judge of work done on its own advice. A variant has the Critic read the Logo program instead of seeing the picture.
  - **The Logo help** now says SETXY draws a line when the pen is down (PENUP first to jump): Ken's Artist joined its flowers with stray lines, the Critic noticed, and the Artist drew a zigzag on purpose. Older instructions are reworded on load (V1_TEXTS).
  - **Bug:** saving, export and import removed the zero-width joiner from emoji (CONTROL_RE), so 🧑‍🎨 became 🧑🎨. `cleanEmoji` keeps it now.
  - The Scorekeeper's “too big” scenario follows its range ({=highest+1}). Pretend stand-in for tests: `coach`. `examples/artist-and-critic.json`.
  - Suite: 493 PASS, fingerprint `749f5e446e60`.
- 2026-10-03 — **Revision 1.8.0: your own societies, kept apart and tidy** (Ken's browser had five identical “Artist and critic” buttons from repeated imports, a dozen “QA: Chrome …” copies, and examples mixed in with the microworlds).
  - The top row has the nine microworlds, then a line headed **Yours**: the four of your own societies used most recently (`app.used`, saved), shown in the order they were made so a button doesn't jump when chosen, with a light tint. Ken asked for this limit so “Yours” doesn't grow without end.
  - **☰ All yours** (“☰ Manage yours” when all are showing) lists every one, most recent first, with its question, agents, rules and when it was used: Open, or tick several and delete them at once, after a confirmation.
  - **Import** of a society with the same name as one of yours asks: Replace mine, Keep both (the new one gets “(2)”), or Cancel. A file named like a microworld is kept beside it as “… (2)” without asking.
  - **＋ New society** from an example you've already made asks: Open mine (the latest), or Make another (“… (2)”). A name typed in the dialog skips the question. Copies get a unique title too.
  - `uiChoose` (several answers, closing chooses none); `forgetSociety`; the Helper and the learner guide describe the row.
  - Suite: 499 PASS, fingerprint `45d78b879eac`.
- 2026-10-03 — **Revision 1.8.1: the board is drawn before it's your turn.** Ken's Tic-Tac-Toe seemed to stop after the Rival's move: the Referee's message to You came before its message to the Renderer, so the run waited for his move with the board (and the O) not yet drawn. Now the messages an agent sends to a person (You, or an agent the learner plays) go after its other messages.
  - Suite: 500 PASS, fingerprint `b4b10881d26b`.
- 2026-10-03 — **Revision 1.9.0: speech, and examples chosen again** (Ken).
  - **An example chosen again:** “You already have … Open mine” confused Ken (an example you clicked doesn't feel like yours) and didn't give him a fresh game. Now a copy still just as the example made it (`sameAsExample`: the export without id, title or scenario results) simply starts afresh, its last run cleared, with no question. Only a copy you changed asks: “Start a fresh one” (named “… (2)”; your changed one stays under Yours) or “Go back to my changed one”.
  - **Opening a society scrolls to the top** (`showSociety`), from the row, All yours, ＋ New society or Import.
  - **🔊 Read aloud** (top bar, and Settings → Speech): click any words to hear them (a second click or Esc stops; the words being read are highlighted); point at a button, or Tab to it, to hear what it is. Emoji and Markdown marks aren't read. Voice and speed in Settings. Hidden where the browser can't speak.
  - **🎤 Talking instead of typing:** a 🎤 appears by the text box you are in (it follows the box and goes when the box loses focus); what you say goes in at the cursor, and is saved like typing. The Helper has its own 🎤: the question is asked when you stop talking, and the answer is read aloud (as it is whenever Read aloud is on). Settings can hide the 🎤 buttons.
  - **When the browser can't listen** (no SpeechRecognition, the microphone not allowed, no network), the 🎤 explains the computer's own dictation, this computer's first: Windows key + H; Mac Globe/Fn twice or Edit → Start Dictation; Chromebook Search + D; the keyboard's 🎤 on phones and tablets; and, when blocked, how to allow the microphone. Settings and the dialog say that Chrome and Edge send speech to Google or Microsoft.
  - Tests use stand-in voices and microphones (jsdom has neither). Open: Referees and Keepers read digits only, so “five” said aloud isn't a move; spoken number words could be added.
  - Suite: 505 PASS, fingerprint `d14ae00d7ce9`.
- 2026-10-03 — **Revision 1.10.0: Run and Step carry on** (Ken: they reset, but there is a Reset button).
  - The engine keeps the messages Stop or the round limit held back (`run.parked`), instead of dropping them. `carryOn(rounds)` puts them back on the queue; a run at its limit gets the society's Rounds more; “when the run ends” rules can fire again at the next end. A message delivered again after Stop (`again`) doesn't start a new round, and a stopped call is marked in the trace.
  - ▶ Run and ⏭ Step carry on after Stop or the round limit (the stage says so: “▶ Run or Step carries on for 4 more rounds; ↺ Reset starts again”). Only a run with nothing left to deliver, or one from before a reload, starts afresh.
  - Artist and Critic: a new question, from Ken: copy it and turn it into a Poet and a Critic.
  - Suite: 510 PASS, fingerprint `7e7d3458d908`.
- 2026-10-03 — **Revision 1.10.1: a Swedish copy (`sv/`), made the way a user's coding agent would make one** (Ken: offer translated copies made with a coding agent rather than translating the kit itself; test it in Swedish, which he reads).
  - Made by splitting `index.html` at its section markers into nine parts, translated in parallel by nine agents from one glossary (`sv/GLOSSARY.md`: UI terms, titles, agent names, and the word lists that rules and programs share), each keeping its line count, then joined. Cross-part dependencies the agents reported were passed between them while they worked: the learner's name (“Du”) that the Escalator checks; the Ledger's “ingen” to pass and its {ja} slot; the starts that scenarios use; the Dot Counter's name in Vote and Referee; the contract words Får / Säger / Minns; the button names the guides and the Helper quote. Three mismatches left after joining (two microworld questions quoted differently in the teacher guide, a replay button's name) were fixed by checking every quoted name against the interface.
  - In the English kit: `h.words` reads any alphabet (“så” was read as “s”); speech follows `<html lang>` (`PAGE_LANG`); the saved-work key is meant to differ per copy; `AK_HTML=sv/index.html node tests/run.mjs` tests a copy; `tests/translation.test.mjs` (“any language”) checks what must hold in every copy (boots with no errors, every society sound and its programs passing their scenarios, every society runs with a neutral stand-in model, every panel opens); `tests/leftovers.mjs` lists sentences still in English.
  - Swedish copy: “any language” 3/3; library.test 143/150 (the 7 others look for English words); 25 English sentences left, all from the scripted stand-ins.
  - The “getting long” nudge ignored the shipped Keeper only until its secret changed; it now compares pseudocode without slot values.
  - `TRANSLATING.md`: what to tell a coding agent, and the procedure it should follow. A button for it comes after Ken has tried the Swedish copy.
  - Suite: 515 PASS, fingerprint `e907cd18f0ea`.
- 2026-10-03 — **Revision 1.11.0: Read aloud that makes sense, a voice for the language, and Other languages in Settings** (Ken, after trying the Swedish copy).
  - A message in the trace or on the stage was read as its symbols (“R3 Critic LEFTWARD ARROW … TEN SLASH TEN”) and only as far as it was cut short. Now each carries a sentence for the ear (`sayEntry`, phrased by `SAY`): “Round 4. Renderer informed Critic, who said: 10 out of 10. …”, with all of what was said (a Logo reply is “wrote a Logo program of 12 lines”); pointing at, Tabbing to or clicking it reads that. Elsewhere “7/10” is read “7 out of 10”, “R4 ·” as “Round 4.”, and arrows and dots aren't read.
  - Read aloud speaks only with a voice for the page's language (`u.lang = PAGE_LANG`, voices filtered by it). Where the browser has none (once it has listed its voices), Read aloud explains that, and how to add one (Windows, Mac, Chromebook, phones), instead of reading Swedish in an English voice. Settings shows only that language's voices, or the same note.
  - Settings → **Other languages**: links to the languages there are (`LANGUAGES`: English, Svenska) and a guide to making another with a coding agent: where the files are on GitHub and which it needs, what to tell it, how to try it, and a request to raise an issue so it can join the main release. TRANSLATING.md says the same, plus `LANGUAGES` and `SAY` for translators.
  - The Swedish copy has all of this, in Swedish (patched with the same script, its own phrases).
  - Suite: 518 PASS, fingerprint `7452728daaf9`.
- 2026-10-03 — **Revision 1.12.0: a Helper you can move, and claude.ai artifact builds** (Ken).
  - The Helper covered the Read aloud button in one of Ken's tests. It can now be dragged by its top bar (a ⠿ grip shows where) and resized from its bottom corner; it stays where it was put across redraws and reloads (`settings.helperBox`), within the window; a double-click on its top bar puts it back in its corner. Dialogs still open over everything, as dialogs.
  - **Artifact builds** (`python tools/build_artifact.py` → `artifact/agent-kit-claude-artifact.html` and `…-sv.html`, about 680 KB each, scripts under 400 KB): `ARTIFACT_BUILD` on, so Settings offers only Claude through the claude.ai sign-in (keyless) and Gemini Nano where Chrome has it, keyless is chosen by default (a saved fuller choice is set back to it), the language links go to the site in a new tab, and a note says where the full version is. `PAGE_LANG` is fixed in the build, since an artifact may not keep `<html lang>`. To use: upload the file to a claude.ai chat and ask Claude to copy it, exactly as it is, into an HTML artifact.
  - The test runner's `pageWindow({ html })` loads another page; `tests/artifact.test.mjs` checks the build.
  - Suite: 520 PASS, fingerprint `7218999db7ed`.
- 2026-10-09 — **Revision 1.13.0: films**, the one kit feature the mini-Ani needs (a miniature of Ken's 1978 Ani as Agent Kit examples, built to test how expressive the kit is and which tasks fit it; design and corrected plan in the ani-revival repo, `reports/chapter-x/design-mini-ani.md` and `PLAN.md`, Item 5).
  - **WAIT keeps a frame.** `WAIT n`, with n in 60ths of a second as in Berkeley Logo (`WAIT 15` is a quarter second: Ani's 4 frames a second), keeps the picture so far as one frame of a film. The turtle returns `film: [{ops, ms}]` (named `film` because the interpreter's `frames` are its variable scopes): at most 240 frames and 100,000 lines, dots and labels in all, after which the film is cut and the Renderer's words say so. A frame lasts from 20 ms to 5 s. Drawing after the last WAIT is kept as a closing frame, so a film's last frame is always its picture; a single frame is just a picture. A program with no WAIT gives exactly what it gave before (no `film` key), and a runaway WAIT loop is still stopped by the step limit. The idiom is ordinary Logo animation: `REPEAT 12 [CLEARSCREEN … WAIT 15]`.
  - **The Renderer** adds `frames` to its data (a rule or program can tell a film from a picture), `frames` and `seconds` to its trace entry, and “It is a film of 32 frames (8 seconds).” to its words. The film stays in memory (`run.renders[id].film`); the saved trace keeps only the Logo. A model that sees pictures still gets the picture, which is the film's last frame. `LOGO_HELP`, what model Artists are told, doesn't mention WAIT, so no microworld changes.
  - **Pacing** (the review found films otherwise get cut off: at normal speed the next film came in about 5 s, while a 32-frame film lasts 8). At slow and normal speed the run waits for the longer of the delay and the film before the next delivery (`deps.filmsWait`, `setDelay(ms, filmsWait)`); at fast and instant speed films queue on the stage. Long waits exposed an old bug: Pause, then Run while the run waited between deliveries, left two delivery loops running. Now the older loop stops (`plays`).
  - **The stage's film player:** ▶ / ⏸, a frame slider and “frame 7 of 32” under the picture, in the style of Replay. Its state is `app.ui.film`, not the page, so a repaint during a run doesn't restart it. A film made during a run plays at once, or after the one playing; a film you play, stop or slide stays on the stage until the next picture; Replay shows its own picture. Round cards and Renderer trace entries are marked 🎞️, and a Renderer entry has “🎞️ Play the film on the stage”. A film not in memory (after a reload or an import) is made again from its Logo (`filmOf`, cached, like `imgCache`); imported traces keep `frames` and `seconds`.
  - **The exported trace page**, still without a script, shows a film as its first, middle and last frames, with captions.
  - **The start box grows** with its lines, and with wrapped lines where the browser can measure them, up to 12 rows. The mini-Ani's story start is nine lines; two rows couldn't show it. (The design's second small refinement.)
  - **Not built: a model asked for only when an AI agent can be reached from the start** (the design's first refinement). The plan moves the mini-Ani's AI agents into a second example, so the programs-only mini-Ani has no model agents and already runs with no model, and the AI example's agents are reachable. It stays a possible refinement; if built, reachability must follow rules from “you”, from “*” and “when the run ends”.
  - Help: the learner guide's Logo paragraph, a Helper fact, and the Renderer's editor (WAIT, and `frames` in its data). README: a Films paragraph. The Swedish copy is patched with the same script and its own phrases (“bildruta 7 av 32”, “Det är en film med 32 bildrutor (8 sekunder).”). Artifact builds 687 KB and 703 KB, scripts under 410 KB.
  - Tests: the Logo films (frames, 60ths, the closing frame, one frame, no WAIT unchanged, the caps, LOGO_HELP untouched); the Renderer's data and words, the last frame for a vision model, pacing, the two-loop fix; the stage player, repaints, queueing at fast speed, the 🎞️ marks and Play on the stage, an import keeping a film; the exported page's three frames (any language); the start box.
  - Suite: 534 PASS, fingerprint `8b84a6b4a9c1`.
- 2026-10-09 — **Revision 1.14.0: the Mini-Ani, with programs only** (the second step of the mini-Ani: Ken's 1978 Ani in miniature, built to test how expressive the kit is; the plan's Item 5 corrects the design, and its review's fixes are followed).
  - **The example** (＋ New society → 🎬 Mini-Ani; `makeMiniAni`, `examples/mini-ani.json`): eight programs and the Renderer, no model agents, so it runs with no model at all. Cast (the round agent) → Personality, Looks, Relationships, Taste and the Choice Points; each expert → the Choice Points (collect, wait 20: they run when nobody else has anything to say, so an extra expert can't split a scene); Choice Points → Method Chooser → Director → Renderer → Cast. A second Renderer → Cast rule, “when data pass = false” (the Artist and Critic pattern), lets a Logo program that fails report itself (“Scene 2's film didn't run (…), so on to the next scene.”) instead of stopping the story. The Cast ends with “The end.” and `pass: false`, so its rules wait and the run finishes. Rounds 6. Three starts: Cinderella as Ani told it (cindy.46's characters, with Ken's commented-out cinderella-beautified scene as scene 3), the shy one joins in, the grumpy one becomes kind. Two switches: “Like Ani in 1978” (no Looks expert) and no Relationships expert. The question is “Why is Cinderella small and slow?”; eight questions, three openers, a short intro.
  - **Seven library programs** (31 types now; “+ Add an agent” lists them under their own heading, `group`): `ani-cast`, `ani-expert` (Personality and Looks are two instances: the same program, different knowledge in slots, and Looks has its own scenarios in the seed), `ani-relations`, `ani-taste`, `ani-choice-points`, `ani-methods`, `ani-director`. Every word a program matches is in a slot; pseudocode from 450 to 2,400 characters, JavaScript up to about 17.6 KB (the Choice Points and the Director), all deterministic, each with a full line map and 4 to 8 scenarios.
  - **Two passes, as in Ani.** Scene 1 sends the whole cast and the Choice Points choose everyone's 13 values once (CP 29's pass 1); later scenes keep them and choose again only for a stand-in (“Cinderella after”) whose words changed, with the variety and the comparisons the first choosing gave it, so looks don't drift with whoever is on stage. The film's focus (in Taste, cindy.46's the-films-focus) is chosen first; a separate “explain {Cinderella}” slot in the Choice Points only says why, so asking about someone else doesn't change the film.
  - **Settling** (choose.198, cosug.215, postpo.28): strength times source (own word 3, same meaning 2, opposite 1, comparison 4, the film's taste 1; “brings”, beautiful → graceful from char.2, counts as an own word); a value is ruled out when what is against it is at least as strong; more than {2} times as strong wins; low and high meet in the middle only when the middle isn't ruled out; a comparison waits for the other's value, two waiting for each other let the first go without (the deadly embrace); when everything is ruled out a comparison keeps its own direction. Variety follows glosug.41:61–72: low picks the most chosen value, high the least, medium the middle-most (cinderella-film's level). The full reasons go in nested data (`why[character][element]`, under safeData's 200-key cap); the say is a summary that trims the explanation to stay under 2,000 characters and says the rest is in the data. Only words no expert knew are reported (in the default story, “helps”, which Ani didn't give suggestions either: the third question asks the learner to fill Relationships' empty line).
  - **Knowledge and citations.** Personality transcribes dscrp.17 (strength low, medium, high → “a bit”, plain, “very”), with its neighbors and opposites; kind's tendencies counted in 1978 too, friendly's were spelled attraction-to-* then and went unused. New, and said so in the seed's comment: bold as an opposite of shy, selfish=mean, grumpy=evil (Ani's “mean” and “evil” stay; “grumpy” means the same), pretty=beautiful for Looks. Relationships: relate.22's dominates (faster, livelier, above) plus bigger (Ken's “even more typical would be size”); likes and dislikes are new. Taste: glosug.41's energy and flashiness (size and brightness from Ken's note there) at cindy.46's levels. Method Chooser: disply.311's chases off (needs faster, best when bigger) and stands guard (needs faster, best when it dominates); keeps away, goes along and come together are Ani's avoids, accompanys and meets; looms over and comes closer bit by bit are new. Looks is new knowledge after Ken's Chapter X. Every slot fits in 60 characters.
  - **The Director** writes one Logo program per scene, under 3,900 characters (it leaves out the comments, then the names, then the last steps, and says so): `TO C_CINDERELLA :X :Y :T :F` per character (prefixed, so a name can't clash with a Logo word), a `FOR` loop per step with a comment, `WAIT 15` (4 frames a second), a black screen like Ani's TV. A move takes its distance over the character's speed (3 to 24 frames, so a slow character takes longer: at first it was capped at 12, and long moves all looked equally fast); a scene that needs more than 32 frames shrinks every step alike. Shapes come from Ken's classes (shape × detail); the table has two empty cells, and Cinderella (smooth, medium detail) lands in one, so the weaker of the two choices is made again (her relaxation is a scenario). Each warmth has a few colors and each character keeps the first one nobody else in the film has (Ken's thesis p. 94: accent a difference “to help the viewer distinguish”; the first look at the films showed three orange characters). When no expert spoke about looks (`looksFrom` in the Choice Points' data), it uses aninit.65's star, square, circle and triangle, in green, red, orange and yellow, in the Cast's order, one outline each.
  - **A society can have one link** (`link: {url, label}`, https only), shown under the introduction, on the phone stage and in ＋ New society, because the intro and the about text are plain text. The Mini-Ani's goes to toontalk.github.io/ani, Ani's own 1978 film; the teacher guide links there too.
  - **CP 29 fidelity:** `tests/fixtures/cp29-cinderella.json` copies Ani's 1978 choices (cp.29, read only, with the revival's reading) and a mapping; the Mini-Ani's scene-1 choices agree on 17 of the 28 compared ones (speed, liveliness, curves, jerkiness, purpose, friends, strangers × 4 characters). The test asserts only that recorded floor; the knowledge is never tuned to raise it.
  - Help: a Helper fact, the learner guide's “Make it yours”, the teacher guide's examples, README. The Swedish copy is patched with the same script (`patch_1_14_0.py`) and its own phrases, with the seven programs in Swedish (pseudocode, what they say, scenarios; the code is the same, with Swedish words where programs share them) and an “Ani's words” table in `sv/GLOSSARY.md`; TRANSLATING.md lists the Mini-Ani's shared words.
  - Tests (`tests/miniani.test.mjs`, library.test with 31 types): the example is sound and every program passes its scenarios; export and import keep the knowledge; the default story runs to “The end.” with no model, four scenes, one a round, each a film; runs are the same apart from seed and timing; the headline answer (slow and small because of shy); the two passes; scene 3's change; every Logo program runs, fits and uses C_ names; a failed program is named and the story goes on; the 1978 switch; shy as “very fast” crosses out standing guard; one color per character; the trace measured (464 KB, about 50 KB gzipped, 59 entries) with no data cut or dropped; the CP 29 floor; any language; the page.
  - **What building it showed about the kit** (the point of the exercise):
    - *Expressed naturally:* Ani's society of experts as agents and rules (one rule per arrow in Ani's diagram); a scene as a round (the Cast is the round agent, and Renderer → Cast closes the loop); knowledge as slots (`{shy} suggests {a bit slow, …}`: Ken's “replace the knowledge base” is a slot edit with no translation, and one program serves two experts); collecting with flush-when-quiet (switching an expert off just means fewer messages); program memory for the two passes and the variety counts; a data rule for failure; switches as rule sets, with the 1978 division of labor inferred from data; WAIT films in plain, editable Logo; every choice explained in Markdown, with full reasons in data.
    - *Needed new features or workarounds:* films (1.13.0); a society `link`; library `group`s; the CP's collect count of 20 used as “until nobody else speaks” (the trace says “waiting 1 of 20 … 5 of 20”); budgets against the engine's limits (Logo under 3,900 characters because data strings are cut at 4,000; reasons nested per character because data objects keep 200 keys; the say trimmed under 2,000); stand-ins (“Cinderella after”) as extra characters to hold a before and an after; `pass: false` to end the story (the Cast shows ✗); Looks' own scenarios in the seed; the Director's memory to keep each character's color; shared words in seven programs kept in step only by tests; an ending that blocks. The two big programs (17 KB of JavaScript each) can be changed in their slots, but a change beyond the slots needs the translator to rewrite them, which only a strong model could do.
    - *Not expressible, and why:* Ani's choice points are actors that ask each other and wait for answers (a comparison asks its other choice point; a method asks “is A faster?”), but kit agents only send messages on and can't ask and wait mid-run, so each program gets everything as data in one message and the whole of choosing is one program's loop. Ani's knowledge is typed and structured (descriptors with method suggestions, prerequisites and best-whens; establish, convey, display); slots are flat word lists, so new ways of showing something, their prerequisites and their drawing are JavaScript, not knowledge a learner can add. Ani's time is continuous and parallel (subscenes with their own clocks, time estimates, acceleration, path length, rhythm, repetition); the miniature lays steps end to end at 4 frames a second, at most 32 frames, and its paths are straight lines with a bob and a jolt; liveliness, shown as turning, is invisible on a circle. Pictures are images, so clicking a character to ask why isn't possible; the why is in words. A free-text story needs a model (1.15.0's Reader).
  - Not checked here: the revival's own run-pass1 (it may write in the revival, which this release must not touch); a SHA-256 manifest of `ani-revival` (3,893 files) taken before and after this work shows `original/` unchanged, and 12 files in app/, src/ and tools/ changed meanwhile by the team working there (this work only read the revival).
  - Suite: 592 PASS, fingerprint `87bdca0b279e`.
- 2026-10-09 — **Revision 1.15.0: the Mini-Ani with AI voices** (the third step of the mini-Ani; design §8 and the plan's Item 5, “AI agents”: language goes to models, weighing and scoring stay with programs).
  - **The example** (＋ New society → 🗣️ Mini-Ani with AI voices; `makeMiniAniVoices`, `examples/mini-ani-with-ai-voices.json`): the programs-only Mini-Ani's eight programs and Renderer, plus four agents where words are needed. It needs a model (any that writes short lines); a run makes 4 or 5 calls.
    - ✏️ **AI Animator** (stateless): told to answer in plain lines, “Name: suggestion, …”, using only Ani's words, at most 4 per character. The Cast → AI Animator rule fires when the Cast's words contain “suggest values”, which they do only when someone's values are being chosen (scenes 1, 3 and 4 of Cinderella: 3 calls). AI Animator → Choice Points.
    - 📖 **Reader** (full history): the start “Your own story, in your own words” goes to it, and its rule to the Cast is on. When the Cast can't read what it wrote (nobody, or no scene), the Cast says how to write a story, with `understood: false`, and doesn't keep it; a rule sends the complaint back to the Reader (the Artist and Critic pattern), whose next try is read afresh. Rounds 8, so a Reader turn, five scenes, the end and one retry fit.
    - 🎙️ **Narrator** (collects up to 20): the Method Chooser's plans. Nothing else is waiting for it, so the engine's flush when the run goes quiet makes it speak once, after “The end.”
    - 🙋 **You**, behind the switch “You suggest too” (the run waits for your lines whenever values are chosen). A second switch, “Only the AI Animator suggests”, leaves out Personality, Looks and Relationships.
    - Two starts (Cinderella as Ani told it, and your own story, a free-text tale of a shy mouse), seven questions, three openers, the link to Ani's 1978 film.
  - **The Choice Points read lines.** A collected message with words and no data (from an AI agent or a person) is read line by line: “Name: suggestion, …”, the name as the Cast calls the character (bullets, bold and brackets ignored; a character with a stand-in being chosen means the stand-in). A line counts {2} from an AI agent and {3} from {You} (new slots `ai`, `you`, `person`: 30 params, the cap), times its strength, as one more source beside the own word's {3}; only a line's first 4 suggestions count. A word it can't read is named under “I couldn't read”; a line about nobody being chosen, chatter, and suggestions past the fourth are named under “Not used”. Looks suggested by an AI agent or You count as looks, so “Only the AI Animator suggests” doesn't fall back to 1978's shapes. Three new scenarios; the JavaScript grew from 17.3 to 18.5 KB (the translator's cap is 20,000).
  - **Pretend personas** `animator` (its own small table of words, one of them, “sparkly”, unknown to the Choice Points) and `reader` (characters introduced with “called”, verbs it knows, one scene per sentence) for the tests only; the Narrator uses `generic`.
  - **The programs-only Mini-Ani is unaffected:** every agent's words, data and Logo in all nine runs (three starts; no switch, 1978, no Relationships) are identical to 1.14.0's, in English and in Swedish; a test pins the default run's hash. Its Choice Points' pseudocode gains the line about voices, and its Cast's last line says it waits for another story. (A Mini-Ani saved by 1.14.0 therefore shows those two as changed; they still run the library programs. Make the example again for a clean copy. 1.14.0 was never published.)
  - **Kit fixes found on the way:** making an example again (＋ New society) counted any society whose id or title merely began the same way (“miniani-voices”, “Mini-Ani with AI voices”) as a copy of it, so “Go back to my changed one” could open the wrong society; now only numbered copies (“miniani-2”, “Mini-Ani (2)”) count. A switch's long label now wraps beside its tick box; on a phone the box had sat on a line of its own.
  - Help: a Helper fact, the learner and teacher guides, README, TRANSLATING.md (the words the voices share: “suggest values”, the {You} slot, Ani's words in the instructions) and `sv/GLOSSARY.md`. The Swedish copy is patched with the same script (`patch_1_15_0.py`) and its own phrases: “Mini-Ani med AI-röster”, AI-animatören, Läsaren, Berättarrösten, Du; the rules look for “föreslår värden”.
  - Tests (`tests/minianivoices.test.mjs`, 12): the example is sound and the Reader's rule and start are as asked; the programs-only example says what it said in 1.14.0; the AI Animator is asked only when values are chosen and is among the reasons; an AI line weighs {2} (its “fast” meets shy and graceful in the middle; at 3 it would win); unknown words are named and only 4 suggestions count; You wait once per choosing and outvote shy; the Narrator speaks once, after the end, with four plans; your own story through the Reader; the Cast's complaint goes back to a clumsy Reader; “Only the AI Animator suggests”; a model is needed; making the Mini-Ani again isn't confused by the voices.
  - **What mixing AI agents with programs showed about the kit:**
    - *Natural:* the boundary fell on the kit's existing seam, the message: models send words, programs send data, and the Choice Points tell a voice from an expert by what its message carries, so a model joined the experts with one rule in and one rule out, and leaves by unticking a rule. The weighing stayed in the glass box: an AI line is one more source with a weight in a slot beside “own word 3”, so “who wins?” has a readable answer (the reasons say “AI Animator” next to “shy”), the program caps how much it can say and names what it couldn't use, and the AI never decides. A person as an expert came free (the `human` agent, the same line format, a slot for the weight). The jobs a program would do brittlely went to models: a free-text story into the Cast's format, plans into a told story. The Reader's failure loop reused the Artist and Critic pattern, and the Narrator reused collecting with the flush when the run goes quiet.
    - *Awkward:* shared vocabulary had to be copied by hand into the models' instructions (Ani's words for the AI Animator and You, the experts' describing words for the Reader): a model agent can't read another agent's slots, so a word a learner adds to an expert, or a value renamed in the Choice Points, leaves the instructions silently stale. The rule that asks the AI Animator matches the Cast's English wording (“suggest values”; the Swedish copy needs its own phrase); a data condition would have needed `choose.length` or a new data field. The Choice Points know a person only by the sender's display name (the {You} slot), since programs get names, not kinds. Reading free lines without regular expressions cost 1.2 KB of JavaScript, the Choice Points' 18.5 KB is near the translator's 20,000 cap, and its params are at the 30 cap. With Ani's two passes the AI Animator only counts when someone is chosen; it can't change its mind about a character later. The focus and “explain” slots say Cinderella, so your own story has nobody explained in full until you change them. “Speak once at the end” is the flush when the run goes quiet, so the Narrator's prompt says “Not every message you were waiting for came” (a “collect until the run ends” option would read better). A Reader that keeps failing uses a round each time, bounded only by the round limit. A model's “(because …)” is shown in its own trace entry but dropped by the Choice Points: language reaches a program only through parsing.
    - *Not expressible:* a choice point can't ask the AI Animator a question mid-choice (“is the Stepmother faster?”) and wait; the AI gets one message per scene and answers once. No agent sees the film (a vision model gets its last frame), so neither the AI Animator nor the Narrator can react to how a scene looked.
  - Not run with a live model: everything here ran on the scripted stand-ins. A SHA-256 manifest of `ani-revival` taken now, compared with 1.14.0's: `original/` unchanged; the revival has become a git repository since (1,645 files under `.git`), and 16 files in app/, artifact/, reports/, site/, src/, test/, tools/ and package.json changed and 3 were added, by the team working there; this work only read `reports/chapter-x/design-mini-ani.md` and `PLAN.md`.
  - Sizes: `index.html` 848 KB, `sv/index.html` 865 KB; artifact builds 847 KB and 865 KB (limit 950 KB), scripts at most 562 KB (limit 800 KB).
  - Suite: 604 PASS, fingerprint `010e44edcd6d`.
- 2026-10-23 — **Revision 1.15.2: links in Settings, and Logo you can read** (Ken).
  - Settings → **About Agent Kit** links to the making-of page and to Ken's post about the simulated panel that led to the kit (`MAKING_OF_URL`: the site's own page, or the full address from an artifact). Both copies.
  - The Logo box beside its drawing (✎ Change it and see it drawn) was squeezed to a narrow column in the trace, because it only stacked below 640 pixels of window width. Now the drawing moves below the code whenever there isn't room for both (flex-wrap, the code at least 360 pixels), and the hint says “the drawing follows”, not “on the right”.
  - `tools/export_examples.mjs` writes every example to `examples/<title>.json`; the shipped files had kept their 1.4 to 1.7 stamps and wording until now.
  - The artifact builds are 860 and 878 KB, near claude.ai's limit of about 950 KB.
  - Suite: 624 PASS, fingerprint `9b080c82b0b3`.
- 2026-10-23 — **Revision 1.16.0: the Mini-Ani invites, ends well, and says why when you click** (Ken's review: one agent said it didn't understand “help”).
  - **Unknown words become an invitation, said once.** The “helps” gap is deliberate (a card question asks children to teach it, and Ani's 1978 relate.22 declares is-helpful-towards with no suggestions), but every expert used to say “I don't know …”, even words outside its field (Looks: “I don't know hardworking”). Now the experts pass unknown words on in their data without naming them, and only the Choice Points name the words no expert knows: “No expert knows these words yet: helps (the Godmother). Teach one on an expert's empty line (Look inside).” The Method Chooser: “Nobody has taught me a way to show these yet.” The invitation is short because the Choice Points' message has a fixed length, and a longer one pushed out the card's own answer (“slow because of shy”).
  - **A story can end without a ✗.** The kit has a plain end signal: data `end: true` holds an agent's “always” rules as `pass: false` does, but it isn't a failure: the held rules say “the story is over (end is true)”, the trace marks “the end”, and no ✗ appears. The Cast ends with it instead of blocking.
  - **Click a character to see why** (Ani's own glass-box idea). The Choice Points now send `explain`, a sentence of reasons for everyone they choose, not only the focus. A click near a name in the stage's picture or film (the frame showing) opens a box with what that round's agents said about the character: its looks (the Director's `looks`), what it does (the plan's lines), and why (the latest `explain`), with a button that opens the Choice Points' whole answer in the trace. It works for any society whose agents send `looks`, `plan` or `explain`. A hint says so under the picture.
  - The programs-only Mini-Ani's pinned output was re-recorded (24013a24fbea), since these changes alter what it says. Both copies; the voices version's line-numbered patches were left valid by adding lines only after line 301.
  - Suite: 627 PASS, fingerprint `978ba6ffebb6`.
- 2026-10-23 — **Revision 1.17.0: two Mini-Anis, one as in 1978** (Ken: “one that is faithful to 1978 Ani (plus any user teachings) and one that includes many improvements”), and the rest of his review.
  - **Mini-Ani, as in 1978** is a new example (📼), built from the same library programs with only what Ani's 1978 code knew and did, after an audit of its source (the thesis's Cinderella, DSCRP, RELATE, GLOSUG, DISPLY, CONVEY, ANINIT). No Looks expert; nobody is anyone's friend; Personality has DSCRP's words and opposites and the lines Ani ran for friendly and graceful; Relationships' dominates is faster, livelier, above (“bigger” was only Ken's comment); Taste has nothing flashy and medium complexity; the Method Chooser has no way for shy or dominates (1978's pushes-around isn't a way here) and feelings change speed, liveliness and curves at once; the Director puts everyone at one height, with three tries and no names. The story is the 1978 Cinderella in five scenes. Its empty lines are left for teaching, and its card asks what to teach first, and compares it with the Mini-Ani. Scenarios about what 1978 didn't have say what these programs do instead.
  - **The Method Chooser names a word it knows but has no way for** (ways “-”), like one it doesn't know: “Nobody has taught me a way to show these yet: shy, dominates, obeys.”
  - **The Mini-Ani** keeps the improvements and draws larger shapes (sizes 24, 36, 52, were 14, 22, 32) with larger names (label height 14). Its “Like Ani in 1978” switch is now “No Looks expert”, and points to the new example.
  - **▶ All films in a row** plays every film of a run, one after another (Ken's item 3). An opposite word's suggestions are said as what they are: “the opposite of “…” (weaker)” (item 5).
  - The programs-only Mini-Ani's pinned output was re-recorded (d0d763f12eef). Both copies.
  - Suite: 630 PASS, fingerprint `d5971f942050`.
- 2026-10-23 — **Revision 1.18.0: the knowledge-writer, and a minified artifact** (Ken: “go ahead and build the knowledge-writer first”; “you can minimize the code” in the artifact).
  - **Teach it a word, with a model's help** (`AK.Teach`). The Mini-Ani's experts (Personality, Looks, Relationships) and its Method Chooser have a ✨ Teach section in Look inside. It offers the words the last run didn't know (that this program could hold), or any word typed in. The model is shown the program's own lines and may use only what its readers understand: an expert, the Choice Points' words for the things it already talks about (how characters move, or how they look); Relationships, the Choice Points' comparisons; the Method Chooser, the ways the Director can show. Anything else is left out and named, at most 4 suggestions (2 ways) are kept, and the learner puts the line in or not. A word it already knows, or no empty line left, is said before any model is asked.
  - **The program stays a program.** The line goes into an empty slot as if typed, scenarios run again, and nothing else changes. The program remembers who suggested each line (`taught`: word, values, model, date), kept through export and import, and says when a line was changed by hand since. This fits Ken's rule that knowledge is transcribed or cited: “suggested by Claude, put in by Sisi” is a citation. Calls are logged in the trace's workshop list like the Helper's.
  - **The Method Chooser has an empty line**, “A {-} B: {-}”, for one more thing one character does to another (like obeys), and sends the words it has no way for as `untaught`. A known word whose ways are “-” (shy and dominates in Mini-Ani, as in 1978) is taught on its own line.
  - **A Pretend Teacher** stands in for the tests: one word the readers know and one they don't (sparkly, or flies away).
  - **The artifact is minified** (`tools/minify_artifact.mjs`, terser installed globally as jsdom is): 879 KB → 679 KB, leaving room under claude.ai's ~950 KB for the chat-copy route Ken wants (its artifact can still send pictures to Claude). The Worker's source is its functions' own text, so their names are kept; a test runs the minified Worker code.
  - **Swedish paused** (Ken): `sv/` stays at 1.17.0 until he is ready to release.
  - The programs-only Mini-Ani's pinned output was re-recorded (the Method Chooser's `untaught`).
  - Suite: 638 PASS, fingerprint `458ee22a6350`.
- 2026-10-23 — **Revision 1.19.0: the AI Way Finder, and a story in your own words given to the Cast** (Ken: “build the Method Chooser LLM option”; his Beauty and the Beast story, which the new Ani app reads, stopped at “There are no scenes in the story”).
  - **AI Way Finder** (Mini-Ani with AI voices, on by default; “No AI Way Finder” switches it off). The Cast sends it each scene; it answers with lines like “loves: come together, comes closer bit by bit”. The Method Chooser there is a new library type, `ani-methods-ai`, made from the programs-only one with `libExtend` (as the voices' Choice Points are): it collects the Choice Points' scene and the AI's lines, uses the AI's ways for a word it has no way for (or before its own, if its slot “its ways come first even for words I know” says yes), says whose way each was (“obeys, AI Way Finder's way”), and names any way the Director can't show (“Not used”). So the model only chooses among the ways the Director can draw, and the film can't break. `libExtend` can now make a collecting program from one that isn't. A Pretend AI Way Finder stands in for the tests.
  - **A story in your own words, given to the Cast.** When the Cast can't read a story (nobody in it, or no scenes), its reply carries the story (`data.story`) and says an AI Reader can turn it into its sentences (Mini-Ani with AI voices). There, the rule to the Reader now sends text and data, so the Reader gets the story itself, not only the complaint. The Reader may also write “A loves B.” in a scene, since the Way Finder can show it.
  - Ken's story, as a Reader might write it (Belle, the Beast and the Father in four scenes), runs to “The end.” with a film for each scene; the Way Finder shows “loves”. With a live model, still to be tried.
  - The plain Mini-Ani and Mini-Ani, as in 1978 stay programs only. Library: 33 agents.
  - Suite: 646 PASS, fingerprint `6e113a93ab59`.
- 2026-10-23 — **Revision 1.20.0: agencies, Mini-Ani as a society of mind, and model calls at the same time** (Ken: “make the process more distributed and parallel … it feels closer to the society of mind”; then “go ahead” with concurrent calls, agencies, and a third Mini-Ani).
  - **Agencies** (`soc.agencies`: id, name, emoji, about, members): a named group of agents, or of other agencies, as in Minsky's Society of Mind. A rule from an agency fires when any agent in it responds; a rule to an agency sends to every agent in it but the sender (the trace says which agency it went through). An agent or agency is in one agency at most; an agency can't be inside itself. Checked by `validateSociety`, cleaned on import, kept on export; a deleted agent leaves its agency. Look inside and the stage show an agency folded into one line or chip (lit while any of its agents works) until it is opened; the trace folds three or more answers in a row from one agency into one line (“Choosers: 13 agents answered”), never folding the step a replay shows. “+ Add an agency” makes one (name it, remove it); an agent's editor has “Its agency”. Rules can name agencies; the Helper is told about them.
  - **Mini-Ani as a society of mind** (🧩, a new example): the Choice Points split into thirteen small choosers (new library type `ani-quality`, one thing each: speed, liveliness … height, with the Choice Points' words), in three agencies (How they move, How they get on, How they look) inside a Choosers agency; the experts are an Experts agency; a Gatherer (`ani-gather`) puts the answers together and chooses nothing. Ten rules instead of fourteen, because rules speak to agencies. The choosers use the Choice Points' rules one thing at a time, so every story makes exactly the same choices, plans and Logo as the Mini-Ani (a test checks all three stories). What can't be split is said: a subtle film needs someone who sees all of a character at once, and nobody here does; a suggestion no chooser understood is named by the Gatherer, which compares what the experts said with what the choosers used. About 360 messages a run instead of about 60; the delivery limit now grows with the number of agents.
  - **Model calls at the same time.** When a message waits for a model agent with no earlier message waiting (not a collector, not a person, not the round agent), its call starts while earlier messages are delivered, at most four at once, built exactly as at its turn. The trace keeps delivery order, so a run reads the same; Stop drops calls asked early. `createRun(…, { parallel: false })` asks one at a time. A test with a slow stand-in model sees three calls at once and the same trace.
  - Library: 35 agents. Swedish still paused.
  - Suite: 665 PASS, fingerprint `ec7f823d1948`.
- 2026-10-23 — **Revision 1.20.1: the learner guide starts simpler** (a high school student's two sessions with his sisters, 15 and 7: understanding and fixing Story Chain's lost Pip was within reach with one hint; building from scratch wasn't; the busy screen was the main obstacle; after reading the learner guide both made a society from an example, but the 7-year-old needed “society” and messages explained).
  - The learner guide opens with “A society is a team of helpers that talk to each other. Each helper is an agent.” and a small picture of messages going from Writer A to Writer B to the Name Keeper (“Rules say who gets what”). Its list of examples names all four Mini-Anis.
  - Ken: the minified artifact is what must stay small, so the readable page's test cap is now 1.5 MB (the artifact build still refuses more than about 950 KB).
  - Suite: 665 PASS, fingerprint `721de7a7761e`.
- 2026-10-23 — **Revision 1.20.2: three small changes from the same sessions** (Ken: “go ahead with the three small ones”).
  - **Each answer in the trace quotes what it answers:** “Name Keeper ← Writer A: “He took it home…””. The tester had to read “← Writer A” carefully, because another writer's turn can come between a sentence and its check. Not for a collector's many messages or the Renderer's Logo.
  - **The Book's line shows what it added.** When an agent's words are its last words with more added, its line says “…the same as before, with that added” (or “…then:” and the new part, when that isn't the message it got). The Book's line used to begin with the story's first sentence every time, so Pip seemed never to leave, although the Book keeps every sentence. Story Chain has a new question (“Find the first one without Pip. Who wrote it, and what had that writer been told?”), as seed version 4, so it reaches learners who have Story Chain already.
  - **“👆 Click an agent to see what it's told, and change it.”** under the stage's agents, until the learner first opens one (remembered in the settings). Both testers needed exactly this hint to find the Instructions box.
  - Suite: 666 PASS, fingerprint `8f3d56161885`.
- 2026-10-27 — **Revision 1.20.3: “pass messages” is back in the guide's first line.** The tester's third session (building from scratch: his 15-year-old sister made a Joker and a Rater; his 7-year-old sister couldn't) noticed that 1.20.1 had dropped “pass messages to each other”, the part his younger sister needed explained. It now reads “A society is a team of helpers that pass messages to each other. Each helper is called an agent.”
  - Suite: 666 PASS, fingerprint `8f3d56161885`.
- 2026-10-27 — **Revision 1.21.0: what the kit noticed, and 🧱 Build with me** (Ken: “go ahead with the hints first, then the AI guide”). From the tester's third report: his 15-year-old sister built a Joker and a Rater with a little help; his 7-year-old sister couldn't, even with the guide, which never says that a new society already has one agent, that agents only talk when a rule tells them to, or where the start goes. Ken didn't want a step-by-step recipe; these keep the learner's own plan.
  - **🔎 What the kit noticed**, on the stage after a run (not after Stop), while the society is as it was: plain checks, no model. An agent that never got a message, and why (no rule sends to it, with the rule that would; its rule is off; its rule's sender never answered; its condition never matched); a start that goes to some agent other than the one that sends on (“Should the start go to Joker? You can choose beside the start.”); the Agent every new society starts with, left as it was; an AI agent with no instructions, or the ones every new agent starts with. Each has an “Open …” button. The built-in worlds, with any of their switches flipped, get none: rules a switch turns on and off, and conditions on a branch that went another way, aren't noted. The Helper is given them as facts.
  - **The start's agent is chosen beside the start** in your own societies (it was only in Look inside's About).
  - **🧱 Build with me**, in the Helper in your own societies (and offered on the stage of one just begun): the Helper as a guide. It starts from the learner's idea, offering a Joke Team only if they're stuck; shows four goals, met in any order (two helpers each with a job; a rule so one hears another; the start goes to the one who begins; a run where they all answer); is told what the learner changed since its last reply; says something after each run; asks one short question at a time; and ends a reply with [[show: …]] to make the button it means glow (“👉 Show me” does it again). It changes nothing. With no model, or when a call fails, a scripted guide asks about the first goal not met.
  - The learner guide has the three facts, as facts (“Three things to know when you make your own”), and says what Build with me is.
  - Suite: 675 PASS, fingerprint `189c55422337`.
- 2026-10-28 — **Revision 1.21.1: a memory agent for repeats, and what the Helper knows about memory and scores.** The tester's 7-year-old sister built a Joker and a Rater from scratch with 🧱 Build with me (the first time she could build one). The Joker told the same cat joke again, and the Rater gave one joke 9/10 and then 8/10. The tester suggested a question for learners to find this themselves; Ken suggested a memory agent that rejects duplicate jokes, and asked whether the Helper could explain how. It couldn't: its prompt said nothing about the library, an agent's “It remembers”, or answers that change.
  - **Repeat Catcher**, a new library program (36 in all): a gate that remembers everything it's sent in a run, passes anything new on word for word, and stops anything with more than {half} the same words as something it heard, saying when (“That's the same as round 1: “…” Try something new.”). Joker → Repeat Catcher → Rater, with a rule back to the Joker if pass is false: the Rater hears each joke once (tested with a Joker that always tells the same one).
  - **The Helper is told** about “It remembers” (and that nothing remembers between runs), how to wire the Repeat Catcher, why the same start can get a different score and how a learner might test and steady a Rater, and every program in the library (but the Mini-Ani's). The pretend Helper asks about repeats and scores.
  - **Experiments after the goals.** Once Build with me's goals are met, it offers experiments: run the same start again and compare (does a score stay the same? why not?), and does any agent say the same thing twice, and what could remember for it. Artist and Critic has a new question: “Run the same start twice. Do the Critic's scores change? Is that because the pictures changed, or the Critic did? How could you find out?”
  - Suite: 683 PASS, fingerprint `e4eb609d5646`.
- 2026-11-08 — **Revision 1.22.0: any model name, current defaults, and 🗺️ Map** (Ken: “The user should be able to enter any model name. Also update the default model names to more current alternatives”, then “Add an option to see a visualization of a society”).
  - **Models.** Settings already took any model name; it now says so (“Type the name of any model your key can use, including newer ones than these”), and a test checks that a name the kit doesn't list is the one called. Defaults checked on the providers' own model pages in November 2026: Claude Haiku 5.5 with a key (was Haiku 4.5), Claude Sonnet 5.5 keyless (falls back once to the proven Sonnet 4.6 if the chat proxy refuses it), and Gemini 3.5 Flash-Lite and GPT-6 Luna, still each provider's cheapest current model that sees pictures. Suggestions: Gemini 4 Argon instead of 3.1 Pro preview, GPT-6.1 Terra instead of GPT-5.6 Terra. Saved settings still on an old default move to the new one; a typed name stays.
  - **🗺️ Map**, beside 🔍 Look inside: the society as a picture. Each agent is a box (an agency is one box, with how many agents it has), each rule an arrow labeled with when it sends (and what, if not just words), in columns that follow the messages from You, the start; arrows going back arc over or under, and arrows within a column bulge to the side. A switched-off rule is dashed. After a run, each arrow says how many messages went along it, and the ones that carried none are faint. Clicking an agent opens it; clicking an agency opens it in Look inside. The learner guide and the Helper know about it.
  - Suite: 687 PASS, fingerprint `92f8aff6f462`.
- 2026-11-08 — **Revision 1.22.1: a rule can say it's from another agent; the map fits, and stays on the stage** (Ken, after his “Bad jokes” society and a look at Secret Number's map: “add an option to rules that tell the recipient that their messages come from other agents”, “the map should not clip the arrows”, “the map can have a run button or else a way to keep it visible when running”).
  - **Say it's from another agent**, a tick in a rule's ✎ Edit (`sayWho`, off by default, so the shipped worlds are unchanged). The AI agent that gets the message is first told “This message is from NAME, another agent in your team (not a person).” In Bad jokes, a Joke generator and a Critic that sent each other everything, each remembering the whole run, had drifted into thanking each other and asking what to do next: each took the other for a person. Programs get the message as before. The rule's sentence says so, it survives export, and the Helper and the guide explain when to use it.
  - **The map scales to fit** the window's width (it was in a frame with a fixed height, which cut the arcs off at the top and bottom), and never gets smaller than 640 px wide in the picture: past that it scrolls sideways.
  - **📌 Keep it on the stage**, or **▶ Run with the map**, in the picture: the map goes under the stage's ▶ Run, smaller so it fits the column, drawn again as the run goes. The agent working lights up (or, between steps, the one that answered last), and so do the arrows its last answer went along; the counts grow. “⤢ Bigger” opens the picture, “✕ Hide” takes it off the stage.
  - Suite: 691 PASS, fingerprint `538c32a2c514`.
- 2026-11-08 — **The Swedish copy is in step again, at 1.22.1** (Ken: “port the changes to the Swedish version”; it had been paused at 1.17.0). Everything since is in Swedish: the knowledge-writer (✨ Lär ut), the AI-Vägvisaren, Mini-Ani som ett tankesamhälle with its agenturer, Delväljare and Insamlaren, 🔎 Det här märkte kitet, 🧱 Bygg med mig, Upprepningsvakten, 🗺️ Karta, and a rule's “säg att det kommer från en annan agent”. The society of mind makes the same film as the Mini-Ani in Swedish too: its Delväljare build phrases with the Choice Points' Swedish words (“medel fart”) and hand the Director the English keys it reads. New terms are in `sv/GLOSSARY.md`. No test that passed on the Swedish 1.17.0 copy fails on it.
- 2026-12-07 — **Revision 1.23.0: three models from Harness Kit: Gemma 4 E2B on the graphics card, Aion Instruct in Edge, and a Gemini Canvas copy** (asked for by the session that built Harness Kit's own versions of all three).
  - **Gemma 4 E2B** (`connection: "gemma"`), ported from Harness Kit: Google's small open model, run by the page itself with LiteRT-LM 0.20.1 (jsDelivr) and WebGPU, from the model card's `-gpu` file on Hugging Face (2,340,870,772 bytes). A grown-up downloads it once, with progress, from ⚙️ Settings' “Test the connection”; it is kept in Cache Storage (`agent-kit-gemma`), and Harness Kit's store (`harness-kit-gemma`) counts too, so the two kits on one site share one download. A run never starts the download: it says a grown-up does it in Settings. Each call is a new conversation (system prompt and earlier turns as its preface, pictures as Blobs, the last 4 at most), and calls wait their turn (`gemmaQueue`). It is one of the models in Settings' “More models” and in the stage's Models row, where a `<details>` note says honestly what choosing it means: 2.3 GB once, about 20 seconds to start each time the page opens, then a second or two an answer, one agent at a time, the same answer to the same thing.
  - **Its answers are capped at 1,536 tokens** (`sessionConfig.maxOutputTokens`). Gemma doesn't sample (the kit leaves LiteRT-LM's sampler alone), and now and then an answer runs on and on: uncapped, a Logo drawing ran for three minutes before it filled the 8,192-token window. An answer that long says it was probably cut off (`stopReason: "max_tokens"`).
  - **The browser's own model is named for the browser** (`builtIn()`): Gemini Nano in Chrome, **Aion Instruct** in Edge (by `userAgentData.brands` or `Edg/`). Both use the same Prompt API (`LanguageModel`), and the connection keeps its name, `nano`, so saved settings still work. Settings, the Models row, the chip, the banners, `MODEL_ADVICE` (its `{builtin}`), the Helper's facts, both guides and the safety line say which. When Edge's is off, the kit gives Edge's own steps (edge://flags → “Prompt API” → Enabled, restart; Windows 10/11 or macOS 13.3+, 20 GB free, a 3 GB graphics card, performance class Medium or more in edge://on-device-internals).
  - **Edge's finding** (Edge 158, 7 December 2026): `availability()` with image input says “available”, but a session that expects pictures can't be created. So the kit tries pictures first and falls back to words only (`nanoSight`); an agent sent a picture through Aion Instruct gets a plain error (`cantsee`) that says to give it a model that sees pictures. Test the connection works either way.
  - The teacher guide has a new table, **Models that run on the computer**, with what was found in real runs on 7 December 2026: Aion Instruct answers in about half a second and gives the same answer to the same thing (Secret Number with no memory: 7 and 99 in turn for all ten rounds; with the Notebook, 3 guesses); Gemma kept Pip through Story Chain and described the Artist's drawings in Telephone, said 42 every round in Secret Number (50 with the Notebook), and its runaway answers now stop after about half a minute. The microworld table says “a small one on the computer” where it said Gemini Nano. The “Which AI” row of “Agent Kit and Harness Kit” now says both kits have all of these and a Gemini Canvas copy.
  - **The Gemini Canvas copy** (`node tools/build-canvas.mjs` → `canvas/agent-kit-canvas.html`, 789 KB, minified like the artifact): to paste into a Gemini Canvas (Code view, select all, paste, Preview). Its AI agents use Gemini with no key (`connection: "canvas"`): inside Canvas, a request to Google's API address with an empty key is answered on the viewer's own Google account; pictures go inside the request. It tries `gemini-3-flash-preview`, `gemini-2.5-flash-preview-09-2025`, `gemini-4-hydrogen`, `gemini-3.6-flash`, `gemini-3.5-flash-lite` in turn, passing over a model that answers 400/401/403/404, and keeps the one that answered. Canvas's frame reaches no other site, so it offers only that, the browser's own model and Gemini with a key; no Gemma (Ken's decision for embedded copies: a 2.3 GB download only that copy could use isn't worth it). A 🧪 Frame check in Settings reports what the frame allows, as text to copy. Settings saved by the full version are moved to the copy's choices. The build makes 33 changes, each to a piece of text that must occur exactly once (pieces in `tools/canvas-parts.js`), so a change to index.html it doesn't understand stops the build. `node tools/test-canvas.mjs` checks it in headless Chrome inside a frame, with a stand-in for Canvas's Gemini (14 checks).
  - The claude.ai artifacts offer no Gemma (they can't download it): 786 KB and 808 KB.
  - Real-model checks (headless, temporary profiles, deleted after): Aion Instruct in Edge 158: Test the connection OK, 0.1–0.6 s a reply, earlier turns, system prompt and JSON right, a picture gets the `cantsee` error. Gemma in Chrome 158, from a local copy of the file: download 12–14 s, first answer 23 s, then about 0.2 s; earlier turns, system prompt, JSON and a picture (three red dots) right. Gemini Nano in Chrome: unchanged, and it samples, so it doesn't repeat itself. Not checked: the Canvas copy inside a real Gemini Canvas.
  - Tests: `localmodels.test.mjs` (10: Gemma's preface, pictures and trace; one at a time; not downloaded; the download and Harness Kit's store; no WebGPU; Edge's name and words-only; Edge off; the Edge page; the Models row's note; no Gemma in the artifact) and `canvas.test.mjs` (6: the build, and a refusal when a piece occurs twice; no Gemma; the no-key request and passing over refused models; a Telephone run; saved settings; the frame check). Suite: 707 PASS, fingerprint `29655fb9b6d0`.
  - Swedish copy in step at 1.23.0, line-aligned (11,705 lines each), ported from the English diff with a phrase table per changed stretch. No test that passed before fails on it (423 PASS, 275 FAIL, against 420/278 on the 1.22.1 copy with the new tests; the 4 new failures compare English words); “any language” 5/5. Its Canvas copy is not built.
- 2026-12-08 — **Revision 1.24.0: the published claude.ai artifacts run the current kit, with Claude and saving through claude.ai** (Ken: “commit 1.23.0 and bring both Agent Kit artifacts up to it, with keyless Claude and Save fixed”). The two public artifacts (claude.ai/artifact/7nnFRyMsv4m83d4NagmC8g and the Swedish 3Pi9DZ8fqvYNyVT7oD8QfA) had been 1.12.0 with a `sample` adapter that was never in index.html (`artifact/published-1.12.0/`, kept as the fallback).
  - **Claude through `claude.use("sample")`**, now in index.html and sv/index.html (`isPublishedArtifact`, `getSample`, `sampleInfo`, `callSample`, ported from the 1.12.0 page). It engages only where `window.claude.use` is a function, that is, in a published artifact (`ENV.published`); GitHub Pages, a file, the chat build and the Gemini Canvas copy behave exactly as before (tested). The keyless connection asks `sample` there: the instructions go in a first user turn (no system prompt), each call uncached (`cache: false`, so a run shows how answers vary), with the run's stop signal; the model's name only sets the speed (Haiku → quick, Opus → complex, any other → default), and the published copy starts on Claude Haiku 5.5, the quick tier, so a society's many calls don't each think for 5–60 seconds first (settings saved on the full version's keyless default, Sonnet 5.5, move to Haiku there; a model typed by hand stays). Up to four calls at once, as elsewhere: claude.ai runs a couple and queues a few. Pictures go as PNG Blobs where `sample.limits()` reports images (the artifacts declare `sample: {images: true}`); where it doesn't, an agent that must see gets a plain `nopictures` error and words-only agents still work. Test the connection says “Pictures: yes (up to N)” or why not. `sample`'s error codes map to the kit's kinds (`not_granted` → `declined` with a banner, `rate_limited`, `refused`, `prompt_too_large`, …).
  - **The public link** (claude.ai lends `sample` and `downloads` only to the owner and people the page is shared with by name; from the public link both are null): the 1.12.0 page's note is kept, in the banner and Settings, with Ken's address (toontalk@gmail.com, as he asked) and the web version's link, and no “sign in”.
  - **Saving through `claude.use("downloads")`.** In a published artifact the page can't start a download, so `offerFile` (⬇ Export, the trace's web page, a scenario file) calls `downloads.save({filename, data})`; claude.ai shows the viewer the file to confirm. Declined: a toast, nothing retried. Another prompt open: a toast to answer it first. Any other refusal (e.g. `extension_not_enabled` for .html): the copy-it-yourself box, saying why. From the public link (`downloads` null) the box says plainly that claude.ai lets the page save files only for people it is shared with by name, and that Ken shares it on request at toontalk@gmail.com; the text is still there to copy.
  - **What the published copy offers:** Claude through claude.ai and the browser's own model (Gemini Nano in Chrome, Aion Instruct in Edge) where the frame lets the page reach it, as the chat build does (`ARTIFACT_BUILD`). No keys (claude.ai blocks them), no Gemma (a 2.3 GB fetch the frame refuses).
  - **Build:** `python tools/build_artifact.py` now also writes `artifact/agent-kit-published.html` and `agent-kit-published-sv.html`: the chat build with a `<meta name="claude:search">` description after the title, as claude.ai's pages rule asks (795 KB and 817 KB; scripts at most 526 KB). They are published as each artifact's index.html with the artifacts tools, with capabilities `{sample: {images: true}, downloads: true}`.
  - **Checks:** tests/published.test.mjs (the 1.12.0 page's four tests, and eleven new ones: the build; the owner's calls through sample, on the quick tier, instructions first, nothing fetched; saved Sonnet moves to Haiku; a whole Telephone run and a picture as a PNG Blob; a view with no pictures; ⬇ Export through downloads.save with the right name and JSON; a declined save and a refused one; the public link's notes and save message; the Swedish copy; the build opened outside claude.ai; GitHub Pages unchanged). `node tools/test-published.mjs [sv]` checks the published build in headless Chrome inside a frame with a stand-in for claude.ai's runtime, owner and public link (17 checks each: a real Telephone run whose Describer gets the Renderer's real picture, both saves, the notes). The Gemini Canvas copy rebuilt (33 changes, each matched once) and `node tools/test-canvas.mjs` 14/14.
  - **Published** 8 December 2026 with the artifacts tools: capabilities declared first (`{sample: {images: true}, downloads: true}`, accepted at the artifacts' runtime contract 0.2.67, unchanged), then each build as the artifact's index.html: Agent Kit version 1796752396-f5b4, Agent Kit (Svenska) 1796752398-8737 (both still on their public links; the server's files match the builds' SHA-256). The real page, opened as the owner in Chrome, loads 1.24.0 with “Claude answers through your own claude.ai account here”; pressing ▶ Run on Secret Number started the run (Guesser working, trace “Start: You → Guesser”) and claude.ai showed its consent dialog, “Give this artifact access? Use Claude … This artifact can send images to Claude.” It was left unanswered (Ken allows it himself), so no real answer has come back through `sample` yet, and Save hasn't been tried in the real page (it asks the viewer too).
  - Suite: 722 PASS, fingerprint `70e9852b6188`. Swedish copy: “any language” 5/5, the published tests 15/15, and no test that passed on the 1.23.0 copy fails.
- 2026-10-10 — **Revision 1.15.1: what a regression review of 1.13.0–1.15.0 found.** Each finding was checked first;
  all ten held. An earlier, unfinished attempt (kept in `git stash`, untested) was reused where it was sound.
  - **Pause, then Run, in the middle of a delivery lost it** (pre-existing). A model's answer or a Worker program is
    taken off the queue before it is awaited, so a second loop started by Run found the queue empty and ended the run;
    the answer arrived after the end and its messages were never delivered. The 1.13.0 loop counter only covered the
    wait between deliveries. Now the engine remembers the delivery going on: Run after Pause waits for it and goes on
    from it (the paused loop stops when it ends), Step after Pause finishes it as the step, Pause, Stop and a change of
    speed end the wait between deliveries at once (a change of speed waits only for what is left of the new wait), a
    call still going after Pause keeps its abort signal so Stop still ends it, and a delivery that Stop interrupted is
    delivered again first if Run has already carried on. Two tests fail on 1.15.0 and pass now.
  - **Films:** the run waits for one film at most 30 seconds (`filmWaitMax`), not up to 240 × 5 s; frames that all show
    nothing are no film (so nothing is waited for); a film cut at 240 frames (or 100,000 lines) gets the finished
    picture as its last frame, the one models, judges and the stage see, and the Renderer says “so its last frame jumps
    to the finished picture”.
  - **The Choice Points' answer is one click away.** It says why first (“**Scene 1 of 4.** **Why Cinderella is like
    that:** …”, then everyone's values, then how the arguments were settled), so even the trace entry's closed header
    starts with the answer. A collector's “is waiting: n of 20” lines are left out once it waits for one more or runs
    (in the trace and the exported page; a replay still shows each step); a collected message whose parts are only
    data is folded under “▸ Show the 5 messages, in plain words” (each message on its own line, its data in plain
    words), instead of empty “Cast:” lines; a program longer than 12 lines is folded under “▸ Show the program (25
    lines)”. One fold state, `app.ui.more`.
  - **The other starts have a focus and a why:** Taste's focus, and the Choice Points' “explain”, fall back to the first
    one the Cast names when nobody in the story has the slot's name (“Its focus is Tom, the first one the Cast names,
    because Cinderella isn't in this story.”; “Cinderella isn't in this story, so I explain Tom, the first one chosen.”,
    said in the first choosing only). “I chose again for Wolf after” now uses the Cast's name, “the Wolf after”.
  - **Words:** a word no expert knew is named once, the first time (the Choice Points remember what they named,
    `memory.told`), so “helps (the Godmother)” no longer repeats in scenes 3 and 4; Relationships says “the
    Stepmother, compared with Cinderella: faster, …” (it said “a bit same speed, a bit same liveliness than X”), and
    the Choice Points' reasons say “same speed as X”, “faster than X”.
  - **The programs-only Mini-Ani has no AI or You parts.** The Choice Points are two library types: `ani-choices`
    (programs only: 25 lines of pseudocode, 312 of code, no `ai`, `person`, `you`) and `ani-choice-points` (with AI
    voices), which a new `libExtend` makes from the first when the page loads by adding the line about AI agents and
    You, 18 lines of code and changing 3, with the line map, slots and scenarios renumbered, so a fix to one is a fix
    to both. The voices' type keeps the old id, so a 1.15.0 Mini-Ani with AI voices still weighs its AI lines; a
    Mini-Ani saved earlier runs it too (it behaves the same with no voices) and shows its Choice Points as changed.
    Library: 32 types, eight under the Mini-Ani's heading. The card has five questions (it had eight); the other three
    are “More to try” in the guide.
  - **The Helper with no model:** it said “no model is connected” to each opener. Now, with the connection set to none,
    it says it is an AI and needs a model (with a ⚙️ Settings button) and lists the society's openers as questions to
    think about, not buttons; with a model, the openers are buttons as before.
  - **Imports:** questions and openers keep their `{slot}` braces and quotes (`cleanLine`; `cleanName` had removed
    `{}`), on import and when edited; a society's link keeps its label only when it goes to `toontalk.github.io` or
    `github.com` (exactly, with no port or user part); any other link shows its address as its label.
    `examples/mini-ani.json` and `mini-ani-with-ai-voices.json` are exported again.
  - The programs-only Mini-Ani's default run differs from 1.15.0's only in those words (why first, “helps” named once,
    Relationships' wording): every choice, plan and film is the same; the pinned hash is now `a754d52e34a2`.
  - Found on the way, not changed: the static check's name collection stops at a property called `of` (`scene.of`), so
    a later name in the same `let` looks undeclared (the Choice Points declare `everyone` first).
  - Swedish copy: patched with the same scripts and its own phrases (“jämfört med”, “samma fart som”, “Dess fokus är
    Vargen, den första som Rollistan nämner, eftersom Askungen inte finns i den här berättelsen.”); TRANSLATING.md says
    how to translate the voices' `libExtend` lines; `sv/GLOSSARY.md` has the new wording.
  - Tests (13 new, and the library's six for the new type): Pause then Run, and Pause then Step, in the middle of a model's answer, with Stop still working;
    the 30-second film cap, blank films and a change of speed; a cut film's last frame; the other starts' focus and
    why; a word named once; “as”, not “than”; the two Choice Points types (the voices' line map links its new line to
    the new code); the shipped example file keeps its braces; the Choice Points' answer one click away in the page;
    the Helper with no model; links and braces on import.
  - Sizes: `index.html` 859 KB, `sv/index.html` 877 KB; artifact builds 859 KB and 877 KB (limit 950 KB), scripts at
    most 570 KB (limit 800 KB).
  - Suite: 623 PASS, fingerprint `648e94c38847`. Swedish: “any language” 5/5, `library.test` 189/198 (the same 9 English
    look-ups), leftovers 25 sentences, all the scripted stand-ins'.

---

## Appendix A — Shipped pseudocode

```
Row Judge                              (gate; challenge: a row of {4})
  if there is {1} row and it has {4} dots
    pass, and say "done"
  otherwise
    block, and say "I see {rows} rows with {cols} dots. I need 1 row of {4}."

Grid Judge                             (gate; challenge: a {3} by {5} grid)
  if rows is {3} and columns is {5}
    pass, and say "done"
  otherwise
    block, and say "You drew {rows} by {columns}. I need {3} by {5}."

Triangle Judge                         (gate; challenge: rows of 1, 2, 3, 4)
  sort the rows from top to bottom
  if the rows have {1, 2, 3, 4} dots in that order
    pass, and say "done"
  otherwise
    block, and say "Your rows have {the counts}. I need {1, 2, 3, 4}."

Checkerboard Judge                     (gate; challenge: {4} by {4}, two colors alternating)
  if rows is {4} and columns is {4}
    and no two side-by-side dots share a color
    and no two stacked dots share a color
    pass, and say "done"
  otherwise
    block, and say what was wrong: size, or where two neighbors match

Color Count Judge                      (gate; challenge: exactly {7} red and {3} blue)
  count the dots of each color
  if red is {7} and blue is {3} and there are no other dots
    pass, and say "done"
  otherwise
    block, and say "I count {the color counts}. I need {7} red and {3} blue."

Dot Counter                            (reads the Renderer's dot list)
  round every dot's position to the nearest {10}
  rows is how many different heights there are
  columns is how many different widths there are
  pass on rows, columns, and the dots in each row

Loop Spotter                           (Telephone)
  remember the last {5} descriptions
  if the new one shares more than {half} its words with any of them
    say "stuck — this looks like round {that round}"

Tally
  count how many times each agent spoke
  every {5} rounds, show the counts
```
Each ships with its JS, hand-authored line map, and at least four scenarios (including one expected failure).

## Appendix B — Translator contract
The translator call's instructions must require:
1. Output only the JSON object in §4.2.
2. One pure function `run(input, params, h)`; no other top-level code; only `h` helpers plus standard Math/Array/String/Number methods.
3. Every `{slot}` in the pseudocode becomes a named entry in `params`, referenced as `params.name`.
4. A `lineMap` covering every pseudocode line.
5. `refusals` for any line requiring perception, judgment, or knowledge of the world; no code for that line.
6. Insert `h.tick()` at the top of every loop body (for Fallback A).
7. No comments needed; readable variable names matching the pseudocode's words.

## Appendix C — Turtle and Renderer
- Use the Atelier's turtle engine and command set. Add `dot(size, color)` if absent.
- The Renderer records, alongside the PNG: `dots [{x, y, color}]` (from `dot` only), segment count, and label texts drawn.
- Canvas background white for images sent to models.
