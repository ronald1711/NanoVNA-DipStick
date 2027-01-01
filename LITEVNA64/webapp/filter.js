// Filters: design, response and figures. No page in here, so it also runs in Node.
// GPL v3 or later, like DipStick.
import { at, worst, values, stamp, plain } from './lite.js';
// Toroids: nH per turn squared, sizes in mm
const T37 = { od: 9.53, id: 5.21, h: 3.25 }, T50 = { od: 12.7, id: 7.7, h: 4.83 };
export const CORES = { 'T37-2': { al: 4.0, ...T37 }, 'T37-6': { al: 3.0, ...T37 }, 'T37-10': { al: 2.5, ...T37 }, 'T50-2': { al: 4.9, ...T50 }, 'T50-6': { al: 4.0, ...T50 } };
// What can be chosen per type: number of parts or circuits, and usual limits for loss and suppression in dB
export const TYPES = {
  lp: { orders: [5, 7], order: 7, loss: 1, supp: 40 }, hp: { orders: [5, 7], order: 5, loss: 1, supp: 40 }, bp: { orders: [2, 3], order: 3, loss: 3, supp: 30 },
  bs: { orders: [3, 5], order: 3, loss: 1, supp: 25 }, ap: { orders: [4], order: 4, loss: 1 },
};
const E12 = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82], E24 = [...E12, 11, 13, 16, 20, 24, 30, 36, 43, 51, 62, 75, 91].sort((a, b) => a - b);
const QL = 150, QC = 1000, Z = 50, WIRE = .4;                 // a usual Q for a small toroid, and for C0G
const caps = series => [.1, 1, 10, 100, 1000].flatMap(d => (series === 'E24' ? E24 : E12).map(v => +(v * d).toPrecision(2)));
const near = (list, v, n) => [...list].sort((a, b) => Math.abs(Math.log(a / v)) - Math.abs(Math.log(b / v))).slice(0, n);
export const standard = (pf, series = 'E12') => near(caps(series), pf, 1)[0];
export const nH = (turns, core) => CORES[core].al * turns * turns;
export const wire = (turns, core) => { const c = CORES[core]; return Math.ceil((turns * (c.od - c.id + 2 * c.h + 4 * WIRE) + 60) / 10); };   // cm, with both ends
export const room = core => Math.floor(Math.PI * (CORES[core].id - WIRE) / (WIRE * 1.2));                                                    // turns in one layer
export const fits = (turns, core) => turns <= room(core);
const turnsFor = (nh, core) => Math.max(1, Math.round(Math.sqrt(nh / CORES[core].al)));
export const autoCore = (type, hz) => hz < 2.5e6 ? 'T50-2' : hz > 45e6 ? 'T37-10' : hz < 9e6 ? (type === 'bp' ? 'T50-2' : 'T37-2') : type === 'bp' ? 'T50-6' : 'T37-6';
// A limit for the suppression that this design can meet with a little to spare, and no more than is usual
export const usual = (type, plan) => { const s = plan.filter(f => f.rule === 'supp' && f.v != null).map(f => f.v); return s.length ? Math.max(5, Math.min(TYPES[type].supp, Math.floor((Math.min(...s) - 2) / 5) * 5)) : TYPES[type].supp; };
// A tuned capacitor as one buys it
export function trimmer(pf) {
  if (pf < 9) return 'trimmer 2–10 pF'; if (pf <= 30) return 'trimmer 5–30 pF';
  const pick = (a, b, mid) => near(caps('E24').filter(c => pf - c >= a && pf - c <= b), pf - mid, 1)[0], s = pick(9, 27, 17), m = s ?? pick(15, 55, 35);
  return m ? `${m} pF + trimmer ${s ? '5–30' : '10–60'} pF` : `${standard(pf, 'E24')} pF, afregelen met de windingen`;
}

