const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// Sector guide generator. Imported here rather than run as a separate script so
// there is one entry point (`npm run build:details`) and one deploy path, and so
// the per-listing "deeper guide" links are derived from the same content model
// that produces the guides themselves.
const { buildGuides, loadSectors, sectorMatcher } = require('./build-sector-pages');
const { markPathFor, monogramFor } = require('./org-marks');

const ROOT = path.join(__dirname, '..');
const payload = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'jobs.json'), 'utf8'));
const output = path.join(ROOT, 'job-details');

// Change-aware sitemap dates: page-hashes.json stores the content hash and the
// date each detail page last actually changed, so <lastmod> reports real page
// updates instead of treating every rebuild as a change (Google stops trusting
// lastmod values that do not match the page's real modification history).
const lastmodStatePath = path.join(__dirname, 'page-hashes.json');
let lastmodState = {};
try { lastmodState = JSON.parse(fs.readFileSync(lastmodStatePath, 'utf8')); } catch { }
const nextLastmodState = {};
const feedDate = String(payload.generatedAt || '').slice(0, 10) || new Date().toISOString().slice(0, 10);
// Real wall-clock date: expiry checks must not inherit a stale feed date.
const today = new Date().toISOString().slice(0, 10);
const sitemapPath = path.join(ROOT, 'sitemap.xml');
const rawSitemap = fs.readFileSync(sitemapPath, 'utf8');

function escapeHTML(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

function slugFor(item) {
  const title = String(item.title || 'listing').toLowerCase()
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 54) || 'listing';
  let hash = 2166136261;
  for (const char of String(item.id || item.link || item.title)) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return `${title}-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

function date(value) {
  if (!value) return 'Not stated in the source';
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(parsed.valueOf()) ? escapeHTML(value) : parsed.toLocaleDateString('en-IN', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
  });
}

// The feed's own `type` field is unreliable in one direction: 17 records whose
// title plainly says "Admit Card" are typed as results, which made those pages
// announce a result and answer "how do I check this result" on a page about
// downloading a hall ticket. The title is the authority the reader sees, so use
// it to correct the type — but only when it is unambiguous, i.e. it mentions an
// admit card and no result vocabulary at all.
const ADMIT_WORDS = /\b(?:admit\s*card|hall\s*ticket|e-?admit|call\s*letter)\b/i;
const RESULT_WORDS = /\b(?:result|merit|answer\s*key|score\s*card|marks)\b/i;
function typeOf(item) {
  const title = String(item?.title || '');
  if (ADMIT_WORDS.test(title) && !RESULT_WORDS.test(title)) return 'admit';
  if (item?.type === 'admit-card') return 'admit';
  if (item?.type === 'result') return 'result';
  return 'job';
}

function listingType(item) {
  const type = typeOf(item);
  if (type === 'admit') return 'Admit card';
  if (type === 'result') return 'Result / recruitment update';
  return 'Job notification';
}

// A listing with no dated milestone and no vacancy count gives a crawler
// nothing but a headline and an outbound link. On 19 Nov Search Console showed
// 278 of these detail pages in "Crawled - currently not indexed" and 182 more
// in "Discovered - currently not indexed": Google spends its crawl budget on
// pages it will never index, and the same thin templates dilute the pages that
// are worth indexing. They stay online with their official source link, but
// they ask not to be indexed and stay out of sitemap.xml until the feed gives
// them a fact worth indexing (a date or a vacancy count).
function isThin(item) {
  if (typeOf(item) === 'job') {
    return !item?.vacancies && !item?.openDate && !item?.lastDate && !item?.examDate && !item?.resultDate;
  }
  // Result and admit-card records carrying only one dated/vacancy fact are a
  // headline, one date and an outbound link — the exact shape Google refused
  // across the Oct–Dec crawl wave. They stay online with the official link,
  // but ask not to be indexed until the feed supplies a second fact.
  return [item?.vacancies, item?.openDate, item?.lastDate, item?.examDate, item?.resultDate].filter(Boolean).length < 2;
}

function isNonRecruitmentPage(item) {
  const title = String(item?.title || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const url = String(item?.sourceListingUrl || item?.discoveredVia || item?.link || '');
  return /^(?:privacy policy|about(?: us)?|contact(?: us)?|disclaimer|terms(?: and conditions)?|sitemap|advertise(?: with us)?|faq)$/.test(title)
    || /\/(?:privacy-policy|about-us|contact-us|disclaimer|terms-and-conditions|sitemap)(?:\/|$)/i.test(url);
}

// Original editorial layer for detail pages. SarkariJobs+ wording only — the
// facts come from this record; the guidance sentences are written for this
// site and never paraphrase the source page. Each page's content answers the
// reader's real next questions so the listing is more than public-domain data.
const KIND_URL_PHRASE = {
  'Job notification': 'recruitment notice',
  'Admit card': 'admit card release',
  'Result / recruitment update': 'result update'
};

function seedOf(text) {
  let hash = 2166136261;
  for (const char of String(text)) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function orgNames(item) {
  const raw = String(item.organization || (item.publisher ? '' : item.source) || '').trim();
  let base = raw;
  let short = '';
  const matched = raw.match(/^(.*?)\s*\(([^()]{1,16})\)\s*$/);
  if (matched) { base = matched[1].trim(); short = matched[2].trim(); }
  if (!base) { base = 'the exam authority'; short = 'the authority'; }
  else if (!short) {
    // The old rule took the last word of the name, which turned
    // "Indian Bank SO Final" into "Final" ("reported to Final", "Final's
    // portal"). Prefer an acronym already in the name, then the full name when
    // it is short enough to read, then initials for long institutional names.
    const acronym = base.split(/\s+/)
      .map(word => word.replace(/[^A-Za-z]/g, ''))
      .find(word => /^[A-Z]{3,8}$/.test(word) && word.length < base.length);
    if (acronym) short = acronym;
    else if (base.length <= 28) short = base;
    else {
      const initials = base.split(/\s+/)
        .filter(word => word.length > 2 && !/^(?:of|the|and|for|in|to|on|at|by|with)$/i.test(word))
        .map(word => word[0].toUpperCase()).join('');
      short = initials.length >= 2 && initials.length <= 8 ? initials : base;
    }
  }
  return { base, short };
}

function statePhrase(item) {
  const state = String(item.state || '').trim();
  return /^(see\b|not stated|n\/a)/i.test(state) || !state ? '' : state;
}

function guideFor(item, kind, names, slug) {
  const { base, short } = names;
  const state = statePhrase(item);
  const phrase = KIND_URL_PHRASE[kind];
  const regional = state ? ` covering candidates in ${state}` : '';
  const pick = seedOf('guide:' + slug) % 3;
  if (kind === 'Job notification') {
    const leads = [
      `This is a ${phrase} from ${base}${regional ? `, and it addresses candidates in ${state}` : ''}. The facts table collects only the details stated in the public notice, so eligibility, post-wise conditions and fee amounts should still be confirmed in the notification before applying.`,
      `${base} has published this opening${regional ? ` for candidates in ${state}` : ''}. This page points to the correct application portal and lists the dates exactly as stated in the notice; treat the notification itself as the only binding source of requirements.`,
      `Candidates who intend to apply should start from the official portal linked above and read the complete notification there. This page is a summary aid — it does not republish the full notice text, and the source is credited in every row above.`
    ];
    return { lead: leads[pick], caution: `Apply only through the portal linked above, and be cautious of anyone claiming to sell or fast-track a government application — ${short} processes candidates only through its own channels.` };
  }
  if (kind === 'Admit card') {
    const leads = [
      `This page tracks the ${phrase} for ${base}${regional}. Hall tickets are issued only by the exam authority, so download from the portal linked above and check every printed detail before the exam day.`,
      `${base} has released these call letters${regional}. Keep a printed copy with a valid photo ID ready for the exam, because entry depends on the details printed on the card, not on any forwarded copy or text message.`,
      `If you applied for this exam, verify your slot and centre on the official hall ticket from the authority portal. Any discrepancy in the printed details should be reported to ${short} well before the exam date.`
    ];
    return { lead: leads[pick], caution: `Never share registration numbers, passwords or date of birth with third parties promising to download a hall ticket for you — carry the official printout instead.` };
  }
  const leads = [
    `This ${phrase} comes from ${base}${regional}; the linked document is the authority's own result page or PDF, not a rewritten copy. Roll number lists and marks, where issued, are read directly there.`,
    `Practical use: open the official link above and search your roll or registration number in the published list. This page only records that this result stage is out and credits where it was first published.`,
    `Read this as a pointer, not the result itself: the authority document linked above holds the final roll number list or marks login. Any claim without an official document behind it should not be trusted.`
  ];
  return { lead: leads[pick], caution: `Results are free public documents. Treat messages or calls that "confirm your result" for a payment as fraud and verify solely on the authority's portal.` };
}

function windowSentence(item) {
  if (item.openDate && item.lastDate && item.openDate !== item.lastDate) return `Applications opened on ${date(item.openDate)} and the last date to apply was ${date(item.lastDate)}`;
  if (item.lastDate) return `The listing records the last date to apply as ${date(item.lastDate)}`;
  if (item.openDate) return `The listing records the application opening date as ${date(item.openDate)}`;
  return '';
}

