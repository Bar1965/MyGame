/**
 * server.js — Local static & save-bridge server for Aura Clash / Voronoi War.
 *
 * Serves static workspace files and persists Aura League / stats / custom presets
 * to `.aura-clash-save.json` so progress survives browser switches, IDE restarts,
 * and `127.0.0.1` <-> `localhost` origin differences. Static hosts (e.g. GitHub Pages)
 * never define `window.__AC_LOCAL_SAVE__`, so the frontend falls back silently to
 * `localStorage` + manual JSON Export/Import with zero 404 console errors.
 */
const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const ROOT_PREFIX = ROOT.endsWith(path.sep) ? ROOT : ROOT + path.sep;
// Not 3000: on the owner's laptop that port belongs to the WhatsApp bot.
const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || "127.0.0.1";
const NO_SAVE = process.argv.includes("--no-save") || process.env.AC_NO_SAVE === "1";
const SAVE_PATH = path.resolve(process.env.AC_SAVE_FILE || path.join(ROOT, ".aura-clash-save.json"));
const MAX_BODY_BYTES = 1024 * 1024;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".woff2": "font/woff2",
};

function sendJson(res, status, payload) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(payload));
}

function readSaveFile() {
  try {
    if (!fs.existsSync(SAVE_PATH)) return null;
    const parsed = JSON.parse(fs.readFileSync(SAVE_PATH, "utf8"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeSavePatch(patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return false;
  const current = readSaveFile() || { v: 1 };
  const next = { ...current, v: 1, updatedAt: new Date().toISOString() };
  if (Object.prototype.hasOwnProperty.call(patch, "league")) next.league = patch.league;
  if (Object.prototype.hasOwnProperty.call(patch, "stats")) next.stats = patch.stats;
  if (Object.prototype.hasOwnProperty.call(patch, "custom")) next.custom = patch.custom;

  const tmpPath = `${SAVE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(next, null, 2), "utf8");
  fs.renameSync(tmpPath, SAVE_PATH);
  return true;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error("Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8").trim();
        resolve(text ? JSON.parse(text) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

// A save may only come from the game's own page. Requiring a JSON content type forces a
// CORS preflight for any other site (which this server never answers), and a foreign
// Origin header is refused outright, so another tab cannot overwrite the league.
function isSameOriginJson(req) {
  const type = String(req.headers["content-type"] || "").toLowerCase();
  if (!type.startsWith("application/json")) return false;
  const origin = req.headers.origin;
  return !origin || origin === `http://${req.headers.host}`;
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || "/").split("?")[0];

  if (!NO_SAVE && urlPath === "/api/save") {
    if (req.method === "GET") {
      return sendJson(res, 200, { ok: true, data: readSaveFile() });
    }
    if (req.method === "POST") {
      if (!isSameOriginJson(req)) return sendJson(res, 403, { ok: false, error: "Forbidden" });
      try {
        const body = await readJsonBody(req);
        if (!writeSavePatch(body)) return sendJson(res, 400, { ok: false, error: "Invalid save payload" });
        return sendJson(res, 200, { ok: true });
      } catch {
        return sendJson(res, 400, { ok: false, error: "Malformed JSON" });
      }
    }
    res.writeHead(405, { Allow: "GET, POST" });
    return res.end("Method Not Allowed");
  }

  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    res.writeHead(400);
    return res.end("Bad Request");
  }

  const relPath = decoded === "/" ? "index.html" : decoded.replace(/^\/+/, "");
  const filePath = path.resolve(ROOT, relPath);
  if (filePath !== ROOT && !filePath.startsWith(ROOT_PREFIX)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }
  // Never serve dotfiles or dot-folders (.git, the save file, agent folders): with
  // HOST=0.0.0.0 every device on the Wi-Fi could otherwise read them.
  if (path.relative(ROOT, filePath).split(path.sep).some((part) => part.startsWith("."))) {
    res.writeHead(404);
    return res.end("404");
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    return res.end("404");
  }

  const ext = path.extname(filePath).toLowerCase();
  const headers = {
    "Content-Type": MIME[ext] || "application/octet-stream",
    "Cache-Control": "no-store",
  };

  if (!NO_SAVE && path.basename(filePath).toLowerCase() === "duel.html" && req.method === "GET") {
    const html = fs.readFileSync(filePath, "utf8");
    const patched = html.replace(
      "</head>",
      "  <script>window.__AC_LOCAL_SAVE__ = true;</script>\n</head>"
    );
    res.writeHead(200, headers);
    return res.end(patched);
  }

  res.writeHead(200, headers);
  fs.createReadStream(filePath).pipe(res);
});

server.on("error", (err) => {
  if (err && err.code === "EADDRINUSE") {
    console.error(`Port ${PORT} already in use on ${HOST}.`);
    process.exit(1);
  }
  throw err;
});

server.listen(PORT, HOST, () => {
  console.log(`AURA_SERVER_READY http://${HOST}:${PORT}`);
});