// The circuit, from port 1 to port 2, as arms: in line, to ground, or a bridge from port 1 to port 2. An arm is one
// part, or an L and a C in parallel (p) or in series (s). tuned: a C that gets a trimmer.
export function layout(type, order) {
  const arms = [], arm = (place, kinds, join, tuned) => arms.push({ place, join, parts: [...kinds].map(t => ({ t, tuned: !!tuned && t === 'C' })) });
  if (type === 'ap') { arm('line', 'C'); arm('ground', 'L'); arm('line', 'C'); arm('bridge', 'L'); }
  else if (type === 'bp') { arm('line', 'C'); for (let k = 0; k < order; k++) { arm('ground', 'LC', 'p', true); arm('line', 'C'); } }
  else for (let k = 0; k < order; k++) {
    if (type === 'lp') k % 2 ? arm('line', 'L') : arm('ground', 'C'); else if (type === 'hp') k % 2 ? arm('ground', 'L') : arm('line', 'C');
    else k % 2 ? arm('line', 'LC', 'p', true) : arm('ground', 'LC', 's', true);
  }
  let i = 0; arms.forEach((a, k) => a.parts.forEach(p => { p.name = p.t + (k + 1); p.i = i++; })); return arms;
}
export const list = arms => arms.flatMap(a => a.parts);
// Parts as farads and henries; parts holds pF and turns
export const si = (arms, parts, core) => list(arms).map((p, i) => p.t === 'L' ? nH(parts[i], core) * 1e-9 : parts[i] * 1e-12);

const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], add = (a, b) => [a[0] + b[0], a[1] + b[1]], sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const inv = a => { const m = a[0] ** 2 + a[1] ** 2; return [a[0] / m, -a[1] / m]; }, div = (a, b) => mul(a, inv(b)), ONE = [1, 0], scale = (a, k) => [a[0] * k, a[1] * k];
// S11 and S21 between 50 ohm, with losses
export function response(arms, v, hz) {
  const w = 2 * Math.PI * hz, z = p => { const x = w * v[p.i]; return p.t === 'L' ? [x / QL, x] : inv([x / QC, x]); };
  let A = ONE, B = [0, 0], C = [0, 0], D = ONE, bridge = null;
  for (const a of arms) {
    let q = z(a.parts[0]); if (a.join === 's') q = add(q, z(a.parts[1])); if (a.join === 'p') q = inv(add(inv(q), inv(z(a.parts[1]))));
    if (a.place === 'line') { B = add(B, mul(A, q)); D = add(D, mul(C, q)); } else if (a.place === 'ground') { const y = inv(q); A = add(A, mul(B, y)); C = add(C, mul(D, y)); } else bridge = inv(q);
  }
  if (bridge) {                                               // as Y parameters, where a bridge simply adds
    const y11 = add(div(D, B), bridge), y22 = add(div(A, B), bridge), y21 = sub(scale(inv(B), -1), bridge), n = scale(inv(y21), -1);
    A = mul(y22, n); B = n; D = mul(y11, n); C = mul(sub(mul(y11, y22), mul(y21, y21)), n);
  }
  const b = scale(B, 1 / Z), c = scale(C, Z), n = add(add(A, b), add(c, D)), s11 = div(sub(add(A, b), add(c, D)), n), s21 = div([2, 0], n);
  return { hz, re: s11[0], im: s11[1], tre: s21[0], tim: s21[1] };
}
export const curve = (arms, parts, core, freqs) => { const v = si(arms, parts, core); return freqs.map(f => response(arms, v, f)); };
export const dB = p => { const m = p.tre ** 2 + p.tim ** 2; return m > 1e-14 ? 10 * Math.log10(m) : -140; };
const swrOf = p => values(p).swr, grid = (a, b, n) => [...Array(n).keys()].map(i => a + (b - a) * i / (n - 1));