function faqFor(item, kind, names, trustedLinks = []) {
  const { base, short } = names;
  const list = [];
  if (kind === 'Job notification') {
    list.push({ q: 'Where should I apply for this opening?', a: `${base} handles applications directly through its official portal. Use the source links section above to open the right page, and never pay an agent to process an application on your behalf.` });
    if (item.lastDate) list.push({ q: 'What is the application deadline?', a: `The listing records ${date(item.lastDate)} as the closing date. Confirm it on the official portal before paying any fee — authorities occasionally extend deadlines by notice.` });
    if (item.vacancies) list.push({ q: 'How many vacancies are advertised?', a: `${item.vacancies} vacancies are indicated for this recruitment. Post-wise distribution and reservation details should be confirmed from the official notification itself.` });
    if (item.examDate) list.push({ q: 'When is the examination scheduled?', a: `The listing notes the exam date as ${date(item.examDate)}. Any schedule change would be published by ${short} first and reflected on its portal.` });
    // Always-present pair. Many feeds publish only a headline and a link, with
    // no dates, vacancy count or qualification in the record itself. Without
    // these two the page would carry a single FAQ, and a single-question
    // FAQPage block is both thin content and invalid as a rich result.
    list.push({ q: 'How do I confirm the eligibility criteria?', a: `Eligibility is stated in ${short}'s own notification, not in this summary. Open the source link above and read the qualification, age and experience clauses for the post you want before paying any application fee.` });
    list.push({ q: 'Where is the official notification?', a: `The source links section above points to ${short}'s own page or document. This page mirrors the listing headline only, so the official notification remains the authority for post names, pay level, reservation and selection stages.` });
    return list;
  }
  // Result and admit-card pages used to carry the same two or three generic
  // questions on every URL ("How do I check this result?", "What should I
  // check on it?"). Those are now generated only from facts the record
  // actually holds, so no two pages share a boilerplate answer. Fewer than two
  // real questions means no FAQ section and no FAQPage markup.
  const firstLink = trustedLinks.find(entry => /^https:\/\//i.test(entry.url || '') && entry.label && !/^(click here|here)$/i.test(entry.label))
    || trustedLinks.find(entry => /^https:\/\//i.test(entry.url || ''));
  const host = firstLink ? hostOf(firstLink.url) : '';
  const doc = firstLink && firstLink.label && !/^(click here|here)$/i.test(firstLink.label) ? ` (${cleanField(firstLink.label, 80)})` : '';
  const win = windowSentence(item);
  if (kind === 'Admit card') {
    if (firstLink) list.push({ q: 'Where can I download the admit card?', a: `Use the official link on this page${doc}${host ? `, on ${host},` : ''} with your registration or roll number and date of birth as entered on the application form.` });
    if (item.examDate) list.push({ q: 'When is the examination?', a: `The listing records the exam date as ${date(item.examDate)}. The admit card carries your reporting time, shift and centre address; follow the instructions issued by ${short}.` });
    if (item.vacancies) list.push({ q: 'How many vacancies are in this recruitment?', a: `The notice covered ${item.vacancies} vacancies. Post-wise distribution and reservation are set out in the official notification linked above.` });
    if (win) list.push({ q: 'What was the application window?', a: `${win}, as recorded in this listing. The admit card is issued for applications received within that window.` });
    if (item.eligibility) list.push({ q: 'What eligibility did the notice require?', a: `${cleanField(item.eligibility, 280)} — as recorded from the notice summary. Confirm post-wise conditions in the official notification before relying on it.` });
    if (item.ageLimit) list.push({ q: 'What is the age limit?', a: `The listing records the age limit as ${cleanField(item.ageLimit, 130)}. Age relaxation and the cut-off date are governed by the official notification.` });
    return list.slice(0, 5);
  }
  if (firstLink) list.push({ q: 'Where can I check this result?', a: `Open the official result link on this page${doc}${host ? ` on ${host}` : ''} and search the published list or scorecard for your roll number or registration number.` });
  if (item.resultDate) list.push({ q: 'When was the result declared?', a: `The listing records the result date as ${date(item.resultDate)}. If the document has moved since, look for it in the results section of ${short}'s official portal.` });
  if (item.examDate) list.push({ q: 'When was the examination held?', a: `The exam date recorded in this listing is ${date(item.examDate)}. Any revised schedule or next stage is published by ${short} on its official portal.` });
  if (item.vacancies) list.push({ q: 'How many vacancies were advertised?', a: `The recruitment notice covered ${item.vacancies} vacancies. The result document linked above lists the candidates selected against those posts.` });
  if (win) list.push({ q: 'What was the application window?', a: `${win}, as recorded in this listing.` });
  if (item.eligibility) list.push({ q: 'What eligibility did the notice require?', a: `${cleanField(item.eligibility, 280)} — as recorded from the notice summary. Confirm post-wise conditions in the official notification before relying on it.` });
  if (item.ageLimit) list.push({ q: 'What was the age limit?', a: `The listing records the age limit as ${cleanField(item.ageLimit, 130)}. Age relaxation and the cut-off date are governed by the official notification.` });
  return list.slice(0, 5);
}

// Competitor feeds paste their FAQ prose into fact fields ("Details? Candidates
// can pay the application fee up to ... 7. How can I apply ..."). Cut that at
// the first FAQ marker so the fact table and answers carry only the fact.
function cleanField(value, max = 200) {
  let text = String(value || '').replace(/\s+/g, ' ').trim();
  text = text.split(/\s*(?:Details\?|Kindly\s+(?:Read|Refer)|Candidates can|How can I\b|For more details|Read (?:the )?(?:full |official )?notification)\b/i)[0]
    .replace(/\s+\d+\.\s*$/, '')
    .replace(/[\s,;:.\-–—]+$/, '')
    .trim();
  return clampText(text, max);
}

function summaryFor(item, kind) {
  const namedOrganization = String(item.organization || '').replace(/\s+/g, ' ').trim();
  const organization = escapeHTML(namedOrganization || 'the recruiting authority');
  const type = typeOf(item);
  if (type === 'job') {
    const facts = [
      item.vacancies ? `${escapeHTML(item.vacancies)} vacancies are listed` : '',
      item.openDate ? `applications opened ${date(item.openDate)}` : '',
      item.lastDate ? `the listed deadline is ${date(item.lastDate)}` : ''
    ].filter(Boolean).join('; ');
    // Records without a named authority used to read "the recruiting authority
    // recruitment:", so the sentence is only possessive when there is a name.
    const lead = namedOrganization ? `${organization} recruitment` : 'This notice';
    if (!facts) {
      return `${lead} does not state a deadline or vacancy count in the source feed. Check the authority notice for the complete post-wise requirements and application instructions.`;
    }
    return `${lead}${namedOrganization ? ':' : ' records that'} ${facts}. Check the authority notice for the complete post-wise requirements and application instructions.`;
  }
  const title = escapeHTML(displayTitleFor(item));
  const who = namedOrganization ? organization : 'the recruiting authority';
  if (type === 'admit') {
    const first = `${title} is an admit card or exam-schedule update from ${who}${item.examDate ? ` for the examination on ${date(item.examDate)}` : ''}.`;
    const context = [];
    if (item.openDate && item.lastDate) context.push(`The linked recruitment invited applications from ${date(item.openDate)} to ${date(item.lastDate)}${item.vacancies ? ` for ${escapeHTML(item.vacancies)} vacancies` : ''}.`);
    else if (item.vacancies) context.push(`The recruitment covers ${escapeHTML(item.vacancies)} vacancies.`);
    return [first, ...context, `Download the hall ticket from the official link above and confirm the reporting time, shift and centre on the authority's own notice.`].join(' ');
  }
  const first = `${title} is a result update from ${who}${item.resultDate ? `; the listing records ${date(item.resultDate)} as the result date` : item.publishedDate ? `, listed ${date(item.publishedDate)}` : ''}.`;
  const context = [];
  if (item.openDate && item.lastDate) context.push(`The recruitment invited applications from ${date(item.openDate)} to ${date(item.lastDate)}${item.vacancies ? ` for ${escapeHTML(item.vacancies)} vacancies` : ''}.`);
  else if (item.vacancies) context.push(`The recruitment was advertised for ${escapeHTML(item.vacancies)} vacancies.`);
  if (item.examDate) context.push(`The examination was scheduled for ${date(item.examDate)}.`);
  return [first, ...context, `Open the official result document linked above to check your roll number or marks; this page records the listing facts and does not invent a rank or date.`].join(' ');
}

function urgency(item) {
  if (typeOf(item) !== 'job' || !item.lastDate) return null;
  const close = new Date(`${item.lastDate}T23:59:59Z`);
  if (close < new Date()) return 'passed';
  return (close - new Date()) <= 604800000 ? 'soon' : 'open';
}

function deadlinePill(state) {
  if (state === 'passed') return '<span class="countdown cd-crit">Closed</span>';
  if (state === 'soon') return '<span class="countdown cd-warn">Closing soon</span>';
  return '<span class="countdown cd-ok">Open</span>';
}

// Status banner summarising what the reader must act on. Facts only —
// never invents a date that is not on the record.
function bannerFor(item, kind, state) {
  if (kind === 'Job notification') {
    if (!item.lastDate) return null;
    const closing = date(item.lastDate);
    if (state === 'passed') return { cls: 'd-banner--crit', icon: 'closed', text: `The listed closing date has passed — applications are closed as per this record. Reconfirm on the official portal before relying on it.` };
    if (state === 'soon') return { cls: 'd-banner--warn', icon: 'alert', text: `Application window is closing — the listed deadline is <strong>${closing}</strong>. Complete the form and fee before it ends.` };
    return { cls: 'd-banner--ok', icon: 'open', text: `Applications are open — the listed deadline is <strong>${closing}</strong>. Read the official notice before you apply.` };
  }
  if (kind === 'Admit card') {
    const exam = item.examDate ? ` The listed exam date is <strong>${date(item.examDate)}</strong>.` : '';
    return { cls: 'd-banner--info', icon: 'admit', text: `Admit card / hall ticket is available on the official portal linked below.${exam}` };
  }
  return { cls: 'd-banner--info', icon: 'result', text: `Result / update declared on the authority portal${item.resultDate ? ` — listed result date <strong>${date(item.resultDate)}</strong>` : ''}.` };
}

function factTile(label, value, cls = '') {
  return `<div class="d-fact${cls ? ' ' + cls : ''}"><dt>${escapeHTML(label)}</dt><dd>${value}</dd></div>`;
}

fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });

// Icon set — Lucide (https://lucide.dev), ISC licence. Geometry is inlined as
// SVG paths rather than loaded as a font or sprite so it inherits currentColor,
// stays crisp at any zoom, and costs ~300 bytes per glyph.
//
// These replace emoji pictographs. Emoji are rendered by the operating system
// as full-colour glyphs: they ignore CSS colour, sit off the text baseline, and
// look different on Windows, Android and iOS — which is why a diagram or badge
// built from emoji never matches the rest of the page.
const ICONS = {
  job: '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
  admit: '<path d="M16 10h2"/><path d="M16 14h2"/><path d="M6.17 15a3 3 0 0 1 5.66 0"/><circle cx="9" cy="11" r="2"/><rect x="2" y="5" width="20" height="14" rx="2"/>',
  result: '<path d="M10 14.66v1.626a2 2 0 0 1-.976 1.696A5 5 0 0 0 7 21.978"/><path d="M14 14.66v1.626a2 2 0 0 0 .976 1.696A5 5 0 0 1 17 21.978"/><path d="M18 9h1.5a1 1 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z"/><path d="M6 9H4.5a1 1 0 0 1 0-5H6"/>',
  organization: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>',
  folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  pin: '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="M8 14h.01"/><path d="M12 14h.01"/><path d="M16 14h.01"/><path d="M8 18h.01"/><path d="M12 18h.01"/><path d="M16 18h.01"/>',
  bell: '<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/>',
  map: '<path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z"/><path d="M15 5.764v15"/><path d="M9 3.236v15"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  closed: '<path d="M4.929 4.929 19.07 19.071"/><circle cx="12" cy="12" r="10"/>',
  open: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>'
};
// Decorative by default (aria-hidden): every icon here sits next to a visible
// text label, so announcing it again would just repeat the label to a screen
// reader. Pass an explicit label only for a genuinely icon-only control.
//
// Icons are referenced through a per-page <symbol> sprite instead of repeating
// the path data at every call site. On the 609-row index that is the difference
// between ~390 KB and ~160 KB of HTML.
const icon = (name, cls = 'd-ic', label = '') => {
  const id = `i-${ICONS[name] ? name : 'info'}`;
  return `<svg class="${cls}"${label ? ` role="img" aria-label="${escapeHTML(label)}"` : ' aria-hidden="true" focusable="false"'}><use href="#${id}"/></svg>`;
};
const iconSprite = () => `<svg class="d-sprite" aria-hidden="true" focusable="false" width="0" height="0">${Object.keys(ICONS)
  .map(name => `<symbol id="i-${name}" viewBox="0 0 24 24">${ICONS[name]}</symbol>`)
  .join('')}</svg>`;

// Crawlable internal link web. The hubs (index/category/results/admit-cards/
// state) render their listing cards with JavaScript, so their HTML source
// contains no links to any detail page. Without detail → detail links Google
// has to discover all pages from sitemap.xml alone, which wastes crawl budget
// on a young domain. This index gives every page real sibling links.
const entries = [];
for (const item of payload.jobs || []) {
  if (!item?.title || !item.id || isNonRecruitmentPage(item)) continue;
  const type = typeOf(item);
  entries.push({ item, slug: slugFor(item), kind: listingType(item), type });
}
const kindLabel = type => type === 'admit' ? 'Admit' : type === 'result' ? 'Result' : 'Job';
const kindClass = type => type === 'admit' ? ' d-rel--admit' : type === 'result' ? ' d-rel--result' : '';

