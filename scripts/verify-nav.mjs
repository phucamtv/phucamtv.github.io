#!/usr/bin/env node
/*
 * verify-nav.mjs — headless checks of the site's navigation at phone, tablet and
 * desktop widths. No dependencies.
 *
 *   1. `hugo` build to a temp dir (unless --url is given) and serve it
 *   2. drive headless Chrome over CDP
 *   3. assert the invariants from CLAUDE.DESIGN-PRINCIPLES.md:
 *        < 900px  bottom tabs, a back link in the header, no top nav
 *        ≥ 900px  top nav and trail, no bottom tabs
 *        always   no sideways scrolling; the menu opens and lists every section
 *   4. exit 0 if all pass, 1 on a failure, 2 on an error
 *
 * Usage:
 *   node scripts/verify-nav.mjs                              # build + serve + verify
 *   node scripts/verify-nav.mjs --url http://localhost:1313  # a running server
 *   node scripts/verify-nav.mjs --keep                       # keep the build dir
 *
 * Requires hugo on PATH (or HUGO_BIN) and Chrome/Chromium (CHROME_BIN).
 */

import net from "net";
import http from "http";
import crypto from "crypto";
import { spawn, spawnSync } from "child_process";
import { createReadStream, existsSync, statSync, rmSync, mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, extname, normalize } from "path";
import { fileURLToPath } from "url";

const ROOT = join(fileURLToPath(import.meta.url), "..", "..");
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };

const CHROME =
  process.env.CHROME_BIN ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

// One page of each sort. `up` is where the header's back link must lead on a phone.
const PAGES = [
  { path: "/" },
  { path: "/kt/" },
  { path: "/kt/nt04/3/", up: "/kt/nt04/" },
  { path: "/truong-sabat/" },
  { path: "/sach/" },
  { path: "/sach/egw/khat-vong-muon-doi/chuong-01/", up: "/sach/egw/khat-vong-muon-doi/" },
  { path: "/tin-ly/thanh-kinh/", up: "/tin-ly/" },
  { path: "/authors/" },
  { path: "/nghien-cuu/" },
  { path: "/tc/" },
  { path: "/games/" },
  { path: "/games/books-builder/", up: "/games/" },
];
const SECTIONS = ["/", "/kt/", "/truong-sabat/", "/tin-ly/", "/sach/", "/nghien-cuu/", "/tc/", "/authors/", "/tags/", "/games/"];
const BANDS = [
  { name: "Phone", width: 390, height: 844 },
  { name: "Small phone, dark", width: 320, height: 640, dark: true },
  { name: "Tablet", width: 900, height: 820 },
  { name: "Desktop", width: 1280, height: 860 },
];

const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
  ".woff2": "font/woff2", ".ico": "image/x-icon",
};

// ───────────────────────── helpers ─────────────────────────

function log(s) { process.stdout.write(s + "\n"); }
const C = { green: (s) => `\x1b[32m${s}\x1b[0m`, red: (s) => `\x1b[31m${s}\x1b[0m`, dim: (s) => `\x1b[2m${s}\x1b[0m`, bold: (s) => `\x1b[1m${s}\x1b[0m` };

function buildSite() {
  const out = mkdtempSync(join(tmpdir(), "verify-nav-"));
  log(C.dim(`• hugo build → ${out}`));
  const r = spawnSync(
    process.env.HUGO_BIN || "hugo",
    ["--quiet", "--minify", "--baseURL", "http://localhost/", "--destination", out],
    { cwd: ROOT, stdio: ["ignore", "inherit", "inherit"] }
  );
  if (r.status !== 0) { throw new Error("hugo build failed"); }
  return out;
}

function serve(dir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let p = normalize(decodeURIComponent(req.url.split("?")[0]));
      let fp = join(dir, p);
      if (existsSync(fp) && statSync(fp).isDirectory()) fp = join(fp, "index.html");
      if (!existsSync(fp) || statSync(fp).isDirectory()) { res.statusCode = 404; return res.end("404"); }
      res.setHeader("content-type", MIME[extname(fp)] || "application/octet-stream");
      createReadStream(fp).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => resolve({ server, port: server.address().port }));
  });
}

