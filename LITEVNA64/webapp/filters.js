// The Filters tab: design a low-pass filter, and lay the measured S21 over it.
// GPL v3 or later, like DipStick.
import { $, DEMO, BANDS, nl, mhz, swrText, fail, download, shared } from './app.js';
import { CORES, design, curve, dB, judge, spread, checkThru, against, s2p, nH, wire, fits, response } from './filter.js';
import { values, fileName, stamp } from './lite.js';
const KEY = 'litevna-filter', LIST = BANDS.slice(1, 11);       // 160 m to 10 m and 6 m
const CORE = { '160 m': 'T50-2', '80 m': 'T37-2', '40 m': 'T37-2' };
let parts = [], proposal = [], busy = false, running = false, changed = false, thru = null, last = null, shown = [], view = null, mark = null, geo = null, lim = { loss: 1, supp: 40 };
const band = () => { const b = LIST[$('x-band').value]; return { name: b[0], lo: b[1] * 1e6, hi: b[2] * 1e6 }; }, core = () => $('x-core').value;
LIST.forEach((b, i) => $('x-band').add(new Option(b[0], i))); Object.keys(CORES).forEach(c => $('x-core').add(new Option(c)));
// From well below the band to past the third harmonic
function range() { const b = band(), n = +$('x-points').value, from = Math.max(1e5, Math.floor(b.lo * .07 / 1e5) * 1e5), to = Math.ceil(b.hi * 4.2 / 1e6) * 1e6; return { from, to, n, b, key: [from, to, n].join() }; }
const grid = (r, n = 601) => [...Array(n).keys()].map(i => r.from + (r.to - r.from) * i / (n - 1));
const num = id => { const s = $(id).value.trim().replace(',', '.'); return /^\d+(\.\d+)?$/.test(s) ? +s : NaN; };
const minus = (v, n) => nl(v, n).replace('-', '−'), db = v => v == null ? '–' : minus(v, Math.abs(v) < 10 ? 2 : 1) + ' dB';

