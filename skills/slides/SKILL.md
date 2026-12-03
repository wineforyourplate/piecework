---
name: slides
description: "Make a slide deck people want to look at: pitch, update, review, explainer or report-as-slides, as a PDF deck or a PowerPoint (.pptx) file. Use when someone asks for slides, a deck or a presentation. For delivery checks and where files go, also follow lemma-artifact-author."
---

# Slides

## Plan before styling

1. Write the slide map first: one line per slide with the **one point** it makes
   (a sentence, not a topic). 6–12 slides is usual. Cut any slide whose point
   repeats another.
2. Pick one palette from the topic, not a default blue: one colour carries most of
   the weight, one or two support it, one sharp accent. Use the user's brand if
   memory has one.
3. Pick one visual motif (for example icons in soft circles, or big numbers) and
   keep it on every slide.

## Every slide

- Has something to look at: a chart, diagram, big number, image or icon row.
  Never title + bullets alone.
- Title 36pt or more, body 14–16pt, margins 0.5in, gaps 0.3–0.5in, used the same
  way throughout.
- Left-align body text. Centre only titles.
- Vary layouts: two columns, a big stat with a small label, a 2x2 grid,
  before/after, a timeline. Don't repeat one layout three times in a row.
- Dark title and closing slides with light content slides works well.
- **Never:** a line under titles, coloured bars or stripes along the edges,
  cream or beige backgrounds by default, text that spills out of its box,
  low-contrast text or icons.
- Charts: real data, sorted, values labelled, colours from the palette. Use the
  `diagrams` skill for anything that isn't a plain chart.
- Speaker notes go in the notes, not on the slide.

## Build

The sandbox has Node, Python, Playwright and Chrome. It has no LibreOffice.

**PDF deck (default).** One HTML file, one `<section>` per slide at 1280×720,
fonts from Google Fonts. Screenshot every slide with Playwright and look at each
one. Then print to PDF with Playwright (`page.pdf` with width 1280px, height
720px, `printBackground: true`).

**PowerPoint file (when asked for .pptx).** `npm i pptxgenjs` in a temp folder and
build from the same slide map. Keep these or the file breaks or looks wrong:

- Set `pres.layout = 'LAYOUT_WIDE'` (13.33×7.5in) before adding slides.
- Colours are 6-digit hex with no `#`. Use `transparency` for see-through, never
  8-digit hex.
- Make a fresh options object for every call. The library changes them in place.
- Shadow offsets must not be negative.
- Bullets: `bullet: true` on each item, never a typed "•".
- `margin: 0` on text boxes that must line up with a shape.
- Charts with `addChart()` so they stay editable. Set a title, data labels and
  `chartColors`. On stacked charts never use `dataLabelPosition: 'outEnd'`.
- Fonts that look the same everywhere: Arial, Calibri, Cambria, Georgia. Don't
  use Aptos.
- One `new pptxgen()` per file.

There is no way to render a .pptx here, so also build the HTML twin and check
that. Tell the user the visual check ran on the twin, and say which fonts were
used.

## Before you hand it over

- Every slide checked as an image: nothing cut off, overlapping or crowded,
  enough contrast, no leftover placeholder text.
- Numbers match the source. Any claim from outside has a source (see
  `cite-sources`) in the notes or a final Sources slide.
- Save the deck to `/me/decks/` and give the link.
