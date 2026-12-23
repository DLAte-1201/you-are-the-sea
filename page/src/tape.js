// A wave = one seed (the small gusts) and what the hand and the wind did, from the start of the crossing.
// The live game itself runs on these rounded values, so a tape is not a copy of the run: it is the run.
export const MAXN = 4094, HOLD = 2, LEV = 7, WLEV = 20;                       // one sample per 40 ms, push in sevenths, wind in twentieths
export const phases = seed => { let a = seed + 1 | 0; return Array.from({ length: 6 }, () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 * 6.283185; }); };
export class Tape {
  constructor(seed) { this.seed = seed; this.p = []; this.w = []; this.n = 0; }
  // called once per policy tick; returns the values the sea really gets
  rec(push, wind) { if (this.n++ % HOLD == 0) { this.p.push(Math.round(push * LEV)); this.w.push(Math.round(wind * WLEV)); } return this.at(this.n - 1); }
  at(i) { const k = i / HOLD | 0; return k < this.p.length ? [this.p[k] / LEV, this.w[k] / WLEV] : [0, (this.w.at(-1) || 0) / WLEV]; }
}
// ---- short link: adaptive binary range coder (as in LZMA), then base64url
const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', VER = 1;
class Enc { constructor() { this.lo = 0; this.r = 0xffffffff; this.c = 0; this.cs = 1; this.b = []; this.P = {}; }
  sh() { if (this.lo < 0xff000000 || this.lo > 0xffffffff) { const k = this.lo > 0xffffffff ? 1 : 0; let c = this.c; do { this.b.push(c + k & 255); c = 255; } while (--this.cs); this.c = Math.floor(this.lo / 16777216) & 255; } this.cs++; this.lo = (this.lo % 16777216) * 256; }
  bit(k, v) { const p = this.P[k] ?? 1024, m = Math.floor(this.r / 2048) * p; if (!v) { this.r = m; this.P[k] = p + (2048 - p >> 4); } else { this.lo += m; this.r -= m; this.P[k] = p - (p >> 4); } while (this.r < 16777216) { this.r *= 256; this.sh(); } return v; }
  end() { for (let i = 0; i < 5; i++) this.sh(); const b = this.b.slice(1); while (b.length && !b.at(-1)) b.pop(); return b; } }
class Dec { constructor(b) { this.b = b; this.i = 0; this.r = 0xffffffff; this.v = 0; this.P = {}; for (let i = 0; i < 4; i++) this.v = this.v * 256 + this.nx(); }
  nx() { return this.b[this.i++] || 0; }
  bit(k) { const p = this.P[k] ?? 1024, m = Math.floor(this.r / 2048) * p; let v; if (this.v < m) { v = 0; this.r = m; this.P[k] = p + (2048 - p >> 4); } else { v = 1; this.v -= m; this.r -= m; this.P[k] = p - (p >> 4); } while (this.r < 16777216) { this.r *= 256; this.v = this.v * 256 + this.nx(); } return v; } }
function walk(c, t) { // the same path writes and reads; c.bit(key, value) returns the bit
  const raw = (k, n, v) => { let o = 0; for (let i = n - 1; i >= 0; i--) o |= c.bit(k + i + (i > n - 3 ? '' : 'r' + i), v >> i & 1) << i; return o; };
  if (raw('v', 4, VER) != VER) throw Error('wave from another version'); t.seed = raw('s', 12, t.seed); const N = raw('n', 11, t.p.length); let a = 0, d = 0, w = 0;
  for (let i = 0; i < N; i++) {
    const v = t.p[i] ?? 0, e = Math.abs(a) == LEV ? 1 : a == 0 ? 2 : 0, q = Math.min(2, Math.abs(d)), x = v - a; let y = 0;
    if (c.bit('m' + e + q, x ? 1 : 0)) { const up = a == LEV ? 0 : a == -LEV ? 1 : c.bit('u' + Math.sign(d) + (a > 0), x > 0 ? 1 : 0); let m = 1, M = up ? LEV - a : a + LEV; while (m < M && c.bit('l' + Math.min(m, 5) + (q > 0), Math.abs(x) > m ? 1 : 0)) m++; y = up ? m : -m; }
    d = y; a += y; t.p[i] = a; if (c.bit('w', (t.w[i] ?? 0) != w ? 1 : 0)) w = Math.min(WLEV, raw('x', 5, t.w[i] ?? 0)); t.w[i] = w;
  } t.n = N * HOLD; return t;
}
export function toLink(t) { const e = new Enc(); walk(e, { seed: t.seed, p: t.p.slice(), w: t.w.slice() }); const b = e.end(); let s = ''; for (let i = 0; i < b.length; i += 3) { const x = b[i] << 16 | (b[i + 1] || 0) << 8 | (b[i + 2] || 0); s += A[x >> 18] + A[x >> 12 & 63] + (i + 1 < b.length ? A[x >> 6 & 63] : '') + (i + 2 < b.length ? A[x & 63] : ''); } return s; }
export function fromLink(s) { if (s.length > 6000) throw Error('broken link'); const b = []; let x = 0, n = 0; for (const c of s) { const k = A.indexOf(c); if (k < 0) throw Error('broken link'); x = (x << 6 | k) & 0xffffff; n += 6; if (n >= 8) { n -= 8; b.push(x >> n & 255); } } const t = walk(new Dec(b), new Tape(0)); if (t.p.length < 10) throw Error('empty wave'); return t; }