const NS = 'http://www.w3.org/2000/svg';
const el = (to, tag, a, text) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (text != null) e.textContent = text; $(to).append(e); return e; };
function scheme() {
  $('x-scheme').replaceChildren(); const n = (parts.length + 1) / 2, step = 480 / (n - 1), x = i => 120 + i * step, y = 50, s = 'x-scheme', label = (v, i) => i % 2 ? `${v} wdg` : `${nl(v, v % 1 ? 1 : 0)} pF`;
  $(s).setAttribute('aria-label', 'Schema: ' + parts.map((v, i) => (i % 2 ? `spoel L${i + 1} in de lijn, ` : `condensator C${i + 1} naar massa, `) + label(v, i)).join('; '));
  el(s, 'path', { d: `M60 ${y}H120M600 ${y}H660M60 140H660` }); el(s, 'text', { x: 4, y: y + 5, class: 'soft' }, 'Poort 1'); el(s, 'text', { x: 668, y: y + 5, class: 'soft' }, 'Poort 2'); el(s, 'text', { x: 4, y: 145, class: 'soft' }, 'Massa');
  parts.forEach((v, i) => {
    const k = i >> 1, a = x(k);
    if (i % 2) { const r = 10, m = a + step / 2 - 4 * r; el(s, 'path', { d: `M${a} ${y}H${m}` + `a${r} ${r} 0 0 1 ${2 * r} 0`.repeat(4) + `H${a + step}` }); el(s, 'text', { x: a + step / 2, y: y - 20, 'text-anchor': 'middle' }, `L${i + 1}  ${label(v, i)}`); }
    else { el(s, 'path', { d: `M${a} ${y}V88M${a - 14} 88H${a + 14}M${a - 14} 98H${a + 14}M${a} 98V140` }); el(s, 'text', { x: a + 8, y: 122 }, `C${i + 1}`); el(s, 'text', { x: a, y: 161, 'text-anchor': 'middle' }, label(v, i)); }
  });
}
function partTable() {
  $('x-parts').replaceChildren(...parts.map((v, i) => {
    const tr = document.createElement('tr'), L = i % 2, inp = document.createElement('input'), c = tr.insertCell(); c.textContent = (L ? 'L' : 'C') + (i + 1);
    inp.value = String(v).replace('.', ','); inp.inputMode = 'decimal'; inp.autocomplete = 'off'; inp.setAttribute('aria-label', L ? `Windingen L${i + 1}` : `C${i + 1} in pF`);
    inp.onchange = () => {
      const q = +inp.value.trim().replace(',', '.'), good = L ? Number.isInteger(q) && q >= 1 && q <= 99 : q >= 1 && q <= 100000;
      if (!good) { fail(L ? 'vul een heel aantal windingen in, van 1 tot 99' : 'vul een waarde in van 1 tot 100.000 pF'); inp.value = String(parts[i]).replace('.', ','); return; }
      fail(); parts[i] = q; designed();
    };
    const d = tr.insertCell(); d.append(inp, L ? 'windingen' : 'pF'); tr.insertCell().textContent = ''; tr.insertCell().textContent = ''; return tr;
  }));
}
// After any change to the parts
function designed() {
  const b = band(), c = core();
  parts.forEach((v, i) => { if (i % 2) { const r = $('x-parts').rows[i].cells; r[2].textContent = nl(nH(v, c) / 1000, 2) + ' µH'; r[3].textContent = wire(v, c) + ' cm'; } });
  const s = spread(parts, c, b.lo, b.hi), tight = parts.some((v, i) => i % 2 && !fits(v, c));
  $('x-note').textContent = `Condensatoren: C0G/NP0, 100 V. Spoelen: ${c} met 0,4 mm lakdraad; elke keer door het gat is één winding. Met onderdelen die 5% afwijken blijft de 2e harmonische minstens ${nl(s.h2, 0)} dB onderdrukt en de SWR hoogstens ${nl(s.swr, 1)}.` + (tight ? ' Let op: deze windingen passen niet in één laag op deze kern. Kies een grotere.' : '');
  $('x-reset').hidden = parts.join() === proposal.join(); scheme(); figures(); draw(); keep();
}
function propose(own) {
  const b = band(); proposal = design({ lo: b.lo, hi: b.hi, order: +$('x-order').value, series: $('x-series').value, core: core() });
  parts = own?.length === proposal.length ? [...own] : [...proposal]; partTable(); designed();
}
function keep() { try { localStorage.setItem(KEY, JSON.stringify({ band: band().name, order: $('x-order').value, series: $('x-series').value, core: core(), parts })); } catch {} }
function restore() {
  $('x-band').value = LIST.findIndex(b => b[0] === '20 m'); $('x-core').value = 'T37-6';
  try {
    const k = JSON.parse(localStorage.getItem(KEY)), i = LIST.findIndex(b => b[0] === k.band);
    if (i < 0 || !['5', '7'].includes(k.order) || !['E12', 'E24'].includes(k.series) || !CORES[k.core] || !Array.isArray(k.parts) || !k.parts.every((v, j) => v >= 1 && v <= (j % 2 ? 99 : 1e5) && (!(j % 2) || Number.isInteger(v)))) return;
    $('x-band').value = i; $('x-order').value = k.order; $('x-series').value = k.series; $('x-core').value = k.core; return k.parts;
  } catch {}
}

