---
name: documents
description: "Write a finished report, brief, one-pager or memo as a polished PDF or Word (.docx) file, or read, merge or split PDFs. Use when someone wants a document to send or print rather than a Markdown note. For delivery checks and where files go, also follow lemma-artifact-author."
---

# Documents

## Shape it first

Write the outline before any styling: a title that states the finding, a 3–5 line
summary at the top, then sections that each answer one question. Tables for
comparisons, a diagram (see `diagrams`) where a picture explains faster, sources
at the end (see `cite-sources`). Cut anything the reader won't act on.

Look: one serif for headings (Fraunces or Georgia), one clean sans for body
(Nunito, Inter or Arial), body 11pt, generous margins, plenty of white space,
one accent colour. Callouts for the 1–3 things that matter most.

The sandbox has Node, Python (reportlab, pypdf, matplotlib), Playwright and
Chrome. It has no LibreOffice or pandoc.

## PDF (default)

Build it as one HTML page, then print it with Playwright:

```python
page.pdf(path="report.pdf", format="A4", print_background=True,
         margin={"top": "18mm", "bottom": "18mm", "left": "16mm", "right": "16mm"})
```

- `@page` and `break-inside: avoid` on tables, figures and callouts; headings
  never sit alone at the bottom of a page.
- Diagrams as inline SVG, charts as SVG or 2x PNG.
- Check: screenshot each page (open the PDF, or screenshot the HTML at A4 width)
  and look at every one. Then `pypdf` to confirm the page count and that the text
  comes out (so it isn't all images).

Use reportlab only for tightly laid out forms or labels. With reportlab, use
`<sub>` and `<super>` tags, never Unicode superscript characters.

## Word file (.docx, when asked)

`npm i docx` in a temp folder. Keep these or Word shows it wrong:

- Page size is A4 by default. US Letter is width 12240, height 15840 (DXA).
- Tables need `columnWidths` on the table and a `width` on every cell, both in
  DXA, adding up to the table width. Shading uses `ShadingType.CLEAR`.
- Lists use a numbering config, never a typed "•". No `\n`, use a new paragraph.
- Headings use `HeadingLevel` so the outline and contents work.
- `ImageRun` needs its `type` ("png", "jpg").
- A page break goes inside a paragraph.

Word files can't be rendered here, so check them by reopening: `pip install
python-docx`, then confirm headings, tables and paragraph counts. Also print the
same content to PDF and look at that. Tell the user the visual check ran on the
PDF.

## Reading or changing PDFs

- Text: `pypdf` (`page.extract_text()`). Tables: `pip install pdfplumber`.
- Merge, split, rotate: `pypdf` (`PdfWriter`, `add_page`, `rotate`).
- Scanned pages with no text: say so, and ask before installing OCR.
- Never change the original. Work on a copy and save the result as a new file.

Save finished files to `/me/docs/` and give the link.
