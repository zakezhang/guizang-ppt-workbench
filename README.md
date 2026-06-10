# Guizang PPT Workbench

An open-source workbench for making Swiss-style HTML slide decks with an AI coding agent.

It packages the workflow used in a real deck project:

- Generate a 16:9 single-file HTML presentation from structured JSON.
- Preview locally with keyboard navigation.
- Enter edit mode in the browser and change slide copy in place.
- Save edits back into source-controlled JSON instead of only exporting a new HTML file.
- Delete slides from the browser editor.
- Export layout-preserving high-resolution PPTX files from the current HTML.
- Install a Codex skill that teaches an agent when and how to use the workflow.

The design direction is inspired by `guizang-ppt-skill` by op7418:

- Swiss international style
- strict grid
- high-contrast typography
- IKB-style blue as the main accent
- lightweight motion and presentation controls

This repository does not bundle private deck content or personal images.

## Quick Start

```bash
npm install
npm run build
npm run serve
```

Open:

```text
http://127.0.0.1:8767/deck.html
```

Export a PPTX:

```bash
npm run export:pptx
```

The exported PPTX uses full-slide screenshots for visual fidelity. The default export preserves a `1280x720` CSS layout and captures at `3x`, producing `3840x2160` slide images without shrinking the text through responsive reflow.

The exporter first tries to use the system Chrome app. If Chrome is not installed, run:

```bash
npx playwright install chromium
```

## Project Structure

```text
.
├── examples/
│   └── swiss-blue/
│       ├── assets/
│       └── content/
│           ├── slides.json
│           └── slides-copy.json
├── skill/
│   └── guizang-ppt-workbench/
│       └── SKILL.md
└── src/
    ├── build.mjs
    ├── serve.mjs
    └── export-pptx.mjs
```

## Content Model

Edit `examples/swiss-blue/content/slides.json`:

```json
{
  "title": "Demo deck",
  "theme": { "accent": "#0033A0" },
  "slides": [
    {
      "type": "cover",
      "kicker": "AI Agent Workflow",
      "title": "When video becomes fluid",
      "subtitle": "A Swiss-style HTML slide deck",
      "meta": ["Sand AI / VidMuse", "PKU New Media", "Zake"]
    }
  ]
}
```

Browser edits are written to `content/slides-copy.json`. The builder applies those overrides into the generated HTML.

## Editor

In the deck preview:

- Press `E` to enter or exit edit mode.
- Click text to edit it.
- Use arrow keys normally inside editable text.
- Press `Cmd/Ctrl + S` to save edits to the source JSON through the local server.
- Press `Delete Slide` in edit mode to remove the current slide from the source deck.

When edit mode is off, left and right arrow keys control slide navigation.

## Codex Skill

To install the bundled skill locally:

```bash
mkdir -p ~/.codex/skills
cp -R skill/guizang-ppt-workbench ~/.codex/skills/
```

Restart Codex after installation.

## Attribution

This project was built from a workflow inspired by:

- `guizang-ppt-skill`: https://github.com/op7418/guizang-ppt-skill

The bundled skill in this repository is not a copy of the upstream skill. It is a compact workflow skill for this workbench.
