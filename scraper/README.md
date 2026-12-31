# Feed refresh and deployment

## What runs where

The local project is `C:\Users\Arun\Desktop\sarkari-jobs`. It is the source of truth for code. A push to GitHub `main` starts `.github/workflows/deploy-hostinger.yml`, which uploads the site to Hostinger `public_html` and verifies the published version.

Use Node.js 20 or newer. `package.json` and `package-lock.json` pin the scraper's `cheerio` dependency; install it with `npm ci` from this directory. `node_modules/` is local-only and ignored by Git.

The daily GitHub Actions workflow `.github/workflows/scrape.yml` runs at 02:17 UTC (07:47 India time). It performs these steps in order:

1. `npm run scrape` reads official recruitment portals and writes `../data/jobs.json` plus state feeds.
2. `npm run scrape:competitors` fills information and listing gaps from the long-running competitor indexes SarkariResult.com and FreeJobAlert.com
   (jobs, admit cards, results). One record is kept per listing URL; its type is refined from the newest exam-stage milestone on the linked
   page, and the `.sarkariresult.com.cm` copycat is only used as merge-upgrade input. Stale or undated competitor jobs are removed, and
   `competitor-gap-report.json` records what changed and which gaps remain.
3. `npm run build:details` generates individual listing pages and updates the sitemap. Job-notification pages carry the "How to use this page" explainer and
   payment-safe caution; result and admit-card pages are built only from the record's own fields (fact tiles, timeline, status banner where present, and
   fact-driven FAQs whose FAQPage schema is emitted only when at least two questions exist), so no shared checklist or generic guide is repeated across
   them. A result/admit-card record with fewer than two dated or vacancy facts is marked `noindex, follow` and kept out of the sitemaps until the feed
   supplies more. Sitemap `<lastmod>` dates are change-aware: `scraper/page-hashes.json` stores the content hash (the related-listings block excluded, since
   it rotates every day) and the date each page last actually changed, so an identical rebuild keeps its date and only pages whose content moved get a new
   date. Client-rendered shell pages (home, category, state, results, admit cards, landing pages) carry the feed's `generatedAt` date. The deploy workflow
   therefore no longer rewrites `lastmod` at upload time, and the deployed sitemap stays byte-identical to the committed one.
   Retired URLs: `scraper/retired-slugs.json` entries become noindex stubs after three builds of absence (`retired-state.json`); `scraper/gone-slugs.json`
   (slugs committed in the past but no longer in the feed) become noindex "retired" stubs immediately, and `scraper/moved-slugs.json` maps an old slug whose
   record id is still live to a "moved" stub pointing at the current URL. The deploy uploads these stubs in the normal detail-page pass, overwriting the
   stale remote HTML that Hostinger otherwise keeps serving (the uploader never deletes remote files).
4. GitHub Actions commits changed feed/page files to `main`. That push starts the Hostinger deployment workflow.

## Running locally

From the `scraper` directory, run each step once, in this order:

```powershell
npm ci
npm run scrape
npm run scrape:competitors
npm run build:details
```

`npm run scrape` only covers official sources; it is not the complete scheduled refresh. The script runs one request per official source page, with four workers and a 6.5-second request timeout. Failed or blocked sources are recorded in `data/jobs.json`; the script preserves prior listings for uncertain sources, and records filled from competitor listings (those carrying a `publisher`) survive rebuilds so enrichment is never lost. Do not automatically rerun the whole scrape after a shell/tool timeout: first check whether `node scrape.js` is still running and inspect the log/output. The GitHub Actions job has a 20-minute limit and is the preferred place to run the full scheduled refresh.

## Publish

For code changes, edit locally, review `git diff`, commit, then push to `main`. GitHub Actions handles the Hostinger upload. The scraper workflow also pushes generated feed/page updates to `main`, which then triggers the same deployment workflow. SFTP credentials stay in GitHub Actions secrets and must not be placed in source files.
