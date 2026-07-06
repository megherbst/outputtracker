const KG_PER_LB = 0.453592;
const STORAGE_KEY = 'zone2-rides';

const STARTER_RIDES = [
  { id: 's1', date: '2026-06-14', watts: 43, weightLbs: 201, type: 'zone2', duration: null, notes: '' },
  { id: 's2', date: '2026-06-21', watts: 52, weightLbs: 201, type: 'zone2', duration: null, notes: '' },
  { id: 's3', date: '2026-06-28', watts: 63, weightLbs: 201, type: 'zone2', duration: null, notes: '' },
  { id: 's4', date: '2026-07-04', watts: 63, weightLbs: 201, type: 'zone2', duration: null, notes: '' },
];

function loadRides() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(STARTER_RIDES));
      return STARTER_RIDES.slice();
    }
    const parsed = JSON.parse(raw);
    // backfill fields for rides saved before type/duration/notes existed
    return parsed.map((r) => ({
      type: 'zone2',
      duration: null,
      notes: '',
      ...r,
    }));
  } catch (e) {
    return STARTER_RIDES.slice();
  }
}

function saveRides(rides) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(rides));
}

function toWkg(watts, weightLbs) {
  const kg = weightLbs * KG_PER_LB;
  return watts / kg;
}

function fmt(n) {
  return n.toFixed(2);
}

let rides = loadRides().sort((a, b) => a.date.localeCompare(b.date));
let historyFilter = 'zone2';

function render() {
  rides.sort((a, b) => a.date.localeCompare(b.date));
  renderBigNumber();
  renderChart();
  renderHistory();
}

// Big number and trend chart always reflect Zone 2 only — that's the
// benchmark the podcast scale is based on, and mixing in hard efforts
// would make the trend meaningless.
function zone2Rides() {
  return rides.filter((r) => r.type !== 'hard');
}

function renderBigNumber() {
  const card = document.getElementById('bigNumberCard');
  const valueEl = document.getElementById('latestWkg');
  const metaEl = document.getElementById('latestMeta');
  const deltaWrap = document.getElementById('deltaWrap');
  const deltaAmt = document.getElementById('deltaAmt');

  const z2 = zone2Rides();
  if (z2.length === 0) {
    card.style.display = 'none';
    return;
  }
  card.style.display = 'block';
  const latest = z2[z2.length - 1];
  const latestWkg = toWkg(latest.watts, latest.weightLbs);
  const durText = latest.duration ? ` · ${latest.duration} min` : '';
  valueEl.innerHTML = `${fmt(latestWkg)}<span> W/kg</span>`;
  metaEl.textContent = `latest Zone 2 ride · ${latest.watts}W avg${durText}`;

  if (z2.length > 1) {
    const first = z2[0];
    const firstWkg = toWkg(first.watts, first.weightLbs);
    const delta = latestWkg - firstWkg;
    deltaWrap.style.display = 'block';
    deltaAmt.textContent = `${delta >= 0 ? '▲' : '▼'} ${fmt(Math.abs(delta))} W/kg`;
    deltaAmt.className = 'amt ' + (delta >= 0 ? 'up' : 'down');
  } else {
    deltaWrap.style.display = 'none';
  }
}

function renderChart() {
  const card = document.getElementById('chartCard');
  const svg = document.getElementById('chartSvg');
  svg.innerHTML = '';

  const z2 = zone2Rides();
  if (z2.length === 0) {
    card.style.display = 'none';
    return;
  }
  card.style.display = 'block';

  const W = 480, H = 220;
  const padL = 34, padR = 14, padT = 16, padB = 24;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const points = z2.map((r) => toWkg(r.watts, r.weightLbs));
  const yMax = Math.max(1.2, Math.max(...points) * 1.15);
  const yMin = 0;

  function xAt(i) {
    if (z2.length === 1) return padL + plotW / 2;
    return padL + (i / (z2.length - 1)) * plotW;
  }
  function yAt(v) {
    return padT + plotH - ((v - yMin) / (yMax - yMin)) * plotH;
  }

  const ns = 'http://www.w3.org/2000/svg';
  function el(tag, attrs) {
    const e = document.createElementNS(ns, tag);
    Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v));
    return e;
  }

  // gridlines
  [0, 0.25, 0.5, 0.75, 1].forEach((frac) => {
    const v = yMin + frac * (yMax - yMin);
    const y = yAt(v);
    svg.appendChild(el('line', { x1: padL, x2: W - padR, y1: y, y2: y, stroke: '#23282F', 'stroke-dasharray': '3,3' }));
    const label = el('text', { x: padL - 8, y: y + 3, fill: '#8A8579', 'font-size': '9', 'text-anchor': 'end', 'font-family': 'ui-monospace, monospace' });
    label.textContent = v.toFixed(1);
    svg.appendChild(label);
  });

  // reference line at 1.0 W/kg
  if (yMax >= 1.0) {
    const y1 = yAt(1.0);
    svg.appendChild(el('line', { x1: padL, x2: W - padR, y1: y1, y2: y1, stroke: '#4A5568', 'stroke-dasharray': '5,4' }));
    const refLabel = el('text', { x: W - padR, y: y1 - 5, fill: '#4A5568', 'font-size': '9', 'text-anchor': 'end', 'font-family': 'ui-monospace, monospace' });
    refLabel.textContent = 'untrained ~1.0';
    svg.appendChild(refLabel);
  }

  // line path
  const pathD = points.map((v, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAt(v)}`).join(' ');
  svg.appendChild(el('path', { d: pathD, fill: 'none', stroke: '#F4A340', 'stroke-width': '2.5' }));

  // dots + x labels
  points.forEach((v, i) => {
    svg.appendChild(el('circle', { cx: xAt(i), cy: yAt(v), r: 4, fill: '#F4A340' }));
    const xLabel = el('text', { x: xAt(i), y: H - 6, fill: '#8A8579', 'font-size': '9', 'text-anchor': 'middle', 'font-family': 'ui-monospace, monospace' });
    xLabel.textContent = `#${i + 1}`;
    svg.appendChild(xLabel);
  });
}

