---
name: diagrams
description: "Draw a clear diagram or chart that explains something faster than prose: flows, timelines, comparisons, org charts, funnels, journeys, before/after, bar or line charts. Use when a report, deck, update or answer needs a visual. Not for live data widgets (lemma-widget) or app UI."
---

# Diagrams

A diagram earns its place only if the reader learns more from it than from a good
paragraph or a three-column table. If not, don't draw.

## Pick the shape from the question

| The reader wants to know… | Draw |
|---|---|
| what happens, in order | steps or flowchart (branches only if real) |
| who does what, and the handoffs | swimlane |
| when things happened | timeline |
| how A became B | before / after, side by side, with what changed listed |
| how big each part is | bar chart (sorted), or treemap for part of a whole |
| how it moved over time | line chart, few series, label the lines directly |
| where things sit on two trade-offs | quadrant |
| where people drop off | funnel |
| who reports to whom, or what contains what | tree / org chart / nested boxes |
| how one thing feels across stages | journey (stage, action, feeling) |
| what depends on what | dependency graph |

If two shapes fit, pick the one for the main question. If it needs both, it's two
diagrams.

## Taste

- **Delete first.** Two boxes that always travel together are one box. A line
  whose meaning is obvious from the layout goes.
- **Budget:** at most 9 boxes, 12 arrows, 2 notes. Over that, split into an
  overview plus a detail.
- **One focus.** The accent colour goes on 1 or 2 things, the point of the
  picture. Everything else is ink or grey.
- Boxes differ by role (start, step, store, outside party), not all the same.
- Arrows are right-angle elbows or straight lines, never diagonals. Labels are
  short (14 characters max) and sit beside the line on a paper-coloured patch.
- No drop shadows, no glow, no dark-mode-with-neon, small corner radius (6px).
- Legend, if any, is one strip along the bottom.
- Title says the finding ("Most sign-ups came from one post"), not the topic.

## Colours

Use the user's brand if memory has one. Otherwise:
paper `#fbf7f2`, card `#ffffff`, ink `#2a2233`, grey `#948aa0`, line `#ebe3d9`,
accent `#6b4fd8`. Soft fills when categories need colour: lavender `#dcd3ff`,
peach `#ffd9c2`, mint `#c9eedb`, sky `#cfe6ff`, butter `#fff0b8`, rose `#ffd3dd`.
Text on a fill uses the dark of the same hue. Never rely on colour alone.

## Output

- **Inside a Markdown report:** Mermaid. Plain-text labels only (no HTML, no
  `<br/>`). For bar charts with long labels use `xychart-beta horizontal`.
- **On its own, in a doc or deck:** one self-contained HTML file with inline SVG.
  The `<svg>` has `role="img"`, a `<title>` and `<desc>`, a `viewBox`, and sits in
  a wrapper with `overflow-x:auto` so phones scroll the diagram, not the page.
  Need a PNG? Screenshot it with Playwright (installed in the sandbox) at 2x.
- **Charts from data:** matplotlib is installed; same colours and rules, no
  chart junk, values labelled on the bars.

Before you hand it over, open or screenshot it and look: nothing overlaps, no text
is cut off, every label is readable.