// minimal CDP client over a raw WebSocket (no `ws` dep)
function cdp(wsUrl) {
  return new Promise((resolve, reject) => {
    const u = new URL(wsUrl);
    const key = crypto.randomBytes(16).toString("base64");
    const sock = net.connect(+u.port, u.hostname);
    const to = setTimeout(() => { sock.destroy(); reject(new Error("CDP connect timeout")); }, 15000);
    let up = false, buf = Buffer.alloc(0), id = 0;
    const waiters = new Map();
    sock.on("connect", () =>
      sock.write(
        `GET ${u.pathname} HTTP/1.1\r\nHost: ${u.host}\r\nUpgrade: websocket\r\n` +
        `Connection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`
      )
    );
    const send = (method, params = {}) =>
      new Promise((res, rej) => {
        const mid = ++id;
        waiters.set(mid, { res, rej });
        const j = Buffer.from(JSON.stringify({ id: mid, method, params }));
        const mask = crypto.randomBytes(4);
        const pl = Buffer.from(j);
        for (let i = 0; i < pl.length; i++) pl[i] ^= mask[i % 4];
        const L = pl.length;
        let hdr;
        if (L < 126) hdr = Buffer.from([0x81, 0x80 | L]);
        else if (L < 65536) hdr = Buffer.from([0x81, 0xfe, L >> 8, L & 255]);
        else hdr = Buffer.from([0x81, 0xff, 0, 0, 0, 0, (L >> 24) & 255, (L >> 16) & 255, (L >> 8) & 255, L & 255]);
        sock.write(Buffer.concat([hdr, mask, pl]));
      });
    sock.on("data", (d) => {
      buf = Buffer.concat([buf, d]);
      if (!up) {
        const i = buf.indexOf("\r\n\r\n");
        if (i < 0) return;
        up = true;
        buf = buf.slice(i + 4);
        clearTimeout(to);
        resolve({ send, close: () => sock.destroy() });
      }
      while (buf.length >= 2) {
        const opcode = buf[0] & 0x0f;
        let L = buf[1] & 0x7f, off = 2;
        if (L === 126) { L = buf.readUInt16BE(2); off = 4; }
        else if (L === 127) { L = Number(buf.readBigUInt64BE(2)); off = 10; }
        if (buf.length < off + L) return;
        const payload = buf.slice(off, off + L);
        buf = buf.slice(off + L);
        if (opcode === 0x8) { sock.destroy(); return; } // close
        if (opcode !== 0x1) continue;
        let msg;
        try { msg = JSON.parse(payload.toString()); } catch { continue; }
        if (msg.id && waiters.has(msg.id)) {
          const { res, rej } = waiters.get(msg.id);
          waiters.delete(msg.id);
          msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
        }
      }
    });
    sock.on("error", (e) => { clearTimeout(to); reject(e); });
  });
}

function launchChrome(port) {
  const child = spawn(
    CHROME,
    [
      // Chrome will not start as root with its sandbox on
      ...(process.getuid?.() === 0 ? ["--no-sandbox"] : []),
      "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
      `--remote-debugging-port=${port}`, "--remote-allow-origins=*",
      "--user-data-dir=" + mkdtempSync(join(tmpdir(), "verify-chrome-")),
      "about:blank",
    ],
    { stdio: "ignore" }
  );
  return child;
}

function httpJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (r) => { let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => resolve(JSON.parse(d))); }).on("error", reject);
  });
}

async function waitFor(fn, ms = 8000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try { return await fn(); } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 150));
  }
  return await fn();
}

// ───────────────────────── assertions ─────────────────────────

const PROBE = `(() => {
  const vis = (el) => !!el && getComputedStyle(el).display !== 'none' &&
    getComputedStyle(el).visibility !== 'hidden' && el.getClientRects().length > 0;
  const back = document.querySelector('.phonenav .back');
  return JSON.stringify({
    tabs: vis(document.querySelector('.tabs')),
    mainnav: vis(document.querySelector('.mainnav')),
    crumbs: document.querySelector('.crumbs') ? vis(document.querySelector('.crumbs')) : null,
    back: vis(back) ? back.getAttribute('href') : null,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  });
})()`;