// ---- Duplicate consolidation ----
// The feed ingests the same official notice from several competitors, and each
// copy arrives with a different opaque URL token. Left alone that produces
// several near-identical pages competing for one query (one UPPSC result
// arrived ten times). Duplicates keep their URL so old links still resolve, but
// they canonicalise to the most complete copy, drop out of the sitemap, and are
// never used as internal-link targets.
//
// The key needs the host as well as the title: three different state commissions
// legitimately publish a page titled exactly "Final Results", so title alone
// would wrongly merge them.
const normalizeTitle = value => String(value || '')
  .toLowerCase()
  .replace(/^\s*\d{1,2}\s+[a-z]{3,9}\s+\d{4}\s+/, '') // leading "07 Dec 2026 "
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();
const hostOf = value => {
  try { return new URL(String(value)).host.replace(/^www\./, ''); } catch { return ''; }
};
const completeness = item => Object.values(item)
  .filter(value => value !== null && value !== undefined && value !== ''
    && !(Array.isArray(value) && value.length === 0)
    && !(typeof value === 'object' && !Array.isArray(value))).length;

const duplicateGroups = new Map();
for (const entry of entries) {
  const key = `${normalizeTitle(entry.item.title)}|${hostOf(entry.item.officialLink || entry.item.link)}`;
  if (!duplicateGroups.has(key)) duplicateGroups.set(key, []);
  duplicateGroups.get(key).push(entry);
}
const canonicalOf = new Map(); // duplicate slug -> primary slug
for (const list of duplicateGroups.values()) {
  if (list.length < 2) continue;
  const ranked = [...list].sort((a, b) =>
    completeness(b.item) - completeness(a.item) || String(a.slug).localeCompare(String(b.slug)));
  for (const duplicate of ranked.slice(1)) canonicalOf.set(duplicate.slug, ranked[0].slug);
}
const primaryEntries = entries.filter(entry => !canonicalOf.has(entry.slug));
// The pages that are meant to be indexed: not a duplicate, not thin, and (for
// job notifications) not past its last date. Hubs, related-listing blocks and
// the all-jobs index link only to these, so crawlers are not pushed towards
// pages that carry <meta name="robots" content="noindex">.
const isLinkable = entry => !isThin(entry.item)
  && !(entry.type === 'job' && entry.item.lastDate && entry.item.lastDate < today);
const linkableEntries = primaryEntries.filter(isLinkable);

// ---- Titles ----
// Some feeds expose only a page heading ("Final Results") with the subject
// nowhere in it. Appending the state or category is derived from the record,
// not invented, and it stops several pages sharing one identical <title>.
const isGenericTitle = title => {
  const value = String(title || '').trim();
  return value.length < 24 || /^(?:final results?|results?|notices?|admit cards?|home|click here|latest updates?)$/i.test(value);
};
const displayTitleFor = item => {
  const title = String(item.title || '').replace(/\s+/g, ' ').trim();
  if (!isGenericTitle(title)) return title;
  const qualifier = [item.state, item.category, item.organization]
    .map(value => String(value || '').trim())
    .find(value => value && value.length > 2 && !title.toLowerCase().includes(value.toLowerCase()));
  return qualifier ? `${title} — ${qualifier}` : title;
};

// Meta descriptions are truncated in search results past ~155-160 characters,
// so compose a short factual line instead of prefixing the full title.
const clampText = (value, max) => {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return (space > max * 0.55 ? cut.slice(0, space) : cut).replace(/[\s,;:.—–-]+$/, '');
};
const descriptionFor = (item, kind) => {
  const organization = String(item.organization || 'the recruiting authority').replace(/\s+/g, ' ').trim();
  const facts = [];
  if (item.vacancies) facts.push(`${item.vacancies} vacancies`);
  if (item.lastDate) facts.push(`last date ${date(item.lastDate)}`);
  if (item.examDate) facts.push(`exam ${date(item.examDate)}`);
  if (item.resultDate) facts.push(`declared ${date(item.resultDate)}`);
  const detail = facts.length ? facts.join(', ') : 'key dates and the official source link';
  return clampText(`${displayTitleFor(item)} — ${kind.toLowerCase()} from ${organization}: ${detail}.`, 155);
};

const relatedFor = (entry, limit = 6) => {
  const { item, slug, type } = entry;
  const scored = linkableEntries
    .filter(other => other.slug !== slug)
    .map(other => {
      let score = 0;
      // Cross-type linking: prefer different types (job→admit→result)
      if (other.type !== type) score += 4;
      else score += 1;
      if (item.category && other.item.category === item.category) score += 3;
      if (item.state && other.item.state === item.state) score += 2;
      // Same organization = strong link
      const itemOrg = String(item.organization || item.source || '').toLowerCase();
      const otherOrg = String(other.item.organization || other.item.source || '').toLowerCase();
      if (itemOrg && itemOrg === otherOrg) score += 6;
      return { other, score };
    })
    .filter(entry => entry.score > 0)
    .sort((a, b) => b.score - a.score || (a.other.slug < b.other.slug ? -1 : 1));
  // Deterministic rotation per page: without it every page would surface the
  // same handful of top-scored siblings and the rest would stay under-linked.
  const offset = scored.length ? seedOf('rel:' + slug) % scored.length : 0;
  const rotated = scored.slice(offset).concat(scored.slice(0, offset));
  return rotated.slice(0, limit).map(entry => entry.other);
};

// Long-form guides that live outside job-details/. Each entry claims the
// listings it is genuinely about, so the guide gets inbound links from real
// content instead of sitting orphaned in the sitemap.
//
// The sector guides are generated from scraper/sectors/*.json, so this list is
// derived rather than hand-maintained: a listing whose authority or title matches
// a sector links to that sector's guide.
const GUIDES = [
  ...loadSectors().map(sector => ({
    href: `guides/${sector.slug}/`,
    label: `${sector.name} sector guide: which qualification unlocks which post, selection stages and live listings`,
    test: sectorMatcher(sector)
  })),
  {
    href: 'upsc-cds-2-2026/',
    label: 'UPSC CDS II 2026 — exam guide: dates, vacancies, result and admit card',
    test: item => /\bCDS\b/i.test(String(item.title || '')) && /UPSC|Union Public Service/i.test(String(item.organization || ''))
  }
];

// ---- Real authority marks ----
// Detail pages are static, so they cannot use the host→logo lookup that
// js/main.js runs in the browser. The authority map lives in ./org-marks so the
// sector guides show exactly the same mark for the same organisation.
//
// Decorative: the authority is already named in the h1, the chips and the source
// table, so alt="" stops a screen reader from hearing it twice. width/height are
// fixed so the hero never shifts, and the image is lazy so a logo can never
// become the LCP element.
const markFor = item => {
  const src = markPathFor(item);
  if (src) {
    return `<img class="d-org-mark" src="../../assets/${src}" alt="" width="40" height="40" loading="lazy" decoding="async">`;
  }
  // No verified logo: show the authority's own initials instead of a generic
  // icon or another body's seal. Same monogram the sector guides use.
  const mono = monogramFor(item);
  if (!mono) return '';
  return `<span class="d-org-mark d-org-mark--mono" data-len="${mono.initials.length}" style="--mono-h:${mono.hue}" aria-hidden="true">${escapeHTML(mono.initials)}</span>`;
};

