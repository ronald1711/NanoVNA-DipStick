// The Filters tab: design a filter, and lay the measured S21 over it.
// GPL v3 or later, like DipStick.
import { $, DEMO, BANDS, nl, mhz, swrText, fail, download, shared } from './app.js';
import { CORES, TYPES, autoCore, layout, list, si, design, curve, dB, phase, delays, judge, stops, range as sweepRange, spread, usual, trimmer, checkThru, against, s2p, nH, wire, fits, response } from './filter.js';
import { values, fileName, stamp } from './lite.js';
const KEY = 'litevna-filter', LIST = [...BANDS.slice(1, 11), ['Middengolf', .531, 1.602], ['FM-omroep', 87.5, 108]];
const ABOUT = {
  lp: 'Laat alles onder het kantelpunt door. Gebruikelijk achter een zender, tegen harmonischen.', hp: 'Laat alles boven het kantelpunt door. Bijvoorbeeld voor een ontvanger, tegen sterke middengolfzenders.',
  bp: 'Laat alleen een stuk rond de band door. Elke kring moet je afregelen met een trimmer. Smaller betekent meer verlies.', bs: 'Houdt alleen de gekozen band tegen. Elke kring moet je afregelen met een trimmer.',
  ap: 'Laat alles even sterk door, maar verschuift de fase: 180 graden in het midden van de band.' };
const KINDS = { 5: '5 onderdelen (eenvoudig)', 7: '7 onderdelen (sterker)', bp2: '2 kringen (eenvoudig)', bp3: '3 kringen (sterker)', bs3: '3 kringen', bs5: '5 kringen (sterker)', ap4: '4 onderdelen' };
let spec = null, arms = [], parts = [], proposal = [], busy = false, running = false, changed = false, thrus = new Map(), last = null, shown = [], view = null, mark = null, geo = null, lim = { loss: 1, supp: 40 }, own = false;
const core = () => $('x-core').value, plan = freqs => parts.length ? curve(arms, parts, core(), freqs) : [];
LIST.forEach((b, i) => $('x-band').add(new Option(b[0], i))); $('x-band').add(new Option('Eigen frequenties', '')); Object.keys(CORES).forEach(c => $('x-core').add(new Option(c)));
const grid = (r, n = 601) => [...Array(n).keys()].map(i => r.from + (r.to - r.from) * i / (n - 1));
const num = id => { const s = $(id).value.trim().replace(',', '.'); return /^\d+(\.\d+)?$/.test(s) ? +s : NaN; }, comma = v => String(+v.toFixed(4)).replace('.', ',');
const minus = (v, n) => nl(v, n).replace('-', '−');
const show = (v, unit) => v == null ? '–' : { db: () => minus(v, Math.abs(v) < 10 ? 2 : 1) + ' dB', hz: () => mhz(v) + ' MHz', swr: () => swrText(v), deg: () => nl(v, 0) + '°', ns: () => minus(v, 0) + ' ns' }[unit]();
const tunes = () => ['bp', 'bs'].includes(spec.type), close = () => tunes() && $('x-view').value === 'near';
function range(near = close()) { const { type, lo, hi, width } = spec, r = sweepRange(type, lo, hi, width, near, +$('x-points').value); return { ...r, spec, near, key: [r.from, r.to, r.n].join() }; }

