import { Link, LiteVNA, values, best, at, worst, s1p, readS1p, csv, fileName, stamp } from './lite.js';
export const $ = id => document.getElementById(id); export const DEMO = new URLSearchParams(location.search).has('demo');
// Amateur bands, IARU region 1
export const BANDS = [['HF, 3–30 MHz', 3, 30], ['160 m', 1.81, 2], ['80 m', 3.5, 3.8], ['40 m', 7, 7.2], ['30 m', 10.1, 10.15], ['20 m', 14, 14.35], ['17 m', 18.068, 18.168],
  ['15 m', 21, 21.45], ['12 m', 24.89, 24.99], ['10 m', 28, 29.7], ['6 m', 50, 52], ['2 m', 144, 146], ['70 cm', 430, 440]];
// For the Filters tab: the same unit, one tab measuring at a time
export const shared = { vna: () => vna, lost: () => link?.closed, drop: t => disconnect(t), busy: () => busy || active, halt: () => { running = false; }, changed: () => {}, stop: () => {} };
let port, link, vna, busy = false, active = false, running = false, last = null, shown = [], view = null, mark = null, ref = null, limit = 2;
export const nl = (v, n) => Number.isFinite(v) ? v.toLocaleString('nl-NL', { minimumFractionDigits: n, maximumFractionDigits: n }) : '∞';
const short = v => v.toLocaleString('nl-NL', { maximumFractionDigits: 2 });
export const mhz = hz => nl(hz / 1e6, 3); export const swrText = v => v > 99 ? '> 99' : nl(v, 2);
const say = t => { $('status').textContent = t; };
export const fail = e => { $('error').textContent = e ? 'Fout: ' + (e.message || e) : ''; $('error').hidden = !e; };

BANDS.forEach((b, i) => $('band').add(new Option(b[0], i))); $('band').add(new Option('Eigen bereik', ''));
function pickBand() {
  const b = BANDS[$('band').value]; if (!b) return;
  const m = +$('band').value ? (b[2] - b[1]) / 2 : 0;          // half a band on each side, as on the unit: shows which way to go
  $('from').value = String(+(b[1] - m).toFixed(4)).replace('.', ','); $('to').value = String(+(b[2] + m).toFixed(4)).replace('.', ',');
}
function readRange() {
  const num = id => { const s = $(id).value.trim().replace(',', '.'); return /^\d+(\.\d+)?$/.test(s) ? Math.round(s * 1e6) : NaN; };
  const from = num('from'), to = num('to'), n = +$('points').value, b = BANDS[$('band').value];
  if (!(from >= 50000 && to <= 6.3e9 && to - from >= 1000)) throw new Error('kies een bereik tussen 0,05 en 6300 MHz, met Van lager dan Tot');
  const band = b && +$('band').value ? b : null;       // judged: the band itself, or a range of your own; not all of HF
  return { from, to, n, band, judge: band ? [band[1] * 1e6, band[2] * 1e6] : b ? null : [from, to] };
}

