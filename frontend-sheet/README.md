# SarkariJobs+ frontend style sheet

Local-only research sheet. It does not change the production pages.

## Open the preview

From the repository root:

```powershell
python -m http.server 4173
```

Then open `http://127.0.0.1:4173/frontend-sheet/`.

## Files

- `index.html` — browsable sheet with live CSS previews, filters, search, and copy buttons.
- `stack.html` — the 194-pattern stack (121 from 21st.dev public catalog, 73 from ThreeUI Community, duplicates removed), with a copyable prompt per pattern.
- `catalog-100.json` — machine-readable stack entries (name, source, URL, pattern, prompt).
- `build_stack.py` — regenerates `stack.html` and `catalog-100.json` from the researched lists.
- `styles.css` — sheet-only styles. Production styles remain in `css/style.css`, `css/guide.css`, and `css/detail.css`.
- `prompts.json` — machine-readable prompts and tokens for the curated sheet.

## Research basis

- 21st.dev public component categories for bento, hero, testimonial, background, and dashboard patterns.
- ThreeUI public Complete Shelf page and the MIT-licensed Community repository at `https://github.com/MengTo/threeui`.
- Current project tokens and section decisions in `FRONTEND_STYLE_GUIDE.md` and `FRONTEND_DESIGN_REVIEW.md`.

The sheet recreates patterns as small original CSS previews. It does not copy paid ThreeUI source, 21st paid templates, or remote assets.

## Workflow

1. Choose one pattern and one SarkariJobs+ section.
2. Click **Copy prompt**.
3. Give the prompt to a coding agent with this repository open.
4. Preview locally and run the existing frontend checks before committing.

Guardrails: preserve official links, real logos, source attribution, and supplied dates. Never invent deadlines, vacancies, eligibility, or results.
