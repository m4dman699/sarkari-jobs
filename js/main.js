/* SarkariJobs+ — Map interactions, ticker, job cards, countdowns */

// ---------- Text cleanup (fixes mojibake from scraped sources) ----------
function cleanText(s) {
  return String(s == null ? '' : s)
    .replace(/\uFFFD\?~/g, '\u2018')
    .replace(/\uFFFD\?T/g, '\u2019')
    .replace(/\uFFFD/g, '')
    .trim();
}

function escapeHTML(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

// ---------- State derivation ----------
// Many feed records carry state: "See linked notice" (the competitor passes
// could not read it), which left every per-state listing nearly empty. The
// state below is derived only from words already in the record — its stated
// state first, then the organisation name, then unambiguous commission
// abbreviations, then the title. Anything without a signal stays null and is
// never guessed into a state. Kept in sync with scraper/build-detail-pages.js
// and scraper/scrape.js (this file runs in the browser and cannot require them).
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
function derivedStateName(item) {
  const names = (typeof STATES !== 'undefined') ? Object.values(STATES).map(s => s.name) : [];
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
}
function stateTagHTML(item) {
  const st = derivedStateName(item);
  return st ? `<span class="tag tag-soft"><i class="tag-dot" aria-hidden="true"></i>${escapeHTML(st)}</span>` : '';
}

function officialURL(value) {
  try {
    const url = new URL(String(value || ''));
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch (_) {
    return null;
  }
}

// ---------- Inline India map: viewBox + hover tooltip + click + Delhi inset ----------
function wireState(el, data, tip) {
  el.classList.add('state-path');
  el.setAttribute('role', 'link');
  el.setAttribute('tabindex', '0');
  el.setAttribute('aria-label', `${data.name} — ${data.psc} — open job listings`);
  const showTip = e => {
    tip.innerHTML = `<b>📍 ${data.name}</b><small>${data.psc}</small>`;
    tip.style.left = Math.min(e.clientX + 18, window.innerWidth - 230) + 'px';
    tip.style.top = (e.clientY - 64) + 'px';
    tip.classList.add('show');
  };
  el.addEventListener('mouseenter', showTip);
  el.addEventListener('mousemove', showTip);
  el.addEventListener('mouseleave', () => tip.classList.remove('show'));
  el.addEventListener('click', () => {
    window.location.href = `state.html#${data.slug}`;
  });
  el.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      el.click();
    }
  });
}

