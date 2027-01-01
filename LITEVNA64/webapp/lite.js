// LiteVNA 64 over USB: the V2 protocol and DipStick's text console. No page in here, so it also runs in Node.
// GPL v3 or later, like DipStick.
const sleep = ms => new Promise(r => setTimeout(r, ms));

export class Link {
  // port: { readable, writable } with byte streams, as Web Serial gives them
  constructor(port) { this.port = port; this.buf = []; this.wake = null; this.closed = null; this.queue = Promise.resolve(); }
  start() {
    this.reader = this.port.readable.getReader();
    this.writer = this.port.writable.getWriter();
    this.pump = (async () => {
      try {
        for (;;) {
          const { value, done } = await this.reader.read();
          if (done) throw new Error('verbinding gesloten');
          for (const b of value) this.buf.push(b);
          this.wake?.();
        }
      } catch (e) { this.closed = e; this.wake?.(); }
    })();
  }
  async stop() {
    this.closed ??= new Error('verbinding gesloten');
    try { await this.reader.cancel(); } catch {}
    try { this.reader.releaseLock(); } catch {}
    try { this.writer.releaseLock(); } catch {}
  }
  write(bytes) { return this.writer.write(Uint8Array.from(bytes)); }
  async until(ready, ms) {
    const end = Date.now() + ms;
    while (!ready()) {
      if (this.closed) throw this.closed;
      const left = end - Date.now();
      if (left <= 0) throw new Error('geen antwoord van de LiteVNA');
      await new Promise(r => { const t = setTimeout(r, left); this.wake = () => { clearTimeout(t); r(); }; });
      this.wake = null;
    }
  }
  async read(n, ms = 1000) { await this.until(() => this.buf.length >= n, ms); return Uint8Array.from(this.buf.splice(0, n)); }
  // One job at a time: a sweep and a text command never mix
  run(job) { const p = this.queue.then(job); this.queue = p.catch(() => {}); return p; }
}

const u16 = v => [v & 255, v >> 8 & 255];
const u64 = v => { const o = []; let b = BigInt(v); for (let i = 0; i < 8; i++) { o.push(Number(b & 255n)); b >>= 8n; } return o; };

export class LiteVNA {
  constructor(link) { this.link = link; }
  hello() {
    return this.link.run(async () => {
      await this.link.write([0, 0, 0, 0, 0, 0, 0, 0, 10]);     // ends whatever was half sent before
      await sleep(250);
      this.link.buf.length = 0;
      await this.link.write([0x10, 0xF0, 0x10, 0xF2, 0x10, 0xF3, 0x10, 0xF4]);
      const id = await this.link.read(4);
      if (id.join() !== '2,2,2,2') throw new Error('dit is geen LiteVNA 64 met DipStick sd8 of nieuwer');
      await this.link.write([0x11, 0x5C]);
      const v = await this.link.read(2);
      return { battery: (v[0] | v[1] << 8) / 1000 };
    });
  }
  text(cmd) {
    return this.link.run(async () => {
      this.link.buf.length = 0;
      await this.link.write(new TextEncoder().encode(cmd + '\n'));
      const str = () => String.fromCharCode(...this.link.buf);
      await this.link.until(() => str().includes('ch> '), 1500);
      const s = str(); this.link.buf.length = 0;
      return s.slice(0, s.indexOf('ch> ')).trim();
    });
  }
  // One sweep: S11 in re, im and S21 in tre, tim. onPart(points so far) while it runs; stopped() true ends it
  // early and gives null. avg: readings per point, 1 to 10.
  sweep(from, to, n, onPart = () => {}, stopped = () => false, avg = 1) {
    return this.link.run(async () => {
      const step = Math.floor((to - from) / (n - 1)), points = [];
      if (!(from >= 50000 && to <= 6300000000 && step >= 1)) throw new Error('bereik klopt niet');
      this.link.buf.length = 0;
      await this.link.write([0x23, 0x00, ...u64(from), 0x23, 0x10, ...u64(step), 0x21, 0x20, ...u16(n), 0x21, 0x22, 1, 0, 0x20, 0x40, avg, 0x20, 0x30, 0]);
      while (points.length < n) {
        if (stopped()) return null;
        const k = Math.min(10, n - points.length);
        await this.link.write([0x18, 0x30, k]);
        const d = new DataView((await this.link.read(k * 32, 2000 + k * 200 * avg)).buffer);
        for (let i = 0; i < k; i++) {
          const o = i * 32, w = d.getInt32(o, true);
          if (d.getUint16(o + 24, true) !== points.length || w <= 0) throw new Error('meetgegevens kloppen niet');
          points.push({ hz: from + points.length * step, re: d.getInt32(o + 8, true) / w, im: d.getInt32(o + 12, true) / w, tre: d.getInt32(o + 16, true) / w, tim: d.getInt32(o + 20, true) / w });
        }
        onPart(points);
      }
      return { points, when: new Date() };
    });
  }
  release() { return this.link.run(() => this.link.write([0x20, 0x26, 2])); }   // the unit's own screens come back at once
  // The unit's clock holds wall time. Returns what was done: 'ok', 'set' or 'none'
  async syncClock(now = () => Date.now()) {
    const wall = ms => ms / 1000 - new Date(ms).getTimezoneOffset() * 60;
    const m = (await this.text('clock')).match(/^(.*), seconds (\d+)/);
    if (!m) return 'none';
    if (/^\d{4}-/.test(m[1]) && Math.abs(+m[2] - wall(now())) <= 2) return 'ok';
    await sleep(1000 - now() % 1000);                          // on the turn of a second
    const t = Math.round(wall(now()));
    const r = (await this.text('clock set ' + t)).match(/^\d{4}-.*, seconds (\d+)/);
    return r && Math.abs(+r[1] - t) <= 2 ? 'set' : 'none';
  }
}