// Chebyshev prototype, odd order or 2, ripple in dB
export function prototype(n, ripple) {
  const g = Math.sinh(Math.log(1 / Math.tanh(ripple / 17.3718)) / (2 * n)), a = k => Math.sin((2 * k - 1) * Math.PI / (2 * n)), b = k => g * g + Math.sin(k * Math.PI / n) ** 2, out = [2 * a(1) / g];
  for (let k = 2; k <= n; k++) out.push(4 * a(k - 1) * a(k) / (b(k - 1) * out[k - 2]));
  return out;
}
// Where a filter has to stop: [from, to, label], the first one nearest
export function stops(type, lo, hi) {
  if (type === 'lp') return hi < 1.5 * lo ? [[2 * lo, 2 * hi, '2e harmonische'], [3 * lo, 3 * hi, '3e harmonische']] : [[2 * hi, 2.2 * hi, 'Dubbele frequentie'], [3 * hi, 3.3 * hi, 'Drievoudige frequentie']];
  if (type === 'hp') return [[lo / 2.5, lo / 2, 'Halve frequentie'], [lo / 4.5, lo / 4, 'Kwart frequentie']];
  if (type === 'bp') return [[lo / 2.5, lo / 2, 'Halve frequentie'], [2 * lo, 2 * hi, '2e harmonische']];
  return type === 'bs' ? [[lo, hi, 'Onderdrukking']] : [];
}
// The worst that parts of plus or minus tol can do: SWR in the band, and least suppression nearby
export function spread(type, arms, parts, core, lo, hi, tol = .05) {
  const v = si(arms, parts, core), s = stops(type, lo, hi)[0]; let swr = 1, supp = Infinity;
  for (let m = 0; m < 1 << v.length; m++) {
    const q = v.map((x, i) => x * (m >> i & 1 ? 1 + tol : 1 - tol));
    for (const f of grid(lo, hi, 3)) swr = Math.max(swr, swrOf(response(arms, q, f)));
    if (s) supp = Math.min(supp, -dB(response(arms, q, type === 'hp' ? s[1] : s[0])));
  }
  return { swr, supp };
}
const fromTo = (type, a, b) => { if (!(a >= 1e5 && b <= 2e8 && b > a)) throw new Error('kies frequenties tussen 0,1 en 200 MHz, met Van lager dan Tot'); };
// Parts one can buy and whole turns, as an array in the order of layout()
export function design({ type = 'lp', lo, hi, width, order = TYPES[type].order, series = 'E12', core = autoCore(type, (lo + hi) / 2) }) {
  fromTo(type, lo, hi); const arms = layout(type, order), o = { arms, lo, hi, order, series, core, type };
  return { lp: ladder, hp: ladder, bp: () => bandpass(o, width), bs: bandstop, ap: allpass }[type](o);
}
// Low-pass and high-pass: tries every mirrored set of parts around a Chebyshev start. Picks the one that suppresses
// best nearby while the band stays well matched, also with parts 5% off
function ladder({ type, arms, lo, hi, order, series, core }) {
  const hp = type === 'hp', w = 2 * Math.PI * (hp ? lo / 1.15 : hi * 1.15), isL = i => i % 2 === 1;
  const ideal = prototype(order, .1).map((g, i) => isL(i) ? (hp ? Z / (g * w) : g * Z / w) * 1e9 : (hp ? 1 / (g * w * Z) : g / (w * Z)) * 1e12), half = ideal.slice(0, (order + 1) / 2);
  const [a, b] = hp ? [1 / 1.25, 1 / .55] : [.55, 1.25], turns = grid(1, 99, 99), choices = half.map((v, i) => isL(i) ? turns.filter(t => nH(t, core) > v * a && nH(t, core) < v * b) : caps(series).filter(c => c > v * a && c < v * b));
  const check = grid(lo, hi, hi > 1.5 * lo ? 7 : 3), far = (hp ? [1.2, 1.4, 1.7, 2, 3] : [.3, .5, .7, .85]).map(k => k * (hp ? hi : lo)), s = stops(type, lo, hi)[0], stop = hp ? s[1] : s[0], found = [];
  const go = h => {
    if (h.length < half.length) { for (const v of choices[h.length]) go([...h, v]); return; }
    const parts = [...h, ...h.slice(0, -1).reverse()], v = si(arms, parts, core);
    if (check.every(f => swrOf(response(arms, v, f)) <= 1.25) && far.every(f => swrOf(response(arms, v, f)) <= 1.5)) found.push({ parts, supp: -dB(response(arms, v, stop)) });
  };
  go([]); found.sort((x, y) => y.supp - x.supp);
  const best = found.slice(0, 200).find(d => spread(type, arms, d.parts, core, lo, hi).swr <= 1.85) ?? found[0];
  if (!best) return ideal.map((v, i) => isL(i) ? turnsFor(v, core) : standard(v, series));
  return best.parts;
}
// Band-pass: circuits to ground, coupled by small capacitors. The couplings are parts one can buy; the circuits are
// then tuned in the calculation, as on the bench
function bandpass({ arms, lo, hi, order, series, core }, width) {
  const f0 = (lo + hi) / 2, w = 2 * Math.PI * f0, bw = width / f0;
  if (!(width >= hi - lo - 1)) throw new Error('de filterbreedte moet minstens zo groot zijn als de band');
  if (bw < .02 || bw > .3) throw new Error(`kies een filterbreedte tussen 2% en 30% van de frequentie, hier ${(f0 * .02 / 1e6).toFixed(2).replace('.', ',')} tot ${(f0 * .3 / 1e6).toFixed(2).replace('.', ',')} MHz` + (bw > .3 ? '. Voor een breder filter zet je een hoogdoorlaat- en een laagdoorlaatfilter achter elkaar' : ''));
  const g = prototype(order, order === 2 ? .05 : .1), check = [...grid(lo, hi, 3), f0 - width * .4, f0 - width * .2, f0 + width * .2, f0 + width * .4]; let best = null;
  for (let t = 4; t <= room(core); t++) {
    const L = nH(t, core) * 1e-9, C = 1 / (w * w * L), R = g[0] / bw * w * L; if (R < 75) continue;
    const q = Math.sqrt(R / Z - 1), ce = 1 / (w * Z * q), ck = bw / Math.sqrt(g[0] * g[1]) * C; if (ck < 2.2e-12 || ck > 2e-9) continue;
    for (const e of near(caps(series), ce * 1e12, 2)) for (const k of near(caps(series), ck * 1e12, 2)) {
      const ep = e * q * q / (1 + q * q); let c = [C * 1e12 - ep - k, C * 1e12 - 2 * k]; if (order === 2) c = [c[0]];
      if (c.some(x => x < 8)) continue;
      const parts = c => order === 2 ? [e, t, c[0], k, t, c[0], e] : [e, t, c[0], k, t, c[1], k, t, c[0], e];
      const cost = c => { const v = si(arms, parts(c), core); return check.reduce((s, f, i) => { const p = response(arms, v, f); return s + (p.re ** 2 + p.im ** 2) * (i < 3 ? 2 : 1); }, 0); };
      let now = cost(c);
      for (let step = .04; step > .002; step /= 2) for (let moved = true, n = 0; moved && n < 20; n++) { moved = false; for (let i = 0; i < c.length; i++) for (const d of [1 + step, 1 - step]) { const u = c.map((x, j) => j === i ? x * d : x), m = cost(u); if (m < now) { c = u; now = m; moved = true; } } }
      const v = parts(c.map(x => +x.toPrecision(x < 100 ? 2 : 3))), r = curve(arms, v, core, grid(lo, hi, 5)), score = Math.max(...r.map(p => -dB(p))) + now * .3;
      if (!best || score < best.score) best = { v, score };
    }
  }
  if (!best) throw new Error('met deze kern lukt dit filter niet. Kies een andere kern of een andere filterbreedte');
  return best.v;
}
// Band-stop: traps to ground and blocking circuits in line, all tuned to the middle. As narrow as it can be while
// it still does its work over the whole band
function bandstop({ arms, lo, hi, order, core }) {
  const f0 = Math.sqrt(lo * hi), w = 2 * Math.PI * f0, g = prototype(order, .1); let best = null;
  for (let d = Math.max(.08, (hi - lo) / f0); d < 4; d *= 1.06) {
    const parts = g.flatMap((x, i) => { const t = turnsFor((i % 2 ? x * d * Z / w : Z / (x * d * w)) * 1e9, core), c = 1 / (w * w * nH(t, core) * 1e-9) * 1e12; return [t, +c.toPrecision(c < 100 ? 2 : 3)]; });
    if (parts.some((v, i) => i % 2 ? v < 3 : !fits(v, core))) continue;
    const supp = Math.min(...curve(arms, parts, core, grid(lo, hi, 9)).map(p => -dB(p)));
    if (!best || supp > best.supp) best = { parts, supp }; if (supp >= 30) break;
  }
  if (!best) throw new Error('dit bandsperfilter past niet op deze kern. Kies een grotere kern of een hoogdoorlaat- of laagdoorlaatfilter');
  return best.parts;
}
// All-pass, second order: 180 degrees in the middle of the band. L4 = 2 C R^2 and L2 = C R^2 / 2, with C = 1 / (w R)
function allpass({ arms, lo, hi, series, core }) {
  const f0 = (lo + hi) / 2, c = 1e12 / (2 * Math.PI * f0 * Z); let best = null;
  for (const k of near(caps(series), c, 4)) { const a = Math.sqrt(k * 1e-3 * Z * Z / 2 / CORES[core].al), b = 2 * a;
    for (const t of [Math.floor(a), Math.ceil(a)]) for (const u of [Math.floor(b), Math.ceil(b)]) { if (t < 1 || u < 1) continue; const p = [k, t, k, u], [l, m, h] = curve(arms, p, core, [f0 * .7, f0, f0 * 1.4]), score = Math.max(...[l, m, h].map(q => Math.hypot(q.re, q.im))) + Math.abs(lag(m) - 180) / 100; if (!best || score < best.score) best = { p, score }; } }
  return best.p;
}