const current = () => { const r = range(); return view?.key === r.key && view.b.name === r.b.name ? view : r; };
const ready = r => thru?.key === r.key;
function draw() {
  const svg = $('x-chart'), W = svg.clientWidth, H = svg.clientHeight; if (!W) return;
  const v = current(), bottom = +$('x-scale').value, top = bottom > 5 ? 5 : .5, L = 48, R = W - 12, T = 24, B = H - 30, s = 'x-chart';
  svg.replaceChildren(); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const X = hz => L + (hz - v.from) / (v.to - v.from) * (R - L), Y = d => T + (top - Math.max(-bottom - 20, Math.min(top + 20, d))) / (top + bottom) * (B - T);
  [v.b.name, '2e', '3e'].forEach((t, i) => { const a = X(v.b.lo * (i + 1)), b = X(v.b.hi * (i + 1)); el(s, 'rect', { class: i ? 'harm' : 'band', x: a, y: T, width: Math.max(3, b - a), height: B - T }); el(s, 'text', { x: (a + b) / 2, y: T - 8, 'text-anchor': 'middle' }, t); });
  const sy = { 5: 1, 40: 10, 80: 20, 100: 20 }[bottom];
  for (let d = 0; d >= -bottom; d -= sy) { el(s, 'line', { class: 'grid', x1: L, x2: R, y1: Y(d), y2: Y(d) }); el(s, 'text', { x: L - 8, y: Y(d) + 4, 'text-anchor': 'end' }, minus(d, 0)); }
  const span = (v.to - v.from) / 1e6, raw = span / Math.max(2, W / 75), p = 10 ** Math.floor(Math.log10(raw)), sx = [1, 2, 5, 10].map(k => k * p).find(k => k >= raw), dec = Math.max(0, -Math.floor(Math.log10(sx) + 1e-9));
  for (let k = Math.ceil(v.from / 1e6 / sx - 1e-9); k * sx <= v.to / 1e6 + 1e-9; k++) { const x = X(k * sx * 1e6); el(s, 'text', { x, y: H - 8, 'text-anchor': x > R - 20 ? 'end' : x < L + 20 ? 'start' : 'middle' }, nl(k * sx, dec)); }
  el(s, 'clipPath', { id: 'x-clip' }).innerHTML = `<rect x="${L}" y="${T}" width="${R - L}" height="${B - T}"/>`;
  const path = (pts, cls) => pts.length > 1 && el(s, 'path', { class: cls, 'clip-path': 'url(#x-clip)', d: pts.map((q, i) => (i ? 'L' : 'M') + X(q.hz).toFixed(1) + ' ' + Y(dB(q)).toFixed(1)).join('') });
  path(curve(parts, core(), grid(v)), 'ref');
  // What is measured now, over what is left of the sweep before it
  const now = shown.length > 1 ? (ready(v) ? against(shown, thru.points) ?? shown : shown) : [], old = last?.view === v ? last.points : [];
  if (old.length && now.length < old.length) path(old.filter(q => !now.length || q.hz >= now.at(-1).hz), now.length ? 'swr old' : 'swr');
  path(now, 'swr');
  const all = old.length ? old : now.length ? now : curve(parts, core(), grid(v, v.n)); geo = { all, L, R };
  $('x-tip').hidden = mark == null;
  if (mark != null) {
    mark = Math.max(0, Math.min(all.length - 1, mark)); const q = all[mark], x = X(q.hz), plan = curve(parts, core(), [q.hz])[0], real = old.length || now.length;
    el(s, 'line', { class: 'cross', x1: x, x2: x, y1: T, y2: B }); if (real && dB(q) > -bottom && dB(q) < top) el(s, 'circle', { class: 'dot', cx: x, cy: Y(dB(q)), r: 4 });
    $('x-tip').textContent = `${mhz(q.hz)} MHz\n` + (real ? `Gemeten ${minus(dB(q), 1)} dB\n` : '') + `Ontwerp ${minus(dB(plan), 1)} dB` + (real ? `\nSWR ${swrText(values(q).swr)}` : '');
    const w = $('x-tip').offsetWidth; $('x-tip').style.left = (x + 12 + w > W ? x - 12 - w : x + 12) + 'px';
  }
}
function figures() {
  const v = current(), b = v.b, plan = judge(curve(parts, core(), grid(v)), b.lo, b.hi), m = last?.view === v ? judge(last.points, b.lo, b.hi) : null;
  const edge = e => e == null ? '–' : mhz(e) + ' MHz', put = (id, f, k) => { const e = $(id), w = document.createElement('span'); e.textContent = m ? f(m[k]) : '–'; w.className = 'was'; w.textContent = 'ontwerp: ' + f(plan[k]); e.append(w); };
  const mid = k => nl(k * b.lo / 1e6, 1) + '–' + nl(k * b.hi / 1e6, 1) + ' MHz'; $('x-l-h2').textContent = '2e harmonische, ' + mid(2); $('x-l-h3').textContent = '3e harmonische, ' + mid(3);
  put('x-f-loss', db, 'loss'); put('x-f-h2', db, 'h2'); put('x-f-h3', db, 'h3'); put('x-f-edge', edge, 'edge'); put('x-f-swr', x => x == null ? '–' : swrText(x), 'swr');
  $('x-null').textContent = ready(v) ? `Nul gezet om ${stamp(thru.when).slice(11, 16)}. Zet opnieuw nul als je kabels of kalibratieset wisselt.`
    : 'Nog niet op nul gezet. Verbind de twee kabels rechtstreeks met elkaar en klik op Nul zetten met THRU. Plaats daarna het filter ertussen.';
  let say = '', hint = '';
  if (m && last.thru) {
    const supp = Math.min(m.h2, m.h3), off = m.edge && plan.edge ? m.edge / plan.edge - 1 : 0;
    if (m.loss > 20) { say = '✗ Er komt bijna niets door'; hint = 'Controleer de aansluitingen, de soldeerpunten en of er geen condensator kortsluit.'; }
    else {
      const a = m.loss <= lim.loss, c = supp >= lim.supp;
      say = a && c ? '✓ Goed' : '✗ Niet goed: ' + [a ? '' : 'te veel verlies in de band', c ? '' : 'harmonischen te weinig onderdrukt'].filter(Boolean).join(' en ');
      if (Math.abs(off) > .03) hint = `Het kantelpunt ligt ${nl(Math.abs(off) * 100, 0)}% ${off < 0 ? 'lager' : 'hoger'} dan in het ontwerp. ` + (off < 0 ? 'Schuif de windingen verder uit elkaar, of haal er één af.' : 'Druk de windingen dichter bij elkaar, of leg er één bij.');
    }
  } else if (m) hint = 'Zonder nulmeting geeft de app geen oordeel: buiten je kalibratie klopt de hoogte van de lijn niet.';
  $('x-verdict').textContent = say; $('x-hint').textContent = hint; $('x-s2p').disabled = !m; if ($('x-details').open) table();
}
function table() {
  const v = current(), pts = last?.view === v ? last.points : null, f = pts ? pts.map(p => p.hz) : grid(v, v.n), plan = curve(parts, core(), f);
  $('x-rows').replaceChildren(...f.map((hz, i) => { const tr = document.createElement('tr'); for (const t of [mhz(hz), pts ? minus(dB(pts[i]), 2) : '–', minus(dB(plan[i]), 2), pts ? swrText(values(pts[i]).swr) : '–']) tr.insertCell().textContent = t; return tr; }));
}
function buttons() { const on = !!shared.vna(); $('x-go').disabled = !on; $('x-go').textContent = running ? 'Stop' : 'Start meten'; $('x-thru').disabled = !on || busy; }