export function values(p) {                                    // from S11, against 50 ohm
  const g = Math.hypot(p.re, p.im), d = (1 - p.re) ** 2 + p.im ** 2;
  return { swr: g < 1 ? (1 + g) / (1 - g) : Infinity, rl: g > 0 ? -20 * Math.log10(g) : Infinity,
           r: d > 0 ? 50 * (1 - g * g) / d : Infinity, x: d > 0 ? 100 * p.im / d : 0 };
}
// S11 at a frequency between two points; null outside the sweep
export function at(pts, hz) {
  if (!pts.length || hz < pts[0].hz || hz > pts.at(-1).hz) return null;
  let a = 0, b = pts.length - 1;
  while (b - a > 1) { const m = a + b >> 1; if (pts[m].hz <= hz) a = m; else b = m; }
  const p = pts[a], q = pts[b], t = q.hz > p.hz ? (hz - p.hz) / (q.hz - p.hz) : 0;
  return { hz, re: p.re + (q.re - p.re) * t, im: p.im + (q.im - p.im) * t };
}
// The highest SWR from lo to hi, both ends included; null if the sweep does not cover them
export function worst(pts, lo, hi) {
  const a = at(pts, lo), b = at(pts, hi);
  return a && b && [a, ...pts.filter(p => p.hz > lo && p.hz < hi), b].reduce((x, y) => Math.hypot(y.re, y.im) > Math.hypot(x.re, x.im) ? y : x);
}
export const best = pts => pts.reduce((a, b) => Math.hypot(b.re, b.im) < Math.hypot(a.re, a.im) ? b : a);

const two = n => String(n).padStart(2, '0');
export const stamp = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
export const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, '?').trim();
export const fileName = (name, d, ext) => `${plain(name).replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '') || 'meting'}_${stamp(d).replace(' ', '_').replace(/:/g, '')}.${ext}`;
export function s1p(sw, name, demo) {
  return ['! DipStick LiteVNA 64, over USB', ...(demo ? ['! DEMO: simulated, not a measurement'] : []), ...(plain(name) ? ['! Name: ' + plain(name)] : []),
    '! Measured ' + stamp(sw.when), '! S11 at PORT 1. Calibrated only where the unit has a calibration', '# Hz S RI R 50',
    ...sw.points.map(p => `${p.hz} ${p.re.toFixed(8)} ${p.im.toFixed(8)}`)].join('\r\n') + '\r\n';
}
// Touchstone, one port: RI, MA or DB, any frequency unit, 50 ohm
export function readS1p(text) {
  let unit = 1e9, fmt = 'MA', r = 50, seen = false; const points = [], info = {};
  for (const raw of text.split(/\r?\n/)) {
    const note = raw.match(/^! (Name|Measured)[: ] *(.+)$/); if (note) info[note[1]] = note[2].trim();
    const s = raw.split('!')[0].trim(); if (!s) continue;
    if (s[0] === '#') {
      if (seen) continue; seen = true;
      const w = s.slice(1).trim().toUpperCase().split(/\s+/);
      w.forEach((x, i) => { const u = { HZ: 1, KHZ: 1e3, MHZ: 1e6, GHZ: 1e9 }[x]; if (u) unit = u; if (['RI', 'MA', 'DB'].includes(x)) fmt = x; if (x === 'R') r = +w[i + 1]; if (['Y', 'Z', 'G', 'H'].includes(x)) throw new Error('dit bestand bevat geen S-parameters'); });
      continue;
    }
    const v = s.split(/\s+/).map(Number);
    if (v.length !== 3 || !v.every(Number.isFinite)) throw new Error('dit is geen leesbaar S1P-bestand');
    const m = fmt === 'DB' ? 10 ** (v[1] / 20) : v[1], h = v[2] * Math.PI / 180;
    points.push({ hz: Math.round(v[0] * unit), ...(fmt === 'RI' ? { re: v[1], im: v[2] } : { re: m * Math.cos(h), im: m * Math.sin(h) }) });
  }
  if (points.length < 2 || points.length > 100000 || points.some((p, i) => i && p.hz <= points[i - 1].hz)) throw new Error('dit is geen leesbaar S1P-bestand');
  if (r !== 50) throw new Error('dit bestand is niet voor 50 ohm');
  return { points, name: info.Name ?? '', when: info.Measured ?? '' };
}
export function csv(sw) {
  const f = (v, n, lim) => Math.max(-lim, Math.min(lim, v)).toFixed(n);
  return ['frequency_hz,s11_re,s11_im,swr_50ohm,return_loss_db,r_ohm,x_ohm',
    ...sw.points.map(p => { const v = values(p); return [p.hz, p.re.toFixed(8), p.im.toFixed(8), f(v.swr, 3, 999), f(v.rl, 2, 120), f(v.r, 2, 99999), f(v.x, 2, 99999)].join(); })].join('\r\n') + '\r\n';
}