function renderHistory() {
  const list = document.getElementById('historyList');
  list.innerHTML = '';

  const filtered = rides.filter((r) => {
    if (historyFilter === 'all') return true;
    if (historyFilter === 'hard') return r.type === 'hard';
    return r.type !== 'hard'; // zone2 (default/legacy)
  });

  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = historyFilter === 'hard'
      ? 'No hard efforts logged yet.'
      : 'No rides logged yet.';
    list.appendChild(empty);
    return;
  }

  filtered.slice().reverse().forEach((r) => {
    const row = document.createElement('div');
    row.className = 'history-row';
    const isHard = r.type === 'hard';
    const durText = r.duration ? `${r.duration}m` : '—';
    row.innerHTML = `
      <span class="tag ${isHard ? 'hard' : 'zone2'}">${isHard ? 'Hard' : 'Z2'}</span>
      <div class="date">${r.date}</div>
      <div class="watts">${r.watts}W <span class="lb">/ ${r.weightLbs}lb</span></div>
      <div class="duration">${durText}</div>
      <div class="wkg">${fmt(toWkg(r.watts, r.weightLbs))} W/kg</div>
      <button aria-label="Remove entry" data-id="${r.id}">×</button>
    `;
    row.querySelector('button').addEventListener('click', () => {
      rides = rides.filter((x) => x.id !== r.id);
      saveRides(rides);
      render();
    });
    list.appendChild(row);
  });
}

// form handling
document.getElementById('date').valueAsDate = new Date();

// ride-type toggle (log form)
document.getElementById('typeToggle').addEventListener('click', (e) => {
  const btn = e.target.closest('.type-btn');
  if (!btn) return;
  document.querySelectorAll('#typeToggle .type-btn').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('rideType').value = btn.dataset.type;
});

// history filter toggle
document.getElementById('filterToggle').addEventListener('click', (e) => {
  const btn = e.target.closest('.type-btn');
  if (!btn) return;
  document.querySelectorAll('#filterToggle .type-btn').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  historyFilter = btn.dataset.filter;
  renderHistory();
});

document.getElementById('rideForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const errorEl = document.getElementById('formError');
  errorEl.style.display = 'none';

  const date = document.getElementById('date').value;
  const watts = parseFloat(document.getElementById('watts').value);
  const weightLbs = parseFloat(document.getElementById('weight').value);
  const durationRaw = document.getElementById('duration').value;
  const duration = durationRaw ? parseFloat(durationRaw) : null;
  const notes = document.getElementById('notes').value.trim();
  const type = document.getElementById('rideType').value;

  if (!date) { errorEl.textContent = 'Pick a date.'; errorEl.style.display = 'block'; return; }
  if (!watts || watts <= 0) { errorEl.textContent = 'Enter a valid average watts number.'; errorEl.style.display = 'block'; return; }
  if (!weightLbs || weightLbs <= 0) { errorEl.textContent = 'Enter a valid weight.'; errorEl.style.display = 'block'; return; }
  if (type === 'zone2' && duration !== null && duration < 15) {
    errorEl.textContent = 'Under 15 min, warm-up ramping can skew the average — consider logging steady-state minutes only, or log this as a hard effort.';
    errorEl.style.display = 'block';
    return;
  }

  rides.push({ id: `r-${Date.now()}`, date, watts, weightLbs, type, duration, notes });
  saveRides(rides);
  document.getElementById('watts').value = '';
  document.getElementById('duration').value = '';
  document.getElementById('notes').value = '';
  render();
});

render();

// service worker registration
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}

// install prompt (Android/desktop Chrome; iOS Safari has no prompt, users add via Share sheet)
let deferredPrompt;
const banner = document.getElementById('installBanner');
const installBtn = document.getElementById('installBtn');

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  banner.style.display = 'flex';
});

installBtn?.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  banner.style.display = 'none';
});

window.addEventListener('appinstalled', () => {
  banner.style.display = 'none';
});