const NS = 'http://www.w3.org/2000/svg';
function el(tag, at, text) { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (text != null) e.textContent = text; $('chart').append(e); return e; }
let geo = null;
function draw() {
  const svg = $('chart'), W = svg.clientWidth, H = svg.clientHeight; if (!W) return;
  const top = +$('scale').value, L = 44, R = W - 12, T = 24, B = H - 30;
  svg.replaceChildren(); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); geo = null;
  let v = view; if (!v) { try { v = readRange(); } catch { return; } }
  const X = hz => L + (hz - v.from) / (v.to - v.from) * (R - L), Y = s => B - (Math.min(s, top * 1.2) - 1) / (top - 1) * (B - T);
  if (v.band) { const a = X(v.band[1] * 1e6), b = X(v.band[2] * 1e6); el('rect', { class: 'band', x: a, y: T, width: b - a, height: B - T }); el('text', { x: (a + b) / 2, y: T - 8, 'text-anchor': 'middle' }, v.band[0]); }
  const sy = { 2: .25, 3: .5, 5: 1, 10: 1 }[top];
  for (let s = 1; s <= top + 1e-9; s += sy) { el('line', { class: 'grid', x1: L, x2: R, y1: Y(s), y2: Y(s) }); el('text', { x: L - 8, y: Y(s) + 4, 'text-anchor': 'end' }, nl(s, sy % 1 ? (sy === .5 ? 1 : 2) : 0)); }
  const span = (v.to - v.from) / 1e6, raw = span / Math.max(2, W / 130), p = 10 ** Math.floor(Math.log10(raw)), sx = [1, 2, 5, 10].map(k => k * p).find(k => k >= raw), dec = Math.max(0, -Math.floor(Math.log10(sx) + 1e-9));
  for (let k = Math.ceil(v.from / 1e6 / sx - 1e-9); k * sx <= v.to / 1e6 + 1e-9; k++) { const x = X(k * sx * 1e6); el('text', { x, y: H - 8, 'text-anchor': x > R - 20 ? 'end' : x < L + 20 ? 'start' : 'middle' }, nl(k * sx, dec)); }
  if (limit < top) { el('line', { class: 'limit', x1: L, x2: R, y1: Y(limit), y2: Y(limit) }); el('text', { x: R - 4, y: Y(limit) - 6, 'text-anchor': 'end' }, 'SWR ' + short(limit)); }
  el('clipPath', { id: 'clip' }).innerHTML = `<rect x="${L}" y="${T}" width="${R - L}" height="${B - T + 2}"/>`;
  const path = (pts, cls) => pts.length > 1 && el('path', { class: cls, 'clip-path': 'url(#clip)', d: pts.map((q, i) => (i ? 'L' : 'M') + X(q.hz).toFixed(1) + ' ' + Y(values(q).swr).toFixed(1)).join('') });
  if (ref) path(ref.points.filter((q, i, a) => (a[i + 1] ?? q).hz >= v.from && (a[i - 1] ?? q).hz <= v.to), 'ref');
  const pts = shown.length > 1 ? shown : [];
  if (last && last.view === v && pts !== last.points) path(last.points.filter(q => !pts.length || q.hz >= pts.at(-1).hz), 'swr old');
  path(pts, 'swr');
  const all = last && last.view === v ? last.points : pts;
  if (!all.length) { el('text', { x: (L + R) / 2, y: (T + B) / 2, 'text-anchor': 'middle' }, vna ? 'Klik op Start meten' : 'Verbind eerst de LiteVNA'); $('tip').hidden = true; return; }
  const m = best(all); if (values(m).swr <= top) el('circle', { class: 'dot', cx: X(m.hz), cy: Y(values(m).swr), r: 5 });
  geo = { all, X, L, R, W };
  $('tip').hidden = mark == null;
  if (mark != null) {
    mark = Math.max(0, Math.min(all.length - 1, mark));
    const q = all[mark], z = values(q), x = X(q.hz);
    el('line', { class: 'cross', x1: x, x2: x, y1: T, y2: B }); if (z.swr <= top) el('circle', { class: 'dot', cx: x, cy: Y(z.swr), r: 4 });
    const o = ref && at(ref.points, q.hz);
    $('tip').textContent = `SWR ${swrText(z.swr)}${o ? ` (voor: ${swrText(values(o).swr)})` : ''}\n${mhz(q.hz)} MHz\nR ${nl(z.r, 1)} Ω\nX ${nl(z.x, 1)} Ω`;
    const w = $('tip').offsetWidth; $('tip').style.left = (x + 12 + w > W ? x - 12 - w : x + 12) + 'px';
  }
}
function put(id, now, was) { const e = $(id); e.textContent = now; if (ref) { const s = document.createElement('span'); s.className = 'was'; s.textContent = was ? 'voor: ' + was : ''; e.append(s); } }
function numbers(pts) {
  const i = pts.indexOf(best(pts)), m = pts[i], v = values(m), ok = k => pts[k] && values(pts[k]).swr <= limit;
  let a = i, b = i; while (ok(a - 1)) a--; while (ok(b + 1)) b++;
  const w = pts[b].hz - pts[a].hz, edge = a === 0 || b === pts.length - 1;
  return [swrText(v.swr), mhz(m.hz) + ' MHz', nl(v.r, 1) + ' Ω', nl(v.x, 1) + ' Ω', v.swr > limit ? 'nergens' : (edge ? '≥ ' : '') + (w < 1e6 ? nl(w / 1e3, 0) + ' kHz' : nl(w / 1e6, 2) + ' MHz')];
}
function figures() {
  $('l-bw').textContent = `SWR ${short(limit)} of lager`;
  $('legend').hidden = !ref; $('drop').hidden = !ref; if (ref) $('l-ref').textContent = 'Voor: ' + ref.label;
  if (!last) return;
  // "before" on the same frequencies as now, and only where it has them all
  const old = ref && last.points.map(p => at(ref.points, p.hz)), was = old && old.every(Boolean) ? numbers(old) : [];
  numbers(last.points).forEach((t, i) => put(['f-swr', 'f-hz', 'f-r', 'f-x', 'f-bw'][i], t, was[i]));
  const j = last.view.judge, w = j && worst(last.points, ...j);
  $('verdict').textContent = '';
  if (w) { const s = values(w).swr, where = last.view.band ? 'op ' + last.view.band[0] : 'in dit bereik';
    $('verdict').textContent = `${s <= limit ? '✓ Goed' : '✗ Niet goed'}: hoogste SWR ${where} is ${swrText(s)} bij ${mhz(w.hz)} MHz (grens ${short(limit)})`; }
  if ($('rows').closest('details').open) table();
}
function table() {
  $('rows').replaceChildren(...(last?.points ?? []).map(p => { const v = values(p), tr = document.createElement('tr');
    const o = ref && at(ref.points, p.hz);
    for (const t of [mhz(p.hz), swrText(v.swr), o ? swrText(values(o).swr) : '–', nl(v.r, 1), nl(v.x, 1), nl(v.rl, 1)]) tr.insertCell().textContent = t; return tr; }));
}
function buttons() {
  $('connect').textContent = vna ? 'Verbreken' : 'Verbinden'; $('connect').disabled = busy; $('go').disabled = !vna;
  $('go').textContent = running ? 'Stop' : 'Start meten'; $('save-s1p').disabled = $('save-csv').disabled = $('hold').disabled = !last; shared.changed();
}