// Level in dB at a frequency, between two points; null outside the sweep
export function level(pts, hz) {
  if (!at(pts, hz)) return null;
  const i = Math.max(1, pts.findIndex(p => p.hz >= hz)), a = pts[i - 1], b = pts[i], t = (hz - a.hz) / (b.hz - a.hz);
  return dB(a) + (dB(b) - dB(a)) * t;
}
export const phase = p => Math.atan2(p.tim, p.tre) * 180 / Math.PI;
export const lag = p => (360 - phase(p)) % 360;               // how far port 2 is behind, 0 to 360 degrees
// Group delay in ns from the phase on both sides; null where hardly anything comes through
export const delays = pts => pts.map((p, i) => { const a = pts[i - 1] ?? p, b = pts[i + 1] ?? p; if (pts.length < 2 || Math.min(dB(a), dB(b), dB(p)) < -40) return null; return -Math.atan2(b.tim * a.tre - b.tre * a.tim, b.tre * a.tre + b.tim * a.tim) / (2 * Math.PI * (b.hz - a.hz)) * 1e9; });
// The figures a filter is judged by: [{ key, label, unit, v, rule }]. Loss and suppression as positive dB; v is null
// where the sweep does not reach. rule: judged as loss or as suppression
export function judge(type, pts, lo, hi) {
  const range = (a, b) => { const e = [level(pts, a), level(pts, b)]; return e.includes(null) ? null : [...e, ...pts.filter(p => p.hz > a && p.hz < b).map(dB)]; };
  const loss = (a, b) => { const r = range(a, b); return r && -Math.min(...r); }, supp = (a, b) => { const r = range(a, b); return r && -Math.max(...r); };
  const cross = (from, dir, lim, down = true) => { for (let i = from; pts[i + dir]; i += dir) { const a = dB(pts[i]), b = dB(pts[i + dir]); if (down ? a >= lim && b < lim : a < lim && b >= lim) return pts[i].hz + (pts[i + dir].hz - pts[i].hz) * (a - lim) / (a - b); } return null; };
  const idx = hz => { const i = pts.findIndex(p => p.hz >= hz); return i < 0 ? pts.length - 1 : i; }, f = (key, label, unit, v, rule) => ({ key, label, unit, v, rule }), out = [];
  const swr = () => { const w = worst(pts, lo, hi); return f('swr', 'Hoogste SWR in de band', 'swr', w ? swrOf(w) : null); }, mid = (a, b) => a && b ? Math.sqrt(a * b) : null, wide = (a, b) => a && b ? b - a : null;
  if (type !== 'bs') out.push(f('loss', 'Verlies in de band', 'db', loss(lo, hi), 'loss'));
  stops(type, lo, hi).forEach(([a, b, t], i) => out.push(f('s' + (i + 1), t, 'db', supp(a, b), 'supp')));
  if (type === 'lp') out.push(f('edge', 'Kantelpunt (−3 dB)', 'hz', cross(idx(hi), 1, -3)));
  if (type === 'hp') out.push(f('edge', 'Kantelpunt (−3 dB)', 'hz', cross(idx(lo), -1, -3)));
  if (type === 'bp') { const top = pts.reduce((m, p, i) => dB(p) > dB(pts[m]) ? i : m, 0), l = dB(pts[top]) - 3, a = cross(top, -1, l), b = cross(top, 1, l); out.push(f('mid', 'Midden', 'hz', mid(a, b)), f('wide', 'Breedte (−3 dB)', 'hz', wide(a, b))); }
  if (type === 'bs') { const c = pts.reduce((m, p, i) => dB(p) < dB(pts[m]) ? i : m, 0), a = cross(c, -1, -3, false), b = cross(c, 1, -3, false), x = loss(Math.max(pts[0].hz, lo / 3), lo / 2), y = loss(hi * 2, Math.min(pts.at(-1).hz, hi * 2.5));
    out.push(f('mid', 'Midden van de dip', 'hz', mid(a, b)), f('wide', 'Breedte (−3 dB)', 'hz', wide(a, b)), f('loss', 'Verlies op halve en dubbele frequentie', 'db', x == null || y == null ? null : Math.max(x, y), 'loss')); }
  if (type === 'ap') { const c = (lo + hi) / 2, i = idx(c), ok = at(pts, c); out.push(f('lag', 'Fasedraaiing in het midden', 'deg', ok ? lag(pts[i]) : null), f('delay', 'Vertraging in het midden', 'ns', ok ? delays(pts)[i] : null)); }
  if (type !== 'bs') out.push(swr());
  return out;
}
// What to measure. near: only the band and its edges, with few points, to tune by
export function range(type, lo, hi, width, close, n) {
  const mhz = (v, f) => f(v / 1e5) * 1e5;
  if (close) { const c = (lo + hi) / 2, s = Math.max(type === 'bp' ? width * 1.5 : (hi - lo) * 1.5, c * .12); return { from: Math.round(c - s), to: Math.round(c + s), n: 51 }; }
  const [a, b] = { lp: [.07, hi * 4.2], hp: [.1, Math.max(3 * lo, 1.3 * hi)], bp: [.3, hi * 2.5], bs: [.3, hi * 2.5], ap: [.3, hi * 3] }[type];
  return { from: Math.max(5e4, mhz(lo * a, Math.floor)), to: mhz(b, Math.ceil), n };
}
// The THRU: PORT 1 and PORT 2 joined. Refuses a sweep in which hardly anything arrived
export function checkThru(pts) {
  if (pts.some(p => !(Math.hypot(p.tre, p.tim) > .03))) throw new Error('er komt te weinig binnen op poort 2. Verbind de twee kabels rechtstreeks met elkaar en probeer het opnieuw');
  return pts.map(p => ({ hz: p.hz, tre: p.tre, tim: p.tim }));
}
// S21 against the THRU, point by point. The unit's own correction can jump at the edge of a calibration, so only
// a THRU on exactly these frequencies will do; otherwise null
export function against(pts, thru) {
  if (!thru || thru.length < pts.length || pts.some((p, i) => p.hz !== thru[i].hz)) return null;
  return pts.map((p, i) => { const t = thru[i], m = t.tre ** 2 + t.tim ** 2; return { ...p, tre: (p.tre * t.tre + p.tim * t.tim) / m, tim: (p.tim * t.tre - p.tre * t.tim) / m }; });
}
export function s2p(sw, name, demo) {                         // two ports: S11 S21 S12 S22
  const f = v => v.toFixed(8);
  return ['! DipStick LiteVNA 64, over USB', ...(demo ? ['! DEMO: simulated, not a measurement'] : []), ...(plain(name) ? ['! Name: ' + plain(name)] : []), '! Measured ' + stamp(sw.when),
    sw.thru ? '! S21 relative to a THRU measured ' + stamp(sw.thru) : '! S21 as the unit gave it, no THRU in the app', '! S12 and S22 were NOT measured and are written as 0', '# Hz S RI R 50',
    ...sw.points.map(p => `${p.hz} ${f(p.re)} ${f(p.im)} ${f(p.tre)} ${f(p.tim)} 0 0 0 0`)].join('\r\n') + '\r\n';
}
