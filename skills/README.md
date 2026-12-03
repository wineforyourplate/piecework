# Piecework skills

Short, house-written skills for the one assistant. Each folder is published as-is to the pod's `/skills/<name>/`.

| Skill | Used for |
|---|---|
| cite-sources | numbered sources + word-for-word quotes, checked by `scripts/ledger.py` |
| diagrams | picking and drawing the right diagram or chart |
| slides | PDF or .pptx decks |
| documents | PDF or Word reports, reading/merging PDFs |
| inbox-triage | Gmail/Outlook triage and drafts in the person's voice, nothing sent without a yes |
| daily-update | morning plan, evening wrap, Friday review; skipped when nothing changed |

Publish one file: `lemma --server <server> --org <org> files write /skills/<name>/SKILL.md --from ./<name>/SKILL.md --no-search --pod <pod>`
