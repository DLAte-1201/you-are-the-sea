// The browser engine against the Python engine: the same 10 s, number by number.
import load from '@mujoco/mujoco'; import { readFileSync as r } from 'fs'; import { Sim, Net } from '../page/src/sim.js';
const J = f => JSON.parse(r(new URL('../page/data/' + f, import.meta.url))); const { C, xml } = J('model.json'), P = J('policy.json'), T = J('trace.json');
const s = new Sim(await load(), xml, C), n = new Net(P.at(-1)); s.wind = .5; let worst = 0; const at = {};
for (let i = 0; i < 500; i++) { s.decide(n.run(s.o), .8 * Math.sin(i * .02 * 1.75)); for (let k = 0; k < C.sub; k++) s.substep(); s.settle(); const e = Math.max(...T[i].slice(0, 17).map((v, k) => k == 9 || k == 12 ? 0 : Math.abs(v - s.d.qpos[k]))); worst = Math.max(worst, e); if ([0, 9, 49, 99, 249, 499].includes(i)) at[i] = e.toExponential(1); }
console.log('max |python - js| over 10 s', worst.toExponential(2), at, 'x', s.d.qpos[0].toFixed(3), T[499][0].toFixed(3), 'spill', s.spill, T[499][17]);
if (!(worst < 1e-3)) { console.log('FAIL'); process.exit(1); }