function svgElMake(NS, tag, attrs) {
  const el = document.createElementNS(NS, tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  return el;
}

// Magnified bubble for tiny UTs (no dots — a proper zoom lens)
function addTinyStateInsets(svgEl, tip) {
  const NS = 'http://www.w3.org/2000/svg';
  const INSETS = [
    { focus: 'DL', ctx: ['HR', 'UP'] },
    { focus: 'SK', ctx: ['WB', '—'] }
  ];
  const b = svgEl.getBBox();
  let slot = 0;

  INSETS.forEach(({ focus, ctx }) => {
    const focusPath = svgEl.querySelector(`#IN-${focus}`);
    if (!focusPath) return;
    const data = STATES[focus];
    if (!data) return;

    const fb = focusPath.getBBox();
    const fcx = fb.x + fb.width / 2;
    const fcy = fb.y + fb.height / 2;

    // Lens position: top-left corner for Delhi, below it for Sikkim
    const R = Math.max(36, b.width * 0.068);
    const ix = b.x + R + b.width * 0.03;
    const iy = b.y + R + b.height * 0.02 + slot * (R * 2 + 34);

    const s = Math.min(((R * 1.05) / Math.max(fb.width, fb.height)) * 1.15, 7);
    const tf = `translate(${ix - s * fcx},${iy - s * fcy}) scale(${s})`;

    const g = svgElMake(NS, 'g', { class: 'map-inset' });
    g.appendChild(svgElMake(NS, 'circle', { cx: ix, cy: iy, r: R, class: 'inset-bg' }));

    const clipId = `inset-clip-${focus}`;
    const cp = svgElMake(NS, 'clipPath', { id: clipId });
    cp.appendChild(svgElMake(NS, 'circle', { cx: ix, cy: iy, r: R }));
    g.appendChild(cp);

    const inner = svgElMake(NS, 'g', { 'clip-path': `url(#${clipId})` });
    ctx.filter(c => c !== '—').forEach(code => {
      const src = svgEl.querySelector(`#IN-${code}`);
      if (!src) return;
      const clone = svgElMake(NS, 'path', {
        d: src.getAttribute('d'),
        class: 'inset-ctx',
        transform: tf
      });
      inner.appendChild(clone);
    });
    const focusClone = svgElMake(NS, 'path', {
      d: focusPath.getAttribute('d'),
      class: 'inset-focus',
      transform: tf
    });
    inner.appendChild(focusClone);
    g.appendChild(inner);

    g.appendChild(svgElMake(NS, 'circle', { cx: ix, cy: iy, r: R, class: 'inset-ring' }));
    g.appendChild(svgElMake(NS, 'text', {
      x: ix, y: iy + R + 16,
      'text-anchor': 'middle',
      class: 'inset-label'
    })).textContent = data.name.split(' ')[0];

    // Dashed leader from lens to the real location + small anchor ring there
    const ang = Math.atan2(fcy - iy, fcx - ix);
    g.appendChild(svgElMake(NS, 'line', {
      x1: ix + Math.cos(ang) * (R + 2),
      y1: iy + Math.sin(ang) * (R + 2),
      x2: fcx - Math.cos(ang) * 6,
      y2: fcy - Math.sin(ang) * 6,
      class: 'inset-leader'
    }));
    g.appendChild(svgElMake(NS, 'circle', { cx: fcx, cy: fcy, r: 4.5, class: 'inset-anchor' }));

    svgEl.appendChild(g);
    wireState(focusClone, data, tip);
    slot++;
  });
}

function initMap() {
  const host = document.getElementById('india-map');
  const svgEl = host && host.querySelector('svg');
  if (!svgEl) return;

  // SVG ships without viewBox — compute one from real geometry
  try {
    const b = svgEl.getBBox();
    svgEl.setAttribute('viewBox', `${b.x} ${b.y} ${b.width} ${b.height}`);
    svgEl.removeAttribute('width');
    svgEl.removeAttribute('height');
  } catch (_) { /* non-fatal */ }

  const tip = document.createElement('div');
  tip.className = 'state-tip';
  document.body.appendChild(tip);

  svgEl.querySelectorAll('path[id^="IN-"]').forEach(path => {
    const data = STATES[path.id.replace('IN-', '')];
    if (!data) return;
    wireState(path, data, tip);
  });

  try { addTinyStateInsets(svgEl, tip); } catch (_) { /* non-fatal */ }
}

// ---------- Render category cards ----------
function renderCategories(jobs = []) {
  const grid = document.getElementById('cat-grid');
  if (!grid) return;
  const categoryArt = {
    upsc: 'upsc',
    ssc: 'ssc',
    banking: 'banking',
    railways: 'railways',
    defence: 'defence',
    police: 'police',
    teaching: 'teaching',
    psu: 'it-technical',
    judiciary: 'judiciary',
    'state psc': 'upsc',
    central: 'employment'
  };
  const counts = new Map();
  jobs.forEach(job => {
    if (job.type && job.type !== 'job') return;
    const name = String(job.category || '').toLowerCase();
    counts.set(name, (counts.get(name) || 0) + 1);
  });
  grid.innerHTML = CATEGORIES.map(c => `
    <a class="cat-card" href="category.html#${encodeURIComponent(c.name.toLowerCase())}">
      <span class="cat-card-art" aria-hidden="true"><img src="assets/sector-art/${categoryArt[c.name.toLowerCase()] || 'employment'}.webp" alt="" loading="lazy" decoding="async"></span>
      <div class="ico">${categoryIconHTML(c.name)}</div>
      <h3>${escapeHTML(c.name)}</h3>
      <p>${escapeHTML(c.desc)}</p>
      <span class="count">${counts.get(c.name.toLowerCase()) || 0} in feed</span>
    </a>`).join('');
  const categoryCount = document.getElementById('category-count');
  if (categoryCount) categoryCount.textContent = String(CATEGORIES.length);
}

// Categories are themes rather than organizations, so use a consistent line-icon set.
const CATEGORY_ICON_PATHS = {
  UPSC: '<path d="M4 21h16M6 18h12M7 10v8m5-8v8m5-8v8M3 8l9-5 9 5v2H3z"/>',
  SSC: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4.5h6M8 10l1.5 1.5L12 9m2 2h3M8 16l1.5 1.5L12 15m2 2h3"/>',
  Banking: '<path d="M3 9h18L12 4 3 9zm2 2v7m4-7v7m6-7v7m4-7v7M3 21h18M2 18h20"/>',
  Railways: '<path d="M7 3h10a3 3 0 0 1 3 3v10a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V6a3 3 0 0 1 3-3zM4 12h16M8 7h.01M16 7h.01M8 16h8M8 20l-2 2m10-2 2 2"/>',
  Defence: '<path d="M12 3 20 6v5c0 5-3.4 8.3-8 10-4.6-1.7-8-5-8-10V6l8-3zM9 12l2 2 4-4"/>',
  Police: '<path d="M12 3 19 6v5c0 4.7-3 8-7 10-4-2-7-5.3-7-10V6l7-3z"/><path d="m12 7 1.1 2.3 2.5.4-1.8 1.8.4 2.5-2.2-1.2-2.2 1.2.4-2.5-1.8-1.8 2.5-.4L12 7z"/>',
  Teaching: '<path d="m2 9 10-5 10 5-10 5L2 9zM6 11v5c3.5 3 8.5 3 12 0v-5M22 9v6"/>',
  PSU: '<path d="M3 21V9h6v4h5V7h7v14H3zM6 12h1m-1 4h1m4 1h1m5-7h1m-1 4h1m-1 4h1M5 5h5V3"/>',
  Judiciary: '<path d="M12 4v16m-7 0h14M5 7h14M7 7l-4 7h8L7 7zm10 0-4 7h8l-4-7zM8 4h8"/>',
  'State PSC': '<path d="M4 21h16M6 18h12M7 10v8m5-8v8m5-8v8M3 8l9-5 9 5v2H3z"/><path d="M19 3v3m-1.5-1.5h3"/>',
  Central: '<path d="M3 21h18M5 18h14M7 10v8m5-8v8m5-8v8M3 8l9-5 9 5v2H3z"/><circle cx="12" cy="6.5" r="1"/>'
};

function categoryIconHTML(name) {
  const drawing = CATEGORY_ICON_PATHS[name] || CATEGORY_ICON_PATHS.Central;
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${drawing}</svg>`;
}

// ---------- Countdown helper ----------
function parseFeedDate(dateStr) {
  if (!dateStr || dateStr === 'TBA') return null;
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  const date = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]), 12)
    : new Date(dateStr);
  return isNaN(date) ? null : date;
}

function daysUntil(dateStr) {
  const d = parseFeedDate(dateStr);
  if (!d) return null;
  const today = new Date();
  const todayUTC = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const targetUTC = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((targetUTC - todayUTC) / 86400000);
}
function countdownBadge(d) {
  const n = daysUntil(d);
  if (n === null) return '<span class="countdown cd-ok">TBA</span>';
  if (n < 0)   return '<span class="countdown cd-crit">Closed</span>';
  if (n === 0) return '<span class="countdown cd-crit">Closes today</span>';
  if (n <= 7)  return `<span class="countdown cd-crit">${n}d left</span>`;
  if (n <= 21) return `<span class="countdown cd-warn">${n}d left</span>`;
  return `<span class="countdown cd-ok">${n}d left</span>`;
}

function fmtDate(d, opts = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!d) return 'TBA';
  const dt = parseFeedDate(d);
  return dt ? dt.toLocaleDateString('en-IN', opts) : d;
}

// Authority marks are matched on the organisation name, not the URL host: feeds
// routinely link a state portal or a republisher, so host matching shows the
// wrong logo — or a 404 favicon. This is the same list as scraper/org-marks.js,
// kept in sync by hand because this file runs in the browser and cannot require
// a CommonJS module.
const PORTAL_LOGOS = [
  [/\bUPSSSC\b|Uttar Pradesh Subordinate Service/i, 'portal-logos/upsssc.png'],
  [/\bUPESSC\b|Uttar Pradesh Education Service/i, 'portal-logos/upessc.jpg'],
  [/\bBPSC\b|Bihar Public Service/i, 'portal-logos/bpsc.png'],
  [/\bBSEB\b|Bihar School Examination/i, 'portal-logos/bseb.jpg'],
  [/State Bank of India|\bSBI\b/i, 'portal-logos/sbi.svg'],
  [/Central Selection Board of Constable|\bCSBC\b/i, 'portal-logos/csbc.png'],
  [/Sashastra Seema Bal|\bSSB\b/i, 'portal-logos/ssb.png'],
  [/High Court of Delhi|Delhi High Court/i, 'portal-logos/delhi-high-court.png'],
  [/\bBPSSC\b|Bihar Police Subordinate/i, 'portal-logos/bpssc.png'],
  [/Indian Bank/i, 'portal-logos/indian-bank.jpg'],
  [/\bOSSSC\b|Odisha Sub.?ordinate Staff Selection/i, 'portal-logos/osssc.png'],
  [/Central Industrial Security Force|\bCISF\b/i, 'portal-logos/cisf.png'],
  [/\bBHU\b|Banaras Hindu University/i, 'portal-logos/bhu.png'],
  [/Ministry of Home Affairs|\bMHA\b/i, 'portal-logos/mha.png'],
  [/\bAEES\b|Atomic Energy Education Society/i, 'portal-logos/aees.png'],
  [/Rojgar Sangam|Sewayojan/i, 'portal-logos/sewayojan.png'],
  [/\bRECPDCL\b|REC Power Development/i, 'portal-logos/recpdcl.png'],
  [/\bRPSC\b|Rajasthan Public Service/i, 'portal-logos/rpsc.png'],
  [/\bUPPSC\b|Uttar Pradesh Public Service/i, 'portal-logos/uppsc-official.png'],
  [/\bMPPSC\b|Madhya Pradesh Public Service/i, 'portal-logos/mppsc.png'],
  [/\bGPSC\b|Gujarat Public Service/i, 'portal-logos/gpsc.png'],
  [/\bHPSC\b|Haryana Public Service/i, 'portal-logos/hpsc.png'],
  [/\bTPSC\b|Tripura Public Service/i, 'portal-logos/tpsc-emblem.png'],
  [/\bHSSC\b|Haryana Staff Selection/i, 'portal-logos/hssc.png'],
  [/\bDSSSB\b|Delhi Subordinate Service/i, 'portal-logos/dsssb.png'],
  [/Manipur Public Service|MPSC\s+Manipur|Manipur\s+MPSC/i, 'portal-logos/manipur-mpsc.ico'],
  [/National Testing Agency|\bNTA\b/i, 'portal-logos/nta.png'],
  [/Rajasthan Staff Selection|RSSB|RSMSSB/i, 'portal-logos/rssb.png'],
  [/Madhya Pradesh Employee Selection|\bMPESB\b|Madhya Pradesh Vyapam|\bVyapam\b/i, 'portal-logos/mpesb.jpg'],
  [/\bUPSC\b|Union Public Service/i, 'portal-logos/upsc.png'],
  [/\bAPSC\b|Assam Public Service/i, 'portal-logos/apsc.png'],
  [/\bTNPSC\b|Tamil Nadu Public Service/i, 'portal-logos/tnpsc.png'],
  [/Mizoram Public Service|Mizoram\s+PSC/i, 'portal-logos/mizoram-psc.png'],
  [/\bRBI\b|Reserve Bank of India/i, 'portal-logos/rbi.png'],
  [/\bCBSE\b|Central Board of Secondary Education/i, 'portal-logos/cbse.png'],
  [/National Insurance Company|\bNICL\b/i, 'portal-logos/nicl.svg'],
  [/Airports Authority of India|\bAAI\b/i, 'portal-logos/aai.png'],
  [/Border Security Force|\bBSF\b/i, 'portal-logos/bsf.png'],
  [/Bank of Baroda|\bBOB\b/i, 'portal-logos/bob.png'],
  [/\bSSC\b|Staff Selection Commission/i, 'portal-logos/ssc.webp'],
  [/\bRRB\b|Railway Recruitment Board|Ministry of Railways/i, 'portal-logos/railways.png'],
  [/Supreme Court of India/i, 'portal-logos/supreme-court.ico'],
  [/\bIBPS\b|Institute of Banking Personnel/i, 'logos/ibps-logo.png'],
  [/Kendriya Vidyalaya|\bKVS\b/i, 'logos/kvs-logo.svg'],
  [/Indian Air Force|\bIAF\b/i, 'logos/indian-air-force-logo.png'],
  [/Indian Police Service|\bIPS\b/i, 'logos/indian-police-service-logo.png']
];

function portalMarkHTML(item) {
  const name = cleanText(item.organization || item.source || item.title);
  const words = name.match(/[A-Za-z0-9]+/g) || [];
  // Prefer a published acronym short enough for the badge, then two initials.
  const acronym = (name.match(/\b[A-Z]{2,6}\b/g) || [])
    .find(token => !/^(19|20)\d{2}$/.test(token) && token.length <= 4);
  const initials = (acronym || (words.length > 1
    ? words.slice(0, 2).map(word => word[0]).join('')
    : (words[0] || 'GO').slice(0, 2))).toUpperCase();
  const match = PORTAL_LOGOS.find(([pattern]) => pattern.test(name));
  // Each entry carries its own assets/ path, because a few marks sit in logos/.
  const logo = match ? `assets/${match[1]}` : '';
  let hue = 0;
  for (let i = 0; i < name.length; i++) hue = (hue * 31 + name.charCodeAt(i)) >>> 0;
  hue %= 360;
  return `<span class="portal-mark" aria-hidden="true"${logo ? '' : ` style="--mono-h:${hue}"`}>${logo ? `<img src="${escapeHTML(logo)}" alt="" loading="lazy" decoding="async" onerror="this.hidden=true">` : ''}<span class="portal-monogram" data-len="${(initials || 'GO').length}">${escapeHTML(initials || 'GO')}</span></span>`;
}

// ---------- Render job cards ----------
function jobCardHTML(j) {
  const close = j.lastDate || null;
  const exam = j.examDate || null;
  const n = daysUntil(close);
  const cls = n !== null && n >= 0 && n <= 7 ? 'crit'
            : n !== null && n >= 0 && n <= 21 ? 'warn' : '';
  const link = officialURL(j.publisher ? j.officialLink : j.link);
  return `
    <article class="job-card ${cls}">
      <div class="job-card-heading">${portalMarkHTML(j)}<h3>${escapeHTML(cleanText(j.title))}</h3></div>
      <div class="job-meta">
        <span class="tag saff">${escapeHTML(cleanText(j.category))}</span>
        ${stateTagHTML(j)}
        ${j.publisher
          ? `<span class="tag tag-soft">From ${escapeHTML(cleanText(j.publisher))}</span><span class="tag tag-soft"><i class="tag-dot" aria-hidden="true"></i>${escapeHTML(cleanText(j.organization || j.source))}</span>`
          : `<span class="tag tag-soft"><i class="tag-dot" aria-hidden="true"></i>${escapeHTML(cleanText(j.source))}</span>`}
      </div>
      ${j.openDate ? `<div class="dates"><span>Applications open: <b>${escapeHTML(fmtDate(j.openDate))}</b></span></div>` : ''}
      ${close ? `<div class="dates"><span>Form closes: <b>${escapeHTML(fmtDate(close))}</b></span>${countdownBadge(close)}</div>`
        : '<div class="dates"><span>Application deadline: <b>Check official notice</b></span></div>'}
      ${j.publishedDate ? `<div class="dates"><span>Posted: <b>${escapeHTML(fmtDate(j.publishedDate))}</b></span></div>` : ''}
      ${exam ? `<div class="dates"><span>Exam date: <b>${escapeHTML(fmtDate(exam))}</b></span></div>` : ''}
      ${link
        ? `<a class="btn btn-primary" href="${escapeHTML(link)}" target="_blank" rel="noopener nofollow"><span class="btn-label">Open official recruitment link ↗</span></a>`
        : '<span class="link-unavailable" aria-label="Official link unavailable">Official link not available yet</span>'}
      <a class="announcement-guide" href="job-details/${detailSlug(j)}/">View job details →</a>
    </article>`;
}

function announcementCardHTML(item) {
  if (!item.type || item.type === 'job') return jobCardHTML(item);
  const isAdmitCard = item.type === 'admit-card';
  const heading = isAdmitCard ? 'Admit card / hall ticket' : 'Result / merit list';
  const link = officialURL(item.publisher ? item.officialLink : item.link);
  const guidePath = item.detailPage || `job-details/${detailSlug(item)}/`;
  return `
    <article class="job-card announcement-card ${isAdmitCard ? 'admit-card' : 'result-card'}">
      <span class="tag saff">${heading}</span>
      <div class="job-card-heading">${portalMarkHTML(item)}<h3>${escapeHTML(cleanText(item.title))}</h3></div>
      <div class="job-meta">
        <span class="tag">${escapeHTML(cleanText(item.category))}</span>
        ${stateTagHTML(item)}
        ${item.publisher
          ? `<span class="tag tag-soft">From ${escapeHTML(cleanText(item.publisher))}</span><span class="tag tag-soft"><i class="tag-dot" aria-hidden="true"></i>${escapeHTML(cleanText(item.organization || item.source))}</span>`
          : `<span class="tag tag-soft"><i class="tag-dot" aria-hidden="true"></i>${escapeHTML(cleanText(item.source))}</span>`}
      </div>
      ${item.publishedDate ? `<div class="dates"><span>Published: <b>${escapeHTML(fmtDate(item.publishedDate))}</b></span></div>` : ''}
      ${item.resultDate ? `<div class="dates"><span>Result declared: <b>${escapeHTML(fmtDate(item.resultDate))}</b></span></div>` : ''}
      ${item.examDate ? `<div class="dates"><span>Exam date: <b>${escapeHTML(fmtDate(item.examDate))}</b></span></div>` : ''}
      ${item.detail && !item.publisher ? `<p class="announcement-detail">${escapeHTML(cleanText(item.detail))}</p>` : ''}
      ${link
        ? `<a class="btn btn-primary" href="${escapeHTML(link)}" target="_blank" rel="noopener nofollow"><span class="btn-label">Open official link ↗</span></a>`
        : '<span class="link-unavailable">Official link not available yet</span>'}
      <a class="announcement-guide" href="${escapeHTML(guidePath)}">Read the full details →</a>
    </article>`;
}

function detailSlug(item) {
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

let allAnnouncementItems = [];
let visibleAnnouncementCount = 12;
let announcementPageType = '';
let announcementPageGeneratedAt = '';
let announcementPagePartial = false;
// Hub search (?q) arriving from the homepage segmented search or from
// Google's sitelinks box. Empty means "show everything".
let hubSearchQuery = '';

function renderAnnouncementSections(items, generatedAt, partial = false) {
  announcementPageType = document.body.dataset.announcementType || '';
  announcementPageGeneratedAt = generatedAt;
  announcementPagePartial = partial;
  [
    { type: 'result', grid: 'results-grid', status: 'results-status', empty: 'No result links were found in the latest scrape.' },
    { type: 'admit-card', grid: 'admit-cards-grid', status: 'admit-cards-status', empty: 'No admit-card links were found in the latest scrape.' }
  ].forEach(section => {
    let matching = items.filter(item => item.type === section.type)
      .sort((a, b) => String(b.publishedDate || '').localeCompare(String(a.publishedDate || '')));
    const grid = document.getElementById(section.grid);
    const status = document.getElementById(section.status);
    const isFullListingPage = announcementPageType === section.type;
    const listingLimit = isFullListingPage ? 24 : 12;
    const queryNeedle = isFullListingPage && hubSearchQuery ? hubSearchQuery.toLowerCase() : '';
    if (queryNeedle) {
      matching = matching.filter(item =>
        `${item.title || ''} ${item.organization || ''} ${item.state || ''}`.toLowerCase().includes(queryNeedle));
    }
    if (isFullListingPage) {
      allAnnouncementItems = matching;
      visibleAnnouncementCount = listingLimit;
    }
    if (status) {
      if (queryNeedle) {
        status.innerHTML = matching.length
          ? `${matching.length} match${matching.length === 1 ? '' : 'es'} for “${escapeHTML(hubSearchQuery)}” · <a href="${window.location.pathname}">clear search</a>`
          : `No matches for “${escapeHTML(hubSearchQuery)}” in this feed · <a href="${window.location.pathname}">clear search</a>`;
      } else {
        status.textContent = matching.length
          ? `${isFullListingPage ? `Showing ${Math.min(visibleAnnouncementCount, matching.length)} of ${matching.length} listings · ` : `${matching.length} listings · `}${feedUpdatedLabel({ generatedAt })}${partial ? ' Some portals could not be reached.' : ''}`
          : section.empty;
      }
    }
    if (grid) grid.innerHTML = matching.length
      ? matching.slice(0, listingLimit).map(announcementCardHTML).join('')
      : `<p class="jobs-message">${escapeHTML(section.empty)} Check the relevant official board for updates.</p>`;
    if (isFullListingPage) {
      const more = document.getElementById('show-more-announcements');
      if (more) more.hidden = matching.length <= listingLimit;
    }
  });
}

function showMoreAnnouncements() {
  const section = announcementPageType === 'result'
    ? { grid: 'results-grid', status: 'results-status' }
    : { grid: 'admit-cards-grid', status: 'admit-cards-status' };
  const grid = document.getElementById(section.grid);
  if (!grid || !announcementPageType) return;
  visibleAnnouncementCount = Math.min(visibleAnnouncementCount + 24, allAnnouncementItems.length);
  grid.innerHTML = allAnnouncementItems.slice(0, visibleAnnouncementCount).map(announcementCardHTML).join('');
  const status = document.getElementById(section.status);
  if (status) {
    if (hubSearchQuery) {
      status.innerHTML = `Showing ${visibleAnnouncementCount} of ${allAnnouncementItems.length} matches for “${escapeHTML(hubSearchQuery)}” · <a href="${window.location.pathname}">clear search</a>`;
    } else {
      status.textContent = `Showing ${visibleAnnouncementCount} of ${allAnnouncementItems.length} listings · ${feedUpdatedLabel({ generatedAt: announcementPageGeneratedAt })}${announcementPagePartial ? ' Some portals could not be reached.' : ''}`;
    }
  }
  const more = document.getElementById('show-more-announcements');
  if (more) more.hidden = visibleAnnouncementCount >= allAnnouncementItems.length;
}

function renderJobList(list, gridId) {
  const grid = document.getElementById(gridId);
  if (!grid) return;
  grid.innerHTML = list.map(announcementCardHTML).join('');
}

let allJobs = [];
let searchQuery = '';
let showAllJobs = false;
// Chip-rail category filter (homepage jobs grid). Empty string = All.
let categoryFilter = '';
const categoryFilterLabel = () => (categoryFilter || '').replace(/\b\w/g, c => c.toUpperCase()) || 'All';

function renderCategoryChips(jobs = []) {
  const rail = document.getElementById('cat-chip-rail');
  if (!rail) return;
  const counts = new Map();
  jobs.forEach(job => {
    if (job.type && job.type !== 'job') return;
    const name = String(job.category || '').toLowerCase();
    if (!name) return;
    counts.set(name, (counts.get(name) || 0) + 1);
  });
  const top = CATEGORIES
    .map(c => ({ name: c.name.toLowerCase(), label: c.name, count: counts.get(c.name.toLowerCase()) || 0 }))
    .filter(c => c.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 9);
  const chip = (name, label, count) => `
    <button class="chip${name === categoryFilter ? ' is-active' : ''}" type="button"
      data-category="${escapeHTML(name)}" aria-pressed="${name === categoryFilter}">
      ${escapeHTML(label)} <b>${count.toLocaleString('en-IN')}</b>
    </button>`;
  rail.innerHTML = chip('', 'All', jobs.filter(job => !job.type || job.type === 'job').length)
    + top.map(c => chip(c.name, c.label, c.count)).join('');
}

function initCategoryChips() {
  const rail = document.getElementById('cat-chip-rail');
  if (!rail) return;
  rail.addEventListener('click', event => {
    const chip = event.target.closest('.chip');
    if (!chip) return;
    const name = chip.dataset.category || '';
    categoryFilter = name === categoryFilter ? '' : name;
    renderCategoryChips(allJobs);
    displayJobs();
    document.getElementById('jobs-heading')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

function setJobsMessage(message) {
  const grid = document.getElementById('jobs-grid');
  if (grid) grid.innerHTML = `<p class="jobs-message">${escapeHTML(message)}</p>`;
}

function feedUpdatedLabel(payload) {
  const generated = Date.parse(payload.generatedAt || '');
  if (!Number.isFinite(generated)) return 'Feed update time unavailable.';
  const date = new Date(generated);
  const ageDays = Math.floor((Date.now() - generated) / 86400000);
  const updated = date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  return ageDays > 1
    ? `Feed last updated ${updated}; the data may be out of date.`
    : `Feed updated ${updated}.`;
}

function matchingJobs(query) {
  const q = query.toLocaleLowerCase();
  return allJobs.filter(job => [job.title, job.category, job.state, job.source]
    .some(value => String(value || '').toLocaleLowerCase().includes(q)));
}

function displayJobs() {
  const grid = document.getElementById('jobs-grid');
  const heading = document.getElementById('jobs-heading');
  const more = document.getElementById('show-all-jobs');
  const status = document.getElementById('search-status');
  if (!grid) return;

  const query = searchQuery.trim();
  const category = categoryFilter.trim();
  let jobItems = allJobs.filter(job => !job.type || job.type === 'job');
  if (category) jobItems = jobItems.filter(job => String(job.category || '').toLowerCase() === category);
  let visible;
  if (query) {
    visible = matchingJobs(query).filter(job => !category || String(job.category || '').toLowerCase() === category);
    if (heading) heading.textContent = `Search results for “${query}”`;
    if (status) status.textContent = `${visible.length} matching notifications.`;
  } else {
    const validDated = jobItems.filter(job => {
      const days = daysUntil(job.lastDate);
      return days !== null && days >= 0;
    }).sort((a, b) => String(a.lastDate).localeCompare(String(b.lastDate)));
    const undated = jobItems.filter(job => !job.lastDate || daysUntil(job.lastDate) === null);
    const expired = jobItems.filter(job => daysUntil(job.lastDate) !== null && daysUntil(job.lastDate) < 0)
      .sort((a, b) => String(b.lastDate).localeCompare(String(a.lastDate)));
    const available = [...validDated, ...undated];
    visible = showAllJobs ? [...available, ...expired] : available.slice(0, 9);
    if (heading) heading.textContent = category
      ? `${categoryFilterLabel()} notifications`
      : showAllJobs ? 'All available notifications' : 'Available notifications';
    if (status) status.textContent = category
      ? `${jobItems.length} ${categoryFilterLabel().toLowerCase()} in the current feed.`
      : `${jobItems.length} job notifications in the current feed.`;
  }

  if (more) {
    more.hidden = Boolean(query) || showAllJobs || jobItems.length <= 9;
    more.textContent = `Show all ${jobItems.length.toLocaleString('en-IN')} job notifications →`;
  }

  if (!visible.length) {
    setJobsMessage(query ? 'No notifications match that search.' : category ? `No open notifications in ${categoryFilterLabel()} right now — check back after the next feed update.` : 'No notifications are available in the feed.');
    return;
  }
  renderJobList(visible, 'jobs-grid');
}

function initSearch() {
  const form = document.getElementById('job-search-form');
  const input = document.getElementById('job-search');
  if (!form || !input) return;
  // Segmented search target: Jobs filters this page (existing behaviour),
  // Results and Admit cards carry the query to their hub, which filters its
  // own grid from ?q — the same URL Google's sitelinks search box uses.
  let segment = 'jobs';
  const segments = form.querySelector('.search-segments');
  if (segments) {
    segments.addEventListener('click', event => {
      const seg = event.target.closest('.seg');
      if (!seg) return;
      segment = seg.dataset.seg || 'jobs';
      segments.querySelectorAll('.seg').forEach(node => {
        const active = node === seg;
        node.classList.toggle('is-active', active);
        node.setAttribute('aria-pressed', String(active));
      });
    });
  }
  const search = () => {
    const query = input.value.trim();
    if (segment === 'results') { window.location.href = `results.html${query ? `?q=${encodeURIComponent(query)}` : ''}`; return; }
    if (segment === 'admit') { window.location.href = `admit-cards.html${query ? `?q=${encodeURIComponent(query)}` : ''}`; return; }
    searchQuery = query;
    showAllJobs = false;
    displayJobs();
    document.getElementById('jobs')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  form.addEventListener('submit', event => {
    event.preventDefault();
    search();
  });
  input.addEventListener('input', () => {
    if (!input.value.trim() && searchQuery) {
      searchQuery = '';
      showAllJobs = false;
      displayJobs();
    }
  });
  document.getElementById('show-all-jobs')?.addEventListener('click', () => {
    showAllJobs = true;
    displayJobs();
  });
}

// Hub search entry: results.html and admit-cards.html receive ?q from the
// homepage segmented search — and from Google's sitelinks search box, whose
// SearchAction target already carries this parameter.
function readHubSearchFromURL() {
  try {
    hubSearchQuery = (new URLSearchParams(window.location.search).get('q') || '').trim().slice(0, 120);
  } catch {
    hubSearchQuery = '';
  }
}

function renderJobs() {
  fetch('data/jobs.json')
    .then(response => response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`)))
    .then(payload => {
      allJobs = Array.isArray(payload.jobs) ? payload.jobs : [];
      const jobCount = allJobs.filter(item => !item.type || item.type === 'job').length;
      const countEl = document.getElementById('feed-job-count');
      if (countEl) countEl.textContent = jobCount.toLocaleString('en-IN');
      const status = document.getElementById('jobs-status');
      if (status) status.textContent = `${jobCount.toLocaleString('en-IN')} jobs · ${allJobs.length - jobCount} results/admit cards · ${feedUpdatedLabel({ generatedAt: payload.jobsGeneratedAt || payload.generatedAt })}${payload.partial ? ' Some portals could not be reached this run.' : ''}`;
      renderCategories(allJobs);
      renderCategoryChips(allJobs);
      initCategoryChips();
      displayJobs();
      renderAnnouncementSections(allJobs, payload.generatedAt, payload.partial);
      renderTicker(allJobs, payload.jobsGeneratedAt || payload.generatedAt);
    })
    .catch(() => {
      const countEl = document.getElementById('feed-job-count');
      if (countEl) countEl.textContent = '—';
      const status = document.getElementById('jobs-status');
      if (status) status.textContent = 'The notifications feed could not be loaded. Showing the listings built into this page.';
      // The homepage ships server-rendered cards so that crawlers and readers
      // without JavaScript still get links. Replacing those grids with an error
      // message on a failed fetch would throw that away, so the message only
      // appears when there is nothing to fall back to.
      const jobsGrid = document.getElementById('jobs-grid');
      const hasBuiltCards = el => !!(el && el.querySelector('.announcement-card'));
      if (!hasBuiltCards(jobsGrid)) setJobsMessage('Could not load notifications. Please try again later.');
      renderCategories([]);
      const resultsGrid = document.getElementById('results-grid');
      const admitGrid = document.getElementById('admit-cards-grid');
      if (!hasBuiltCards(resultsGrid) && !hasBuiltCards(admitGrid)) renderAnnouncementSections([], null);
      const more = document.getElementById('show-all-jobs');
      if (more) more.hidden = true;
    });
}

