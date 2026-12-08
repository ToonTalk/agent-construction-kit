"""Build the claude.ai artifact versions of Agent Kit, English and Swedish.

    python tools/build_artifact.py

Each is the page itself with ARTIFACT_BUILD switched on: its AI agents use only Claude through claude.ai (no key) and
the browser's own model (Gemini Nano in Chrome, Aion Instruct in Edge) where the browser offers it. Its scripts are
minified (tools/minify_artifact.mjs, with terser: npm install -g terser). Two kinds come out of one build:

- artifact/agent-kit-claude-artifact*.html, the chat copy: upload the file to a claude.ai chat and ask Claude to copy
  it, exactly as it is, into an HTML artifact. There Claude answers through the chat's keyless fetch.
- artifact/agent-kit-published*.html (1.24.0), the published copy, for claude.ai/artifact links (publish it with the
  artifacts tools as the artifact's index.html; declare sample with images, and downloads). The same code with a
  <meta name="claude:search"> description: where window.claude.use is a function the page asks Claude through
  claude.use("sample") and saves files through claude.use("downloads").
"""
import os, re, subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILDS = [("index.html", "en", "agent-kit-claude-artifact.html", "agent-kit-published.html"),
          ("sv/index.html", "sv", "agent-kit-claude-artifact-sv.html", "agent-kit-published-sv.html")]
PAGE_CAP = 950_000      # claude.ai's chat-artifact cap is about this (larger pages were refused)
SCRIPT_CAP = 800_000    # one inline script over about 1.2 MB is silently dropped; stay well under
# claude.ai's pages rule: every published page has a short plain description right after its <title>.
SEARCH = {
    "en": "Agent Kit is a glass-box construction kit for building societies of AI agents and small programs that pass "
          "messages to each other. Pick a microworld such as Telephone, Story Chain or Secret Number, run it, and read every "
          "message in the trace; then change an agent's instructions or the rules and run it again. A multi-agent "
          "playground for learners, a little like a visual programming environment for teams of chatbots.",
    "sv": "Agent Kit är en byggsats med glasväggar för att bygga samhällen av AI-agenter och små program som skickar "
          "meddelanden till varandra. Välj en mikrovärld som Viskleken, Berättelsekedjan eller Hemliga talet, kör den och "
          "läs varje meddelande i loggen; ändra sedan en agents instruktioner eller reglerna och kör igen. En lekplats med "
          "många agenter för den som lär sig, lite som en visuell programmeringsmiljö för lag av chattbottar.",
}

def check(path, name):
    s = open(path, encoding="utf-8").read()
    size = len(s.encode("utf-8"))
    scripts = [len(m.group(1).encode("utf-8")) for m in re.finditer(r"<script[^>]*>(.*?)</script>", s, re.S)]
    assert size < PAGE_CAP, (name, size)
    assert all(n < SCRIPT_CAP for n in scripts), (name, scripts)
    print("%-36s %4d KB  (scripts %s KB)" % (name, size // 1000, ", ".join(str(n // 1000) for n in scripts)))
    return s

os.makedirs(os.path.join(ROOT, "artifact"), exist_ok=True)
for src, lang, out, published in BUILDS:
    s = open(os.path.join(ROOT, src), encoding="utf-8").read()
    for old, new in [("const ARTIFACT_BUILD = false;", "const ARTIFACT_BUILD = true;"),
                     ('const PAGE_LANG = document.documentElement.lang || "en";', 'const PAGE_LANG = "%s";   // fixed: an artifact may not keep <html lang>' % lang)]:
        assert s.count(old) == 1, (src, old)
        s = s.replace(old, new)
    path = os.path.join(ROOT, "artifact", out)
    open(path, "w", encoding="utf-8", newline="\n").write(s)
    # Minified: the artifact's code needn't be readable, since the readable page is on GitHub Pages.
    subprocess.run(["node", os.path.join(ROOT, "tools", "minify_artifact.mjs"), path], check=True, stdout=subprocess.DEVNULL)
    s = check(path, out)
    # The published copy: the same page, with the description claude.ai asks for after the <title>.
    title = "<title>Agent Kit</title>"
    assert s.count(title) == 1 and SEARCH[lang].count('"') == 0 and len(SEARCH[lang]) < 600, (published, "title or description")
    p = s.replace(title, title + '\n<meta name="claude:search" content="%s">' % SEARCH[lang])
    ppath = os.path.join(ROOT, "artifact", published)
    open(ppath, "w", encoding="utf-8", newline="\n").write(p)
    check(ppath, published)
