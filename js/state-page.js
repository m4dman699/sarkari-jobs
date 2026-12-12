/* SarkariJobs+ — dynamic state detail page (#<slug>) */

function slugToKey(slug) {
  return Object.keys(STATES).find(k => STATES[k].slug === slug);
}

function sortByDeadline(list) {
  const upcoming = list.filter(j => daysUntil(j.lastDate) !== null && daysUntil(j.lastDate) >= 0)
    .sort((a,b) => String(a.lastDate).localeCompare(String(b.lastDate)));
  const undated = list.filter(j => daysUntil(j.lastDate) === null);
  const expired = list.filter(j => daysUntil(j.lastDate) !== null && daysUntil(j.lastDate) < 0)
    .sort((a,b) => String(b.lastDate).localeCompare(String(a.lastDate)));
  return [...upcoming, ...undated, ...expired];
}

// Central fallback, clearly labelled: only used when a state has no
// derivable listings at all in the feed.
function fillCentralFallback(jobs, s, generatedAt) {
  const national = jobs.filter(j => (!j.type || j.type === 'job') && derivedStateName(j) === 'All India');
  document.getElementById('jobs-heading').textContent =
    'Central notifications open to ' + s.name + ' candidates';
  setFeedStatus(generatedAt, Math.min(national.length, 6));
  fillGrid(national.slice(0, 6));
}

function fillGrid(list) {
  const grid = document.getElementById('state-jobs-grid');
  if (!list.length) {
    grid.innerHTML = '<p class="jobs-message">No matching notifications are available in the feed right now.</p>';
    return;
  }
  grid.innerHTML = sortByDeadline(list).map(jobCardHTML).join('');
}

function setFeedStatus(generatedAt, count) {
  const status = document.getElementById('jobs-feed-status');
  if (!status) return;
  const updated = generatedAt ? new Date(generatedAt) : null;
  const date = updated && !Number.isNaN(updated.getTime())
    ? updated.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
    : 'date unavailable';
  status.textContent = `${count} listings · feed refreshed ${date}`;
}

function renderStatePage() {
  // hash-based routing (survives clean-URL redirects); fall back to ?s=
  const slug = window.location.hash.slice(1) ||
    new URLSearchParams(window.location.search).get('s') || '';
  // No fragment means the server-rendered grouped index is the page.
  if (!slug) return;
  const key = slugToKey(slug);
  // Unknown slug: keep the full index rather than blanking the page.
  if (!key) return;

  document.getElementById('state-static').hidden = true;
  document.getElementById('state-dynamic').hidden = false;

  const s = STATES[key];
  document.title = `${s.name} Government Jobs ${new Date().getFullYear()} — ${s.psc} Notifications | SarkariJobs+`;
  document.getElementById('state-title').textContent = `${s.name} Government Jobs`;
  document.getElementById('state-psc').textContent = `🏛️ ${s.psc}`;
  document.getElementById('state-desc').textContent = s.desc ||
    `Recruitment notifications from ${s.psc} and state-level boards, with available form deadlines, exam dates and official links.`;

  // Priority: main feed filtered by derived state (derivedStateName in
  // main.js — most records carry state:"See linked notice", so an exact
  // match against the raw field found almost nothing) → per-state file →
  // clearly-labelled central jobs. Never mismatched filler.
  const renderOwn = (list, generatedAt) => {
    document.getElementById('jobs-heading').textContent = `${s.name} notifications`;
    setFeedStatus(generatedAt, list.length);
    fillGrid(list);
  };
  fetch('data/jobs.json')
    .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
    .then(feed => {
      const jobs = feed.jobs || [];
      const own = jobs.filter(j => (!j.type || j.type === 'job') && derivedStateName(j) === s.name);
      if (own.length) {
        renderOwn(own, feed.generatedAt);
        return;
      }
      return fetch(`data/states/${s.slug}.json`)
        .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
        .then(p => {
          const stateJobs = (p.jobs || []).filter(job => !job.type || job.type === 'job');
          if (stateJobs.length) renderOwn(stateJobs, p.generatedAt);
          else fillCentralFallback(jobs, s, feed.generatedAt);
        })
        .catch(() => fillCentralFallback(jobs, s, feed.generatedAt));
    })
    .catch(() =>
      fetch(`data/states/${s.slug}.json`)
        .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
        .then(p => {
          const stateJobs = (p.jobs || []).filter(job => !job.type || job.type === 'job');
          if (stateJobs.length) renderOwn(stateJobs, p.generatedAt);
          else {
            document.getElementById('jobs-heading').textContent = 'Notifications unavailable';
            fillGrid([]);
          }
        })
        .catch(() => {
          document.getElementById('jobs-heading').textContent = 'Notifications unavailable';
          fillGrid([]);
        })
    );
}

document.addEventListener('DOMContentLoaded', renderStatePage);