const NS = 'http://www.w3.org/2000/svg';
const el = (to, tag, a, text) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (text != null) e.textContent = text; $(to).append(e); return e; };
const label = p => p.t === 'L' ? `${parts[p.i]} wdg` : `${String(parts[p.i]).replace('.', ',')} pF`;
function scheme() {
  const s = 'x-scheme', y = 80, g = 200, line = d => el(s, 'path', { d }), text = (x, v, t, a = 'start') => el(s, 'text', { x, y: v, 'text-anchor': a }, t), both = p => `${p.name}  ${label(p)}`; $(s).replaceChildren();
  const coil = (x, v, down) => `M${x} ${v}` + `a9 9 0 0 1 ${down ? '0 18' : '18 0'}`.repeat(4), side = (x, v, p) => { text(x, v, p.name); text(x, v + 18, label(p)); };
  const cap = (x, a, b) => { const m = (a + b) / 2; line(`M${x} ${a}V${m - 5}M${x - 14} ${m - 5}H${x + 14}M${x - 14} ${m + 5}H${x + 14}M${x} ${m + 5}V${b}`); };
  const wind = (x, a, b) => { const m = (a + b) / 2 - 36; line(`M${x} ${a}V${m}`); line(coil(x, m, true) + `V${b}`); };
  let x = 110; const begin = x;
  for (const a of arms) {
    const [p, q] = a.parts;
    if (a.place === 'line') {
      const w = 150, m = x + w / 2;
      if (p.t === 'L') { line(`M${x} ${y}H${m - 36}`); line(coil(m - 36, y) + `H${x + w}`); } else line(`M${x} ${y}H${m - 5}M${m - 5} ${y - 14}V${y + 14}M${m + 5} ${y - 14}V${y + 14}M${m + 5} ${y}H${x + w}`);
      if (q) { line(`M${m - 52} ${y}V${y - 36}H${m - 5}M${m - 5} ${y - 50}V${y - 22}M${m + 5} ${y - 50}V${y - 22}M${m + 5} ${y - 36}H${m + 52}V${y}`); text(m, y + 22, both(p), 'middle'); text(m, y - 56, both(q), 'middle'); } else text(m, y - 20, both(p), 'middle');
      x += w;
    } else if (a.place === 'ground') {
      if (a.join === 's') { line(`M${x} ${y}V94`); line(coil(x, 94, true)); cap(x, 166, g); side(x + 20, 122, p); side(x + 20, 176, q); }
      else if (q) { wind(x, y, g); side(x + 18, 136, p); line(`M${x} ${y}H${x + 84}`); x += 84; cap(x, y, g); side(x + 20, 136, q); }
      else { (p.t === 'L' ? wind : cap)(x, y, g); side(x + 20, 136, p); }
    } else { const m = (begin + x) / 2; line(`M${begin} ${y}V26H${m - 36}`); line(coil(m - 36, 26) + `H${x}V${y}`); text(m, 11, both(p), 'middle'); }
  }
  line(`M60 ${y}H${begin}M${x} ${y}H${x + 60}M60 ${g}H${x + 60}`); const W = x + 125;
  for (const [a, b, t] of [[2, y, 'Poort 1'], [x + 66, y, 'Poort 2'], [2, g, 'Massa']]) el(s, 'text', { x: a, y: b + 5, class: 'soft' }, t);
  $(s).setAttribute('viewBox', `0 0 ${W} 215`); $(s).style.maxWidth = W + 'px'; $(s).style.minWidth = W * .8 + 'px';
  const where = { line: 'in de lijn', ground: 'naar massa', bridge: 'van poort 1 naar poort 2' };
  $(s).setAttribute('aria-label', 'Schema: ' + arms.map(a => a.parts.map(p => (p.t === 'L' ? 'spoel ' : 'condensator ') + both(p)).join(a.join === 'p' ? ' parallel aan ' : ' in serie met ') + ' ' + where[a.place]).join('; '));
}
function partTable() {
  $('x-parts').replaceChildren(...list(arms).map(({ t, i, name }) => {
    const tr = document.createElement('tr'), L = t === 'L', inp = document.createElement('input'), back = () => { inp.value = String(parts[i]).replace('.', ','); }; tr.insertCell().textContent = name;
    back(); inp.inputMode = 'decimal'; inp.autocomplete = 'off'; inp.setAttribute('aria-label', L ? `Windingen ${name}` : `${name} in pF`);
    inp.onchange = () => {
      const q = +inp.value.trim().replace(',', '.'), good = L ? Number.isInteger(q) && q >= 1 && q <= 99 : q >= 1 && q <= 100000;
      if (!good) { fail(L ? 'vul een heel aantal windingen in, van 1 tot 99' : 'vul een waarde in van 1 tot 100.000 pF'); back(); return; }
      fail(); parts[i] = q; designed();
    };
    tr.insertCell().append(inp, L ? 'windingen' : 'pF'); tr.insertCell(); tr.insertCell(); return tr;
  }));
}
// After any change to the parts
function designed() {
  const c = core(), { type, lo, hi } = spec, all = list(arms);
  if (!parts.length) { $('x-note').textContent = ''; $('x-scheme').replaceChildren(); $('x-reset').hidden = true; figures(); draw(); return; }
  all.forEach(({ t, i, tuned }) => { const r = $('x-parts').rows[i].cells, h = nH(parts[i], c); if (t === 'L') { r[2].textContent = h < 1000 ? nl(h, 0) + ' nH' : nl(h / 1000, 2) + ' µH'; r[3].textContent = wire(parts[i], c) + ' cm'; } else if (tuned) r[2].textContent = trimmer(parts[i]); });
  let t = `Condensatoren: C0G/NP0, 100 V. Spoelen: ${c} met 0,4 mm lakdraad; elke keer door het gat is één winding. `;
  if (tunes()) t += 'De condensatoren van de kringen zijn berekende waarden: gebruik de genoemde combinatie en regel af op de meting.';
  else { const s = spread(type, arms, parts, c, lo, hi); t += `Met onderdelen die 5% afwijken blijft de SWR hoogstens ${nl(s.swr, 1)}` + (s.supp < 999 ? ` en de onderdrukking (${stops(type, lo, hi)[0][2].toLowerCase()}) minstens ${nl(s.supp, 0)} dB.` : '.'); }
  if (hi > 5e7) t += ' Boven 50 MHz tellen draadlengte en print mee; luchtspoelen werken daar vaak beter.';
  if (all.some(p => p.t === 'L' && !fits(parts[p.i], c))) t += ' Let op: deze windingen passen niet in één laag op deze kern. Kies een grotere.';
  $('x-note').textContent = t; $('x-reset').hidden = parts.join() === proposal.join(); scheme(); figures(); draw(); keep();
}
function propose(mine) {
  const order = +$('x-order').value, { type, lo, hi, width } = spec; arms = layout(type, order); fail();
  try { proposal = design({ type, lo, hi, width, order, series: $('x-series').value, core: core() }); parts = mine?.length === proposal.length ? [...mine] : [...proposal]; partTable(); }
  catch (e) { proposal = []; parts = []; $('x-parts').replaceChildren(); fail(e); }
  if (!own) { lim = { loss: TYPES[type].loss, supp: parts.length ? usual(type, judge(type, curve(arms, proposal, core(), grid(range(false))), lo, hi)) ?? 0 : TYPES[type].supp ?? 0 }; $('x-loss').value = comma(lim.loss); $('x-supp').value = comma(lim.supp); }
  designed();
}
// The fields that go with a type
function typed() {
  const t = $('x-type').value; $('x-order').replaceChildren(...TYPES[t].orders.map(n => new Option(KINDS[t + n] ?? KINDS[n], n))); $('x-order').value = TYPES[t].order;
  $('x-o').hidden = t === 'ap'; $('x-w').hidden = t !== 'bp'; $('x-u').hidden = t === 'ap'; $('x-l-from').textContent = (t === 'bs' ? 'Tegenhouden' : 'Doorlaten') + ' van (MHz)';
  $('x-view').closest('label').hidden = !['bp', 'bs'].includes(t); $('x-view').value = 'full'; $('x-chart-of').value = t === 'ap' ? 'phase' : 'db'; $('x-s').hidden = t === 'ap'; $('x-about').textContent = ABOUT[t];
}
const cores = () => { $('x-core').value = autoCore($('x-type').value, (num('x-from') + num('x-to')) * 5e5); };
function banded() { const b = LIST[$('x-band').value]; if (b) { $('x-from').value = comma(b[1]); $('x-to').value = comma(b[2]); } }
const widen = () => { const a = num('x-from'), b = num('x-to'); $('x-width').value = comma(Math.max(b - a, +((a + b) * .05).toPrecision(2))); };
function read() {
  const lo = Math.round(num('x-from') * 1e6), hi = Math.round(num('x-to') * 1e6), width = num('x-width') * 1e6, type = $('x-type').value;
  if (!(lo >= 1e5 && hi <= 2e8 && hi > lo)) { fail('kies frequenties tussen 0,1 en 200 MHz, met Van lager dan Tot'); return false; }
  if (type === 'bp' && !(width > 0)) { fail('vul bij de filterbreedte een getal in MHz in'); return false; }
  const q = { type, lo, hi, width: type === 'bp' ? width : 0, name: LIST[$('x-band').value]?.[0] ?? 'band' };
  if (JSON.stringify(q) !== JSON.stringify(spec)) spec = q; return true;   // the same spec keeps what was measured
}
const FORM = ['type', 'band', 'from', 'to', 'width', 'order', 'series', 'core'];
function keep() { try { localStorage.setItem(KEY, JSON.stringify({ ...Object.fromEntries(FORM.map(k => [k, $('x-' + k).value])), parts })); } catch {} }
function restore() {
  $('x-band').value = LIST.findIndex(b => b[0] === '20 m'); typed(); banded(); widen(); cores(); read();
  try {
    const k = JSON.parse(localStorage.getItem(KEY)); if (!k || !Array.isArray(k.parts)) return;
    if (!k.type) { const i = LIST.findIndex(b => b[0] === k.band); if (i < 0) return; $('x-band').value = i; banded(); widen(); for (const f of ['order', 'series', 'core']) $('x-' + f).value = k[f]; }   // from version 1.1
    else { if (!TYPES[k.type]) return; $('x-type').value = k.type; typed(); for (const f of FORM.slice(1)) $('x-' + f).value = k[f]; }
    const a = list(layout($('x-type').value, +$('x-order').value)); if (!$('x-order').value || !$('x-series').value || !$('x-core').value || !read()) throw 0;
    if (k.parts.length === a.length && k.parts.every((v, j) => v >= 1 && v <= (a[j].t === 'L' ? 99 : 1e5) && (a[j].t === 'C' || Number.isInteger(v)))) return k.parts;
  } catch { $('x-type').value = 'lp'; $('x-band').value = LIST.findIndex(b => b[0] === '20 m'); $('x-series').value = 'E12'; typed(); banded(); widen(); cores(); read(); }
}

