// Shared helpers for the pacing tools: a static server for a game folder plus one headless
// Chrome/Edge page driven over the DevTools protocol (Node 22+, no packages).
//   const b = await launch({ root, port, dbg });  // root: folder with duel.html
//   await b.nav("duel.html"); const v = await b.evaluate("1 + 1"); await b.close();
// `evaluate` returns { __evalError } instead of throwing, `events` collects page errors.
// Set CHROME_PATH to use another Chromium-based browser.
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
export { sleep };

const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml", ".ogg": "audio/ogg", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".json": "application/json", ".png": "image/png",
};

export function findBrowser() {
  const env = process.env.CHROME_PATH;
  if (env && fs.existsSync(env)) return env;
  const pf = process.env.PROGRAMFILES || "C:/Program Files";
  const pf86 = process.env["PROGRAMFILES(X86)"] || "C:/Program Files (x86)";
  const local = process.env.LOCALAPPDATA || "";
  return [
    path.join(pf, "Google/Chrome/Application/chrome.exe"),
    path.join(pf86, "Google/Chrome/Application/chrome.exe"),
    local && path.join(local, "Google/Chrome/Application/chrome.exe"),
    path.join(pf86, "Microsoft/Edge/Application/msedge.exe"),
    path.join(pf, "Microsoft/Edge/Application/msedge.exe"),
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
  ].filter(Boolean).find((p) => fs.existsSync(p)) || null;
}

// Parses "--name=value" flags and plain arguments.
export function parseArgs(argv = process.argv.slice(2)) {
  const flags = Object.fromEntries(argv.filter((a) => a.startsWith("--")).map((a) => { const [k, ...v] = a.slice(2).split("="); return [k, v.length ? v.join("=") : true]; }));
  return { flags, args: argv.filter((a) => !a.startsWith("--")) };
}

export async function launch({ root, port = 0, dbg = 0 }) {
  root = path.resolve(root);
  const exe = findBrowser();
  if (!exe) throw new Error("No Chrome or Edge found. Set CHROME_PATH to a Chromium-based browser.");
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p === "/") p = "/duel.html";
    const fp = path.resolve(root, "." + p);
    if (!fp.startsWith(root)) { res.writeHead(403); return res.end(); }
    fs.readFile(fp, (err, buf) => {
      if (err) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { "Content-Type": MIME[path.extname(fp).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-store" });
      res.end(buf);
    });
  });
  await new Promise((r) => server.listen(Number(port) || 0, "127.0.0.1", r));
  const BASE = `http://127.0.0.1:${server.address().port}/`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "aura-pacing-"));
  const proc = spawn(exe, [
    "--headless=new", `--remote-debugging-port=${Number(dbg) || 0}`, `--user-data-dir=${profile}`, "--no-first-run",
    "--no-default-browser-check", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "about:blank",
  ], { stdio: "ignore" });
  // A fixed --dbg port is polled directly; port 0 lets the browser pick one and name it in
  // DevToolsActivePort.
  let dport = Number(dbg) || 0;
  const portFile = path.join(profile, "DevToolsActivePort");
  for (let i = 0; i < 300; i++) {
    if (!dport && fs.existsSync(portFile)) dport = Number(fs.readFileSync(portFile, "utf8").split("\n")[0].trim()) || 0;
    if (dport) { try { await (await fetch(`http://127.0.0.1:${dport}/json/version`)).json(); break; } catch {} }
    await sleep(100);
  }
  if (!dport) throw new Error("the browser did not start (no DevTools port)");
  let target = null;
  for (let i = 0; i < 50 && !target; i++) {
    try { target = (await (await fetch(`http://127.0.0.1:${dport}/json/list`)).json()).find((t) => t.type === "page"); } catch {}
    if (!target) await sleep(100);
  }
  if (!target) throw new Error("no page target in the browser");
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  const events = [];
  let onLoad = null;
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { resolve, reject } = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) reject(new Error(JSON.stringify(m.error))); else resolve(m.result);
      return;
    }
    if (m.method === "Runtime.exceptionThrown") {
      const d = m.params.exceptionDetails;
      events.push({ kind: "EXCEPTION", text: (d.exception?.description || d.text || "").split("\n").slice(0, 3).join(" | ") });
    } else if (m.method === "Page.javascriptDialogOpening") {
      send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
    } else if (m.method === "Page.loadEventFired" && onLoad) {
      onLoad();
      onLoad = null;
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const i = ++id;
    pending.set(i, { resolve, reject });
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  await send("Page.enable");
  await send("Runtime.enable");
  const evaluate = async (expr) => {
    const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true });
    if (r.exceptionDetails) return { __evalError: (r.exceptionDetails.exception?.description || r.exceptionDetails.text || "").split("\n").slice(0, 4).join(" | ") };
    return r.result.value;
  };
  const nav = async (url) => {
    const loaded = new Promise((r) => { onLoad = r; });
    await send("Page.navigate", { url: BASE + url });
    await Promise.race([loaded, sleep(20000)]);
    for (let i = 0; i < 100; i++) {
      if (await evaluate(`Boolean(window.AC_DEBUG)`) === true) return;
      await sleep(100);
    }
    throw new Error(`${url} loaded without window.AC_DEBUG`);
  };
  const close = async () => {
    try { await send("Browser.close"); } catch {}
    await sleep(300);
    try { proc.kill(); } catch {}
    server.close();
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
  };
  return { send, evaluate, nav, close, events, BASE };
}
