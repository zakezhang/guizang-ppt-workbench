#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";

const projectDir = path.resolve(process.argv[2] || "examples/swiss-blue");
const contentDir = path.join(projectDir, "content");
const outputDir = path.join(projectDir, "output");
const deckPath = path.join(contentDir, "slides.json");
const copyPath = path.join(contentDir, "slides-copy.json");
const htmlPath = path.join(outputDir, "deck.html");

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function readJson(filePath, fallback) {
  try {
    return JSON.parse(await fs.readFile(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function normalizeCopySource(value) {
  const raw = value && typeof value === "object" ? value : {};
  const overrides = raw.overrides && typeof raw.overrides === "object" ? raw.overrides : {};
  return {
    version: 1,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : null,
    notes: "Text overrides saved from the HTML editor.",
    overrides,
  };
}

function editable(ctx, tag, text, className = "") {
  const override = ctx.copy.overrides[ctx.key];
  const html = override && typeof override.html === "string" ? override.html : escapeHtml(text);
  const attr = `data-edit-key="${ctx.key}" data-edit-tag="${tag}"`;
  ctx.index += 1;
  return `<${tag} class="${className}" ${attr}>${html}</${tag}>`;
}

function nextContext(deck, copy, slideIndex) {
  return {
    copy,
    index: 1,
    get key() {
      return `s${String(slideIndex + 1).padStart(2, "0")}.t${String(this.index).padStart(3, "0")}`;
    },
  };
}

function renderCover(slide, ctx) {
  const meta = (slide.meta || []).map((item) => `<span>${escapeHtml(item)}</span>`).join("");
  return `
    <div class="cover-grid">
      <div class="cover-main">
        ${editable(ctx, "p", slide.kicker || "", "kicker")}
        ${editable(ctx, "h1", slide.title || "", "cover-title")}
        ${editable(ctx, "p", slide.subtitle || "", "cover-subtitle")}
      </div>
      <div class="cover-visual" aria-hidden="true">
        <div class="wave"></div>
        <div class="frames"><i></i><i></i><i></i><i></i></div>
        <div class="prompt">prompt / agent / timeline</div>
      </div>
      <div class="meta-row">${meta}</div>
    </div>`;
}

function renderStatement(slide, ctx) {
  const items = (slide.items || []).map((item, index) => `
    <li>
      <span>${String(index + 1).padStart(2, "0")}</span>
      ${editable(ctx, "strong", item, "")}
    </li>`).join("");
  return `
    <div class="statement-grid">
      <div>
        ${editable(ctx, "p", slide.kicker || "", "kicker")}
        ${editable(ctx, "h2", slide.title || "", "slide-title")}
      </div>
      <div class="statement-body">
        ${editable(ctx, "p", slide.body || "", "lead")}
        <ul class="item-list">${items}</ul>
      </div>
    </div>`;
}

function renderProcess(slide, ctx) {
  const steps = (slide.steps || []).map((step) => `
    <li class="process-step">
      ${editable(ctx, "h3", step.label || "", "")}
      ${editable(ctx, "p", step.detail || "", "")}
    </li>`).join("");
  return `
    <div class="process-grid">
      <div>
        ${editable(ctx, "p", slide.kicker || "", "kicker")}
        ${editable(ctx, "h2", slide.title || "", "slide-title")}
      </div>
      <ol class="process-list">${steps}</ol>
    </div>`;
}

function renderClosing(slide, ctx) {
  const meta = (slide.meta || []).map((item) => `<span>${escapeHtml(item)}</span>`).join("");
  return `
    <div class="closing-grid">
      <div>
        ${editable(ctx, "p", slide.kicker || "", "kicker")}
        ${editable(ctx, "h2", slide.title || "", "closing-title")}
      </div>
      ${editable(ctx, "p", slide.body || "", "closing-body")}
      <div class="meta-row">${meta}</div>
    </div>`;
}

function renderSlide(slide, deck, copy, slideIndex) {
  const ctx = nextContext(deck, copy, slideIndex);
  const renderers = {
    cover: renderCover,
    statement: renderStatement,
    process: renderProcess,
    closing: renderClosing,
  };
  const body = (renderers[slide.type] || renderStatement)(slide, ctx);
  return `<section class="slide" data-slide-index="${slideIndex}" data-slide-type="${escapeHtml(slide.type)}">${body}</section>`;
}

function renderHtml(deck, copy) {
  const theme = deck.theme || {};
  const slides = Array.isArray(deck.slides) ? deck.slides : [];
  const renderedSlides = slides.map((slide, index) => renderSlide(slide, deck, copy, index)).join("\n");
  const embeddedDeck = JSON.stringify(deck).replace(/</g, "\\u003c");
  const embeddedCopy = JSON.stringify(copy).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="${escapeHtml(deck.language || "en")}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(deck.title || "Swiss HTML Deck")}</title>
  <style>
    :root {
      --accent: ${escapeHtml(theme.accent || "#0033A0")};
      --paper: ${escapeHtml(theme.paper || "#F7F7F2")};
      --ink: ${escapeHtml(theme.ink || "#111111")};
      --muted: ${escapeHtml(theme.muted || "#5F6368")};
      --line: rgba(17, 17, 17, 0.16);
    }
    * { box-sizing: border-box; }
    html, body { margin: 0; height: 100%; overflow: hidden; background: #111; }
    body { font-family: Inter, Helvetica, Arial, "Noto Sans SC", sans-serif; color: var(--ink); }
    button { font: inherit; }
    .deck-shell { width: 100vw; height: 100vh; display: grid; place-items: center; background: #151515; }
    .deck {
      width: min(100vw, calc(100vh * 16 / 9));
      height: min(100vh, calc(100vw * 9 / 16));
      position: relative;
      overflow: hidden;
      background: var(--paper);
      box-shadow: 0 24px 80px rgba(0, 0, 0, 0.35);
    }
    .slide {
      position: absolute;
      inset: 0;
      display: none;
      padding: 56px 64px;
      background:
        linear-gradient(90deg, rgba(0, 51, 160, 0.045) 1px, transparent 1px),
        linear-gradient(rgba(0, 51, 160, 0.04) 1px, transparent 1px),
        var(--paper);
      background-size: 40px 40px;
    }
    .slide.is-active { display: block; }
    .kicker { margin: 0 0 26px; font-size: 18px; line-height: 1; color: var(--accent); text-transform: uppercase; letter-spacing: 0; font-weight: 800; }
    .slide-title { margin: 0; font-size: 72px; line-height: 0.92; letter-spacing: 0; max-width: 820px; }
    .lead { margin: 0; font-size: 34px; line-height: 1.18; color: var(--muted); }
    .cover-grid, .statement-grid, .process-grid, .closing-grid { height: 100%; display: grid; }
    .cover-grid { grid-template-columns: 1.2fr 0.8fr; grid-template-rows: 1fr auto; gap: 32px; }
    .cover-main { align-self: center; }
    .cover-title { margin: 0; font-size: 86px; line-height: 0.9; letter-spacing: 0; max-width: 780px; }
    .cover-subtitle { margin: 28px 0 0; font-size: 30px; line-height: 1.18; max-width: 720px; color: var(--muted); }
    .cover-visual { align-self: center; justify-self: end; width: 330px; height: 430px; border-left: 18px solid var(--accent); padding: 30px; display: grid; gap: 28px; align-content: center; }
    .wave { height: 90px; background: repeating-linear-gradient(90deg, var(--accent) 0 8px, transparent 8px 18px); clip-path: polygon(0 60%, 8% 35%, 16% 65%, 24% 25%, 32% 70%, 40% 30%, 48% 60%, 56% 20%, 64% 75%, 72% 32%, 80% 60%, 88% 40%, 100% 68%); }
    .frames { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
    .frames i { aspect-ratio: 16 / 9; border: 3px solid var(--accent); display: block; background: rgba(0, 51, 160, 0.08); }
    .prompt { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 16px; color: var(--accent); }
    .meta-row { grid-column: 1 / -1; display: flex; gap: 14px; border-top: 2px solid var(--line); padding-top: 18px; font-size: 18px; color: var(--muted); }
    .meta-row span:not(:last-child)::after { content: "/"; margin-left: 14px; color: var(--accent); }
    .statement-grid { grid-template-columns: 0.9fr 1.1fr; gap: 54px; align-items: start; }
    .statement-body { padding-top: 92px; }
    .item-list { list-style: none; margin: 46px 0 0; padding: 0; display: grid; gap: 16px; }
    .item-list li { display: grid; grid-template-columns: 70px 1fr; gap: 18px; border-top: 2px solid var(--line); padding-top: 16px; align-items: baseline; }
    .item-list span { color: var(--accent); font-size: 28px; font-weight: 800; }
    .item-list strong { font-size: 25px; line-height: 1.15; }
    .process-grid { grid-template-rows: auto 1fr; gap: 44px; }
    .process-list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(4, 1fr); gap: 18px; align-self: end; counter-reset: step; }
    .process-step { min-height: 280px; padding: 22px; background: var(--accent); color: white; display: flex; flex-direction: column; justify-content: space-between; position: relative; }
    .process-step::before { counter-increment: step; content: "0" counter(step); font-size: 20px; font-weight: 800; opacity: 0.7; }
    .process-step h3 { margin: 0; font-size: 38px; line-height: 0.95; }
    .process-step p { margin: 0; font-size: 19px; line-height: 1.22; opacity: 0.9; }
    .closing-grid { align-content: space-between; }
    .closing-title { margin: 0; max-width: 940px; font-size: 92px; line-height: 0.9; color: var(--accent); }
    .closing-body { max-width: 760px; margin: 0; font-size: 32px; line-height: 1.2; color: var(--muted); }
    .hud { position: absolute; z-index: 20; right: 18px; bottom: 16px; display: flex; gap: 8px; align-items: center; color: #fff; font-size: 12px; }
    .hud button { border: 0; background: rgba(0,0,0,0.72); color: #fff; padding: 8px 10px; cursor: pointer; }
    .hud .counter { background: rgba(0,0,0,0.72); padding: 8px 10px; min-width: 64px; text-align: center; }
    .edit-panel { display: none; position: absolute; z-index: 25; left: 18px; bottom: 16px; gap: 8px; }
    .is-editing .edit-panel { display: flex; }
    .edit-panel button { border: 0; background: var(--accent); color: #fff; padding: 8px 10px; cursor: pointer; }
    [contenteditable="true"] { outline: 2px dashed rgba(0, 51, 160, 0.55); outline-offset: 3px; }
    .save-status { color: #fff; background: rgba(0,0,0,0.72); padding: 8px 10px; min-width: 130px; }
    @media (max-width: 900px) {
      .slide { padding: 36px; }
      .cover-title, .closing-title { font-size: 54px; }
      .slide-title { font-size: 46px; }
      .lead { font-size: 24px; }
      .statement-grid { grid-template-columns: 1fr; gap: 20px; }
      .statement-body { padding-top: 0; }
      .process-list { grid-template-columns: repeat(2, 1fr); }
    }
  </style>
</head>
<body>
  <div class="deck-shell">
    <main class="deck" id="deck">
      ${renderedSlides}
      <div class="edit-panel">
        <button id="saveBtn" type="button">Save</button>
        <button id="deleteBtn" type="button">Delete Slide</button>
        <span class="save-status" id="saveStatus">Edit mode</span>
      </div>
      <div class="hud">
        <button id="prevBtn" type="button">Prev</button>
        <button id="editBtn" type="button">Edit</button>
        <button id="nextBtn" type="button">Next</button>
        <span class="counter" id="counter"></span>
      </div>
    </main>
  </div>
  <script>window.__DECK_SOURCE__=${embeddedDeck}; window.__SLIDES_COPY_SOURCE__=${embeddedCopy};</script>
  <script>
    const deck = document.querySelector("#deck");
    const slides = Array.from(document.querySelectorAll(".slide"));
    const counter = document.querySelector("#counter");
    const statusEl = document.querySelector("#saveStatus");
    let current = Math.max(0, Math.min(slides.length - 1, Number(new URLSearchParams(location.search).get("slide") || 1) - 1));
    let editing = false;

    function show(index) {
      current = Math.max(0, Math.min(slides.length - 1, index));
      slides.forEach((slide, i) => slide.classList.toggle("is-active", i === current));
      counter.textContent = String(current + 1).padStart(2, "0") + " / " + String(slides.length).padStart(2, "0");
    }

    function setEditing(value) {
      editing = value;
      deck.classList.toggle("is-editing", editing);
      document.querySelectorAll("[data-edit-key]").forEach((node) => {
        node.contentEditable = editing ? "true" : "false";
      });
      statusEl.textContent = editing ? "Edit mode" : "Preview mode";
    }

    function collectEntries() {
      const entries = {};
      document.querySelectorAll("[data-edit-key]").forEach((node) => {
        entries[node.dataset.editKey] = {
          html: node.innerHTML,
          text: node.textContent || "",
          tag: node.dataset.editTag || node.tagName.toLowerCase()
        };
      });
      return entries;
    }

    async function saveCopy() {
      statusEl.textContent = "Saving...";
      const response = await fetch("/__save-copy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entries: collectEntries() })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || "Save failed");
      statusEl.textContent = "Saved to source";
    }

    async function deleteSlide() {
      if (!editing) return;
      statusEl.textContent = "Deleting...";
      const response = await fetch("/__delete-slide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ index: current })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || "Delete failed");
      location.href = "/deck.html?slide=" + Math.max(1, current);
    }

    document.querySelector("#prevBtn").addEventListener("click", () => show(current - 1));
    document.querySelector("#nextBtn").addEventListener("click", () => show(current + 1));
    document.querySelector("#editBtn").addEventListener("click", () => setEditing(!editing));
    document.querySelector("#saveBtn").addEventListener("click", () => saveCopy().catch((error) => statusEl.textContent = error.message));
    document.querySelector("#deleteBtn").addEventListener("click", () => deleteSlide().catch((error) => statusEl.textContent = error.message));

    window.addEventListener("keydown", (event) => {
      const target = event.target;
      const inEditableText = target && target.isContentEditable;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        saveCopy().catch((error) => statusEl.textContent = error.message);
        return;
      }
      if (event.key.toLowerCase() === "e" && !inEditableText) {
        setEditing(!editing);
        return;
      }
      if (editing || inEditableText) return;
      if (event.key === "ArrowRight" || event.key === "PageDown") show(current + 1);
      if (event.key === "ArrowLeft" || event.key === "PageUp") show(current - 1);
    });

    show(current);
    if (new URLSearchParams(location.search).get("capture") === "1") {
      document.querySelector(".hud").style.display = "none";
    }
  </script>
</body>
</html>`;
}

async function main() {
  const deck = await readJson(deckPath, null);
  if (!deck) throw new Error(`Missing deck source: ${deckPath}`);
  const copy = normalizeCopySource(await readJson(copyPath, {}));
  await fs.mkdir(outputDir, { recursive: true });
  await fs.writeFile(htmlPath, renderHtml(deck, copy), "utf8");
  console.log(`Generated ${htmlPath}`);
}

main().catch((error) => {
  console.error(error.stack || error.message || String(error));
  process.exit(1);
});