const current = () => { const r = range(); return view?.key === r.key && view.spec === spec ? view : r; };
const ready = r => thrus.has(r.key);
// What the chart shows: a value per point, null where there is none
const QUANTITY = { db: pts => pts.map(dB), phase: pts => pts.map(p => dB(p) < -60 ? null : phase(p)), delay: delays };
const UNIT = { db: v => minus(v, 1) + ' dB', phase: v => minus(v, 0) + '°', delay: v => minus(v, 0) + ' ns' };
const TITLE = { db: 'Doorlaat S21 in dB', phase: 'Fase S21 in graden', delay: 'Groepsvertraging S21 in ns' };
function draw() {
  const svg = $('x-chart'), W = svg.clientWidth, H = svg.clientHeight; if (!W) return;
  const v = current(), of = $('x-chart-of').value, q = QUANTITY[of], ideal = plan(grid(v)), yi = q(ideal), L = 52, R = W - 12, T = 24, B = H - 30, s = 'x-chart';
  let top, bottom, sy;
  if (of === 'db') { const d = +$('x-scale').value; top = d > 5 ? 5 : .5; bottom = -d; sy = { 5: 1, 40: 10, 80: 20, 100: 20 }[d]; }
  else if (of === 'phase') { top = 180; bottom = -180; sy = 90; }
  else { const m = Math.max(10, ...yi.filter(x => x != null)) * 1.25, p = 10 ** Math.floor(Math.log10(m / 4)); sy = [1, 2, 5, 10].map(k => k * p).find(k => k >= m / 5); top = m; bottom = 0; }
  $('x-title').textContent = TITLE[of] + ', per frequentie in MHz'; svg.setAttribute('aria-label', TITLE[of] + ' per frequentie, gemeten en ontwerp');
  svg.replaceChildren(); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const X = hz => L + (hz - v.from) / (v.to - v.from) * (R - L), over = (top - bottom) / 4, Y = d => T + (top - Math.max(bottom - over, Math.min(top + over, d))) / (top - bottom) * (B - T);
  const { type, lo, hi, name } = spec, short = { '2e harmonische': '2e', '3e harmonische': '3e', 'Halve frequentie': '½', 'Kwart frequentie': '¼', 'Dubbele frequentie': '2×', 'Drievoudige frequentie': '3×' };
  [[lo, hi, name], ...(type === 'bs' ? [] : stops(type, lo, hi))].forEach(([a, b, t], i) => { if (b < v.from || a > v.to) return; const x = X(Math.max(a, v.from)), w = Math.max(3, X(Math.min(b, v.to)) - x); el(s, 'rect', { class: i ? 'harm' : 'band', x, y: T, width: w, height: B - T }); el(s, 'text', { x: Math.min(R - 20, x + w / 2), y: T - 8, 'text-anchor': 'middle' }, short[t] ?? t); });
  for (let d = Math.ceil(bottom / sy) * sy; d <= top; d += sy) { el(s, 'line', { class: 'grid', x1: L, x2: R, y1: Y(d), y2: Y(d) }); el(s, 'text', { x: L - 8, y: Y(d) + 4, 'text-anchor': 'end' }, minus(d, sy % 1 ? 1 : 0)); }
  const span = (v.to - v.from) / 1e6, raw = span / Math.max(2, W / 75), p = 10 ** Math.floor(Math.log10(raw)), sx = [1, 2, 5, 10].map(k => k * p).find(k => k >= raw), dec = Math.max(0, -Math.floor(Math.log10(sx) + 1e-9));
  for (let k = Math.ceil(v.from / 1e6 / sx - 1e-9); k * sx <= v.to / 1e6 + 1e-9; k++) { const x = X(k * sx * 1e6); el(s, 'text', { x, y: H - 8, 'text-anchor': x > R - 20 ? 'end' : x < L + 20 ? 'start' : 'middle' }, nl(k * sx, dec)); }
  el(s, 'clipPath', { id: 'x-clip' }).innerHTML = `<rect x="${L}" y="${T}" width="${R - L}" height="${B - T}"/>`;
  const path = (pts, cls, ys = q(pts)) => {                   // broken where there is no value, and where the phase wraps
    let d = '', was = null; pts.forEach((p, i) => { const y = ys[i]; if (y != null) d += (was == null || (of === 'phase' && Math.abs(y - was) > 180) ? 'M' : 'L') + X(p.hz).toFixed(1) + ' ' + Y(y).toFixed(1); was = y; });
    if (pts.length > 1 && d) el(s, 'path', { class: cls, 'clip-path': 'url(#x-clip)', d });
  };
  path(ideal, 'ref', yi);
  // What is measured now, over what is left of the sweep before it
  const now = shown.length > 1 ? (against(shown, thrus.get(v.key)?.points) ?? shown) : [], old = last?.view === v ? last.points : [];
  if (old.length && now.length < old.length) path(old.filter(o => !now.length || o.hz >= now.at(-1).hz), now.length ? 'swr old' : 'swr');
  path(now, 'swr');
  const all = old.length ? old : now.length ? now : plan(grid(v, v.n)); geo = all.length ? { all, L, R } : null;
  $('x-tip').hidden = mark == null || !geo;
  if (mark != null && geo) {
    mark = Math.max(0, Math.min(all.length - 1, mark)); const o = all[mark], x = X(o.hz), real = old.length || now.length, val = (pts, i) => { const u = q(pts)[i]; return u == null ? '–' : UNIT[of](u); }, y = q(all)[mark], d = (v.to - v.from) / (v.n - 1);
    el(s, 'line', { class: 'cross', x1: x, x2: x, y1: T, y2: B }); if (real && y != null && y >= bottom && y <= top) el(s, 'circle', { class: 'dot', cx: x, cy: Y(y), r: 4 });
    $('x-tip').textContent = `${mhz(o.hz)} MHz` + (real ? `\nGemeten ${val(all, mark)}` : '') + (parts.length ? `\nOntwerp ${val(plan([o.hz - d, o.hz, o.hz + d]), 1)}` : '') + (real ? `\nSWR ${swrText(values(o).swr)}` : '');
    const w = $('x-tip').offsetWidth; $('x-tip').style.left = (x + 12 + w > W ? x - 12 - w : x + 12) + 'px';
  }
}
function figures() {
  const v = current(), { type, lo, hi } = spec, want = judge(type, plan(grid(v, 1201)).length ? plan(grid(v, 1201)) : grid(v, 2).map(hz => ({ hz, re: 0, im: 0, tre: 0, tim: 0 })), lo, hi), m = last?.view === v ? judge(type, last.points, lo, hi) : null;
  $('x-figs').replaceChildren(...want.filter(f => !v.near || f.v != null).map(f => {
    const d = document.createElement('div'), t = document.createElement('dt'), e = document.createElement('dd'), w = document.createElement('span'); t.textContent = f.label; e.id = 'x-f-' + f.key;
    e.textContent = m ? show(m.find(x => x.key === f.key).v, f.unit) : '–'; w.className = 'was'; w.textContent = 'ontwerp: ' + (parts.length ? show(f.v, f.unit) : '–'); e.append(w); d.append(t, e); return d;
  }));
  const thru = thrus.get(v.key);
  $('x-null').textContent = thru ? `Nul gezet om ${stamp(thru.when).slice(11, 16)}. Zet opnieuw nul als je kabels of kalibratieset wisselt.`
    : 'Nog niet op nul gezet voor dit bereik. Verbind de twee kabels rechtstreeks met elkaar en klik op Nul zetten met THRU. Plaats daarna het filter ertussen.';
  let say = '', hint = '';
  if (m && last.thru) {
    const get = (a, k) => a.find(f => f.key === k)?.v, off = k => get(m, k) && parts.length && get(want, k) ? get(m, k) / get(want, k) - 1 : 0, judged = m.filter(f => f.rule && f.v != null);
    const peak = Math.max(...last.points.map(dB));
    if (peak < -20) { say = '✗ Er komt bijna niets door'; hint = 'Controleer de aansluitingen, de soldeerpunten en of er geen condensator kortsluit.'; }
    else {
      const bad = r => judged.some(f => f.rule === r && (r === 'loss' ? f.v > lim.loss : f.v < lim.supp)), a = bad('loss'), c = bad('supp'), turn = type === 'ap' && parts.length && Math.abs((get(m, 'lag') - get(want, 'lag') + 540) % 360 - 180) > 10;
      if (!v.near) say = a || c || turn ? '✗ Niet goed: ' + [a && (type === 'bs' ? 'te veel verlies naast de band' : 'te veel verlies in de band'), c && 'te weinig onderdrukking', turn && 'de fase wijkt meer dan 10 graden af'].filter(Boolean).join(' en ') : '✓ Goed';
      const e = off('edge'), d = off('mid'), pc = x => nl(Math.abs(x) * 100, Math.abs(x) < .1 ? 1 : 0) + '%';
      if (Math.abs(e) > .03) hint = `Het kantelpunt ligt ${pc(e)} ${e < 0 ? 'lager' : 'hoger'} dan in het ontwerp. ` + (e < 0 ? 'Schuif de windingen verder uit elkaar, of haal er één af.' : 'Druk de windingen dichter bij elkaar, of leg er één bij.');
      if (tunes() && d) hint = Math.abs(d) > .005 ? `Het midden ligt ${pc(d)} te ${d < 0 ? 'laag: draai de trimmers naar een kleinere' : 'hoog: draai de trimmers naar een grotere'} capaciteit.` : 'Het midden ligt goed.';
      if (v.near) hint += ' Kies bij Bereik weer Alles voor het oordeel.';
    }
  } else if (m) hint = 'Zonder nulmeting geeft de app geen oordeel: buiten je kalibratie klopt de hoogte van de lijn niet.';
  $('x-verdict').textContent = say; $('x-hint').textContent = hint.trim(); $('x-s2p').disabled = !m; if ($('x-details').open) table();
}
function table() {
  const v = current(), pts = last?.view === v ? last.points : null, f = pts ? pts.map(p => p.hz) : grid(v, v.n), ideal = plan(f);
  $('x-rows').replaceChildren(...f.map((hz, i) => { const tr = document.createElement('tr'), a = pts?.[i], b = ideal[i]; for (const t of [mhz(hz), a ? minus(dB(a), 2) : '–', b ? minus(dB(b), 2) : '–', a ? minus(phase(a), 1) : '–', b ? minus(phase(b), 1) : '–', a ? swrText(values(a).swr) : '–']) tr.insertCell().textContent = t; return tr; }));
}
function buttons() { const on = !!shared.vna(); $('x-go').disabled = !on; $('x-go').textContent = running ? 'Stop' : 'Start meten'; $('x-thru').disabled = !on || busy; }

