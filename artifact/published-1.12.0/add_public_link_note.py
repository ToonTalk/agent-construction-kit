"""Add the public-link note to the published Agent Kit artifacts (1.12.0 + the `sample` adapter).

    python add_public_link_note.py IN.html OUT.html en|sv

Applied (8 Dec 2026) to the files read back from claude.ai: agent-kit.html (en) and agent-kit-sv.html (sv),
each in place. Tested by tests/published.test.mjs.

claude.ai lends Claude (the `sample` capability) to a published artifact only for its owner and people it
is shared with by name; someone who opened the public link gets null (measured 8 Dec 2026). Without this,
such a visitor was told Claude "answers through your own claude.ai account" and, after a run, to sign in.
With it, the page says why Claude can't answer for them, gives Ken's address and links the web version.
Nothing changes when sample works (the owner, named people) or when there is no window.claude.use.
Each anchor must occur exactly once.
"""
import sys

src, dst, lang = sys.argv[1], sys.argv[2], sys.argv[3]
s = open(src, encoding="utf-8", newline="").read()
assert "\r" not in s

EMAIL = "toontalk@gmail.com"
T = {
    "en": dict(
        old_unreachable='adapterError("Claude isn\'t reachable from this page. Open it from your claude.ai artifacts, signed in.", "signedout", trace)',
        withheld_msg="From this page's public link, claude.ai doesn't let Claude answer: only people the page is shared with by name can use Claude here. The note at the top of the page says where to go instead.",
        note=('<b>You opened this from its public link.</b> claude.ai lets Claude think for the agents with no key only for '
              'people the page is shared with by name. Ken Kahn will share it with you: email him at '
              '<a href="mailto:' + EMAIL + '" target="_blank" rel="noopener">' + EMAIL + '</a>. '
              'To use Agent Kit right now, open the web version, '
              '<a href="https://toontalk.github.io/agent-construction-kit/" target="_blank" rel="noopener">toontalk.github.io/agent-construction-kit</a>: '
              'it works with your own key for Claude, Gemini or OpenAI, or with no key at all through Gemini Nano, built into desktop Chrome.'),
        nano_here=" This Chrome has Gemini Nano, so you can also choose it here, in ⚙️ Settings.",
        conn_old='ENV.codeArtifact ? "No key needed: it asks Claude through your own claude.ai account.',
        conn_short="Not from this public link: see the note above.",
        boot_banner_end='The first time the agents think, you will be asked to allow it."); }',
    ),
    "sv": dict(
        old_unreachable='adapterError("Claude går inte att nå från den här sidan. Öppna den från dina artefakter på claude.ai, inloggad.", "signedout", trace)',
        withheld_msg="Från sidans offentliga länk låter claude.ai inte Claude svara: bara de som sidan delas med vid namn kan använda Claude här. Rutan överst på sidan berättar vart du kan gå i stället.",
        note=('<b>Du öppnade den här sidan via dess offentliga länk.</b> claude.ai låter Claude tänka åt agenterna utan nyckel bara för '
              'dem som sidan delas med vid namn. Ken Kahn delar den med dig: mejla honom på '
              '<a href="mailto:' + EMAIL + '" target="_blank" rel="noopener">' + EMAIL + '</a>. '
              'Vill du använda Agent Kit nu, öppna webbversionen, '
              '<a href="https://toontalk.github.io/agent-construction-kit/sv/" target="_blank" rel="noopener">toontalk.github.io/agent-construction-kit/sv</a>: '
              'den fungerar med din egen nyckel till Claude, Gemini eller OpenAI, eller helt utan nyckel med Gemini Nano, som är inbyggd i Chrome på datorn.'),
        nano_here=" Den här Chrome har Gemini Nano, så du kan också välja den här, under ⚙️ Inställningar.",
        conn_old='ENV.codeArtifact ? "Ingen nyckel behövs: den frågar Claude via ditt eget claude.ai-konto.',
        conn_short="Inte via den här offentliga länken: se rutan ovan.",
        boot_banner_end='Första gången agenterna tänker blir du tillfrågad om lov."); }',
    ),
}[lang]


