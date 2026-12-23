import load from '@mujoco/mujoco'; import { readFileSync as r } from 'fs'; import { Sim, Net } from '../page/src/sim.js'; import { Tape, toLink, fromLink, phases } from '../page/src/tape.js';
// random tapes: exact round trip
let bad = 0, sd = 9; const R = () => (sd = sd * 16807 % 2147483647) / 2147483647;
for (let k = 0; k < 3000; k++) { const t = new Tape(R() * 4096 | 0); let p = 0, w = 0; const n = 20 + R() * 1500 | 0, wild = R(); for (let i = 0; i < n; i++) { p = Math.max(-1, Math.min(1, p + (R() - .5) * wild)); if (R() < .01) w = R(); t.rec(p, w); } const u = fromLink(toLink(t)); if (u.seed != t.seed || '' + u.p != '' + t.p || '' + u.w != '' + t.w) bad++; }
console.log('round trip bad', bad, 'of 3000');
const { C, xml } = JSON.parse(r('page/data/model.json')), P = JSON.parse(r('page/data/policy.json')), M = await load(), LEN = 12.4, cl = (x, a, b) => Math.max(a, Math.min(b, x)), net = new Net(P.at(-1));
const tick = (s, i, t) => { const [p, w] = t.at(i); s.wind = w; s.vtar = cl((LEN - .28 - s.d.qpos[0]) * .9, -.1, C.v); s.decide(net.run(s.o), p * 2.2); for (let k = 0; k < C.sub; k++) s.substep(); s.settle(); };
for (const [nm, f] of [['bang', (t, s, h) => Math.sign(h[Math.max(0, h.length - 12)] + 1e-4)], ['sine', t => .8 * Math.sin(t * 1.7)]]) {
  const s = new Sim(M, xml, C), t = new Tape(1234), h = []; s.gph = phases(t.seed); let push = 0, z; for (let i = 0; i < 1000; i++) { h.push(s.dphi); push += (f(i * .02, s, h) - push) * .24; t.rec(push, i > 300 ? .35 : 0); if (i == 400) z = s.snap(); tick(s, i, t); }
  const l = toLink(t), u = fromLink(l), a = new Sim(M, xml, C), b = new Sim(M, xml, C); a.gph = phases(u.seed); for (let i = 0; i < 1000; i++) tick(a, i, u); b.put(z); for (let i = 400; i < 1000; i++) tick(b, i, u);
  const D = (x, y) => Math.max(...x.d.qpos.map((v, i) => Math.abs(v - y.d.qpos[i]))); console.log(nm, 'link chars', l.length, 'from link: max diff', D(s, a), '| taken over at 8 s: max diff', D(s, b), 'x', s.d.qpos[0].toFixed(3));
}
if (bad) process.exit(1);