// ---------- Ticker ----------
// Rotates through the soonest-closing job applications. Items are sorted by
// deadline (not feed order), de-duplicated by title, and stay visible as long
// as their stated last date is in the future — the previous 24h feed-age gate
// hid the strip for most of each day between scrapes.
function renderTicker(jobs = []) {
  const t = document.getElementById('ticker');
  const host = document.getElementById('closing-soon-marquee');
  if (!t && !host) return;
  const wrap = document.getElementById('ticker-wrap');
  const seen = new Set();
  const picked = [];
  const eligible = jobs
    .filter(job => !job.type || job.type === 'job')
    .map(job => ({ job, days: daysUntil(job.lastDate) }))
    .filter(entry => entry.days !== null && entry.days >= 0 && entry.days <= 21)
    .sort((a, b) => a.days - b.days);
  for (const { job, days } of eligible) {
    const title = cleanText(job.title);
    if (!title) continue;
    const key = title.toLowerCase().replace(/\s+/g, ' ').slice(0, 80);
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push({ job, days, title });
    if (picked.length >= 10) break;
  }
  if (!picked.length) {
    if (wrap) wrap.hidden = true;
    if (t) t.innerHTML = '';
    return;
  }
  const items = picked.map(({ job, days, title }) => ({
    href: `job-details/${detailSlug(job)}/`,
    title,
    when: days === 0
      ? 'Closes today'
      : `Closes ${fmtDate(job.lastDate, { day: 'numeric', month: 'short' })} · ${days}d left`,
  }));
  if (wrap) wrap.hidden = false;
  // Hand the items to the Magic UI Marquee component (mounted by the script
  // in index.html). It may not have loaded yet, so stash the items for it —
  // the React script reads window.__closingSoonItems on mount and also
  // exposes window.mountClosingSoon for later updates.
  window.__closingSoonItems = items;
  if (typeof window.mountClosingSoon === 'function') {
    window.mountClosingSoon(items);
    return;
  }
  // Fallback (CDN/Babel unavailable): plain duplicated strip using the
  // existing .ticker CSS animation, copy hidden from assistive tech.
  const itemHTML = ({ href, title, when }) =>
    `<span class="ticker-item"><a href="${escapeHTML(href)}"><b>${escapeHTML(title)}</b> ${escapeHTML(when)}</a></span>`;
  const group = items.map(itemHTML).join('');
  const duplicate = group.replaceAll('<a href=', '<a tabindex="-1" aria-hidden="true" href=');
  if (host) host.innerHTML = `<div class="ticker" id="ticker">${group}${duplicate}</div>`;
  const ft = document.getElementById('ticker');
  if (ft) {
    // Constant scroll speed (~110px/s) whatever the strip's width.
    requestAnimationFrame(() => {
      const half = ft.scrollWidth / 2;
      if (half > 0) ft.style.animationDuration = `${Math.min(90, Math.max(20, half / 110))}s`;
    });
  }
}