def js(x):  # a JavaScript double-quoted string
    return '"' + x.replace("\\", "\\\\").replace('"', '\\"') + '"'


def sub(old, new):
    global s
    n = s.count(old)
    assert n == 1, (n, old[:120])
    s = s.replace(old, new)


# 1. The probe remembers whether claude.ai withheld sample (asked, and got null).
sub('''let samplePromise = null;
function getSample() {
  if (!samplePromise) samplePromise = (async () => { try { return (window.claude && window.claude.use) ? await window.claude.use("sample") : null; } catch (e) { return null; } })();
  return samplePromise;
}''', '''let samplePromise = null, sampleIsWithheld = false;
function getSample() {
  if (!samplePromise) samplePromise = (async () => {
    let s = null, asked = false;
    try { if (window.claude && typeof window.claude.use === "function") { s = await window.claude.use("sample"); asked = true; } } catch (e) { s = null; }
    // claude.ai lends Claude only to the owner and people the page is shared with by name; someone who opened its
    // public link gets null (measured 8 Dec 2026). Then the page says why, and where to go instead.
    sampleIsWithheld = asked && !s;
    return s;
  })();
  return samplePromise;
}
function sampleWithheld() { return sampleIsWithheld; }''')

# 2. A call from the public link says so, instead of "sign in".
sub("if (!sample) throw " + T["old_unreachable"] + ";",
    "if (!sample) throw sampleIsWithheld ? adapterError(" + js(T["withheld_msg"]) + ', "withheld", trace) : ' + T["old_unreachable"] + ";")

# 3. Exported for the interface.
sub("AK.Adapters = { sampleInfo, isPublishedArtifact, ", "AK.Adapters = { getSample, sampleWithheld, sampleInfo, isPublishedArtifact, ")

# 4. The note, and the banner that shows it.
sub('const nanoHere = () => !!Adapters.nanoStatus && typeof window.LanguageModel !== "undefined";\n',
    'const nanoHere = () => !!Adapters.nanoStatus && typeof window.LanguageModel !== "undefined";\n'
    '// Opened from the public link: claude.ai withheld Claude (sample), which it lends only to people the page is shared with by name.\n'
    'const isWithheld = () => !!(ENV.codeArtifact && Adapters.sampleWithheld && Adapters.sampleWithheld());\n'
    "function withheldHTML() { return " + js(T["note"]) + " + (nanoHere() ? " + js(T["nano_here"]) + ' : ""); }\n'
    'function showWithheld() { clearBanner("keyless"); setBanner("code-artifact", "warn", withheldHTML()); }\n')

# 5. A failed call from the public link shows the note, not "sign in".
sub('''function handleCallError(entry) {
  const kind = entry && entry.errorKind;
  if (!kind) return;
''', '''function handleCallError(entry) {
  const kind = entry && entry.errorKind;
  if (!kind) return;
  if (kind === "withheld") { showWithheld(); return; }
''')
sub('["auth", "network", "signedout", "nano", "timeout", "unreadable", "empty"].indexOf(e.errorKind)',
    '["auth", "network", "signedout", "withheld", "nano", "timeout", "unreadable", "empty"].indexOf(e.errorKind)')

# 6. Settings: the Claude choice and the top of "How the model agents think".
sub(T["conn_old"], "ENV.codeArtifact ? isWithheld() ? " + js(T["conn_short"]) + " : " + T["conn_old"][len("ENV.codeArtifact ? "):])
sub("const artifactNote = ARTIFACT_BUILD ? ",
    "const artifactNote = isWithheld() ? '<div class=\"needs-note\" style=\"margin-bottom:10px\">' + withheldHTML() + '</div>' : ARTIFACT_BUILD ? ")

# 7. At start: ask claude.ai at once, and show the note when it says no.
sub(T["boot_banner_end"],
    T["boot_banner_end"][:-1] + 'Adapters.getSample().then(() => { if (isWithheld()) { showWithheld(); renderSettings(); } }); }')

open(dst, "w", encoding="utf-8", newline="").write(s)
print(dst, len(s.encode("utf-8")), "bytes")
