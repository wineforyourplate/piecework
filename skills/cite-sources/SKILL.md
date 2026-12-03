---
name: cite-sources
description: "Tie every outside fact in an answer, report, deck or doc to a numbered source and a word-for-word quote, then check the draft before delivering it. Use whenever the work rests on pages you fetched. For planning the research itself use lemma-research."
---

# Cite sources

Numbers and links come from what you fetched, never from memory. A small ledger
script hands out the `[n]` ids, keeps the exact quotes, and checks the draft.

## Rules

- **Register a page when you read it**, before you write about it. Never rebuild
  sources from the draft afterwards.
- **Cite each sentence**, right after its full stop: `Ice floats.[1][2]` No space
  before the bracket, at most 3 ids, only ids the ledger gave you.
- **Quote, don't retype.** For any number, date, name or strong claim, save the
  exact sentence from the page text. A paraphrase is rejected.
- **A search snippet is a lead, not a source.** Open the page first.
- **Your own knowledge gets no number.** If it carries weight, mark it
  `[unverified]`. If most sentences need that, go and read more.
- **Can't read it is not "none".** A login wall or failed page is "couldn't
  read", never "no posts" or "no replies".
- **When sources disagree**, give both, each with its own id, and say which you
  trust and why.
- **Never edit ids by hand.** `[4]` stays the same page for the whole task.

## Steps

The script is `scripts/ledger.py` (Python stdlib only). Copy it into the sandbox
once per task and keep the ledger next to your draft.

```bash
python3 ledger.py add https://example.com/post --title "Launch post"   # -> [1]
# save the page text to page1.txt, then:
python3 ledger.py quote 1 --text "Over 3,000 teams signed up in week one." --from page1.txt
python3 ledger.py verify report.md --quotes        # must exit 0
python3 ledger.py render --quotes --cited-in report.md   # paste as the Sources block
```

Before delivering:

1. `verify --quotes` passes: every `[n]` exists and has a saved quote.
2. Read the `note:` lines. A source you collected but never cited usually means a
   claim lost its citation while editing.
3. The `## Sources` block came from `render`, not typed by hand.
4. Save `ledger.json` beside the report in `/me` so the next run can reuse the
   numbering. The sandbox does not survive a wait.

Keep citations out of code and config files. They belong in prose.
