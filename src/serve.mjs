#!/usr/bin/env node

import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";

const projectDir = path.resolve(process.argv[2] || "examples/swiss-blue");
const port = Number(process.argv.find((arg) => arg.startsWith("--port="))?.split("=")[1] || process.env.PORT || 8767);
const contentDir = path.join(projectDir, "content");
const outputDir = path.join(projectDir, "output");
const deckPath = path.join(contentDir, "slides.json");
const copyPath = path.join(contentDir, "slides-copy.json");
const maxBodyBytes = 1024 * 1024;

const types = {
  ".html": "text/html;charset=utf-8",
  ".js": "text/javascript;charset=utf-8",
  ".css": "text/css;charset=utf-8",
  ".json": "application/json;charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    ...headers,
  });
  res.end(body);
}

function sendJson(res, status, body) {
  send(res, status, `${JSON.stringify(body, null, 2)}\n`, { "Content-Type": types[".json"] });
}

async function readJson(filePath, fallback) {
  try {
    return JSON.parse(await fs.readFile(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

async function writeJson(filePath, value) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBodyBytes) {
        reject(new Error("Request body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function normalizeCopySource(source) {
  const raw = source && typeof source === "object" ? source : {};
  const rawOverrides = raw.overrides && typeof raw.overrides === "object" ? raw.overrides : {};
  const overrides = {};
  for (const [key, entry] of Object.entries(rawOverrides)) {
    if (!/^s\d{2}\.t\d{3}$/.test(key)) continue;
    if (!entry || typeof entry.html !== "string") continue;
    overrides[key] = {
      html: entry.html.slice(0, 5000),
      text: typeof entry.text === "string" ? entry.text.slice(0, 2000) : "",
      tag: typeof entry.tag === "string" ? entry.tag.slice(0, 40) : "",
    };
  }
  return {
    version: 1,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : null,
    notes: "Text overrides saved from the HTML editor.",
    overrides,
  };
}

function isSafeHtml(html) {
  return !/<\s*script\b|on\w+\s*=|javascript:/i.test(html);
}

function rebuild() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(path.dirname(new URL(import.meta.url).pathname), "build.mjs"), projectDir], {
      cwd: process.cwd(),
      stdio: "pipe",
    });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(stderr || `Build failed with code ${code}`));
    });
  });
}

async function saveCopy(req, res) {
  const payload = JSON.parse(await readBody(req));
  const entries = payload.entries && typeof payload.entries === "object" ? payload.entries : {};
  const source = normalizeCopySource(await readJson(copyPath, {}));
  source.overrides = {};
  let count = 0;
  for (const [key, entry] of Object.entries(entries)) {
    if (!/^s\d{2}\.t\d{3}$/.test(key)) continue;
    if (!entry || typeof entry.html !== "string" || !isSafeHtml(entry.html)) continue;
    source.overrides[key] = {
      html: entry.html.slice(0, 5000),
      text: typeof entry.text === "string" ? entry.text.slice(0, 2000) : "",
      tag: typeof entry.tag === "string" ? entry.tag.slice(0, 40) : "",
    };
    count += 1;
  }
  source.updatedAt = new Date().toISOString();
  await writeJson(copyPath, source);
  await rebuild();
  sendJson(res, 200, { ok: true, count, copyPath });
}

async function deleteSlide(req, res) {
  const payload = JSON.parse(await readBody(req));
  const index = Number(payload.index);
  const deck = await readJson(deckPath, null);
  if (!deck || !Array.isArray(deck.slides)) throw new Error("Invalid slides.json");
  if (!Number.isInteger(index) || index < 0 || index >= deck.slides.length) throw new Error("Invalid slide index");
  deck.slides.splice(index, 1);
  await writeJson(deckPath, deck);
  await writeJson(copyPath, normalizeCopySource({}));
  await rebuild();
  sendJson(res, 200, { ok: true, slideCount: deck.slides.length, deckPath });
}

function safeOutputPath(pathname) {
  const decoded = decodeURIComponent((pathname === "/" ? "/deck.html" : pathname).split("?")[0]);
  const target = path.normalize(path.join(outputDir, decoded));
  if (target !== outputDir && !target.startsWith(`${outputDir}${path.sep}`)) return null;
  return target;
}

async function serveStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const target = safeOutputPath(url.pathname);
  if (!target) {
    send(res, 403, "Forbidden\n", { "Content-Type": "text/plain;charset=utf-8" });
    return;
  }
  try {
    const data = await fs.readFile(target);
    send(res, 200, data, { "Content-Type": types[path.extname(target).toLowerCase()] || "application/octet-stream" });
  } catch {
    send(res, 404, "Not found\n", { "Content-Type": "text/plain;charset=utf-8" });
  }
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === "OPTIONS") return send(res, 204, "");
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    if (req.method === "GET" && url.pathname === "/__health") return sendJson(res, 200, { ok: true, projectDir });
    if (req.method === "POST" && url.pathname === "/__save-copy") return await saveCopy(req, res);
    if (req.method === "POST" && url.pathname === "/__delete-slide") return await deleteSlide(req, res);
    if (req.method !== "GET" && req.method !== "HEAD") return sendJson(res, 405, { ok: false, error: "Method not allowed" });
    await serveStatic(req, res);
  } catch (error) {
    sendJson(res, 500, { ok: false, error: error.message || String(error) });
  }
});

await rebuild();
server.listen(port, "127.0.0.1", () => {
  console.log(`Serving ${outputDir}`);
  console.log(`Preview: http://127.0.0.1:${port}/deck.html`);
});