// The demo: cables that lose a little, and this design built with parts that are a few percent off
async function demo(what) {
  if (!DEMO) return; const { demoPort } = await import('./demo.js'), off = [1.03, .96, 1.02, .97, .98, .96, 1.04];
  demoPort.dut = what && (hz => {
    const p = what === 'thru' || !parts.length ? { re: .01, im: 0, tre: 1, tim: 0 } : response(arms, si(arms, parts, core()).map((v, i) => v * (tunes() ? 1.01 : off[i % 7])), hz);
    const g = .8 - hz / 4e8, t = -hz * 3e-8, c = g * Math.cos(t), s = g * Math.sin(t), n = () => (Math.random() - .5) * 1.5e-4;
    return { re: p.re, im: p.im, tre: p.tre * c - p.tim * s + n(), tim: p.tre * s + p.tim * c + n() };
  });
}
async function work(zero) {
  const v = shared.vna(); if (!v || busy) return;
  busy = running = true; changed = false; fail(); $('x-saved').textContent = ''; buttons(); await demo(zero ? 'thru' : 'filter');
  const live = () => running && shared.vna() === v;
  // Zero for both ranges where there are two, so that zooming in to tune needs no new THRU
  let todo = []; const list = () => { todo = tunes() ? [range(false), range(true)] : [range(false)]; }, found = new Map(); list();
  try {
    while (live()) {
      if (changed && zero) { found.clear(); list(); } changed = false;
      const now = zero ? todo[0] : current(); if (!zero) view = now; shown = [];
      const avg = zero ? Math.max(4, +$('x-avg').value) : now.near ? 1 : +$('x-avg').value;
      const sw = await v.sweep(now.from, now.to, now.n, pts => { if (!zero) shown = pts; $('x-progress').textContent = `${zero ? 'nul zetten' : 'meten'} ${Math.round(pts.length / now.n * 100)}%`; if (!zero) draw(); }, () => !live() || changed, avg);
      if (!sw || changed) continue;
      if (zero) { found.set(now.key, { points: checkThru(sw.points), when: sw.when }); todo.shift(); if (!todo.length) { thrus = found; last = null; break; } continue; }
      const thru = thrus.get(now.key), fixed = against(sw.points, thru?.points); last = { points: fixed ?? sw.points, when: sw.when, thru: fixed && thru.when, view: now }; figures(); draw();
    }
    if (shared.vna() === v) await v.release();
  } catch (e) { if (shared.vna() === v && shared.lost()) await shared.drop('Verbinding verbroken'); fail(e); }
  shown = []; busy = running = false; $('x-progress').textContent = last ? 'gestopt' : ''; buttons(); figures(); draw();
}
function moved() { mark = null; if (busy) changed = true; figures(); draw(); }

