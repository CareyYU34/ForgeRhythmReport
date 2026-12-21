// ForgeRhythm 打擊紀錄 —— 本地伺服器（Node 18+，不需要安裝任何套件）
//
//   node server.js            → http://localhost:8787
//   PORT=9000 node server.js  → 改埠號（App 端 hitReporter.js 的 REPORT_TUNING.URL 要一起改）
//
// 路由：
//   GET  /               報表頁（index.html）
//   GET  /api/data       全部紀錄（data/data.jsonl 原文，一行一個事件）
//   POST /api/ingest     App 上傳：body 為純文字，一行一個 JSON 事件；伺服器加上 time 後附加到 data.jsonl
//   POST /api/snapshot   App 上傳截圖：純文字 JSON { session, log, tag, t, image: JPEG dataURL }
//                        → 存成 data/snapshots/<檔名>.jpg，data.jsonl 記一行 snapshot 事件
//   GET  /snapshots/<檔名>  截圖檔
//   OPTIONS *            CORS（App 跑在另一個埠，例如 Live Server 的 5500）
//
// ⚠ App 用 text/plain 送（fetch 與 sendBeacon 都是「簡單請求」，不觸發 preflight），
//   所以這裡不看 Content-Type，一律當文字解析。

"use strict";
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const PORT = Number(process.env.PORT) || 8787;
const HOST = process.env.HOST || "127.0.0.1"; // 只給本機用；要給區網連才改成 0.0.0.0
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, "data");
const DATA_FILE = path.join(DATA_DIR, "data.jsonl");
const SNAP_DIR = path.join(DATA_DIR, "snapshots");
const SNAP_TAGS = new Set(["first", "reset", "end"]);
const SAFE_ID = /^[A-Za-z0-9-]{1,64}$/;
const SNAP_FILE = /^[A-Za-z0-9-]{1,64}_\d{1,9}_(first|reset|end)\.jpg$/;
const MAX_BODY = 2 * 1024 * 1024; // 一次上傳上限
const EVENTS = new Set(["table", "log_start", "mode", "hits", "strikes", "adapt", "frames", "log_end", "log_hide", "log_unhide"]);

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(SNAP_DIR, { recursive: true });

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function send(res, status, body, type = "text/plain; charset=utf-8", extra = {}) {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", ...CORS, ...extra });
  res.end(body);
}

/** 一行事件是否合法（只收 App 與報表頁會送的事件，見 EVENTS） */
function validate(ev) {
  if (!ev || typeof ev !== "object" || Array.isArray(ev)) return "不是物件";
  if (typeof ev.session !== "string" || !ev.session) return "缺 session";
  if (!EVENTS.has(ev.event)) return `未知事件 ${ev.event}`;
  if (ev.event !== "table" && (typeof ev.log !== "string" || !ev.log)) return "缺 log";
  if (ev.event === "hits" && !Array.isArray(ev.hits)) return "hits 不是陣列";
  if (ev.event === "strikes" && !Array.isArray(ev.strikes)) return "strikes 不是陣列";
  if (ev.event === "adapt" && !Array.isArray(ev.adapts)) return "adapts 不是陣列";
  if (ev.event === "frames" && (!Array.isArray(ev.cols) || !Array.isArray(ev.rows))) return "frames 缺 cols／rows";
  return null;
}

// 寫檔排隊：同時來的請求依序附加，不會交錯
let writeChain = Promise.resolve();
const appendLines = (text) => (writeChain = writeChain.then(() => fs.promises.appendFile(DATA_FILE, text, "utf8")));

/** 讀完整個 body（超過 MAX_BODY 回 413） */
function readBody(req, res, onDone) {
  let size = 0;
  const chunks = [];
  req.on("data", (c) => {
    size += c.length;
    if (size > MAX_BODY) {
      send(res, 413, "body too large");
      req.destroy();
      return;
    }
    chunks.push(c);
  });
  req.on("end", () => {
    if (res.writableEnded) return;
    onDone(Buffer.concat(chunks).toString("utf8"));
  });
}