// The demo: cables that lose a little, and this design built with parts that are a few percent off
async function demo(what) {
  if (!DEMO) return; const { demoPort } = await import('./demo.js'), off = [1.03, .96, 1.02, .97, .98, .96, 1.04];
  demoPort.dut = what && (hz => {
    const p = what === 'thru' ? { re: .01, im: 0, tre: 1, tim: 0 } : response(parts.map((v, i) => (i % 2 ? nH(v, core()) * 1e-9 : v * 1e-12) * off[i]), hz);
    const g = .8 - hz / 4e8, t = -hz * 3e-8, c = g * Math.cos(t), s = g * Math.sin(t), n = () => (Math.random() - .5) * 1.5e-4;
    return { re: p.re, im: p.im, tre: p.tre * c - p.tim * s + n(), tim: p.tre * s + p.tim * c + n() };
  });
}
async function work(zero) {
  const v = shared.vna(); if (!v || busy) return;
  busy = running = true; changed = false; fail(); $('x-saved').textContent = ''; buttons(); await demo(zero ? 'thru' : 'filter');
  const live = () => running && shared.vna() === v;
  try {
    while (live()) {
      const r = range(), now = current() === view && !zero ? view : r; changed = false; if (!zero) view = now; shown = [];
      const avg = zero ? Math.max(4, +$('x-avg').value) : +$('x-avg').value;
      const sw = await v.sweep(now.from, now.to, now.n, pts => { if (!zero) shown = pts; $('x-progress').textContent = `${zero ? 'nul zetten' : 'meten'} ${Math.round(pts.length / now.n * 100)}%`; if (!zero) draw(); }, () => !live() || changed, avg);
      if (sw && zero) { thru = { points: checkThru(sw.points), when: sw.when, key: r.key }; last = null; break; }
      if (sw && !changed) { const fixed = ready(now) ? against(sw.points, thru.points) : null; last = { points: fixed ?? sw.points, when: sw.when, thru: fixed && thru.when, view: now }; figures(); draw(); }
    }
    if (shared.vna() === v) await v.release();
  } catch (e) { if (shared.vna() === v && shared.lost()) await shared.drop('Verbinding verbroken'); fail(e); }
  shown = []; busy = running = false; $('x-progress').textContent = last ? 'gestopt' : ''; buttons(); figures(); draw();
}
function moved() { mark = null; if (busy) changed = true; figures(); draw(); }

