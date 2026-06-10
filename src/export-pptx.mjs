#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";

const projectDir = path.resolve(process.argv[2] || "examples/swiss-blue");
const port = Number(process.argv.find((arg) => arg.startsWith("--port="))?.split("=")[1] || process.env.PORT || 8767);
const cssViewport = { width: 1280, height: 720 };
const deviceScaleFactor = Number(process.argv.find((arg) => arg.startsWith("--scale="))?.split("=")[1] || 3);
const outputDir = path.join(projectDir, "output");
const previewDir = path.join(projectDir, "preview", "screens");
const pptxPath = path.join(outputDir, "deck-hd-layout.pptx");
const manifestPath = path.join(outputDir, "manifest-pptx.json");
const chromeCandidates = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
].filter(Boolean);

async function readJson(filePath, fallback) {
  try {
    return JSON.parse(await fs.readFile(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

async function main() {
  const [{ chromium }, pptxgenModule] = await Promise.all([
    import("playwright"),
    import("pptxgenjs"),
  ]);
  const pptxgen = pptxgenModule.default || pptxgenModule;
  const deck = await readJson(path.join(projectDir, "content", "slides.json"), {});
  const slideCount = Array.isArray(deck.slides) ? deck.slides.length : 0;
  if (slideCount === 0) throw new Error("No slides found");

  await fs.mkdir(previewDir, { recursive: true });
  let browser;
  let browserMode = "playwright";
  const chromePath = await findExecutable(chromeCandidates);
  if (chromePath) {
    browser = await chromium.launch({ executablePath: chromePath });
    browserMode = chromePath;
  } else {
    browser = await chromium.launch();
  }
  const page = await browser.newPage({
    viewport: cssViewport,
    deviceScaleFactor,
  });

  const screenshots = [];
  for (let i = 1; i <= slideCount; i += 1) {
    const filePath = path.join(previewDir, `slide-${String(i).padStart(2, "0")}.png`);
    await page.goto(`http://127.0.0.1:${port}/deck.html?slide=${i}&capture=1`, { waitUntil: "networkidle" });
    await page.screenshot({ path: filePath, fullPage: false });
    screenshots.push(filePath);
  }
  await browser.close();

  const pptx = new pptxgen();
  pptx.layout = "LAYOUT_WIDE";
  pptx.author = "Guizang PPT Workbench";
  pptx.subject = deck.title || "HTML deck export";
  pptx.title = deck.title || "HTML deck export";
  for (const screen of screenshots) {
    const slide = pptx.addSlide();
    slide.background = { color: "F7F7F2" };
    slide.addImage({ path: screen, x: 0, y: 0, w: 13.333333, h: 7.5 });
  }

  await fs.mkdir(outputDir, { recursive: true });
  await pptx.writeFile({ fileName: pptxPath });
  const stat = await fs.stat(pptxPath);
  await fs.writeFile(manifestPath, `${JSON.stringify({
    pptx: pptxPath,
    slideCount,
    cssViewport,
    deviceScaleFactor,
    captureSize: {
      width: cssViewport.width * deviceScaleFactor,
      height: cssViewport.height * deviceScaleFactor,
    },
    browserMode,
    screenshotDir: previewDir,
    pptxBytes: stat.size,
  }, null, 2)}\n`, "utf8");

  console.log(JSON.stringify({ pptx: pptxPath, slideCount, pptxBytes: stat.size }, null, 2));
}

async function findExecutable(candidates) {
  for (const candidate of candidates) {
    try {
      await fs.access(candidate);
      return candidate;
    } catch {
      // Try the next candidate.
    }
  }
  return null;
}

main().catch((error) => {
  console.error(error.stack || error.message || String(error));
  process.exit(1);
});