async function connect(p) {
  busy = true; buttons(); fail();
  try {
    port = p; await port.open({ baudRate: 115200 });
    link = new Link(port); link.start();
    const v = new LiteVNA(link), info = await v.hello();
    say('Verbonden, klok controleren …');
    let clock; try { clock = await v.syncClock(); } catch { clock = 'none'; }
    vna = v;
    say(`Verbonden · accu ${nl(info.battery, 2)} V · ${{ ok: 'klok loopt gelijk', set: 'klok gelijkgezet', none: 'klok niet gecontroleerd' }[clock]}`);
  } catch (e) { await disconnect(); fail(e); }
  busy = false; buttons(); draw();
}
async function disconnect(text = 'Niet verbonden') {
  running = false; shared.stop(); const l = link, q = port; vna = link = port = null;
  if (l) await l.stop(); try { await q?.close(); } catch {}
  say(text); $('progress').textContent = ''; buttons(); draw();
}
async function measure() {
  const v = vna; active = running = true; changed = false; fail(); buttons();
  try {
    while (running && vna === v) {
      const r = readRange(), key = JSON.stringify(r); if (!view || view.key !== key) { view = { ...r, key }; mark = null; }
      const now = view; shown = [];
      const sw = await v.sweep(now.from, now.to, now.n, pts => { shown = pts; $('progress').textContent = `meten ${Math.round(pts.length / now.n * 100)}%`; draw(); }, () => !running || changed);
      if (changed) { changed = false; shown = []; continue; }
      if (sw) { last = { ...sw, view: now }; shown = sw.points; $('saved').textContent = ''; figures(); buttons(); draw(); }
    }
    if (vna === v) await v.release();
  } catch (e) { if (vna === v && link?.closed) await disconnect('Verbinding verbroken'); running = false; fail(e); }
  shown = []; active = running = false; $('progress').textContent = last ? 'gestopt' : ''; buttons(); draw();
}
let changed = false;
function rangeChanged() { if (running) { try { readRange(); fail(); changed = true; } catch (e) { fail(e); } } else { view = null; mark = null; draw(); } }

export function download(text, file) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = file; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
function save(ext) {
  if (!last) return;
  const name = $('name').value, text = ext === 's1p' ? s1p(last, name, DEMO) : csv(last);
  const file = (DEMO ? 'DEMO-' : '') + fileName(name, last.when, ext);
  download(text, file); $('saved').textContent = 'Opgeslagen in Downloads: ' + file;
}

// "Before": a sweep held here, or an S1P file
function setRef(r) { ref = r; figures(); draw(); }
$('hold').onclick = () => { if (last) setRef({ points: last.points, label: [$('name').value.trim(), stamp(last.when)].filter(Boolean).join(', ') }); };
$('drop').onclick = () => setRef(null); $('open').onclick = () => $('file').click();
$('file').onchange = async () => {
  const f = $('file').files[0]; $('file').value = ''; if (!f) return;
  try { if (f.size > 5e6) throw new Error('dit bestand is te groot'); const r = readS1p(await f.text()); fail(); setRef({ points: r.points, label: [r.name || f.name, r.when].filter(Boolean).join(', ') }); }
  catch (e) { fail(e); }
};

