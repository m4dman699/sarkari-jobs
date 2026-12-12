/**
 * SarkariJobs+ free scraper
 * Run: node scrape.js
 * Output: ../data/jobs.json  (consumed by the website)
 *
 * Runs anywhere Node 18+ runs — locally, or free on GitHub Actions cron.
 */

const fs = require('fs');
const path = require('path');
const cheerio = require('cheerio');
const { fetchPage, extractJobs, extractMeghalayaJobs, extractEmploymentNewsJobs, extractISROJobs, extractPuducherryJobs, SOURCES, STATE_SOURCES, classifyJob, isStale, isGenericJobTitle } = require('./sources');

const OUT = path.join(__dirname, '..', 'data', 'jobs.json');

// Most records carry state:"See linked notice", so an exact match on the raw
// field left per-state files nearly empty. Derive the state only from words
// already in the record (stated state → organisation → commission
// abbreviations → title → central bodies). Kept in sync with js/main.js
// (derivedStateName) and scraper/build-detail-pages.js.
const STATE_ABBREV_PATTERNS = [
  [/\bUPPSC\b|\bUPSSSC\b|\bUPESSC\b/i, 'Uttar Pradesh'],
  [/\bBPSC\b|\bBPSSC\b|\bBSSC\b|\bCSBC\b/i, 'Bihar'],
  [/\bRPSC\b|\bRSSB\b|\bRSMSSB\b/i, 'Rajasthan'],
  [/\bMPPSC\b|\bMPESB\b|\bVyapam\b/i, 'Madhya Pradesh'],
  [/\bTNPSC\b/i, 'Tamil Nadu'],
  [/\bGPSC\b|\bGSSSB\b/i, 'Gujarat'],
  [/\bHPSC\b|\bHSSC\b/i, 'Haryana'],
  [/\bUKPSC\b|\bUKSSSC\b/i, 'Uttarakhand'],
  [/\bOSSSC\b|\bOPSC\b/i, 'Odisha'],
  [/\bAPSC\b/i, 'Assam'],
  [/\bCGPSC\b/i, 'Chhattisgarh'],
  [/\bJPSC\b|\bJSSC\b/i, 'Jharkhand'],
  [/\bTPSC\b/i, 'Tripura'],
  [/\bHPPSC\b/i, 'Himachal Pradesh'],
  [/\bJKPSC\b|\bJKSSB\b/i, 'Jammu & Kashmir'],
  [/\bDSSSB\b/i, 'Delhi'],
  [/\bPPSC\b/i, 'Punjab'],
  [/\bTSPSC\b|\bTGPRC\b/i, 'Telangana'],
  [/\bWBPSC\b/i, 'West Bengal']
];
const CENTRAL_STATE_RE = /\bUPSC\b|\bSSC\b|\bIBPS\b|\bRBI\b|\bRRB\b|Railway|Reserve Bank|State Bank of India|\bSBI\b|Indian Army|Indian Navy|Indian Air Force|Border Security|\bBSF\b|CRPF|CISF|\bNTA\b|CBSE|Kendriya Vidyalaya|Supreme Court|India Post|Postal|All India/i;
const STATE_NAMES = [...new Set(STATE_SOURCES.map(src => src.state).filter(Boolean))];
const derivedStateName = item => {
  const raw = String(item?.state || '').replace(/\s+/g, ' ').trim();
  if (raw === 'All India' || STATE_NAMES.includes(raw)) return raw;
  const org = String(item?.organization || item?.source || item?.publisher || '');
  const title = String(item?.title || '');
  const orgLow = org.toLowerCase();
  const byLength = [...STATE_NAMES].sort((a, b) => b.length - a.length);
  for (const n of byLength) {
    if (n === 'Delhi') { if (/(?<!new )\bdelhi\b/i.test(org)) return n; }
    else if (orgLow.includes(n.toLowerCase())) return n;
  }
  const both = `${org} ${title}`;
  for (const [pat, st] of STATE_ABBREV_PATTERNS) { if (pat.test(both)) return st; }
  const titleLow = title.toLowerCase();
  for (const n of byLength) {
    if (n === 'Delhi') { if (/(?<!new )\bdelhi\b/i.test(title)) return n; }
    else if (titleLow.includes(n.toLowerCase())) return n;
  }
  if (CENTRAL_STATE_RE.test(both)) return 'All India';
  return null;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const CONCURRENCY = 6;
const REQUEST_GAP_MS = 300;

async function main() {
  const startedAt = Date.now();
  const all = [];
  const errors = [];
  const announcementsBySource = new Map();

  const tasks = SOURCES.flatMap(src => src.urls.map(url => ({ src, url })));
  console.log(`Starting one-pass scrape: ${tasks.length} official source pages, ${CONCURRENCY} workers, 10s request timeout, retries disabled.`);
  let nextTask = 0;
  async function worker() {
    while (nextTask < tasks.length) {
      const { src, url } = tasks[nextTask++];
      try {
        process.stdout.write(`→ ${src.name} [${url}] ... `);
        const html = await fetchPage(url);
        const $ = cheerio.load(html);
        const parser = {
          meghalaya: extractMeghalayaJobs,
          'employment-news': extractEmploymentNewsJobs,
          isro: extractISROJobs,
          puducherry: extractPuducherryJobs
        }[src.slug];
        const announcements = parser
          ? parser($, url, src.name, src.category, src.state)
          : extractJobs($, url, src.name, src.category, src.state);
        all.push(...announcements);
        announcementsBySource.set(src.name, (announcementsBySource.get(src.name) || 0) + announcements.length);
        console.log(`${announcements.length} links`);
      } catch (err) {
        console.log(`FAILED (${err.message})`);
        errors.push({ source: src.name, url, error: err.message });
      }
      await sleep(REQUEST_GAP_MS); // avoid hammering successive sources
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  // Deduplicate by id (link hash), keep first; classify generic categories
  const seen = new Set();
  let unique = all
    .map(classifyJob)
    .filter(j => !seen.has(j.id) && seen.add(j.id));

  // Keep the public job feed focused on applications that are still open.
  unique = unique.filter(item => item.type !== 'job' || !isStale(item.title, item.lastDate, item.publishedDate));

  // Curated competitor links survive daily scrapes when government portals
  // are blocked or their page layouts change.
  // Competitor-published records already in the feed are also re-retained in
  // the pass below, so previously enriched records are not lost on a rebuild.
  const curatedPath = path.join(__dirname, 'competitor-listings.json');
  try {
    const curated = JSON.parse(fs.readFileSync(curatedPath, 'utf8'));
    if (Array.isArray(curated)) {
      const byId = new Map(unique.map(item => [item.id, item]));
      for (const item of curated) {
        if (item?.id && item?.link && (item.type !== 'job' || !isStale(item.title, item.lastDate, item.publishedDate))) {
          byId.set(item.id, item);
        }
      }
      unique = [...byId.values()].filter(item => !isGenericJobTitle(item.title));
    }
  } catch (err) {
    if (err.code !== 'ENOENT') console.warn(`Could not read ${curatedPath}: ${err.message}`);
  }

  // Sort: soonest closing first (undated sink to bottom)
  unique.sort((a, b) =>
    String(a.lastDate || '9999-99-99').localeCompare(String(b.lastDate || '9999-99-99'))
  );

  fs.mkdirSync(path.dirname(OUT), { recursive: true });

  let previous = null;
  try { previous = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch { /* first run */ }
  if (unique.length === 0) {
    console.error('\nNo official announcements were extracted; keeping the existing feed unchanged.');
    process.exitCode = 1;
    return;
  }
  const freshJobs = unique.some(item => !item.type || item.type === 'job');
  if (Array.isArray(previous?.jobs)) {
    // A portal returning no matching announcements often means its page layout changed.
    // Keep that portal's last known records until a later scrape can replace them.
    const uncertainSources = new Set(errors.map(error => error.source));
    for (const source of SOURCES.map(item => item.name)) {
      if (!announcementsBySource.get(source)) uncertainSources.add(source);
    }
    const ids = new Set(unique.map(item => item.id));
    const retained = previous.jobs.filter(item =>
      // Official records survive only while their source is uncertain; records
      // filled in from competitor listings (they carry a publisher) survive
      // every rebuild so enrichment is not lost when a portal or competitor
      // index is unreachable on a given day.
      (uncertainSources.has(item.source) || item.publisher) &&
      item.link && !/\/undefined(?:$|[?#])|\/#(?:$|[?#])|megrecruitment\.nic\.in/i.test(item.link) &&
      !/\{\{.*\}\}|\brti\b|right to information|reporting vacancies/i.test(item.title || '') &&
      !/^(?:notifications?|what'?s new|latest news|announcements?|recruitment|results?|admit cards?)$/i.test(item.title || '') &&
      // Admit cards and results stay relevant long after applications closed,
      // so staleness by closing date applies to jobs only (same rule as above).
      (item.type !== 'job' || !isStale(item.title || '', item.lastDate, item.publishedDate)) &&
      !isGenericJobTitle(item.title || '') &&
      !ids.has(item.id)
    );
    unique.push(...retained);
    if (retained.length) console.warn(`Preserved ${retained.length} prior records from sources that failed or returned no matches.`);
  }

  const generatedAt = new Date().toISOString();
  const payload = {
    generatedAt,
    jobsGeneratedAt: freshJobs ? generatedAt : (previous?.jobsGeneratedAt || previous?.generatedAt || null),
    partial: errors.length > 0 || !freshJobs,
    total: unique.length,
    quality: {
      jobsMissingPublicationDate: unique.filter(item => item.type === 'job' && !item.publishedDate && !item.openDate).length,
      jobsMissingClosingDate: unique.filter(item => item.type === 'job' && !item.lastDate).length,
      genericNavigationItems: unique.filter(item => isGenericJobTitle(item.title)).length
    },
    errors,
    jobs: unique
  };
  fs.writeFileSync(OUT, JSON.stringify(payload, null, 2));

  // Per-state files consumed by state.html pages
  const statesDir = path.join(__dirname, '..', 'data', 'states');
  fs.mkdirSync(statesDir, { recursive: true });
  let stateFileCount = 0;
  for (const slug of new Set(STATE_SOURCES.map(src => src.slug))) {
    const stateName = STATE_SOURCES.find(src => src.slug === slug)?.state;
    const own = unique.filter(j => derivedStateName(j) === stateName && (!j.type || j.type === 'job'));
    fs.writeFileSync(
      path.join(statesDir, `${slug}.json`),
      JSON.stringify({ generatedAt: payload.generatedAt, total: own.length, jobs: own }, null, 2)
    );
    stateFileCount++;
  }

  console.log(`\n✅ ${unique.length} unique announcements saved → data/jobs.json`);
  console.log(`ℹ️  Job date gaps: ${payload.quality.jobsMissingPublicationDate} missing issue/open date; ${payload.quality.jobsMissingClosingDate} missing closing date.`);
  console.log(`✅ ${stateFileCount} per-state files saved → data/states/*.json`);
  if (errors.length) console.log(`⚠️  ${errors.length} source errors (see errors field in JSON)`);
  console.log(`Finished in ${Math.round((Date.now() - startedAt) / 1000)}s.`);
}

main().catch(e => { console.error('Fatal:', e); process.exit(1); });
