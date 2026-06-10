---
name: guizang-ppt-workbench
description: Use this skill when creating or editing Swiss-style HTML slide decks that need local browser preview, in-place text editing, source-backed saves, slide deletion, and high-resolution PPTX export. Best for talks, product narratives, AI demos, conference presentations, and agent-assisted deck iteration.
---

# Guizang PPT Workbench

Use this workflow for a deck that should be authored as HTML first, reviewed in a browser, edited in place, then exported to PPTX.

## Workflow

1. Create or update `content/slides.json` with the deck structure.
2. Run `npm run build` to generate `output/deck.html`.
3. Run `npm run serve` for local preview and save endpoints.
4. Review the deck at `http://127.0.0.1:8767/deck.html`.
5. Enter edit mode with `E`, modify copy, then save with `Cmd/Ctrl + S`.
6. Rebuild if structural slide changes were made.
7. Run `npm run export:pptx` to produce a layout-preserving PPTX.

## Design Rules

- Keep every slide 16:9.
- Prefer large, readable text over dense paragraphs.
- Use a strict grid, visible hierarchy, and strong contrast.
- Use the accent color for thesis words, process nodes, and key figures.
- Avoid decorative clutter that does not help the audience understand the point.
- For PPTX export, preserve the CSS viewport and increase device scale factor instead of using a larger viewport that triggers responsive reflow.

## Editing Rules

- In edit mode, arrow keys should control the text cursor, not slide navigation.
- Save browser edits back to `content/slides-copy.json`.
- Do not overwrite the generated HTML as the only source of truth.
- Slide deletion should remove the slide from `content/slides.json`, then rebuild the HTML.

## Export Rules

- Use full-slide screenshots when exact visual fidelity matters.
- Default to `1280x720` CSS layout and `3x` device scale.
- Check the exported PPTX is 16:9 and visually matches the HTML preview.