const jobUrls = [];
const admitUrls = [];
const resultUrls = [];
for (const item of payload.jobs || []) {
  if (!item?.title || !item.id || isNonRecruitmentPage(item)) continue;
  const slug = slugFor(item);
  const directory = path.join(output, slug);
  fs.mkdirSync(directory, { recursive: true });
  const title = escapeHTML(displayTitleFor(item));
  const kind = listingType(item);
  const type = typeOf(item);
  const verifiedSummary = `<p class="d-lead">${summaryFor(item, kind)}</p>`;
  const names = orgNames(item);
  const guide = guideFor(item, kind, names, slug);
  // Official links are gathered before the FAQ because the answers name the
  // document and host the reader is being sent to. Copy the array so the
  // payload record is never mutated.
  const trustedLinks = Array.isArray(item.officialLinks) ? item.officialLinks.slice() : [];
  const officialLink = item.officialLink || (item.publisher ? '' : item.link);
  if (officialLink && !trustedLinks.some(entry => entry.url === officialLink)) {
    trustedLinks.unshift({ url: officialLink, label: 'Official recruitment portal' });
  }
  if (item.notificationLink && !trustedLinks.some(entry => entry.url === item.notificationLink)) {
    trustedLinks.push({ url: item.notificationLink, label: 'Official notification' });
  }
  const faq = faqFor(item, kind, names, trustedLinks);
  const faqHtml = faq.map((entry, index) => `<div class="faqs3-item" style="--i:${index}"><div class="accordion-item"><h3 class="accordion-header"><button type="button" class="accordion-trigger" data-accordion-target="#faq-panel-${index}" data-state="${index === 0 ? 'open' : 'closed'}" aria-expanded="${index === 0}" aria-controls="faq-panel-${index}" id="faq-btn-${index}"><span>${escapeHTML(entry.q)}</span><svg class="accordion-chevron" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m6 9 6 6 6-6"/></svg></button></h3><div id="faq-panel-${index}" class="accordion-content" role="region" aria-labelledby="faq-btn-${index}"${index === 0 ? '' : ' hidden'}><p>${escapeHTML(entry.a)}</p></div></div></div>`).join('');
  const faqLd = faq.length >= 2
    ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(entry => ({ '@type': 'Question', name: entry.q, acceptedAnswer: { '@type': 'Answer', text: entry.a } })) }).replace(/</g, '\\u003c')}</script>`
    : '';
  const urgencyState = urgency(item);
  const banner = bannerFor(item, kind, urgencyState);
  const bannerHtml = banner ? `<div class="d-banner ${banner.cls}"><span class="d-banner-ic">${icon(banner.icon, 'd-ic')}</span><p>${banner.text}</p></div>` : '';
  const cleanAge = item.ageLimit ? cleanField(item.ageLimit, 130) : '';
  const cleanEligibility = item.eligibility ? cleanField(item.eligibility, 320) : '';
  const cleanFee = item.applicationFee ? cleanField(item.applicationFee.split(/payment mode/i)[0], 180) : '';
  const keyFacts = [
    item.openDate ? factTile('Applications open', date(item.openDate)) : '',
    item.lastDate ? factTile('Apply before', date(item.lastDate) + ' ' + deadlinePill(urgencyState), urgencyState === 'passed' ? 'd-fact--deadline d-fact--closed' : 'd-fact--deadline') : '',
    item.examDate ? factTile('Exam date', date(item.examDate), 'd-fact--exam') : '',
    item.resultDate ? factTile('Result date', date(item.resultDate), 'd-fact--result') : '',
    item.vacancies ? factTile('Vacancies', escapeHTML(item.vacancies), 'd-fact--vac') : '',
    cleanAge ? factTile('Age limit', escapeHTML(cleanAge)) : '',
    cleanEligibility ? factTile('Eligibility', escapeHTML(cleanEligibility)) : '',
    cleanFee ? factTile('Application fee', escapeHTML(cleanFee)) : ''
  ].filter(Boolean).join('\n');
  const listedDateFact = type === 'job'
    ? ''
    : factTile(kind === 'Admit card' ? 'Admit card listed' : 'Update published', date(item.publishedDate), 'd-fact--mini');
  const attrFacts = [
    factTile('Listing type', escapeHTML(kind), 'd-fact--mini'),
    listedDateFact,
    factTile('Fact source', escapeHTML(item.factSource || item.publisher || item.source || 'Not stated'), 'd-fact--mini'),
    item.factCheckedAt ? factTile('Source checked', date(item.factCheckedAt), 'd-fact--mini') : '',
    factTile('Page wording and layout', 'Original SarkariJobs+ summary', 'd-fact--mini')
  ].filter(Boolean).join('\n');
  const declaredMilestones = (item.milestones || []).filter(entry => entry?.label && entry?.dateText)
    .map(entry => `<div class="d-mile"><b>${escapeHTML(entry.label)}</b><em>${escapeHTML(entry.dateText)}</em></div>`).join('');
  // Plenty of feed records carry structured dates but no milestone list. Draw the
  // timeline from those dates instead of leaving the page without a diagram; the
  // labels only name the field the date came from, so nothing is inferred.
  const derivedMilestones = !declaredMilestones
    ? (() => {
      const entries = [];
      if (item.openDate && item.lastDate && item.openDate === item.lastDate) {
        entries.push(['Applications open and close', item.openDate]);
      } else {
        if (item.openDate) entries.push(['Applications open', item.openDate]);
        if (item.lastDate) entries.push(['Last date to apply', item.lastDate]);
      }
      if (item.examDate) entries.push(['Exam date', item.examDate]);
      if (item.resultDate) entries.push(['Result date', item.resultDate]);
      return entries
        .sort((a, b) => String(a[1]).localeCompare(String(b[1])))
        .map(([label, value]) => `<div class="d-mile"><b>${escapeHTML(label)}</b><em>${escapeHTML(date(value))}</em></div>`).join('');
    })()
    : '';
  const milestones = declaredMilestones || derivedMilestones;
  const milestoneSection = milestones
    ? `<h2 class="d-section-title">Timeline of dates</h2><div class="d-timeline">${milestones}</div>` : '';
  const links = trustedLinks.slice(0, 5).map((entry, index) => {
    if (!/^https:\/\//i.test(entry.url || '')) return '';
    const generic = /^(click here|here|official recruitment portal)$/i.test(entry.label || '');
    // Feed labels already often begin with "Official" ("Official Website",
    // "Official Notification PDF"); prefixing unconditionally produced
    // "Official Official Website" on 1,833 buttons.
    const rawLabel = String(entry.label || '').replace(/\s+/g, ' ').trim();
    const label = generic
      ? (index === 0 && type === 'result' ? 'Open official result page' : index === 0 && type === 'admit' ? 'Download official admit card' : index === 0 ? 'Open official recruitment portal' : 'Official notice or update')
      : /^official\b/i.test(rawLabel) ? escapeHTML(rawLabel) : `Official ${escapeHTML(rawLabel)}`;
    return `<a class="btn${index ? ' btn-outline' : ' btn-primary'}" href="${escapeHTML(entry.url)}" rel="noopener noreferrer" target="_blank">${label} ↗</a>`;
  }).filter(Boolean).join('\n');
  const ctaRow = links
    ? `<div class="d-cta">${links}</div>`
    : '<span class="d-nonelink">No source link was provided in this feed record. Search the recruiting authority website before applying.</span>';
  const chips = [
    `<span class="d-chip">${icon('organization', 'd-ic d-chip-ic')}${escapeHTML(item.organization || 'Recruiting authority named in the notice')}</span>`,
    item.category ? `<span class="d-chip">${icon('folder', 'd-ic d-chip-ic')}${escapeHTML(item.category)}</span>` : '',
    `<span class="d-chip">${icon('pin', 'd-ic d-chip-ic')}${escapeHTML(item.state || 'Location: see notice')}</span>`,
    item.publishedDate ? `<span class="d-chip">${icon('calendar', 'd-ic d-chip-ic')}Listed ${date(item.publishedDate)}</span>` : ''
  ].filter(Boolean).join('');
  const kindId = type;
  const ribbonCls = kindId === 'admit' ? ' d-ribbon--admit' : kindId === 'result' ? ' d-ribbon--result' : '';
  const ogImage = `https://sarkarijobsplus.com/assets/realistic/${type === 'admit' ? 'source-notice' : type === 'result' ? 'government-office' : 'exam-centre'}.webp`;
  // Breadcrumb structured data mirroring the visible d-crumbs navigation.
  const breadcrumbLd = `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://sarkarijobsplus.com/' },
      { '@type': 'ListItem', position: 2, name: `${kind} listings`, item: `https://sarkarijobsplus.com/${type === 'result' ? 'results' : type === 'admit' ? 'admit-cards' : 'category'}.html` },
      { '@type': 'ListItem', position: 3, name: String(item.title || '') }
    ]
  }).replace(/</g, '\\u003c')}</script>`;
  const primarySlug = canonicalOf.get(slug);
  const canonical = `https://sarkarijobsplus.com/job-details/${primarySlug || slug}/`;
  // Sibling links keep every listing reachable in one hop from another listing.
  const related = relatedFor({ item, slug, kind, type });
  const relatedLinks = related.map(rel => {
    const text = String(rel.item.title || '').replace(/\s+/g, ' ').trim();
    const short = text.length > 82 ? text.slice(0, 80).trimEnd() + '\u2026' : text;
    return `<a class="d-rel${kindClass(rel.type)}" href="../${rel.slug}/"><span class="d-rel-tag">${icon(rel.type, 'd-ic d-rel-ic')}<b>${kindLabel(rel.type)}</b></span>${escapeHTML(short)}</a>`;
  }).join('');
  const relatedHtml = relatedLinks
    ? `<section class="d-related"><h2 class="d-section-title">Related listings</h2><div class="d-related-list">${relatedLinks}</div></section>`
    : '';
  // Contextual link to the long-form exam guides. Without this the guides are
  // orphans: they sit in sitemap.xml but no page links to them, so crawlers
  // reach them with no context and no internal PageRank.
  const guideLinks = GUIDES
    .filter(entry => entry.test(item))
    .map(entry => `<section class="d-related d-guide-link"><h2 class="d-section-title">${icon('info', 'd-ic d-index-h-ic')}Deeper guide</h2><div class="d-related-list"><a class="d-rel" href="../../${entry.href}"><span class="d-rel-tag">${icon('folder', 'd-ic d-rel-ic')}<b>Guide</b></span>${escapeHTML(entry.label)}</a></div></section>`)
    .join('');
  const thin = isThin(item);
  // Search Console showed Google sinking crawl budget into expired application
  // pages (280 "crawled - currently not indexed"). A job whose closing date has
  // passed can no longer be acted on, so it is noindexed and kept out of the
  // sitemap while the page itself stays online for anyone holding an old link.
  // Results and admit cards keep their reference value and stay indexable.
  const expired = type === 'job' && item.lastDate && item.lastDate < today;
  const keepOutOfIndex = thin || expired;
  // Why the result/admit template has no shared checklists or generic guide:
  // every result page carried the same 5-card "How to read a merit list"
  // stack, the same "How to use this page" copy and the same FAQ answers, so
  // 500 words of shared prose surrounded two dates. Google crawled 280+ of
  // those pages and indexed none ("Crawled - currently not indexed"). The
  // shared blocks are gone; what remains is built from this record's own
  // fields — facts table, its milestone timeline and answers that only exist
  // when the matching fact exists. Job notifications keep their usage guide.
  const guideSection = type === 'job'
    ? `<section class="d-guide">
<h2>How to use this page</h2>
<p class="d-glead">${escapeHTML(guide.lead)}</p>
<div class="d-caution">${icon('alert', 'd-ic d-caution-ic')}<p>${escapeHTML(guide.caution)}</p></div>
</section>`
    : '';
  const faqSection = faq.length >= 2
    ? `<section class="d-faq faqs3" aria-labelledby="faq-heading">
<div class="faqs3-header"><h2 id="faq-heading" class="faqs3-title">Frequently asked questions</h2></div>
<div class="faqs3-list" data-faqs3>
${faqHtml}
</div>
</section>`
    : '';
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="sj-build" content="detail-20261231">
<title>${title} | SarkariJobs+</title><meta name="description" content="${escapeHTML(descriptionFor(item, kind))}">
<meta name="theme-color" content="#0a1128">
<meta property="og:title" content="${title} | SarkariJobs+"><meta property="og:description" content="${escapeHTML(descriptionFor(item, kind))}"><meta property="og:url" content="${canonical}"><meta property="og:type" content="article"><meta property="og:site_name" content="SarkariJobs+"><meta property="og:image" content="${ogImage}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${title} | SarkariJobs+"><meta name="twitter:description" content="${escapeHTML(descriptionFor(item, kind))}"><meta name="twitter:image" content="${ogImage}">
<link rel="canonical" href="${canonical}">${keepOutOfIndex ? '<meta name="robots" content="noindex, follow">' : ''}${faqLd}${breadcrumbLd}<link rel="preconnect" href="https://www.googletagmanager.com" crossorigin><script src="../../js/analytics-config.js?v=20261022"></script><script src="../../js/analytics.js?v=20261119" defer></script><link rel="stylesheet" href="../../css/style.css?v=20261213-compact1"><link rel="stylesheet" href="../../css/detail.css?v=20261213-attrib1">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 20'%3E%3Crect width='30' height='7' fill='%23FF9933'/%3E%3Crect y='7' width='30' height='6' fill='%23fff'/%3E%3Crect y='13' width='30' height='7' fill='%23138808'/%3E%3Ccircle cx='15' cy='10' r='2.4' fill='none' stroke='%2306038D' stroke-width='1'/%3E%3C/svg%3E">
  <!-- Google AdSense: publisher ca-pub-5336289769284602 -->
  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-5336289769284602"
          crossorigin="anonymous"></script>