shared.stop = () => { running = false; }; shared.changed = buttons;
$('x-run').onsubmit = e => { e.preventDefault(); if (busy) running = false; else work(false); }; $('x-thru').onclick = () => work(true);
$('x-band').onchange = () => { $('x-core').value = CORE[band().name] ?? 'T37-6'; propose(); moved(); };
$('x-order').onchange = $('x-series').onchange = $('x-core').onchange = () => propose(); $('x-design').onsubmit = e => e.preventDefault(); $('x-reset').onclick = () => propose();
$('x-points').onchange = moved; $('x-scale').onchange = draw; $('x-avg').onchange = () => { if (busy) changed = true; };
$('x-loss').onchange = $('x-supp').onchange = () => {
  const loss = num('x-loss'), supp = num('x-supp'); if (!(loss > 0 && loss <= 20 && supp > 0 && supp <= 120)) return fail('vul bij verlies een waarde tot 20 dB in en bij onderdrukking een waarde tot 120 dB');
  lim = { loss, supp }; fail(); figures();
};
$('x-save').onsubmit = e => { e.preventDefault(); if (last?.view !== current()) return; const n = $('x-name').value, file = (DEMO ? 'DEMO-' : '') + fileName(n || 'filter', last.when, 's2p'); download(s2p(last, n, DEMO), file); $('x-saved').textContent = 'Opgeslagen in Downloads: ' + file; };
$('x-details').ontoggle = table;
const svg = $('x-chart');
svg.onpointermove = svg.onpointerdown = e => { if (!geo) return; mark = Math.round((e.clientX - svg.getBoundingClientRect().left - geo.L) / (geo.R - geo.L) * (geo.all.length - 1)); draw(); };
svg.onpointerleave = e => { if (e.pointerType === 'mouse') { mark = null; draw(); } }; svg.onblur = () => { mark = null; draw(); };
svg.onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d && geo) { e.preventDefault(); mark = mark == null ? Math.round(geo.all.length / 4) : mark + d; draw(); } };
new ResizeObserver(draw).observe($('x-plot'));
// Tabs: leaving one stops its measurement
const TABS = ['antenna', 'filters'];
function tab(name) { for (const t of TABS) { $(t).hidden = t !== name; $('tab-' + t).setAttribute('aria-selected', t === name); $('tab-' + t).tabIndex = t === name ? 0 : -1; } if (name === 'filters') shared.halt(); else { running = false; demo(null); } }
TABS.forEach((t, i) => { $('tab-' + t).onclick = () => tab(t); $('tab-' + t).onkeydown = e => { if (['ArrowLeft', 'ArrowRight'].includes(e.key)) { const o = TABS[1 - i]; tab(o); $('tab-' + o).focus(); } }; });
propose(restore()); buttons();