/** 收一張截圖：存檔 + data.jsonl 記一行 snapshot 事件 */
function snapshot(req, res) {
  readBody(req, res, async (text) => {
    let ev;
    try {
      ev = JSON.parse(text);
    } catch {
      return send(res, 400, "not json");
    }
    const m = typeof ev?.image === "string" && /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(ev.image);
    if (typeof ev?.session !== "string" || !SAFE_ID.test(ev.log ?? "") || !SNAP_TAGS.has(ev.tag) || !Number.isFinite(ev.t) || !m) {
      return send(res, 400, "bad snapshot");
    }
    const t = Math.max(0, Math.round(ev.t));
    const file = `${ev.log}_${t}_${ev.tag}.jpg`;
    const time = new Date().toISOString();
    try {
      await fs.promises.writeFile(path.join(SNAP_DIR, file), Buffer.from(m[1], "base64"));
      await appendLines(JSON.stringify({ session: ev.session, event: "snapshot", log: ev.log, tag: ev.tag, t, file, time }) + "\n");
    } catch (e) {
      console.error("截圖寫入失敗", e);
      return send(res, 500, "write failed");
    }
    console.log(`[snapshot] ${time} ${file}`);
    send(res, 200, JSON.stringify({ file }), "application/json; charset=utf-8");
  });
}

function ingest(req, res) {
  readBody(req, res, async (body) => {
    const time = new Date().toISOString();
    const out = [];
    const errors = [];
    body
      .split(/\r?\n/)
      .forEach((raw, i) => {
        if (!raw.trim()) return;
        let ev;
        try {
          ev = JSON.parse(raw);
        } catch {
          errors.push(`第 ${i + 1} 行不是 JSON`);
          return;
        }
        const err = validate(ev);
        if (err) errors.push(`第 ${i + 1} 行：${err}`);
        else out.push(JSON.stringify({ ...ev, time }));
      });
    try {
      if (out.length) await appendLines(out.join("\n") + "\n");
    } catch (e) {
      console.error("寫入失敗", e);
      return send(res, 500, "write failed");
    }
    if (errors.length) console.warn(`[ingest] 收 ${out.length} 行、丟 ${errors.length} 行：`, errors.slice(0, 3));
    else console.log(`[ingest] ${time} 收 ${out.length} 行`);
    send(res, 200, JSON.stringify({ accepted: out.length, rejected: errors.length, errors: errors.slice(0, 10) }), "application/json; charset=utf-8");
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  try {
    if (req.method === "OPTIONS") return send(res, 204, "");
    if (req.method === "POST" && url.pathname === "/api/ingest") return ingest(req, res);
    if (req.method === "POST" && url.pathname === "/api/snapshot") return snapshot(req, res);
    if (req.method === "GET" && url.pathname.startsWith("/snapshots/")) {
      const name = decodeURIComponent(url.pathname.slice("/snapshots/".length));
      const file = path.join(SNAP_DIR, name);
      if (!SNAP_FILE.test(name) || !fs.existsSync(file)) return send(res, 404, "not found");
      return send(res, 200, await fs.promises.readFile(file), "image/jpeg");
    }
    if (req.method === "GET" && url.pathname === "/api/data") {
      await writeChain; // 等正在寫的寫完
      const text = fs.existsSync(DATA_FILE) ? await fs.promises.readFile(DATA_FILE, "utf8") : "";
      const download = url.searchParams.has("download") ? { "Content-Disposition": 'attachment; filename="data.jsonl"' } : {};
      return send(res, 200, text, "application/x-ndjson; charset=utf-8", download);
    }
    if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
      return send(res, 200, await fs.promises.readFile(path.join(ROOT, "index.html")), "text/html; charset=utf-8");
    }
    send(res, 404, "not found");
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(res, 500, "server error");
  }
});

server.listen(PORT, HOST, () => {
  console.log(`ForgeRhythm 打擊紀錄：http://localhost:${PORT}`);
  console.log(`資料檔：${DATA_FILE}`);
});
