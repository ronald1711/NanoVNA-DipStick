// Low-pass filters: design, response and figures. No page in here, so it also runs in Node.
// GPL v3 or later, like DipStick.
import { at, worst, values, stamp, plain } from './lite.js';
// Toroids: nH per turn squared, sizes in mm
export const CORES = { 'T37-6': { al: 3.0, od: 9.53, id: 5.21, h: 3.25 }, 'T37-2': { al: 4.0, od: 9.53, id: 5.21, h: 3.25 }, 'T50-6': { al: 4.0, od: 12.7, id: 7.7, h: 4.83 }, 'T50-2': { al: 4.9, od: 12.7, id: 7.7, h: 4.83 } };
const E12 = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82], E24 = [...E12, 11, 13, 16, 20, 24, 30, 36, 43, 51, 62, 75, 91].sort((a, b) => a - b);
const QL = 150, QC = 1000, Z = 50, WIRE = .4;                 // a usual Q for a small toroid, and for C0G
export function standard(pf, series = 'E12') {
  const list = series === 'E24' ? E24 : E12, d = 10 ** Math.floor(Math.log10(pf) - 1), all = [...list, 100].map(v => +(v * d).toPrecision(3));
  return all.reduce((a, b) => Math.abs(Math.log(b / pf)) < Math.abs(Math.log(a / pf)) ? b : a);
}
// Chebyshev prototype, odd order, ripple in dB
export function prototype(n, ripple) {
  const g = Math.sinh(Math.log(1 / Math.tanh(ripple / 17.3718)) / (2 * n)), a = k => Math.sin((2 * k - 1) * Math.PI / (2 * n)), b = k => g * g + Math.sin(k * Math.PI / n) ** 2, out = [2 * a(1) / g];
  for (let k = 2; k <= n; k++) out.push(4 * a(k - 1) * a(k) / (b(k - 1) * out[k - 2]));
  return out;
}
// Parts in order: C to ground (pF), L in line (turns, or nH before rounding), C, ...
export const nH = (turns, core) => CORES[core].al * turns * turns;
export const wire = (turns, core) => { const c = CORES[core]; return Math.ceil((turns * (c.od - c.id + 2 * c.h + 4 * WIRE) + 60) / 10); };   // cm, with both ends
export const fits = (turns, core) => turns <= Math.floor(Math.PI * (CORES[core].id - WIRE) / (WIRE * 1.2));                                  // one layer
const farads = (parts, core) => parts.map((v, i) => i % 2 ? nH(v, core) * 1e-9 : v * 1e-12);
// S11 and S21 between 50 ohm, with losses; si holds farads and henries in turn
export function response(si, hz) {
  const w = 2 * Math.PI * hz; let A = [1, 0], B = [0, 0], C = [0, 0], D = [1, 0];
  const add = (x, y, r, i) => [x[0] + y[0] * r - y[1] * i, x[1] + y[0] * i + y[1] * r];
  si.forEach((v, k) => { const x = w * v; if (k % 2) { B = add(B, A, x / QL, x); D = add(D, C, x / QL, x); } else { A = add(A, B, x / QC, x); C = add(C, D, x / QC, x); } });
  const b = [B[0] / Z, B[1] / Z], c = [C[0] * Z, C[1] * Z], n = [A[0] + b[0] + c[0] + D[0], A[1] + b[1] + c[1] + D[1]], m = n[0] ** 2 + n[1] ** 2, t = [A[0] + b[0] - c[0] - D[0], A[1] + b[1] - c[1] - D[1]];
  return { hz, re: (t[0] * n[0] + t[1] * n[1]) / m, im: (t[1] * n[0] - t[0] * n[1]) / m, tre: 2 * n[0] / m, tim: -2 * n[1] / m };
}
export const curve = (parts, core, freqs) => { const si = farads(parts, core); return freqs.map(f => response(si, f)); };
export const dB = p => { const m = p.tre ** 2 + p.tim ** 2; return m > 1e-14 ? 10 * Math.log10(m) : -140; };
const swrOf = p => values(p).swr;
// The worst that parts of plus or minus tol can do: SWR in the band, and least suppression of the second harmonic
export function spread(parts, core, lo, hi, tol = .05) {
  const si = farads(parts, core); let swr = 1, h2 = Infinity;
  for (let m = 0; m < 1 << si.length; m++) {
    const q = si.map((v, i) => v * (m >> i & 1 ? 1 + tol : 1 - tol));
    for (const f of [lo, (lo + hi) / 2, hi]) swr = Math.max(swr, swrOf(response(q, f)));
    h2 = Math.min(h2, -dB(response(q, 2 * lo)));
  }
  return { swr, h2 };
}
// Tries every mirrored set of parts one can buy, with whole turns, around a Chebyshev start. Picks the one that
// suppresses the second harmonic best while the band stays well matched, also with parts 5% off
export function design({ lo, hi, order = 7, series = 'E12', core = 'T37-6' }) {
  const w = 2 * Math.PI * hi * 1.15, ideal = prototype(order, .1).map((v, i) => i % 2 ? v * Z / w * 1e9 : v / (w * Z) * 1e12), half = ideal.slice(0, (order + 1) / 2);
  const list = series === 'E24' ? E24 : E12, caps = [10, 100, 1000].flatMap(d => list.map(v => v * d / 10)).concat(list.map(v => v * 1000));
  const choices = half.map((v, i) => i % 2 ? [...Array(99).keys()].slice(1).filter(t => nH(t, core) > v * .72 && nH(t, core) < v * 1.25) : caps.filter(c => c > v * .55 && c < v * 1.25));
  const check = [lo, (lo + hi) / 2, hi], low = [.3, .5, .7, .85].map(k => k * lo), found = [];
  const mirror = h => [...h, ...h.slice(0, -1).reverse()];
  const go = h => {
    if (h.length < half.length) { for (const v of choices[h.length]) go([...h, v]); return; }
    const parts = mirror(h), si = farads(parts, core), swr = Math.max(...check.map(f => swrOf(response(si, f))));
    if (swr <= 1.25 && low.every(f => swrOf(response(si, f)) <= 1.5)) found.push({ parts, h2: -dB(response(si, 2 * lo)) });
  };
  go([]); found.sort((a, b) => b.h2 - a.h2);
  return (found.find(d => spread(d.parts, core, lo, hi).swr <= 1.85) ?? found[0] ?? { parts: ideal.map((v, i) => i % 2 ? Math.max(1, Math.round(Math.sqrt(v / CORES[core].al))) : standard(v, series)) }).parts;
}
// Level in dB at a frequency, between two points; null outside the sweep
export function level(pts, hz) {
  if (!at(pts, hz)) return null;
  const i = Math.max(1, pts.findIndex(p => p.hz >= hz)), a = pts[i - 1], b = pts[i], t = (hz - a.hz) / (b.hz - a.hz);
  return dB(a) + (dB(b) - dB(a)) * t;
}
// The figures a filter is judged by. Losses and suppression as positive dB; null where the sweep does not reach
export function judge(pts, lo, hi) {
  const range = (a, b) => { const e = [level(pts, a), level(pts, b)]; return e.includes(null) ? null : [...e, ...pts.filter(p => p.hz > a && p.hz < b).map(dB)]; };
  const most = (a, b) => { const r = range(a, b); return r && -Math.max(...r); }, r = range(lo, hi), w = worst(pts, lo, hi);
  let edge = null;
  for (let i = 1; i < pts.length; i++) { const a = dB(pts[i - 1]), b = dB(pts[i]); if (pts[i].hz > hi && a >= -3 && b < -3) { edge = pts[i - 1].hz + (pts[i].hz - pts[i - 1].hz) * (a + 3) / (a - b); break; } }
  return { loss: r && -Math.min(...r), h2: most(2 * lo, 2 * hi), h3: most(3 * lo, 3 * hi), edge, swr: w ? swrOf(w) : null };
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