</head>
<body>
${iconSprite()}
<div class="tricolor-strip"></div>
<header><div class="container nav-wrap">
<a class="logo" href="../../"><span class="logo-flag"></span>Sarkari<span style="color:var(--saffron)">Jobs</span><span style="color:var(--green)">+</span></a>
<nav><ul>
<li><a href="../../category.html">Notifications</a></li>
<li><a href="../../results.html">Results</a></li>
<li><a href="../../admit-cards.html">Admit cards</a></li>
<li><a href="../../state.html">States</a></li>
</ul></nav>
<a class="btn btn-primary" href="../../results.html" style="padding:9px 18px;font-size:.88rem">Latest results</a>
</div></header>
<main class="d-main">
<section class="d-hero">
<nav class="d-crumbs" aria-label="Breadcrumb"><a href="../../">Home</a><span class="d-sep" aria-hidden="true"></span><a href="../../${type === 'result' ? 'results.html' : type === 'admit' ? 'admit-cards.html' : 'category.html'}">${escapeHTML(kind)} listings</a></nav>
<div class="d-hero-top">${markFor(item)}<span class="d-ribbon${ribbonCls}">${icon(kindId, 'd-ic d-ribbon-ic')}<span>${escapeHTML(kind)}</span></span></div>
<h1>${title}</h1>
<div class="d-chiprow">${chips}</div>
${ctaRow}
</section>
${bannerHtml}
${verifiedSummary}
<article>
<h2 class="d-section-title">Key details</h2>
<dl class="d-facts">
${keyFacts}
</dl>
${milestoneSection}
</article>
${guideSection}
${faqSection}
<section class="d-attrib bp-attrib" aria-labelledby="attrib-heading">
<div class="bp-card">
<div class="bp-head"><h2 id="attrib-heading" class="bp-title">Source attribution</h2><span class="bp-seal" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-3.5 8-10V5l-8-3-8 3v7c0 6.5 8 10 8 10z"/><path d="m9 11.5 2 2 4-4.5"/></svg></span></div>
<dl class="bp-facts">${attrFacts}</dl>
<div class="bp-tear" aria-hidden="true"><span class="bp-tear-line"></span><span class="bp-tear-dot"></span><span class="bp-tear-line"></span></div>
<div class="bp-stub"><p class="bp-note">Original SarkariJobs+ summary of the public listing facts. Confirm dates, fees and eligibility in the recruiting authority’s latest notice; fields the source does not state are left empty.</p></div>
</div>
</section>
${guideLinks}
${relatedHtml}
<nav class="d-discover" aria-label="Explore the site">
<a class="d-disc" href="../../category.html"><span class="d-disc--icon">${icon('bell', 'd-ic d-disc-ic')}</span><span class="d-disc--label">Browse notifications</span><span class="d-disc--arrow" aria-hidden="true"></span></a>
<a class="d-disc" href="../../results.html"><span class="d-disc--icon">${icon('result', 'd-ic d-disc-ic')}</span><span class="d-disc--label">Latest results</span><span class="d-disc--arrow" aria-hidden="true"></span></a>
<a class="d-disc" href="../../admit-cards.html"><span class="d-disc--icon">${icon('admit', 'd-ic d-disc-ic')}</span><span class="d-disc--label">Admit cards</span><span class="d-disc--arrow" aria-hidden="true"></span></a>
<a class="d-disc" href="../../state.html"><span class="d-disc--icon">${icon('map', 'd-ic d-disc-ic')}</span><span class="d-disc--label">State-wise jobs</span><span class="d-disc--arrow" aria-hidden="true"></span></a>
</nav>
</main>
<footer class="d-foot"><div class="container foot-grid">
<div class="foot-brand"><a class="logo" href="../../" style="color:#fff"><span class="logo-flag"></span>Sarkari<span style="color:var(--saffron)">Jobs</span><span style="color:var(--green)">+</span></a>
<p class="foot-note">Independent tracker for government job notifications, results and admit cards across India — always linking the recruiting authority's own portal.</p></div>
<div><h4>Explore</h4><ul>
<li><a href="../../category.html">Notifications</a></li>
<li><a href="../../results.html">Results</a></li>
<li><a href="../../admit-cards.html">Admit cards</a></li>
<li><a href="../../state.html">State-wise</a></li>
</ul></div>
<div><h4>Information</h4><ul>
<li><a href="../../about.html">About SarkariJobs+</a></li>
<li><a href="../../editorial-policy.html">Editorial policy</a></li>
<li><a href="../../privacy.html">Privacy policy</a></li>
<li><a href="../../contact.html">Contact us</a></li>
</ul></div>
<div><h4>This page</h4><ul>
<li><a href="../../all-jobs.html">All listings (A–Z)</a></li>
<li><a href="../../">← Back to SarkariJobs+</a></li>
</ul></div>
</div>
<p class="disclaimer-text">SarkariJobs+ is an independent information site and is not a recruiting authority. Original SarkariJobs+ summaries and page layout © 2026 SarkariJobs+. Source facts remain attributed and are not represented as exclusive or licensed from the source site.</p>
<div class="foot-strip"></div>
</footer>
<script src="../../js/faq-accordion.js?v=20261213-faq5" defer></script>
</body></html>`;
  fs.writeFileSync(path.join(directory, 'index.html'), html);
  // Change-aware lastmod: an identical rebuild keeps the page's previous date;
  // a page whose content moved (new milestone, refreshed detail) is stamped
  // with this feed's date. New pages use the listing date on first build.
  // The related-listings block rotates whenever the feed gains or loses a
  // record, which changed the full-page hash on ~2,470 of 2,545 pages every
  // single day and pushed every <lastmod> to "today". Hash the page without
  // that block so the sitemap date reflects changes to the page's own facts.
  const hashHtml = html.replace(/<section class="d-related">[\s\S]*?<\/section>/, '');
  const pageHash = crypto.createHash('sha1').update(hashHtml).digest('hex');
  const prevState = lastmodState[slug];
  let lastmod;
  if (prevState && prevState.hash === pageHash) lastmod = prevState.lastmod || null;
  else if (prevState) lastmod = feedDate;
  else if (rawSitemap.includes(`/job-details/${slug}/`)) lastmod = item.publishedDate || null;
  else lastmod = feedDate;
  nextLastmodState[slug] = { hash: pageHash, lastmod };
  if (!canonicalOf.has(slug) && !keepOutOfIndex) {
    const urlBlock = `<url><loc>${canonical}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`;
    // Segmented sitemaps: Google reads each type's URL set separately, so a
    // fresh batch of results does not wait behind hundreds of evergreen job
    // pages in one big file. The sitemap index at sitemap.xml ties them up.
    if (type === 'job') jobUrls.push(urlBlock);
    else if (type === 'admit') admitUrls.push(urlBlock);
    else resultUrls.push(urlBlock);
  }
}

// ---- Remove pages that should never have been published ----
// The deploy uploads files and never deletes them (delete: 'false'), so a page
// that stops being generated keeps serving its old HTML at HTTP 200 forever.
// Deleting the local file therefore fixes nothing: the remote copy survives.
//
// scraper/retired-slugs.json is the committed record of every URL the tracker
// has ever published and since dropped. Entries flagged `stub: true` are the
// ones that should not exist at all — navigational pages imported from
// competitor indexes (browse hubs, "Post New Jobs", two Tamil nav links, a
// competitor's own brand page). Each is rewritten into a small noindexed stub
// pointing at the live index, which replaces the stale remote HTML without
// touching .htaccess or the deploy workflow.
//
// Real listings that merely rotated out of the feed are NOT stubbed: they keep
// their content, and they are already absent from sitemap.xml and from every
// internal link, so they decay out of the index on their own.
const retiredPath = path.join(__dirname, 'retired-slugs.json');
const builtSlugs = new Set(entries.map(entry => entry.slug));
const retiredRecords = fs.existsSync(retiredPath) ? JSON.parse(fs.readFileSync(retiredPath, 'utf8')) : [];

// A listing can drop out of the feed because a scrape for that source failed,
// not because the notice is gone: data/jobs.json sets "partial": true and the
// per-source error list is long. Stubbing on the first absence would therefore
// replace a live page with a "withdrawn" notice over a transient network error.
//
// So absence has to be confirmed across consecutive builds before the page is
// retired. scraper/retired-state.json counts them, and the counter resets the
// moment the slug reappears in the feed.
const ABSENCE_BUILDS_BEFORE_RETIREMENT = 3;
const SHRINK_GUARD = 0.9; // a feed this much smaller than the baseline is a partial scrape
const retiredStatePath = path.join(__dirname, 'retired-state.json');
let retiredState = {};
try { retiredState = JSON.parse(fs.readFileSync(retiredStatePath, 'utf8')); } catch { }
const nextRetiredState = {};

// A feed that has shrunk sharply is missing whole sources (data/jobs.json sets
// "partial": true and lists per-source errors), so absences in it prove nothing.
// In that build, hold the counters still rather than counting a network failure
// towards retirement.
const baseline = Number(retiredState.baseline) || entries.length;
const shrunken = entries.length < baseline * SHRINK_GUARD;
if (entries.length > baseline) nextRetiredState.baseline = entries.length;
else if (!shrunken) nextRetiredState.baseline = baseline;

// Live pages indexed by normalised title, so a retired URL that is really the
// same notice under an older slug can be consolidated into it. The feed
// re-issues records with new ids, which leaves the previous slug stranded with
// identical content — about 50 of the retired URLs are exactly this.
const liveByTitle = new Map();
for (const entry of primaryEntries) {
  const key = normalizeTitle(entry.item.title);
  if (key && !liveByTitle.has(key)) liveByTitle.set(key, entry);
}

const stubs = [];
const pending = [];
for (const record of retiredRecords) {
  if (!record?.slug) continue;
  if (builtSlugs.has(record.slug)) { delete nextRetiredState[record.slug]; continue; }
  if (record.stub) { stubs.push({ slug: record.slug, kind: 'junk' }); continue; }

  const match = liveByTitle.get(normalizeTitle(record.title));
  // A retired copy of a notice that is still live is safe to retire immediately:
  // the reader is sent to a current page, so nothing is lost.
  if (match) { stubs.push({ slug: record.slug, kind: 'duplicate', target: match.slug }); continue; }

  // Once a page has been retired there is nothing left to count: letting the
  // counter climb forever made every rebuild rewrite retired-state.json (24 →
  // 25 → 26 …) and put a meaningless diff in each deploy commit.
  const count = shrunken
    ? (retiredState[record.slug] || 0) // hold, do not advance
    : Math.min((retiredState[record.slug] || 0) + 1, ABSENCE_BUILDS_BEFORE_RETIREMENT);
  nextRetiredState[record.slug] = count;
  if (count >= ABSENCE_BUILDS_BEFORE_RETIREMENT) stubs.push({ slug: record.slug, kind: 'gone' });
  else pending.push(record.slug);
}

// Slugs that were committed in an earlier build and later dropped from the feed
// (scraper/gone-slugs.json). They predate the absence counter, so their remote
// HTML has been sitting at HTTP 200 for months — Google kept crawling those
// orphans and refusing them ("Crawled - currently not indexed"). Treat them as
// already confirmed retired: emit a noindex "gone" stub to overwrite the remote
// copy, and skip any slug that is live again in this build.
const goneSlugsPath = path.join(__dirname, 'gone-slugs.json');
let goneSlugs = [];
try { goneSlugs = JSON.parse(fs.readFileSync(goneSlugsPath, 'utf8')); } catch { }
const movedSlugsPath = path.join(__dirname, 'moved-slugs.json');
let movedSlugs = {};
try { movedSlugs = JSON.parse(fs.readFileSync(movedSlugsPath, 'utf8')); } catch { }
const stubbed = new Set(stubs.map(stub => stub.slug));
// An old slug whose record id still appears under a newer title is a moved
// copy of a live page, not a dead one: point the stub at the live URL so the
// 116 re-titled records consolidate instead of dumping readers on the index.
for (const [slug, target] of Object.entries(movedSlugs)) {
  if (!slug || builtSlugs.has(slug) || stubbed.has(slug)) continue;
  stubs.push(builtSlugs.has(target) ? { slug, kind: 'duplicate', target } : { slug, kind: 'gone' });
  stubbed.add(slug);
}
for (const slug of goneSlugs) {
  if (!slug || builtSlugs.has(slug) || stubbed.has(slug)) continue;
  stubs.push({ slug, kind: 'gone' });
  stubbed.add(slug);
}

const stubSlugs = stubs.map(stub => stub.slug);
// A truncated feed must never be able to blank the site, so refuse to act on a
// suspiciously large set. Confirmed retirements are exempt from the ratio cap:
// they are historical, already validated over several builds, and bounded by the
// size of retired-slugs.json.
const confirmed = stubs.filter(stub => stub.kind === 'gone').length;
const unconfirmed = stubSlugs.length - confirmed;
if (unconfirmed > Math.max(20, Math.floor(entries.length * 0.15))) {
  throw new Error(`Refusing to stub ${unconfirmed} pages: the feed looks truncated, so this build is probably incomplete.`);
}
const stubPage = ({ kind, target }) => {
  const duplicate = kind === 'duplicate';
  const junk = kind === 'junk';
  const canonicalUrl = duplicate
    ? `https://sarkarijobsplus.com/job-details/${target}/`
    : 'https://sarkarijobsplus.com/all-jobs.html';
  const lead = duplicate
    ? 'The tracker republished this notice under a newer URL, so this copy has been retired and points at the current page. Nothing here should be relied on for dates, fees or eligibility.'
    : junk
      ? 'It was never a recruitment notice — the source published a browsing page rather than a post — so it has been removed from the tracker. Nothing here should be relied on for dates, fees or eligibility.'
      : 'It has dropped out of the feed SarkariJobs+ follows, so the summary that used to be here would be out of date. Nothing here should be relied on for dates, fees or eligibility.';
  const kicker = duplicate ? 'Listing moved' : junk ? 'Listing withdrawn' : 'Listing retired';
  const heading = duplicate
    ? 'This listing has moved to a newer page'
    : junk ? 'This listing is no longer tracked' : 'This listing has been retired';
  const howto = duplicate
    ? 'The current page opens automatically, or use the link below.'
    : 'The current official listings are all on the index page. Use the link below; this page also redirects there automatically.';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="sj-build" content="detail-20261231">