shared.stop = () => { running = false; }; shared.changed = buttons;
$('x-run').onsubmit = e => { e.preventDefault(); if (busy) running = false; else work(false); }; $('x-thru').onclick = () => work(true);
const remake = () => { if (read()) { propose(); moved(); } };
$('x-type').onchange = () => { own = false; typed(); cores(); remake(); }; $('x-band').onchange = () => { if ($('x-band').value === '') return; own = false; banded(); widen(); cores(); remake(); };
$('x-from').onchange = $('x-to').onchange = () => { $('x-band').value = ''; widen(); cores(); remake(); };
$('x-width').onchange = $('x-order').onchange = $('x-series').onchange = $('x-core').onchange = remake; $('x-design').onsubmit = e => e.preventDefault(); $('x-reset').onclick = () => propose();
$('x-points').onchange = $('x-view').onchange = moved; $('x-scale').onchange = draw; $('x-chart-of').onchange = () => { $('x-s').hidden = $('x-chart-of').value !== 'db'; draw(); }; $('x-avg').onchange = () => { if (busy) changed = true; };
$('x-loss').onchange = $('x-supp').onchange = () => {
  const loss = num('x-loss'), supp = num('x-supp'); if (!(loss > 0 && loss <= 20 && (spec.type === 'ap' || (supp > 0 && supp <= 120)))) return fail('vul bij verlies een waarde tot 20 dB in en bij onderdrukking een waarde tot 120 dB');
  lim = { loss, supp }; own = true; fail(); figures();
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