// Antenna profiles, kept in this browser
const KEY = 'litevna-profielen', FIELDS = ['from', 'to', 'points', 'limit', 'scale'];
function profiles() { try { const p = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(p) ? p.filter(x => x && typeof x.name === 'string' && FIELDS.every(k => typeof x[k] === 'string')) : []; } catch { return []; } }
function listProfiles(pick = '') {
  $('profile').replaceChildren(new Option('Geen', ''), ...profiles().map(p => new Option(p.name, p.name))); $('profile').value = pick; $('p-delete').hidden = !pick;
}
function setHint(p) { $('p-hint').hidden = !p?.set; $('p-hint').textContent = p?.set ? `Laad eerst op de LiteVNA de kalibratieset “${p.set}”. De app kan niet zien welke set erin staat.` : ''; }
$('profile').onchange = () => {
  const p = profiles().find(x => x.name === $('profile').value); $('p-delete').hidden = !p; setHint(p); if (!p) return;
  const b = BANDS.findIndex(x => x[0] === p.band); $('band').value = b < 0 ? '' : b;
  for (const k of FIELDS) $(k).value = p[k];
  $('p-name').value = p.name; $('p-set').value = p.set ?? ''; readLimit(); rangeChanged();
};
$('profiles').onsubmit = e => {
  e.preventDefault(); const name = $('p-name').value.trim();
  try {
    if (!name) throw new Error('geef het profiel eerst een naam'); readRange(); if (!readLimit()) return;
    const p = { name, set: $('p-set').value.trim(), band: BANDS[$('band').value]?.[0] ?? '' }; for (const k of FIELDS) p[k] = $(k).value;
    localStorage.setItem(KEY, JSON.stringify([...profiles().filter(x => x.name !== name), p].sort((a, b) => a.name.localeCompare(b.name, 'nl'))));
    fail(); listProfiles(name); setHint(p);
  } catch (e) { fail(e); }
};
$('p-delete').onclick = () => {
  const name = $('profile').value; if (!name || !confirm(`Profiel “${name}” verwijderen?`)) return;
  localStorage.setItem(KEY, JSON.stringify(profiles().filter(x => x.name !== name))); listProfiles(); setHint();
};
function readLimit() {
  const s = $('limit').value.trim().replace(',', '.'), v = +s;
  if (!/^\d+(\.\d+)?$/.test(s) || v < 1.05 || v > 10) { fail('de grens voor Goed moet tussen 1,05 en 10 liggen'); return false; }
  limit = v; fail(); figures(); draw(); return true;
}
$('limit').onchange = readLimit;

$('connect').onclick = async () => {
  if (vna) { busy = true; running = false; shared.stop(); buttons(); try { await vna.release(); } catch {} await disconnect(); busy = false; buttons(); return; }
  if (DEMO) return connect((await import('./demo.js')).demoPort());
  try { connect(await navigator.serial.requestPort({ filters: [{ usbVendorId: 0x04B4, usbProductId: 0x0008 }] })); }
  catch (e) { if (e.name !== 'NotFoundError') fail(e); }          // NotFoundError: the list was closed
};
$('range').onsubmit = e => { e.preventDefault(); if (active) running = false; else if (vna) measure(); };
$('band').onchange = () => { pickBand(); rangeChanged(); };
$('from').oninput = $('to').oninput = () => { $('band').value = ''; }; $('from').onchange = $('to').onchange = $('points').onchange = rangeChanged;
$('scale').onchange = draw; $('save').onsubmit = e => { e.preventDefault(); save('s1p'); }; $('save-csv').onclick = () => save('csv');
document.querySelector('details').ontoggle = table;
const svg = $('chart');
svg.onpointermove = svg.onpointerdown = e => { if (!geo) return; const x = e.clientX - svg.getBoundingClientRect().left, t = (x - geo.L) / (geo.R - geo.L); mark = Math.round(t * (geo.all.length - 1)); draw(); };
svg.onpointerleave = e => { if (e.pointerType === 'mouse') { mark = null; draw(); } };
svg.onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d && geo) { e.preventDefault(); mark = mark == null ? geo.all.indexOf(best(geo.all)) : mark + d; draw(); } };
svg.onblur = () => { mark = null; draw(); };
new ResizeObserver(draw).observe($('plot'));
$('band').value = 5; pickBand(); listProfiles(); figures(); $('demo').hidden = !DEMO; buttons(); draw();
if (!DEMO && !navigator.serial) { fail('deze browser kan geen USB-poort openen. Gebruik Chrome of Edge op een computer.'); $('connect').disabled = true; }
navigator.serial?.addEventListener('disconnect', e => { if (e.target === port) disconnect('Kabel losgehaald'); });