<title>${duplicate ? 'This listing has moved' : junk ? 'Listing no longer tracked' : 'This listing has been retired'} | SarkariJobs+</title>
<meta name="robots" content="noindex, follow">
<meta name="description" content="This URL has been retired. Open the current SarkariJobs+ page for this notice, or browse every live listing.">
<link rel="canonical" href="${canonicalUrl}">
<meta http-equiv="refresh" content="0;url=${canonicalUrl}">
<meta name="theme-color" content="#0a1128">
<link rel="stylesheet" href="../../css/detail.css?v=20261213-attrib1">
</head><body>
${iconSprite()}
<div class="tricolor-strip"></div>
<main class="d-wrap" style="max-width:720px;margin:0 auto;padding:48px 20px">
<p class="d-kicker">${kicker}</p>
<h1>${heading}</h1>
<p class="d-lead">${lead}</p>
<h2 class="d-section-title">How to use this page</h2>
<p>${howto}</p>
<p><a class="d-disc" href="${duplicate ? `../${target}/` : '../../all-jobs.html'}"><span class="d-disc--icon">${icon(duplicate ? 'info' : 'folder', 'd-ic d-disc-ic')}</span><span class="d-disc--label">${duplicate ? 'Open the current page for this notice' : 'All current listings (A–Z)'}</span><span class="d-disc--arrow" aria-hidden="true"></span></a></p>
<p style="font-size:.85rem;color:#4a5677">If you reached this page from a bookmark, search the index for the authority name — the same recruitment is often republished under a newer notice.</p>
</main>
</body></html>`;
};
for (const stub of stubs) {
  const directory = path.join(output, stub.slug);
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(directory, 'index.html'), stubPage(stub));
}

// ---- Crawlable full index (/all-jobs.html) ----
// One plain-HTML page listing every published listing as a real <a> link. This
// is the entry point crawlers use to reach all detail pages even though the
// JavaScript hubs expose no detail links in their HTML source.
const groups = [
  { type: 'job', title: 'Job notifications', anchor: 'jobs' },
  { type: 'admit', title: 'Admit cards', anchor: 'admit-cards' },
  { type: 'result', title: 'Results', anchor: 'results' }
];
const byType = type => linkableEntries
  .filter(entry => entry.type === type)
  .sort((a, b) => String(a.item.title || '').localeCompare(String(b.item.title || '')));
const jumpLinks = groups
  .map(group => `<a href="#${group.anchor}">${icon(group.type, 'd-ic d-jump-ic')}${group.title} <span class="d-jump-count">${byType(group.type).length}</span></a>`)
  .join('');
const groupBlocks = groups.map(group => {
  const rows = byType(group.type).map(entry => {
    const text = String(entry.item.title || '').replace(/\s+/g, ' ').trim();
    return `<a class="d-rel${kindClass(group.type)}" href="job-details/${entry.slug}/"><b>${kindLabel(group.type)}</b>${escapeHTML(text)}</a>`;
  }).join('\n');
  return `<section class="d-index-group" id="${group.anchor}"><h2 class="d-section-title">${icon(group.type, 'd-ic d-index-h-ic')}${group.title}</h2><p class="d-index-count">${byType(group.type).length} live listings, in alphabetical order. Each opens the full summary and the official source link.</p><div class="d-related-list">\n${rows}\n</div></section>`;
}).join('\n');
const indexCanonical = 'https://sarkarijobsplus.com/all-jobs.html';
const indexLd = `<script type="application/ld+json">${JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://sarkarijobsplus.com/' },
    { '@type': 'ListItem', position: 2, name: 'All listings', item: indexCanonical }
  ]
}).replace(/</g, '\\u003c')}</script>`;
const indexHtml = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>All government job listings, admit cards and results | SarkariJobs+</title><meta name="description" content="Complete index of every live government job notification, admit card and result tracked by SarkariJobs+ — ${linkableEntries.length} listings, each with key dates and the official source link.">
<meta name="theme-color" content="#0a1128">
<meta property="og:title" content="All government job listings, admit cards and results | SarkariJobs+"><meta property="og:description" content="Complete index of ${linkableEntries.length} live listings — jobs, admit cards and results — with key dates and official source links."><meta property="og:url" content="${indexCanonical}"><meta property="og:type" content="website"><meta property="og:site_name" content="SarkariJobs+"><meta property="og:image" content="https://sarkarijobsplus.com/assets/realistic/hero-aspirants.webp"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="All government job listings, admit cards and results | SarkariJobs+"><meta name="twitter:description" content="Complete index of ${linkableEntries.length} live listings — jobs, admit cards and results — with key dates and official source links."><meta name="twitter:image" content="https://sarkarijobsplus.com/assets/realistic/hero-aspirants.webp">
<link rel="canonical" href="${indexCanonical}">${indexLd}<link rel="preconnect" href="https://www.googletagmanager.com" crossorigin><script src="js/analytics-config.js?v=20261022"></script><script src="js/analytics.js?v=20261119" defer></script><link rel="stylesheet" href="css/style.css?v=20261213-compact1"><link rel="stylesheet" href="css/detail.css?v=20261213-attrib1">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 20'%3E%3Crect width='30' height='7' fill='%23FF9933'/%3E%3Crect y='7' width='30' height='6' fill='%23fff'/%3E%3Crect y='13' width='30' height='7' fill='%23138808'/%3E%3Ccircle cx='15' cy='10' r='2.4' fill='none' stroke='%2306038D' stroke-width='1'/%3E%3C/svg%3E">
  <!-- Google AdSense: publisher ca-pub-5336289769284602 -->
  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-5336289769284602"
          crossorigin="anonymous"></script>
</head>
<body>
${iconSprite()}
<div class="tricolor-strip"></div>
<header><div class="container nav-wrap">
<a class="logo" href="./"><span class="logo-flag"></span>Sarkari<span style="color:var(--saffron)">Jobs</span><span style="color:var(--green)">+</span></a>
<nav><ul>
<li><a href="category.html">Notifications</a></li>
<li><a href="results.html">Results</a></li>
<li><a href="admit-cards.html">Admit cards</a></li>
<li><a href="state.html">States</a></li>
</ul></nav>
<a class="btn btn-primary" href="results.html" style="padding:9px 18px;font-size:.88rem">Latest results</a>
</div></header>
<main class="d-main">
<section class="d-hero d-hero--index">
<nav class="d-crumbs" aria-label="Breadcrumb"><a href="./">Home</a><span class="d-sep" aria-hidden="true"></span><span>All listings</span></nav>
<span class="d-ribbon">Index</span>
<h1>Every listing on SarkariJobs+</h1>
<div class="d-chiprow"><span class="d-chip">${icon('bell', 'd-ic d-chip-ic')}${linkableEntries.length} live listings</span><span class="d-chip">${icon('folder', 'd-ic d-chip-ic')}Jobs, admit cards, results</span><span class="d-chip">${icon('open', 'd-ic d-chip-ic')}Official source on every page</span></div>
<p class="d-lead" style="margin-top:14px">Plain-HTML index of everything the tracker currently follows. Use it to jump straight to a listing instead of scrolling the filterable hubs. Dates, fees and vacancy counts are summarised from the recruiting authority's own notice — always confirm on the official page before applying.</p>
</section>
<section class="diagram-band steps-band fb-steps-section" aria-labelledby="journey-heading">
    <div class="container">
      <div class="diagram-copy">
        <p class="diagram-eyebrow">The process</p>
        <h2 id="journey-heading" class="diagram-heading">How a government job recruitment works</h2>
        <p class="diagram-caption">This is the general process, not a promise for any one post. <b>Every date, fee and eligibility clause comes from the official notice linked on the listing.</b></p>
      </div>
      <ol class="fb-stepper"><li class="fb-step"><div class="fb-step-top"><span class="fb-step-dot is-first">01</span><span class="fb-step-bar" aria-hidden="true"></span></div><h3 class="fb-step-title">Official notice with dates, vacancies and eligibility</h3></li><li class="fb-step"><div class="fb-step-top"><span class="fb-step-dot">02</span><span class="fb-step-bar" aria-hidden="true"></span></div><h3 class="fb-step-title">Application form, fee and documents before the last date</h3></li><li class="fb-step"><div class="fb-step-top"><span class="fb-step-dot">03</span><span class="fb-step-bar" aria-hidden="true"></span></div><h3 class="fb-step-title">Written or computer-based selection test</h3></li><li class="fb-step"><div class="fb-step-top"><span class="fb-step-dot">04</span><span class="fb-step-bar" aria-hidden="true"></span></div><h3 class="fb-step-title">Merit list or result published by the authority</h3></li><li class="fb-step"><div class="fb-step-top"><span class="fb-step-dot">05</span><span class="fb-step-bar" aria-hidden="true"></span></div><h3 class="fb-step-title">Document verification, then appointment</h3></li></ol>
    </div>
  </section>
<section class="d-index-jump" aria-label="Jump to a section">${jumpLinks}</section>
${groupBlocks}
<section class="d-attrib">
<h2>Source attribution</h2>
<p class="d-attrib-note">SarkariJobs+ is an independent information site and is not a recruiting authority. Every listing here links the official notice or portal. Where a source did not state a date, fee or vacancy count, the field is left empty rather than estimated.</p>
</section>
</main>
<footer class="d-foot"><div class="container foot-grid">
<div class="foot-brand"><a class="logo" href="./" style="color:#fff"><span class="logo-flag"></span>Sarkari<span style="color:var(--saffron)">Jobs</span><span style="color:var(--green)">+</span></a>
<p class="foot-note">Independent tracker for government job notifications, results and admit cards across India — always linking the recruiting authority's own portal.</p></div>
<div><h4>Explore</h4><ul>
<li><a href="category.html">Notifications</a></li>
<li><a href="results.html">Results</a></li>
<li><a href="admit-cards.html">Admit cards</a></li>
<li><a href="state.html">State-wise</a></li>
<li><a href="all-jobs.html">All listings (A–Z)</a></li>
</ul></div>
<div><h4>Information</h4><ul>
<li><a href="about.html">About SarkariJobs+</a></li>
<li><a href="editorial-policy.html">Editorial policy</a></li>
<li><a href="privacy.html">Privacy policy</a></li>
<li><a href="contact.html">Contact us</a></li>
</ul></div>
</div>
<p class="disclaimer-text">SarkariJobs+ is an independent information site and is not a recruiting authority. Original SarkariJobs+ summaries and page layout © 2026 SarkariJobs+.</p>
<div class="foot-strip"></div>
</footer>
<script src="js/main.js?v=20261212-steps5"></script></body></html>`;
fs.writeFileSync(path.join(ROOT, 'all-jobs.html'), indexHtml);