const OPEN_MENU = `(() => {
  const b = [...document.querySelectorAll('[data-act="menu"]')].find((e) => e.getClientRects().length);
  if (!b) return JSON.stringify({ err: 'no menu button' });
  b.click();
  const d = document.querySelector('dialog[open]');
  return JSON.stringify({ open: !!d, links: d ? [...d.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')) : [] });
})()`;

let PASS = 0, FAIL = 0;
function check(name, cond, detail) {
  if (cond) { PASS++; log("  " + C.green("✓") + " " + name); }
  else { FAIL++; log("  " + C.red("✗") + " " + name + (detail ? C.dim("  → " + detail) : "")); }
}

async function evalJson(page, expr) {
  const r = await page.send("Runtime.evaluate", { expression: expr, returnByValue: true });
  return JSON.parse(r.result.value);
}

// One CDP connection per band keeps their settings apart.
async function open(dbgPort, { width, height, dark = false }) {
  const tabs = await waitFor(() => httpJson(`http://127.0.0.1:${dbgPort}/json`));
  const page = await cdp(tabs.find((t) => t.type === "page").webSocketDebuggerUrl);
  await page.send("Page.enable");
  await page.send("Runtime.enable");
  await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
  await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 900 });
  return page;
}

async function visit(page, target) {
  await page.send("Page.navigate", { url: target });
  await new Promise((r) => setTimeout(r, 100));
  await waitFor(async () => {
    const r = await page.send("Runtime.evaluate", { expression: "location.href + ' ' + document.readyState", returnByValue: true });
    if (r.result.value !== new URL(target).href + " complete") throw new Error("still loading " + target);
  }, 20000);
}

// ───────────────────────── main ─────────────────────────

async function main() {
  let buildDir = null, server = null, chrome = null;
  const url = opt("--url");
  let base;
  try {
    if (url) {
      base = url.replace(/\/$/, "");
      log(C.dim(`• using ${base}`));
    } else {
      buildDir = buildSite();
      const s = await serve(buildDir);
      server = s.server;
      base = `http://127.0.0.1:${s.port}`;
      log(C.dim(`• serving on ${base}`));
    }

    const dbgPort = 9222 + Math.floor(Math.random() * 800);
    chrome = launchChrome(dbgPort);
    await waitFor(() => httpJson(`http://127.0.0.1:${dbgPort}/json/version`));

    for (const b of BANDS) {
      log("\n" + C.bold(`${b.name} @${b.width}`));
      const page = await open(dbgPort, b);
      const wide = b.width >= 900;
      for (const { path, up } of PAGES) {
        await visit(page, base + path);
        const s = await evalJson(page, PROBE);
        const bad = [];
        if (s.tabs === wide) bad.push(wide ? "bottom tabs showing" : "bottom tabs missing");
        if (s.mainnav !== wide) bad.push(wide ? "top nav missing" : "top nav showing");
        if (s.overflow > 0) bad.push(`scrolls sideways by ${s.overflow}px`);
        if (up && !wide && s.back !== up) bad.push(`back link ${s.back}, expected ${up}`);
        if (up && wide && s.crumbs !== true) bad.push("trail missing");
        check(path, !bad.length, bad.join("; "));
      }
      await visit(page, base + "/");
      const m = await evalJson(page, OPEN_MENU);
      const missing = SECTIONS.filter((u) => !(m.links || []).includes(u));
      check("menu opens and lists every section", m.open === true && !missing.length, m.err || "missing " + missing.join(" "));
      page.close();
    }
  } finally {
    try { chrome && chrome.kill(); } catch {}
    try { server && server.close(); } catch {}
    if (buildDir && !flag("--keep")) { try { rmSync(buildDir, { recursive: true, force: true }); } catch {} }
    else if (buildDir) log(C.dim(`• kept build dir: ${buildDir}`));
  }

  log("");
  if (FAIL === 0) { log(C.green(C.bold(`All ${PASS} checks passed.`))); process.exit(0); }
  else { log(C.red(C.bold(`${FAIL} failed`)) + C.dim(`, ${PASS} passed.`)); process.exit(1); }
}

main().catch((e) => { log(C.red("ERROR: " + (e.stack || e.message))); process.exit(2); });