// ---------- Count-up hero stats ----------
function animateCounts() {
  document.querySelectorAll('[data-count]').forEach(el => {
    const target = parseInt(el.dataset.count, 10);
    if (isNaN(target)) return;
    const dur = 1400;
    const t0 = performance.now();
    const fmt = n => n.toLocaleString('en-IN') + (target >= 1000 ? '+' : '');
    const step = now => {
      const p = Math.min((now - t0) / dur, 1);
      el.textContent = fmt(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

// Hero/steps video motion contract (from the ThreeUI Sylva prompt verification list):
// pause when the tab is hidden or reduced motion is requested; resume otherwise.
document.addEventListener('DOMContentLoaded', () => {
  const motionVideos = document.querySelectorAll('.hero-video, .steps-journey-video');
  if (!motionVideos.length) return;
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const syncVideos = () => {
    motionVideos.forEach(video => {
      // The steps journey loop is decorative by explicit request: it pauses
      // only when the tab is hidden, not on reduced-motion.
      const reducePaused = video.classList.contains('hero-video') && motionQuery.matches;
      if (document.hidden || reducePaused) {
        video.pause();
      } else {
        video.play().catch(() => {});
      }
    });
  };
  syncVideos();
  document.addEventListener('visibilitychange', syncVideos);
  if (motionQuery.addEventListener) motionQuery.addEventListener('change', syncVideos);
});

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('[data-current-year]').forEach(el => { el.textContent = String(new Date().getFullYear()); });
  readHubSearchFromURL();
  initSearch();
  initMap();
  renderCategories([]);
  renderJobs();
  animateCounts();
  document.getElementById('show-more-announcements')?.addEventListener('click', showMoreAnnouncements);
});

// Play decorative loops only while on screen (saves data/battery).
document.addEventListener('DOMContentLoaded', () => {
  const loops = document.querySelectorAll('.method-loop, .steps-journey-video');
  if (!loops.length || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      const video = entry.target;
      if (entry.isIntersecting) video.play().catch(() => {});
      else video.pause();
    });
  }, { threshold: 0.15 });
  loops.forEach(video => io.observe(video));
});

