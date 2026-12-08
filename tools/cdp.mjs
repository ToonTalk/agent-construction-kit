// A small headless-Chrome driver over the DevTools protocol (Node 24: global WebSocket and fetch).
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
export const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
export async function launch({ port, profile, flags = [], width = 1440, height = 1000, exe = CHROME }) {
  mkdirSync(profile, { recursive: true });
  const proc = spawn(exe, ["--headless=new", "--remote-debugging-port=" + port, "--user-data-dir=" + profile, "--window-size=" + width + "," + height, "--no-first-run", "--no-default-browser-check", ...flags, "about:blank"], { stdio: "ignore" });
  let target = null;
  for (let i = 0; i < 60 && !target; i++) {
    await new Promise(r => setTimeout(r, 250));
    try { const list = await (await fetch("http://127.0.0.1:" + port + "/json/list")).json(); target = list.find(t => t.type === "page"); } catch (e) { /* not up yet */ }
  }
  if (!target) { proc.kill(); throw new Error("Chrome did not start"); }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const waiting = new Map(), errors = [];
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && waiting.has(m.id)) { const w = waiting.get(m.id); waiting.delete(m.id); m.error ? w.rej(new Error(m.error.message)) : w.res(m.result); }
    else if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception ? m.params.exceptionDetails.exception.description : m.params.exceptionDetails.text);
    else if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push("console.error: " + m.params.args.map(a => a.value || a.description).join(" "));
  };
  const send = (method, params = {}) => new Promise((res, rej) => { const n = ++id; waiting.set(n, { res, rej }); ws.send(JSON.stringify({ id: n, method, params })); });
  await send("Page.enable"); await send("Runtime.enable");
  const page = {
    errors, send,
    async goto(url) { await send("Page.navigate", { url }); await new Promise(r => setTimeout(r, 900)); },
    async eval(expr, timeoutMs) {
      const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true, timeout: timeoutMs });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception ? r.exceptionDetails.exception.description : r.exceptionDetails.text);
      return r.result.value;
    },
    async size(w, h, mobile = false) { await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile }); },
    async shot(file, full = true) {
      const params = { format: "png" };
      if (full) { const m = await send("Page.getLayoutMetrics"); params.captureBeyondViewport = true; params.clip = { x: 0, y: 0, width: m.cssContentSize.width, height: Math.min(m.cssContentSize.height, 6000), scale: 1 }; }
      const r = await send("Page.captureScreenshot", params);
      writeFileSync(file, Buffer.from(r.data, "base64"));
    },
    async close() { try { await send("Browser.close"); } catch (e) { /* gone */ } proc.kill(); }
  };
  return page;
}
export const sleep = ms => new Promise(r => setTimeout(r, ms));
