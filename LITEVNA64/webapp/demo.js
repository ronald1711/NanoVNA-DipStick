// A made-up LiteVNA behind the same protocol: a dipole for the middle of the range. For ?demo and the tests.
export function demoPort() {
  let out, reg = {}, idx = 0, line = '', q = [], skew = -3600, busy = false;
  const send = b => out.enqueue(Uint8Array.from(b)), txt = s => send(new TextEncoder().encode(s));
  const wall = () => Math.floor(Date.now() / 1000 - new Date().getTimezoneOffset() * 60) + skew;
  const num = (a, n) => a.slice(0, n).reduceRight((v, b) => v * 256 + b, 0);
  async function eat() {
    if (busy) return; busy = true;
    for (;;) {
      if (!q.length) break;
      const c = q[0];
      if (line || (c >= 65 && c <= 122)) {
        q.shift();
        if (c !== 10 && c !== 13) { line += String.fromCharCode(c); continue; }
        const m = line.match(/^clock set (\d+)$/); if (m) skew += +m[1] - wall();
        txt(line.startsWith('clock') ? `${new Date(wall() * 1000).toISOString().slice(0, 19).replace('T', ' ')}, seconds ${wall()}, bpdc 00008103\r\nch> ` : `${line}?\r\nch> `);
        line = ''; continue;
      }
      const need = { 0x10: 2, 0x11: 2, 0x18: 3, 0x20: 3, 0x21: 4, 0x23: 10 }[c] ?? 1;
      if (q.length < need) break;
      const a = q.splice(0, need);
      if (c === 0x10) send([2]);
      else if (c === 0x11) send([0x04, 0x10]);
      else if (c >= 0x20) { reg[a[1]] = num(a.slice(2), 8); if (a[1] === 0x30) idx = 0; }
      else if (c === 0x18) for (let i = 0; i < a[2]; i++) {
        await new Promise(r => setTimeout(r, demoPort.delay));
        const hz = reg[0] + idx * reg[0x10], mid = reg[0] + reg[0x10] * (reg[0x20] - 1) * .46;
        const r = 62, x = 45 * (hz / mid - mid / hz) * 26, n = (r + 50) ** 2 + x * x, v = new DataView(new ArrayBuffer(32));
        v.setInt32(0, 1 << 24, true);
        const two = demoPort.dut?.(hz);                         // a filter or a cable, from the Filters tab
        if (two) [two.re, two.im, two.tre, two.tim].forEach((q, k) => v.setInt32(8 + 4 * k, q * 2 ** 24, true));
        else { v.setInt32(8, ((r - 50) * (r + 50) + x * x) / n * 2 ** 24, true); v.setInt32(12, 100 * x / n * 2 ** 24, true); }
        v.setUint16(24, idx, true); idx++;
        send(new Uint8Array(v.buffer));
      }
    }
    busy = false;
  }
  return { demo: true, async open() {}, async close() {}, readable: new ReadableStream({ start(c) { out = c; } }), writable: new WritableStream({ write(b) { q.push(...b); eat(); } }) };
}
demoPort.delay = 12; demoPort.dut = null;