// BorderGlow (React Bits): pointer-tracking edge glow + one sweep on entry.
// Port of BorderGlow.tsx logic (exact source saved in frontend-sheet/exact-prompts/reactbits-border-glow.txt).
document.addEventListener('DOMContentLoaded', () => {
  const cards = document.querySelectorAll('.border-glow-card');
  if (!cards.length) return;
  const centerOf = el => { const r = el.getBoundingClientRect(); return [r.width / 2, r.height / 2]; };
  const edgeProximity = (el, x, y) => {
    const [cx, cy] = centerOf(el);
    const dx = x - cx, dy = y - cy;
    let kx = Infinity, ky = Infinity;
    if (dx !== 0) kx = cx / Math.abs(dx);
    if (dy !== 0) ky = cy / Math.abs(dy);
    return Math.min(Math.max(1 / Math.min(kx, ky), 0), 1);
  };
  const cursorAngle = (el, x, y) => {
    const [cx, cy] = centerOf(el);
    const dx = x - cx, dy = y - cy;
    if (dx === 0 && dy === 0) return 0;
    let deg = Math.atan2(dy, dx) * (180 / Math.PI) + 90;
    if (deg < 0) deg += 360;
    return deg;
  };
  cards.forEach(card => {
    card.addEventListener('pointermove', e => {
      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left, y = e.clientY - rect.top;
      card.style.setProperty('--edge-proximity', (edgeProximity(card, x, y) * 100).toFixed(3));
      card.style.setProperty('--cursor-angle', cursorAngle(card, x, y).toFixed(3) + 'deg');
    });
  });
  const easeOutCubic = x => 1 - Math.pow(1 - x, 3);
  const easeInCubic = x => x * x * x;
  const animateValue = ({ start = 0, end = 100, duration = 1000, delay = 0, ease = easeOutCubic, onUpdate, onEnd }) => {
    const t0 = performance.now() + delay;
    let frame = 0;
    const tick = () => {
      const t = Math.min((performance.now() - t0) / duration, 1);
      onUpdate(start + (end - start) * ease(t));
      if (t < 1) frame = requestAnimationFrame(tick);
      else if (onEnd) onEnd();
    };
    const timer = setTimeout(() => { frame = requestAnimationFrame(tick); }, delay);
    return () => { clearTimeout(timer); cancelAnimationFrame(frame); };
  };
  const sweep = card => {
    const angleStart = 110, angleEnd = 465;
    card.classList.add('sweep-active');
    card.style.setProperty('--cursor-angle', angleStart + 'deg');
    animateValue({ duration: 500, onUpdate: v => card.style.setProperty('--edge-proximity', `${v}`) });
    animateValue({ ease: easeInCubic, duration: 1500, end: 50, onUpdate: v => {
      card.style.setProperty('--cursor-angle', `${(angleEnd - angleStart) * (v / 100) + angleStart}deg`);
    }});
    animateValue({ ease: easeOutCubic, delay: 1500, duration: 2250, start: 50, end: 100, onUpdate: v => {
      card.style.setProperty('--cursor-angle', `${(angleEnd - angleStart) * (v / 100) + angleStart}deg`);
    }});
    animateValue({ ease: easeInCubic, delay: 2500, duration: 1500, start: 100, end: 0,
      onUpdate: v => card.style.setProperty('--edge-proximity', `${v}`),
      onEnd: () => card.classList.remove('sweep-active') });
  };
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) { sweep(entry.target); io.unobserve(entry.target); }
      });
    }, { threshold: 0.35 });
    cards.forEach(card => io.observe(card));
  }
});