// ---- Crawlable result / admit-card hubs ----
// results.html and admit-cards.html were JavaScript shells: their HTML source
// held a single "Loading…" line, so on 19 Nov Search Console reported both as
// "URL is unknown to Google" while only detail pages were indexed. The build
// now writes the whole list into the page as plain <a> links; the browser
// script still replaces it with the filterable view, but a crawler that never
// runs scripts sees a real page with real internal links.
const hubPages = [
  { file: 'results.html', type: 'result', gridId: 'results-grid', statusId: 'results-status', label: 'Result / merit list', cardClass: 'result-card', kind: 'results' },
  { file: 'admit-cards.html', type: 'admit', gridId: 'admit-cards-grid', statusId: 'admit-cards-status', label: 'Admit card / hall ticket', cardClass: 'admit-card', kind: 'admit cards' }
];
const hubDate = value => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
};
const markCellFor = (item, prefix = 'assets/') => {
  const mark = markPathFor(item);
  if (mark && fs.existsSync(path.join(ROOT, 'assets', mark))) {
    return `<span class="portal-mark" aria-hidden="true"><img src="${escapeHTML(prefix)}${escapeHTML(mark)}" alt="" width="44" height="44" loading="lazy" decoding="async" onerror="this.hidden=true"></span>`;
  }
  const mono = monogramFor(item);
  if (mono) {
    return `<span class="portal-mark" aria-hidden="true" style="--mono-h:${mono.hue}"><span class="portal-monogram" data-len="${mono.initials.length}">${escapeHTML(mono.initials)}</span></span>`;
  }
  return '';
};

const hubCard = (entry, hub) => {
  const item = entry.item;
  const title = String(item.title || '').replace(/\s+/g, ' ').trim();
  const facts = [
    item.resultDate ? ['Result declared', item.resultDate] : null,
    item.examDate ? ['Exam date', item.examDate] : null,
    item.publishedDate ? ['Published', item.publishedDate] : null
  ].filter(Boolean).map(([label, value]) => `<span>${escapeHTML(label)}: <b>${escapeHTML(hubDate(value))}</b></span>`).join('');
  const tags = [item.category, item.state]
    .map(value => String(value || '').trim())
    .filter(value => value && !/^see linked notice$/i.test(value))
    .map(value => `<span class="tag">${escapeHTML(value)}</span>`)
    .join('');
  return `<article class="job-card announcement-card ${hub.cardClass}"><span class="tag saff">${escapeHTML(hub.label)}</span><div class="job-card-heading">${markCellFor(item)}<h3>${escapeHTML(title)}</h3></div>${tags ? `<div class="job-meta">${tags}</div>` : ''}${facts ? `<div class="dates">${facts}</div>` : ''}<a class="announcement-guide" href="job-details/${entry.slug}/">Read the full details &rarr;</a></article>`;
};
for (const hub of hubPages) {
  const hubPath = path.join(ROOT, hub.file);
  if (!fs.existsSync(hubPath)) continue;
  const list = linkableEntries
    .filter(entry => entry.type === hub.type)
    .sort((a, b) => String(b.item.resultDate || b.item.publishedDate || '').localeCompare(String(a.item.resultDate || a.item.publishedDate || ''))
      || String(a.item.title || '').localeCompare(String(b.item.title || '')));
  const cards = list.map(entry => hubCard(entry, hub)).join('\n');
  const status = `<p id="${hub.statusId}" aria-live="polite">${list.length} ${escapeHTML(hub.kind)} tracked · last updated ${escapeHTML(hubDate(feedDate))}</p>`;
  const hubLd = `<script type="application/ld+json" data-hub-ld>${JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://sarkarijobsplus.com/' },
          { '@type': 'ListItem', position: 2, name: hub.kind === 'results' ? 'Results' : 'Admit cards', item: `https://sarkarijobsplus.com/${hub.file}` }
        ]
      },
      {
        '@type': 'ItemList',
        name: hub.kind === 'results' ? 'Government exam results' : 'Government exam admit cards',
        numberOfItems: list.length,
        itemListElement: list.map((entry, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: String(entry.item.title || '').replace(/\s+/g, ' ').trim(),
          url: `https://sarkarijobsplus.com/job-details/${entry.slug}/`
        }))
      }
    ]
  }).replace(/</g, '\\u003c')}</script>`;
  let hubHtml = fs.readFileSync(hubPath, 'utf8');
  hubHtml = hubHtml.replace(/<!-- hub-static:start -->[\s\S]*?<!-- hub-static:end -->\n?/g, '');
  hubHtml = hubHtml.replace(/<script type="application\/ld\+json" data-hub-ld>[\s\S]*?<\/script>\n?/g, '');
  hubHtml = hubHtml.replace(new RegExp(`<p id="${hub.statusId}"[^>]*>[\\s\\S]*?</p>`), status);
  hubHtml = hubHtml.replace(new RegExp(`(<div class="jobs-grid" id="${hub.gridId}"[^>]*>)`), `$1\n<!-- hub-static:start -->\n${cards}\n<!-- hub-static:end -->`);
  hubHtml = hubHtml.replace('</head>', `${hubLd}</head>`);
  fs.writeFileSync(hubPath, hubHtml);
}

// ---- Crawlable category and state indexes ----
// category.html and state.html were the last two JavaScript shells in the
// sitemap: <h1>Loading…</h1>, an empty grid, and content fetched from
// data/jobs.json only after the page loaded. Search Console reported both as
// "URL is unknown to Google" while every page's navigation linked to them.
// The build now writes the complete grouped index into the HTML source, so a
// crawler that never runs scripts still sees real headings and real links; the
// page script takes over only when a #fragment (or ?c= / ?s=) asks for one group.
const slugify = value => String(value || '').toLowerCase().normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Group anchors for states must match js/states-data.js, because the homepage
// links state.html#uttar-pradesh and friends.
const stateSlugByName = new Map();
{
  const data = fs.readFileSync(path.join(ROOT, 'js', 'states-data.js'), 'utf8');
  const pair = /name:\s*"([^"]+)"\s*,\s*slug:\s*"([^"]+)"/g;
  let match;
  while ((match = pair.exec(data))) stateSlugByName.set(match[1].trim(), match[2]);
}

// Most feed records carry state:"See linked notice", which emptied every
// per-state group. Derive the state only from words already in the record:
// stated state → organisation name → unambiguous commission abbreviations →
// title → central bodies ("All India"). No signal → null (never guessed).
// Kept in sync with js/main.js (derivedStateName) and scraper/scrape.js.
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
const derivedStateName = item => {
  const names = [...stateSlugByName.keys()];
  const raw = String(item?.state || '').replace(/\s+/g, ' ').trim();
  if (raw === 'All India' || names.includes(raw)) return raw;
  const org = String(item?.organization || item?.source || item?.publisher || '');
  const title = String(item?.title || '');
  const orgLow = org.toLowerCase();
  const byLength = [...names].sort((a, b) => b.length - a.length);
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

// Upcoming deadlines first, then records with no date, then closed ones — the
// same order the client-rendered hubs use, so the static and dynamic views of
// one page do not disagree.
const byDeadline = list => {
  const rank = entry => {
    const value = String(entry.item.lastDate || '').slice(0, 10);
    if (!value) return 1;
    return value >= feedDate ? 0 : 2;
  };
  return [...list].sort((a, b) => rank(a) - rank(b)
    || (rank(a) === 0 ? String(a.item.lastDate).localeCompare(String(b.item.lastDate)) : 0)
    || (rank(a) === 2 ? String(b.item.lastDate).localeCompare(String(a.item.lastDate)) : 0)
    || String(a.item.title || '').localeCompare(String(b.item.title || '')));
};

const indexCard = (entry, secondary, label = 'Job notification', showPublished = false) => {
  const item = entry.item;
  const title = String(item.title || '').replace(/\s+/g, ' ').trim();
  const facts = [
    item.openDate ? ['Applications open', item.openDate] : null,
    item.lastDate ? ['Last date', item.lastDate] : null,
    item.examDate ? ['Exam date', item.examDate] : null,
    item.resultDate ? ['Result declared', item.resultDate] : null,
    showPublished && item.publishedDate ? ['Published', item.publishedDate] : null
  ].filter(Boolean)
    .map(([name, value]) => `<span>${escapeHTML(name)}: <b>${escapeHTML(hubDate(value))}</b></span>`)
    .join('');
  const tags = [secondary, item.organization]
    .map(value => String(value || '').replace(/\s+/g, ' ').trim())
    .filter(value => value && !/^see linked notice$/i.test(value))
    .map(value => `<span class="tag">${escapeHTML(clampText(value, 44))}</span>`)
    .join('');
  return `<article class="job-card announcement-card"><span class="tag saff">${escapeHTML(label)}</span><div class="job-card-heading">${markCellFor(item)}<h3>${escapeHTML(title)}</h3></div>${tags ? `<div class="job-meta">${tags}</div>` : ''}${facts ? `<div class="dates">${facts}</div>` : ''}<a class="announcement-guide" href="job-details/${entry.slug}/">Read the full details &rarr;</a></article>`;
};

const feedDay = String(feedDate || '').slice(0, 10);
const indexIntro = (group, dimension) => {
  const values = group.entries.map(entry => entry.item);
  const dated = values.filter(item => item.lastDate).length;
  const upcoming = values.filter(item => item.lastDate && String(item.lastDate).slice(0, 10) >= feedDay).length;
  const states = new Set(values.map(item => derivedStateName(item)).filter(Boolean));
  const categories = new Set(values.map(item => String(item.category || '').replace(/\s+/g, ' ').trim()).filter(Boolean));
  const scope = dimension === 'category'
    ? (states.size === 0 ? 'no state or UT named in the feed' : `${states.size} ${states.size === 1 ? 'state or UT' : 'states and UTs'}`)
    : (categories.size === 0 ? 'no category recorded in the feed' : `${categories.size} ${categories.size === 1 ? 'category' : 'categories'}`);
  const dateLine = dated
    ? `A last date is recorded for ${dated}; ${upcoming === 0 ? 'none is' : `${upcoming} ${upcoming === 1 ? 'is' : 'are'}`} on or after ${hubDate(feedDay)}.`
    : 'No last date is recorded in the feed for this group.';
  return `${group.entries.length} ${group.entries.length === 1 ? 'notification' : 'notifications'} recorded under ${group.title}, with ${scope}. ${dateLine} Dates appear only where the source stated them.`;
};

const groupedIndex = (groups, introFor, secondaryFor, file) => {
  const jump = groups.map(group =>
    `<a class="pill" href="#${group.id}">${escapeHTML(group.title)} <b>${group.entries.length}</b></a>`).join('');
  const blocks = groups.map(group => `
<section class="group-block" id="${group.id}">
<div class="group-head"><h2>${escapeHTML(group.title)}</h2><span class="group-count">${group.entries.length} ${group.entries.length === 1 ? 'listing' : 'listings'}</span></div>
<p class="group-intro">${escapeHTML(introFor(group))}</p>
<div class="jobs-grid">
${group.entries.map(entry => indexCard(entry, secondaryFor(entry))).join('\n')}
</div>
</section>`).join('\n');
  const otherViews = [
    ['all-jobs.html', 'A–Z'],
    file !== 'state.html' ? ['state.html', 'state'] : null,
    file !== 'category.html' ? ['category.html', 'category'] : null,
    ['results.html', 'results'],
    ['admit-cards.html', 'admit cards']
  ].filter(Boolean).map(([href, label]) => `<a href="${href}">${label}</a>`).join(' · ');
  return `<nav class="group-jump" aria-label="Jump to a group">${jump}</nav>
