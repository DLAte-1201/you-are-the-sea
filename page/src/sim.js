// Port of train/env.py. Same model file, same equations, same weights.
export class Net {
  constructor(j) { this.j = j; this.mu = j.mu; this.sd = j.var.map(v => Math.sqrt(v + 1e-6)); this.L = j.layers.map(l => ({ n: l.b.length, W: Float32Array.from(l.W), b: l.b, o: new Float32Array(l.b.length) })); this.x = new Float32Array(j.mu.length); }
  run(o) {
    let x = this.x; for (let i = 0; i < x.length; i++) x[i] = Math.max(-6, Math.min(6, (o[i] - this.mu[i]) / this.sd[i]));
    this.L.forEach((l, k) => {
      const y = l.o; for (let j = 0; j < l.n; j++) y[j] = l.b[j];
      for (let i = 0, p = 0; i < x.length; i++) { const a = x[i]; for (let j = 0; j < l.n; j++) y[j] += a * l.W[p++]; }
      if (k < this.L.length - 1) for (let j = 0; j < l.n; j++) y[j] = Math.tanh(y[j]);
      x = y;
    }); return x;
  }
}
// Browsers may differ in the last bit of sin, atan2 and friends. Rounding each result to 32 bits makes one wave run the same everywhere.
const F = Math.fround, sin = x => F(Math.sin(x)), cos = x => F(Math.cos(x)), tan = x => F(Math.tan(x)), atan2 = (y, x) => F(Math.atan2(y, x)), hyp = (...a) => { let s = 0; for (const v of a) s += v * v; return Math.sqrt(s); };
const clip = (x, a, b) => Math.max(a, Math.min(b, x)), TAU = Math.PI * 2;
export const ASC = [.45, .8, 14, .45, .8, 14, .5, .5];
export class Sim {
  constructor(M, xml, C) {
    this.M = M; this.C = C; this.m = M.MjModel.from_xml_string(xml.replace('<default>', '<size memory="1M"/><default>')); this.d = new M.MjData(this.m); this.look(); // 20 KB is the most ever used; the default takes 14 MB per robot
    this.DT = C.dt * C.sub; this.A0 = [-C.a0, 2 * C.a0, 0, -C.a0, 2 * C.a0, 0, 0, 0]; this.o = new Float32Array(50);
    this.g = [0, 0, -C.g]; this.gph = [0, 0, 0, 0, 0, 0]; this.wind = 0; this.seaT = 0;
    this.phi = this.dphi = this.ddphi = this.th = this.dth = this.ddth = this.slope = this.brace = 0;
    this.reset();
  }
  look() { const d = this.d; this.grav = this.m.opt.gravity; this.q = d.qpos; this.v = d.qvel; this.u = d.ctrl; this.wa = d.qacc_warmstart; } // when WebAssembly memory grows, old views are dead (length 0)
  // a new crossing starts on a level ship, as in training and in the table; the page does this while the picture is closed
  reset(x = 0) {
    const { d, C, M, m } = this; if (!this.q.length) this.look(); M.mj_resetData(m, d); const q = this.q; q.fill(0); this.v.fill(0); q[0] = x; q[2] = C.z0; q[3] = 1;
    q[7] = q[10] = -C.a0; q[8] = q[11] = 2 * C.a0; this.act = new Float64Array(8); this.f = this.f0 = C.freeboard; this.spill = 0; this.dV = 0;
    this.vcmd = 0; this.vtar = C.v; this.fallen = false; this.t = 0; this.phi = this.dphi = this.ddphi = this.th = this.dth = this.ddth = this.slope = this.brace = 0; this.g = [0, 0, -C.g]; for (let i = 0; i < 3; i++) this.grav[i] = this.g[i]; M.mj_forward(m, d); this.obs();
  }
  sea(push) {
    if (!this.q.length) this.look();
    const { C, DT, gph: g, wind: w } = this, t = this.seaT, S = sin;
    const gust = .5 * S(1.1 * t + g[0]) + .3 * S(2.3 * t + g[1]) + .2 * S(4.1 * t + g[2]);
    this.slope += (C.slope_max * .62 * push + w * (C.wind_heel * .6 + .035 * gust) - this.slope) * DT / .22;
    const W = C.ship_w; this.ddphi = -W * W * (this.phi + C.ship_cub * this.phi * this.phi * this.phi) - 2 * (.12 + C.ship_z) * W * this.dphi + W * W * this.slope;
    this.dphi += this.ddphi * DT; this.phi += this.dphi * DT;
    const P = C.pitch_w, pt = .25 * Math.abs(this.slope) * S(1.7 * t + g[3]) + w * (.035 * S(2 * t + g[4]) + .02 * S(3.9 * t + g[5]));
    this.ddth = -P * P * this.th - 2 * C.pitch_z * P * this.dth + P * P * pt; this.dth += this.ddth * DT; this.th += this.dth * DT;
    const G = C.g + 6 * this.slope * S(1.9 * t + g[0]);
    this.g[0] = G * S(this.th) - C.arm_h * this.ddth; this.g[1] = -G * S(this.phi) + C.arm_h * this.ddphi; this.g[2] = -G * cos(this.phi) * cos(this.th);
    const b = clip((Math.abs(this.ddphi) + .5 * Math.abs(this.ddth)) / .8 - .15, 0, 1); this.brace += (b - this.brace) * DT / (b > this.brace ? .12 : .7);
    this.grav[0] = this.g[0]; this.grav[1] = this.g[1]; this.grav[2] = this.g[2]; this.seaT += DT;
  }
  obs() {
    if (!this.q.length) this.look(); const { C, o, g, q, v } = this, [w, x, y, z] = [q[3], q[4], q[5], q[6]];
    const R = this.R = [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)];
    const yaw = this.yaw = atan2(R[3], R[0]), cy = cos(yaw), sy = sin(yaw), gl = hyp(...g); let k = 0;
    this.gb = [0, 1, 2].map(i => -(R[i] * g[0] + R[3 + i] * g[1] + R[6 + i] * g[2]) / gl);
    for (const a of this.gb) o[k++] = a * 3; for (let i = 6; i < 9; i++) o[k++] = R[i] * 3; for (let i = 3; i < 6; i++) o[k++] = v[i] * .5;
    this.vx = cy * v[0] + sy * v[1]; this.htar = C.z0 - C.h_lo * this.brace;
    o[k++] = this.vx * 2; o[k++] = (-sy * v[0] + cy * v[1]) * 2; o[k++] = v[2] * 2; o[k++] = yaw * 2; o[k++] = q[1] * 3; o[k++] = this.vcmd * 2; o[k++] = (q[2] - this.htar) * 10; o[k++] = this.brace;
    for (const [i, j] of [[7, 0], [8, 1], [10, 3], [11, 4], [13, 6], [14, 7]]) o[k++] = (q[i] - this.A0[j]) * 2;
    for (const i of [6, 7, 9, 10, 12, 13]) o[k++] = v[i] * .15; o[k++] = v[8] * .08; o[k++] = v[11] * .08; o[k++] = q[15] * 4; o[k++] = q[16] * 4; o[k++] = v[14] * .3; o[k++] = v[15] * .3;
    for (let i = 0; i < 8; i++) o[k++] = this.act[i];
    o[k++] = this.phi * 5; o[k++] = this.dphi * 3; o[k++] = this.ddphi; o[k++] = this.th * 8; o[k++] = this.dth * 4; o[k++] = (gl - C.g) * .3; o[k++] = this.f * 20; return o;
  }
  // one policy tick (20 ms): decide() then sub x substep(), then settle()
  decide(a, push) {
    for (let i = 0; i < 8; i++) this.act[i] += (clip(a[i], -2, 2) - this.act[i]) * .5;
    this.vcmd += clip(this.vtar - this.vcmd, -.9 * this.DT, .9 * this.DT); this.sea(push);
    const c = this.u; for (let i = 0; i < 8; i++) c[i] = this.A0[i] + ASC[i] * this.act[i]; this.wa.fill(0);
  }
  substep() { this.M.mj_step(this.m, this.d); }
  settle() {
    if (!this.q.length) this.look(); const { C, DT, q } = this, amp = C.bowl_r * tan(clip(hyp(q[15], q[16]), 0, 1.2)); let s = 0;
    for (let i = 0; i < 9; i++) { const e = Math.max(amp * cos(i * Math.PI / 16) - this.f, 0); s += e * Math.sqrt(e); }
    this.dV = Math.min(.6 * 2 / 3 * Math.sqrt(2 * C.g) * s / 9 * Math.PI * C.bowl_r * DT, 2e-5, Math.max(0, C.soup_l * 1e-3 - this.spill)); this.f += this.dV / (Math.PI * (C.bowl_r * C.bowl_r)); this.spill += this.dV;
    this.t += DT; this.obs(); this.fallen = this.R[8] < .55 || q[2] < .19;
  }
  // the whole state at a policy tick: another brain can take over from the very same instant
  snap() { return { q: this.q.slice(), v: this.v.slice(), o: this.o.slice(), act: this.act.slice(), g: this.g.slice(), gph: this.gph.slice(), k: KEYS.map(k => this[k]) }; }
  put(z) {
    const { M, m, d } = this; if (!this.q.length) this.look(); M.mj_resetData(m, d); this.q.set(z.q); this.v.set(z.v); this.act = z.act.slice(); this.g = z.g.slice(); this.gph = z.gph.slice(); KEYS.forEach((k, i) => { this[k] = z.k[i]; });
    for (let i = 0; i < 3; i++) this.grav[i] = this.g[i]; this.dV = 0; this.fallen = false; M.mj_forward(m, d); this.obs(); this.o.set(z.o);
  }
}
const KEYS = 'f f0 spill vcmd vtar seaT wind phi dphi ddphi th dth ddth slope brace t'.split(' ');