// SpotlightCard technique (React Bits): pointer-following radial highlight.
document.addEventListener('pointermove', e => {
  const card = e.target.closest && e.target.closest('.cat-card');
  if (!card) return;
  const r = card.getBoundingClientRect();
  card.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
  card.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
});

// Magic Card technique (Magic UI): track pointer for spotlight fill + border.
document.addEventListener('pointermove', e => {
  const card = e.target.closest && e.target.closest('.r-scattered-card, .admit-tilt');
  if (!card) return;
  const r = card.getBoundingClientRect();
  card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
  card.style.setProperty('--my', (e.clientY - r.top) + 'px');
});

// Scattered hero cards, different per page:
// Results stat — Number Ticker technique (Magic UI W2.8): count up on load.
document.querySelectorAll('.r-stat-number[data-count]').forEach(el => {
  const target = parseInt(el.dataset.count, 10) || 0;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const dur = 1500;
  let start = null;
  const step = t => {
    if (!start) start = t;
    const p = Math.min(1, (t - start) / dur);
    const eased = 1 - Math.pow(1 - p, 4);
    el.textContent = Math.round(target * eased);
    if (p < 1) requestAnimationFrame(step); else el.textContent = target;
  };
  el.textContent = '0';
  requestAnimationFrame(step);
});
// Admit stat — TiltedCard technique (React Bits W3.2): pointer tilt, fine pointers only.
if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
  document.querySelectorAll('.admit-tilt').forEach(card => {
    card.addEventListener('pointermove', e => {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      card.style.setProperty('--tilt-rx', ((0.5 - py) * 10).toFixed(2) + 'deg');
      card.style.setProperty('--tilt-ry', ((px - 0.5) * 12).toFixed(2) + 'deg');
    });
    card.addEventListener('pointerleave', () => {
      card.style.setProperty('--tilt-rx', '0deg');
      card.style.setProperty('--tilt-ry', '0deg');
    });
  });
}