<p class="group-intro">The same feed is also indexed ${otherViews}.</p>
<div class="group-index">${blocks}
</div>`;
};

const groupLd = (file, name, description, entries) => `<script type="application/ld+json" data-hub-ld>${JSON.stringify({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://sarkarijobsplus.com/' },
        { '@type': 'ListItem', position: 2, name, item: `https://sarkarijobsplus.com/${file}` }
      ]
    },
    {
      '@type': 'CollectionPage',
      name,
      description,
      url: `https://sarkarijobsplus.com/${file}`,
      mainEntity: {
        '@type': 'ItemList',
        numberOfItems: entries.length,
        itemListElement: entries.map((entry, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: String(entry.item.title || '').replace(/\s+/g, ' ').trim(),
          url: `https://sarkarijobsplus.com/job-details/${entry.slug}/`
        }))
      }
    }
  ]
}).replace(/</g, '\\u003c')}</script>`;

const writeGroupedPage = ({ file, markers, groups, name, description, introFor, secondaryFor }) => {
  const pagePath = path.join(ROOT, file);
  if (!fs.existsSync(pagePath)) return;
  let html = fs.readFileSync(pagePath, 'utf8');
  const body = groupedIndex(groups, introFor, secondaryFor, file);
  const block = new RegExp(`<!-- ${markers}:start -->[\\s\\S]*?<!-- ${markers}:end -->`);
  if (!block.test(html)) throw new Error(`${file}: missing ${markers} markers`);
  html = html.replace(block, `<!-- ${markers}:start -->\n${body}\n<!-- ${markers}:end -->`);
  html = html.replace(/<script type="application\/ld\+json" data-hub-ld>[\s\S]*?<\/script>\n?/g, '');
  html = html.replace('</head>', `${groupLd(file, name, description, groups.flatMap(group => group.entries))}</head>`);
  fs.writeFileSync(pagePath, html);
};

const jobEntries = linkableEntries.filter(entry => entry.type === 'job');

const categoryGroups = [...jobEntries.reduce((map, entry) => {
  const name = String(entry.item.category || '').replace(/\s+/g, ' ').trim() || 'Other notifications';
  if (!map.has(name)) map.set(name, []);
  map.get(name).push(entry);
  return map;
}, new Map())]
  .map(([name, list]) => ({ id: `cat-${slugify(name)}`, title: name, entries: byDeadline(list) }))
  .sort((a, b) => b.entries.length - a.entries.length || a.title.localeCompare(b.title));

writeGroupedPage({
  file: 'category.html',
  markers: 'cat-static',
  groups: categoryGroups,
  name: 'Government job notifications by category',
  description: `Every job notification tracked by SarkariJobs+ (${jobEntries.length} listings), grouped by the category recorded in the notice, with available deadlines and official source links.`,
  introFor: group => indexIntro(group, 'category'),
  secondaryFor: entry => entry.item.state
});

const stateGroups = [...jobEntries.reduce((map, entry) => {
  const name = derivedStateName(entry.item);
  if (!name) return map;
  if (!map.has(name)) map.set(name, []);
  map.get(name).push(entry);
  return map;
}, new Map())]
  .map(([name, list]) => ({
    id: stateSlugByName.get(name) || slugify(name),
    title: name,
    entries: byDeadline(list)
  }))
  .sort((a, b) => (a.title === 'All India' ? -1 : b.title === 'All India' ? 1 : 0)
    || b.entries.length - a.entries.length || a.title.localeCompare(b.title));

writeGroupedPage({
  file: 'state.html',
  markers: 'state-static',
  groups: stateGroups,
  name: 'State government jobs',
  description: `Job notifications grouped by the state recorded in the notice — ${stateGroups.length} states and union territories plus central All India posts, with available deadlines and official source links.`,
  introFor: group => group.title === 'All India'
    ? `${group.entries.length} central notifications recorded in the feed, covering ${new Set(group.entries.map(entry => String(entry.item.category || '').replace(/\s+/g, ' ').trim()).filter(Boolean)).size} categories. Dates appear only where the source stated them.`
    : indexIntro(group, 'state'),
  secondaryFor: entry => entry.item.category
});

// The homepage's three listing grids were empty in its HTML source too: every
// link into a detail page was created by JavaScript after load. Search Console
// counted 419 internal links pointing at the homepage, so it is the page that
// should pass authority on to real listings. The build writes the same first
// screen the browser script would render; main.js replaces it on load, so the
// visible page is unchanged.
const writeHomeGrid = (marker, cards) => {
  const homePath = path.join(ROOT, 'index.html');
  let html = fs.readFileSync(homePath, 'utf8');
  const block = new RegExp(`<!-- ${marker}:start -->[\\s\\S]*?<!-- ${marker}:end -->`);
  if (!block.test(html)) throw new Error(`index.html: missing ${marker} markers`);
  html = html.replace(block, `<!-- ${marker}:start -->\n${cards}\n<!-- ${marker}:end -->`);
  fs.writeFileSync(homePath, html);
};

writeHomeGrid('home-jobs', byDeadline(jobEntries).slice(0, 9)
  .map(entry => indexCard(entry, entry.item.state)).join('\n'));

const newestOfType = type => linkableEntries
  .filter(entry => entry.item.type === type)
  .sort((a, b) => String(b.item.publishedDate || '').localeCompare(String(a.item.publishedDate || '')))
  .slice(0, 12);

writeHomeGrid('home-results', newestOfType('result')
  .map(entry => indexCard(entry, entry.item.category, 'Result / merit list', true)).join('\n'));
writeHomeGrid('home-admit', newestOfType('admit-card')
  .map(entry => indexCard(entry, entry.item.category, 'Admit card / hall ticket', true)).join('\n'));

// The client-rendered shell pages below re-render this committed feed in the
// browser, so the date they materially changed equals the feed's build date.
// No deploy-time sitemap rewriting is needed anymore: this makes the deployed
// sitemap byte-identical to the committed one.
const shellUrls = [
  'https://sarkarijobsplus.com/',
  'https://sarkarijobsplus.com/category.html',
  'https://sarkarijobsplus.com/state.html',
  'https://sarkarijobsplus.com/results.html',
  'https://sarkarijobsplus.com/admit-cards.html',
  'https://sarkarijobsplus.com/upsc-cds-2-2026/'
];
// Segmented sitemaps. sitemap.xml becomes a sitemap index and Google reads each
// segment independently: a fresh batch of results no longer queues behind
// hundreds of evergreen job pages inside one big file, and each segment's
// lastmod tells the crawler which segment actually changed today.
const sitemapRescape = value => value.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const coreUrls = [];
for (const loc of shellUrls) coreUrls.push(`<url><loc>${loc}</loc><lastmod>${feedDate}</lastmod></url>`);
// First-party static prose pages (About, Content/Editorial policy, Privacy,
// Contact) join the sitemap under their own change-aware keys in
// page-hashes.json, so <lastmod> moves only when the page content actually
// changes — not on every feed-build day. Existing blocks for these URLs are
// dropped first so repeated builds stay single-copy and byte-stable.
const staticPageBlocks = [];
for (const rel of ['about.html', 'editorial-policy.html', 'privacy.html', 'contact.html', 'all-jobs.html']) {
  const fileHash = crypto.createHash('sha1').update(fs.readFileSync(path.join(ROOT, rel)).toString('utf8').replace(/\r\n/g, '\n')).digest('hex');
  const prevState = lastmodState[`page:${rel}`];
  const lastmod = prevState && prevState.hash === fileHash ? (prevState.lastmod || null) : feedDate;
  nextLastmodState[`page:${rel}`] = { hash: fileHash, lastmod };
  const loc = `https://sarkarijobsplus.com/${rel}`;
  if (lastmod) staticPageBlocks.push(`<url><loc>${loc}</loc><lastmod>${lastmod}</lastmod></url>`);
}
// Sector guide pages (guides/*). Generated from scraper/sectors/*.json and
// folded into this build so one script produces the whole crawlable site.
const guidePages = buildGuides({
  ROOT,
  payload,
  helpers: { escapeHTML, date, feedDate, typeOf, listingType, isNonRecruitmentPage, slugFor }
});

coreUrls.push(...staticPageBlocks);

// Guide pages get the same change-aware treatment as the prose pages: <lastmod>
// moves only when the generated HTML actually changes, so a rebuild that pulled
// no new listing does not falsely bump every guide.
const guidePageBlocks = [];
for (const page of guidePages) {
  const fileHash = crypto.createHash('sha1').update(fs.readFileSync(page.file).toString('utf8').replace(/\r\n/g, '\n')).digest('hex');
  const key = `page:${page.rel}`;
  const prevState = lastmodState[key];
  const lastmod = prevState && prevState.hash === fileHash ? (prevState.lastmod || null) : feedDate;
  nextLastmodState[key] = { hash: fileHash, lastmod };
  if (!lastmod) continue;
  const loc = `https://sarkarijobsplus.com/${page.rel}`;
  if (lastmod) guidePageBlocks.push(`<url><loc>${loc}</loc><lastmod>${lastmod}</lastmod></url>`);
}
coreUrls.push(...guidePageBlocks);

// Canonical serialization: every segment and the index are written fresh, so
// repeated builds are byte-stable regardless of the previous file's format.
// Stray CR bytes from CRLF checkouts are dropped.
const URLSET_OPEN = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';
const writeUrlset = (file, blocks) => {
  fs.writeFileSync(path.join(ROOT, file), `${URLSET_OPEN}${blocks.join('\n')}\n</urlset>\n`);
};
writeUrlset('sitemap-core.xml', coreUrls);
writeUrlset('sitemap-jobs.xml', jobUrls);
writeUrlset('sitemap-results.xml', resultUrls);
writeUrlset('sitemap-admit-cards.xml', admitUrls);
const segmentEntry = (file, count) => count
  ? `<sitemap><loc>https://sarkarijobsplus.com/${file}</loc><lastmod>${feedDate}</lastmod></sitemap>`
  : '';
fs.writeFileSync(sitemapPath, '<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
  + [segmentEntry('sitemap-core.xml', coreUrls.length), segmentEntry('sitemap-jobs.xml', jobUrls.length), segmentEntry('sitemap-results.xml', resultUrls.length), segmentEntry('sitemap-admit-cards.xml', admitUrls.length)]
    .filter(Boolean).join('\n')
  + '\n</sitemapindex>\n');
// Retired slugs no longer produce a page, so keeping their lastmod entry would
// only grow the state file forever.
for (const slug of stubSlugs) delete nextLastmodState[slug];
fs.writeFileSync(lastmodStatePath, JSON.stringify(nextLastmodState, null, 2) + '\n');
// Persist the absence counters so retirement survives across builds, and so a
// listing that reappears (partial feed, fixed scrape) resets instead of being
// retired on the strength of an earlier outage.
fs.writeFileSync(retiredStatePath, JSON.stringify(nextRetiredState, null, 2) + '\n');

// A previous feed imported a third-party privacy-policy page as an admit card.
// Redirect its retired URL to the real first-party policy page after deployment.
const retiredPrivacyPage = path.join(output, 'privacy-policy-1f1c4eba');
fs.mkdirSync(retiredPrivacyPage, { recursive: true });
fs.writeFileSync(path.join(retiredPrivacyPage, 'index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex,follow"><link rel="canonical" href="https://sarkarijobsplus.com/privacy.html"><meta http-equiv="refresh" content="0;url=../../privacy.html"><title>Privacy policy | SarkariJobs+</title></head><body><p>This page has moved to our <a href="../../privacy.html">privacy policy</a>.</p></body></html>`);
console.log(`Generated ${jobUrls.length + admitUrls.length + resultUrls.length} individual detail pages and updated the sitemap index.`);