// Admit pic1 — TiltedCard technique (React Bits W3.2, same port as guides
// sector cards): pointer tilt + glare tracking.
document.querySelectorAll('.rc-tilt').forEach(card => {
  card.addEventListener('pointermove', e => {
    const r = card.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    card.style.transform = 'rotateX(' + ((0.5 - py) * 10).toFixed(2) + 'deg) rotateY(' + ((px - 0.5) * 12).toFixed(2) + 'deg)';
    card.style.setProperty('--gx', (px * 100).toFixed(1) + '%');
    card.style.setProperty('--gy', (py * 100).toFixed(1) + '%');
    card.style.setProperty('--glare', '1');
  });
  card.addEventListener('pointerleave', () => {
    card.style.transform = '';
    card.style.setProperty('--glare', '0');
  });
});
// Admit pic2 — DirectionAwareHover (Aceternity W1.10): exact getDirection
// formula from the source; direction drives the image/text variant offsets.
document.querySelectorAll('.daw-wrap').forEach(wrap => {
  wrap.addEventListener('pointerenter', e => {
    const r = wrap.getBoundingClientRect();
    const w = r.width, h = r.height;
    const x = e.clientX - r.left - (w / 2) * (w > h ? h / w : 1);
    const y = e.clientY - r.top - (h / 2) * (h > w ? w / h : 1);
    const d = Math.round(Math.atan2(y, x) / 1.57079633 + 5) % 4;
    wrap.dataset.dir = ['top', 'right', 'bottom', 'left'][d] || 'left';
  });
});

// Steps revamp (slide-to-reveal):
// Journey — scroll-to-reveal stepper: Flowbite Stepper structure (S10) driven
// by the Aceternity Sticky Scroll progress logic (S2): scroll progress through
// the strip (not the whole section) maps to step units; connector bars fill
// and dots/titles activate as their unit is reached. Dots activate half a
// unit early so the final step completes while the strip is centred in view.
// On mobile (vertical stepper) each step activates as it enters the reading zone.
document.querySelectorAll('.fb-stepper').forEach(el => {
  const items = Array.from(el.querySelectorAll('li.fb-step'));
  const bars = Array.from(el.querySelectorAll('.fb-step-bar'));
  if (!items.length) return;
  el.classList.add('is-linked');
  let queued = false;
  const clamp01 = v => Math.min(1, Math.max(0, v));
  const update = () => {
    queued = false;
    const vh = window.innerHeight;
    if (window.matchMedia('(max-width: 639px)').matches) {
      items.forEach(li => {
        const on = li.getBoundingClientRect().top < vh * 0.72;
        li.classList.toggle('is-active', on);
        li.classList.toggle('is-done', on);
        li.classList.toggle('is-revealed', on);
      });
      bars.forEach(bar => bar.style.setProperty('--fill', '1'));
      return;
    }
    const r = el.getBoundingClientRect();
    const p = clamp01((vh * 0.85 - r.top) / (vh * 0.4));
    const units = p * (items.length - 1);
    items.forEach((li, i) => {
      li.classList.toggle('is-active', units >= i - 0.5);
      li.classList.toggle('is-done', units > i + 0.5);
      li.classList.toggle('is-revealed', units >= i - 0.35);
    });
    bars.forEach((bar, i) => {
      bar.style.setProperty('--fill', clamp01(units - i).toFixed(3));
    });
  };
  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  update();
});
// Results merit — AnimatedList (Magic UI): items spring in one by one on view.
document.querySelectorAll('.animated-list').forEach(list => {
  const items = list.querySelectorAll('.al-item');
  if (!items.length) return;

  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      io.disconnect();
      items.forEach((it, i) => window.setTimeout(() => it.classList.add('al-show'), i * 400));
    });
  }, { threshold: 0.25 });
  io.observe(list);
});
// Admit checklist — ScrollStack (React Bits): sticky slots, earlier cards
// scale down + dim as the next covers them (window-scroll config; the
// component smooth-scroll/snap options are left off).
document.querySelectorAll('[data-scroll-stack]').forEach(root => {
  const inner = root.querySelector('.scroll-stack__inner');
  if (!inner) return;
  const settings = { stackPosition: 0.15, itemStackDistance: 24, itemScale: 0.05, baseScale: 0.8, dimAmount: 0.2 };
  let frame = 0;
  const update = () => {
    frame = 0;
    const slots = Array.from(inner.querySelectorAll('[data-stack-slot]'));
    if (!slots.length) return;
    const vh = window.innerHeight;
    const stackTop = settings.stackPosition * vh;
    const offset = settings.itemStackDistance;
    const heights = slots.map(s => s.offsetHeight);
    const tops = slots.map(s => s.getBoundingClientRect().top);
    const depths = slots.map(() => 0);
    let lastCover = 0;
    for (let j = 1; j < slots.length; j++) {
      const pinBefore = stackTop + (j - 1) * offset;
      const start = pinBefore + heights[j - 1];
      const span = Math.max(1, start - pinBefore - offset);
      const cover = Math.min(1, Math.max(0, (start - tops[j]) / span));
      for (let i = 0; i < j; i++) depths[i] += cover;
      lastCover = cover;
    }
    slots.forEach((slot, i) => {
      const card = slot.querySelector('.scroll-stack-card');
      if (!card) return;
      const depth = depths[i];
      const scale = Math.max(Math.min(settings.baseScale, 1), 1 - depth * settings.itemScale);
      card.style.transform = depth < 0.0005 ? '' : 'perspective(1200px) rotateX(0deg) rotate(0deg) scale(' + scale.toFixed(4) + ')';
      card.style.setProperty('--scroll-stack-dim', (1 - Math.pow(1 - settings.dimAmount, depth)).toFixed(3));
    });
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  update();
});

// Journey titles — Text Generate Effect (Aceternity): split into words, then
// reveal each word (opacity/blur) with 0.2s stagger when the title scrolls in.
document.querySelectorAll('.fb-step-title').forEach(title => {
  const words = title.textContent.trim().split(/\s+/);
  if (!words.length) return;
  title.textContent = '';
  const spans = words.map(word => {
    const sp = document.createElement('span');
    sp.className = 'tg-word';
    sp.textContent = word + ' ';
    title.appendChild(sp);
    return sp;
  });
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      io.disconnect();
      spans.forEach((sp, idx) => window.setTimeout(() => sp.classList.add('tg-in'), idx * 200));
    });
  }, { threshold: 0.35 });
  io.observe(title);
});
