import * as T from 'three'; import { wave as waterline, water as body } from './water.js'; import { casters } from './batch.js';
import loadMujoco from '@mujoco/mujoco';
import model from '../data/model.json'; import results from '../data/results.json';
import { Sim, Net } from './sim.js'; import { Robot } from './robot.js'; import { Room, Mess } from './room.js'; import { Tape, toLink, fromLink, phases, MAXN, HOLD } from './tape.js'; import { Sound } from './sound.js';
const BOOT = window.BOOT || { go() { }, fail(w) { console.error(w); }, held: false, hand: 0, push: () => 0 }, keep = { get(k) { try { return localStorage[k]; } catch { return null; } }, set(k, v) { try { localStorage[k] = v; } catch { } } }; // some in-app browsers forbid storage
const $ = i => document.getElementById(i), Q = new URLSearchParams(location.search), MAN = Q.has('manual'), C = model.C, LEN = 12.4, PUSH = results.push, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
$('c').addEventListener('webglcontextlost', e => { e.preventDefault(); if (window.SEA) SEA.pause = true; BOOT.fail('graphics lost'); });
const GL = { alpha: true, depth: true, stencil: false, antialias: !BOOT.lite, premultipliedAlpha: true, powerPreference: BOOT.lite ? 'default' : 'high-performance', preserveDrawingBuffer: MAN }, gl = $('c').getContext('webgl2', GL); if (!gl) { BOOT.fail('no WebGL 2', BOOT.fails ? 'This browser gives the page no 3D graphics (WebGL 2) right now.' : ''); await new Promise(() => { }); }
const R = new T.WebGLRenderer({ canvas: $('c'), context: gl, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: MAN }); R.setPixelRatio(Math.min(devicePixelRatio || 1, BOOT.lite ? 1.25 : 2)); R.setSize(innerWidth, innerHeight, false); R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.02; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
const mark = { code: performance.now() }, at = k => { mark[k] = Math.round(performance.now()); };
if (!document.hidden) await new Promise(r => setTimeout(r)); const scene = new T.Scene(), cam = new T.PerspectiveCamera(34, 1, .05, 160); T.Object3D.DEFAULT_UP.set(0, 0, 1); scene.fog = new T.Fog(0x2a170c, 4.5, 15);
{ // reflections: a small lamp-lit room of our own
  const s = new T.Scene(), box = (c, i, p, z) => { const m = new T.Mesh(new T.BoxGeometry(...z), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i) })); m.position.set(...p); s.add(m); }; s.background = new T.Color(0x1c0f08); box(0x5a3216, .5, [0, 0, -2.2], [12, 6, .1]); box(0xa8895a, .55, [0, 0, 2.6], [12, 6, .1]);
  for (const x of [-4, 0, 4]) box(0xffb765, 9, [x, 0, 2.1], [.8, .8, .2]); for (const y of [2.6, -2.6]) { box(0x8a6a40, .42, [0, y, 0], [12, .1, 6]); for (const x of [-4, -1.5, 1.5, 4]) box(0xffa765, 2.6, [x, y * .97, .4], [.9, .1, .9]); } const p = new T.PMREMGenerator(R); scene.environment = p.fromScene(s, .03).texture; scene.environmentIntensity = .46;
}
const key = new T.SpotLight(0xffdcb0, 23, 7, .62, .7, 1.8); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -.0004; key.shadow.normalBias = .012; key.shadow.camera.near = .4; key.shadow.camera.far = 5; key.shadow.radius = 5;
const rim = new T.DirectionalLight(0x86b7d8, .4), hemi = new T.HemisphereLight(0xffe6c8, 0x2a1a14, .34);
// the room is built and its shaders compile while the physics engine is still on the wire
const breath = () => BOOT.on === false || MAN || document.hidden ? null : new Promise(r => { requestAnimationFrame(() => setTimeout(r)); setTimeout(r, 50); }), room = new Room(); await breath(); for (const _ of room.build(C, LEN, Q.has('few') || matchMedia('(pointer:coarse)').matches || BOOT.lite)) await breath(); const bot = new Robot(C, null); await breath(); room.ship.add(bot.root, key, key.target, rim, rim.target, hemi); scene.add(room.ship, room.out, room.skins, bot.skins);
{ const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), k = x.createRadialGradient(32, 32, 0, 32, 32, 32); k.addColorStop(0, 'rgba(0,0,0,.55)'); k.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = k; x.fillRect(0, 0, 64, 64); const t = new T.CanvasTexture(c); bot.blob = [0, 1, 2].map(i => { const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); m.scale.set(...(i ? [.16, .10] : [.62, .56]), 1); m.position.z = .0025 + i * .0002; m.renderOrder = 1; room.ship.add(m); return m; }); }
scene.matrixWorldAutoUpdate = false; const shot = () => { for (const c of casters) c.userData.again(); R.render(scene, cam); };
at('built'); const PACK = window.PACK, warm = (async () => { cam.position.set(2.2, -.6, 1.2); cam.up.set(0, 0, 1); cam.lookAt(0, 0, .4); await R.compileAsync(scene, cam); at('shaders'); R.setScissor(0, 0, 8, 8); R.setScissorTest(true); scene.updateMatrixWorld(); shot(); R.setScissorTest(false); at('warm'); })();
const engine = PACK.engine.then?.(m => (at('engine'), m)), M = await loadMujoco({ instantiateWasm(im, done) { engine.then(m => WebAssembly.instantiate(m, im).then(i => done(i, m))); return {}; } }), sim = new Sim(M, model.xml, C), { policies, last } = await PACK.brain, nets = policies.map((p, i) => i == policies.length - 1 ? new Net({ ...p, layers: p.layers.map((l, k) => ({ ...l, W: last[k] })) }) : null);
const rest = PACK.rest.then(W => policies.forEach((p, i) => { nets[i] ||= new Net({ ...p, layers: p.layers.map((l, k) => ({ ...l, W: W[i][k] })) }); })); // the less trained brains arrive after the first picture
at('physics');
// generated parts: the first picture waits for them until 3.2 s after the visit began; later ones are put on while the picture is closed


// ---- state
const LAST = nets.length - 1, MID = nets.length - 2;
const st = { stage: nets.length - 1, mode: 'cross', tm: 0, n: 1, served: 0, best: +(keep.get('sea_best') || 0), push: 0, hand: 0, held: false, key: 0, wind: 0, touched: MAN, idle: 0, t: 0, energy: 0, wipe: 1, wipeTo: 0, mood: '', cx: 0, snd: null, spillT: 0, tick: 0 };
const spilled = () => clamp(sim.spill / VOL, 0, 1), VOL = C.soup_l * 1e-3;
let prev = Float64Array.from(sim.d.qpos), cur = prev.slice(), acc = 0, ship = [0, 0], shipP = [0, 0], shipC = [0, 0]; const q = new Float64Array(17);
function sync() { cur.set(sim.d.qpos); prev.set(cur); }
let tape = null, seeds = Date.now() % 4096;
function restart(x) { sim.reset(x); seeds = (seeds * 5 + 1237) % 4096; tape = new Tape(seeds); tape.pure = x == 0 && st.stage == LAST; tape.mine = 0; sim.gph = phases(tape.seed); sim.seaT = 0;  sync(); st.tick = 0; shipP = shipC = [0, 0]; }
function card(a, b) { $('card').innerHTML = a ? `<b>${a}</b><span>${b}</span>` : ''; $('card').classList.toggle('on', !!a); }
const over = () => { if (tape.pure && tape.mine > 25 && tape.n <= MAXN) { const z = ag.last = new Tape(tape.seed); z.p = tape.p.slice(); z.w = tape.w.slice(); z.n = z.p.length * HOLD; ag.end = [st.mode, sim.spill, ...sim.d.qpos, ...sim.d.qvel]; ag.fresh = true; prepare(ag.last, 0); $('ba').hidden = false; } }; // a finished crossing can be run again
function tickPolicy() {
  const left = LEN - .28 - cur[0]; sim.vtar = st.mode == 'cross' ? clamp(left * .9, -.1, C.v) : st.mode == 'served' ? clamp(left * .8, -.15, .2) : 0; const [p, w] = tape.rec(...(st.feed ? st.feed.at(tape.n) : [st.push, st.wind])); if (st.feed) st.push += (p - st.push) * .3; if (st.stage != LAST) tape.pure = false; if (st.touched && Math.abs(p) > .5) tape.mine++; sim.wind = w; shipP = shipC;
  sim.decide(nets[st.stage].run(sim.o), p * PUSH); shipC = [sim.phi, sim.th];
}
function rules(dt) {
  st.tm += dt; const p = Math.round(spilled() * 100), y = Math.abs(cur[1]);
  if (sim.dV > 1e-7) st.spillT = .5; st.spillT -= dt; const tl = Math.hypot(sim.g[0], sim.g[1]) / 9.81; st.pk = Math.max((st.pk || 0) * (1 - dt * .25), tl); st.calm = tl < st.pk * .45 ? (st.calm || 0) + dt : 0; st.proud = Math.max(0, (st.proud || 0) - dt); if (st.mode == 'cross' && st.pk > .2 && st.calm > .28 && st.t > (st.np || 0)) { st.proud = 1.0; st.np = st.t + 5; st.pk = 0; if (st.stage == nets.length - 1) st.snd?.chirp(); } st.mood = st.mode == 'served' ? 'served' : st.mode == 'fallen' ? 'fallen' : st.spillT > 0 ? 'spill' : st.proud > 0 ? 'proud' : '';
  if (st.mode == 'cross' && (sim.fallen || (st.wall = y > .60 || Math.abs(sim.yaw) > 1.25 ? (st.wall || 0) + dt : 0) > 2.2)) { st.mode = 'fallen'; st.tm = 0; over(); st.snd?.down(); score(100); if (st.stage == nets.length - 1) card('You sank it.', 'It gets up. It always gets up.'); else card('', ''); }
  if (st.mode == 'cross' && LEN - cur[0] < .40 && Math.abs(sim.vx) < .10) { st.mode = 'served'; st.tm = 0; over(); st.served++; st.snd?.bell(); setTimeout(() => st.snd?.up(), 350); score(p); card(`Served. ${p < 1 && sim.spill > 1e-7 ? Math.min(99.9, 100 - spilled() * 100).toFixed(1) : 100 - p}% of the soup.`, p < 1 ? (sim.spill > 1e-7 ? 'A few drops. Find the ship\'s rhythm, sea.' : 'Not a drop. Find the ship\'s rhythm, sea.') : `You spilled ${p}%. Table 9 did not notice.`); $('n').textContent = st.served; }
  const wait = st.mode == 'served' ? 3.4 : st.stage == nets.length - 1 ? 2.8 : 1.5; if (st.mode != 'cross' && st.tm > wait) { st.wipeTo = 1; if (ag.fresh && !ag.seen) ag.want = true; } if (ag.want && st.wipeTo) return;
  if (st.wipeTo && st.wipe > .995) { const x = st.mode == 'fallen' && st.stage < nets.length - 1 && cur[0] < LEN - 3 && cur[0] > -1 ? cur[0] : 0; restart(x); st.wall = 0; if (!x) room.clear(); st.mode = 'cross'; st.tm = 0; st.n++; st.wipeTo = 0; st.cx = x; card('', ''); }
}
function score(p) { if (st.stage < nets.length - 1) return; if (p > st.best) { st.best = p; keep.set('sea_best', p); } $('best').textContent = st.best + '%'; }
function advance(dt) {
  if (ag.want && st.wipeTo && st.wipe > .995 && prepare(ag.last, 24)) enter(); else if (ag.job && !ag.job.done && (ag.on || ag.want || st.mode != 'cross')) work(ag.job, ag.on ? 2.5 : 5); if (ag.on) return replay(dt);
  st.t += dt; st.idle += dt; st.cx += (q[0] - st.cx) * (1 - Math.exp(-dt * 7)); if (Math.abs(st.cx - q[0]) > 1) st.cx = q[0]; st.energy += (Math.min(1.3, Math.hypot(sim.phi, sim.dphi / C.ship_w) / .2 + sim.wind * .2) - st.energy) * Math.min(1, dt * 2);
  if (!st.touched && !st.held && !st.key) { const u = st.t % 9; st.hand = u > 2 && u < 6.6 ? Math.sin((u - 2) * 1.37 * 2) * .6 : 0; } // the ghost hand shows how
  const tgt = st.held || !st.touched ? st.hand : st.key; if (!MAN || st.auto) st.push += (tgt - st.push) * (1 - Math.exp(-dt * (tgt ? 14 : 5)));
  acc = Math.min(acc + dt, .1); while (acc >= C.dt) { acc -= C.dt; if (st.tick == 0) tickPolicy(); prev.set(cur); sim.substep(); if (!sim.q.length) sim.look(); cur.set(sim.q); if (++st.tick == C.sub) { st.tick = 0; sim.settle(); if (sim.dV > 0) spillFx(); rules(C.dt * C.sub); if (st.mode == 'cross' && st.tm == 0) break; } }
  const a = acc / C.dt; for (let i = 0; i < 17; i++) q[i] = prev[i] + (cur[i] - prev[i]) * a; const l = Math.hypot(q[3], q[4], q[5], q[6]); for (let i = 3; i < 7; i++) q[i] /= l; const b = ((st.tick || C.sub) - 1 + a) / C.sub; ship = [0, 1].map(i => shipP[i] + (shipC[i] - shipP[i]) * clamp(b, 0, 1)); st.wipe += (st.wipeTo ? 1 : -1) * dt * 2.6; st.wipe = clamp(st.wipe, 0, 1);
}
let heard = 0; const hear = (dt, s) => { if ((heard += dt) > .03) { heard = 0; st.snd?.update(s, st.energy); } };
const v1 = new T.Vector3(), v2 = new T.Vector3(), qs = new T.Quaternion(), qh = new T.Quaternion(), I = new T.Quaternion(), eu = new T.Euler();
function spillFx(s = sim, dV = sim.dV, mess = room.mess) { bot.bowl.updateWorldMatrix(true, false); const d = Math.atan2(s.d.qpos[15], -s.d.qpos[16]); v1.set(-Math.sin(s.d.qpos[16]), Math.sin(s.d.qpos[15]), 0).normalize().multiplyScalar(.084); v1.z = .094; bot.bowl.localToWorld(v1); room.ship.worldToLocal(v1); mess.spill(dV, v1, s.d.qvel); if (Math.random() < dV * 6e4) st.snd?.drop(); }
let busy = 0, W = 0, H = 0, pr = Math.min(devicePixelRatio || 1, BOOT.lite ? 1.25 : 2), slow = 0;
function size() { W = innerWidth; H = innerHeight; if (R.getPixelRatio() != pr || $('c').width != Math.floor(W * pr) || $('c').height != Math.floor(H * pr)) { R.setPixelRatio(pr); R.setSize(W, H, false); } else R.setViewport(0, 0, W, H); cam.aspect = W / H; const d = Math.min(devicePixelRatio || 1, 2); $('w').width = W * d; $('w').height = H * d; } addEventListener('resize', size); size();
const cs = { p: new T.Vector3(2.3, -.62, .80), l: new T.Vector3(0, 0, .44), init: 0 };
function place(q) { eu.set(ship[0], ship[1], 0, 'XYZ'); qs.setFromEuler(eu); const S = room.ship; S.quaternion.copy(qs); v1.set(q[0], 0, 0); S.position.copy(v1).sub(v2.copy(v1).applyQuaternion(qs)); room.out.position.set(q[0], 0, 0); room.out.updateMatrixWorld(); S.updateWorldMatrix(false, false); room.light(q[0]); key.position.set(q[0] + .95, -.45, 1.95); key.target.position.set(q[0], 0, .3); rim.position.set(q[0] - 1.2, 1.4, 1.1); rim.target.position.set(q[0], 0, .4); }
function blobs(q) { const S = room.ship; bot.blob[0].position.x = q[0]; bot.blob[0].position.y = q[1]; bot.legs.forEach(([, , w], i) => { w.getWorldPosition(v1); S.worldToLocal(v1); bot.blob[i + 1].position.x = v1.x; bot.blob[i + 1].position.y = v1.y; const o = bot.blob[i + 1].material.opacity = clamp(1 - (v1.z - C.wheel_r) * 12, 0, 1); bot.blob[i + 1].visible = o > .02; }); for (const b of bot.blob) b.updateMatrixWorld(); }
function draw(dt) {
  if (ag.on) return drawAgain(dt);
  const port = W / H < .8, near = clamp(1 - (LEN - q[0]) / 1.9, 0, 1), e = near * near * (3 - 2 * near); const x = st.cx;
  const S = room.ship; place(q);
  cam.fov = port ? 40 : 31; v1.set(x + 2.16 - e * .06, -.62 - e * .06, 1.20 + e * .06 + (port ? .06 : 0)); v2.set(x + e * .06, (port ? 0 : .05) + e * (port ? .27 : .15), port ? .41 : .425); qh.copy(I).slerp(qs, .45); S.localToWorld(v1); S.localToWorld(v2); cam.position.copy(v1); cam.up.set(0, 0, 1).applyQuaternion(qh); cam.lookAt(v2); cam.updateProjectionMatrix();
  bot.pose(q, sim, dt, st.mood); room.update(dt, sim, { energy: st.energy, near: st.mode == 'served' || near > .3 }, 0); S.updateMatrixWorld(); blobs(q);
  if (!st.dry) shot(); water(dt); hear(dt, sim);
  const p = Math.round((1 - spilled()) * 100); if ($('soup').textContent != p + '%') $('soup').textContent = p + '%';
}
// ---- the player's body: water along the bottom of the screen
const g2 = $('w').getContext('2d');
function water(dt) {
  waterline(g2, W, H, $('w').width / W, room.few, dt, (ag.on ? ag.lanes[2].sim : sim).slope, st.energy, st.wind, st.push, !st.clean && (ag.on || st.held || !st.touched || Math.abs(st.push) > .04));
  if (ag.on) irises(); else if (st.wipe > 0) { v1.set(q[0], q[1], .5); room.ship.localToWorld(v1).project(cam); const k = 1 - st.wipe, r = Math.hypot(W, H) * k * k; g2.beginPath(); g2.rect(0, 0, W, H); const ix = (v1.x * .5 + .5) * W, iy = (-v1.y * .5 + .5) * H; g2.moveTo(ix + r, iy); g2.arc(ix, iy, r, 0, Math.PI * 2, true); g2.closePath(); g2.fillStyle = '#0b0705'; g2.fill(); }
  const tip = $('it'); if (tip.style.opacity != '0' && !ag.on) { const ph = W < 640; v1.set(q[0], q[1] + (ph ? 0 : .24), q[2] + (ph ? .50 : .24)); tip.classList.toggle('ph', ph); room.ship.localToWorld(v1).project(cam); tip.style.transform = `translate(${(v1.x * .5 + .5) * W}px,${(-v1.y * .5 + .5) * H}px)`; }
}
// ---- same wave again: the last 12 s of the visitor's own crossing, three brains, one sea.
// The final brain runs the crossing from its start to the moment 12 s before the end; the other two take over from exactly that state.
// All of it is computed once, a little per picture and ahead of time, and kept as poses (every physics step); the replay only plays them.
const SPAN = 600, TAIL = 130, WHO = [0, MID, LAST], NQ = 17, NV = 16, FR = C.sub * NQ + NV + 18, ag = { on: false, want: false, seen: MAN, fresh: false, last: null, job: null, lanes: null, tm: 0, i: 0, sub: 0, acc: 0, tape: null, close: 0, wipe: 1 };
class Lane {
  constructor(k) { this.k = k; this.phys = new Sim(M, model.xml, C); this.reel = new Float32Array((SPAN + TAIL + 2) * FR); this.sim = { d: { qpos: new Float64Array(NQ), qvel: new Float64Array(NV) }, gb: [0, 0, 0], g: [0, 0, 0] }; this.mess = new Mess(room.ship); this.mess.show(false); this.prev = new Float64Array(NQ); this.cur = new Float64Array(NQ); this.q = new Float64Array(NQ); }
  // -- computing
  decide(t, i) { const s = this.phys, [p, w] = t.at(i); if (!s.q.length) s.look(); const left = LEN - .28 - s.q[0]; s.vtar = this.rm == 0 ? clamp(left * .9, -.1, C.v) : this.rm == 2 ? clamp(left * .8, -.15, .2) : 0; s.wind = w; s.decide(nets[this.k].run(s.o), p * PUSH); }
  settle() { // the same rules as in the game
    const s = this.phys, dt = C.dt * C.sub; s.settle(); if (this.rm) return; const x = s.q;
    this.wall = Math.abs(x[1]) > .60 || Math.abs(s.yaw) > 1.25 ? this.wall + dt : 0; if (s.fallen || this.wall > 2.2) this.rm = 1; else if (LEN - x[0] < .40 && Math.abs(s.vx) < .10) this.rm = 2; if (this.rm) this.out = [['', 'fallen', 'served'][this.rm], s.spill, ...s.q, ...s.v];
  }
  record(t, i, n) { const s = this.phys, r = this.reel, a = n * FR; this.decide(t, i); for (let k = 0; k < C.sub; k++) { s.substep(); if (!s.q.length) s.look(); r.set(s.q, a + k * NQ); } this.settle(); r.set(s.v, a + C.sub * NQ); let b = a + C.sub * NQ + NV; for (const v of [s.phi, s.th, s.slope, s.wind, s.seaT, s.dphi, s.f, s.spill, s.dV, s.brace, s.vx, s.gb[0], s.gb[1], s.g[0], s.g[1], s.g[2], this.rm]) r[b++] = v; }
  // -- playing
  start(z) { this.cur.set(z.q); this.prev.set(z.q); this.q.set(z.q); this.mess.clear(); this.mode = 'cross'; this.tm = this.spillT = this.dV = this.f = 0; this.cx = z.q[0]; const s = this.sim; s.d.qpos.set(z.q); s.d.qvel.set(z.v); this.read(0); s.f = z.k[0]; s.spill = z.k[2]; s.dV = 0; this.eye = { sp: Object.fromEntries('gy gp lid cx cy'.split(' ').map(k => [k, { x: k == 'lid' ? 1 : 0, v: 0 }])), tm: 0, nb: 1.5 + this.k * .7, ps: 1 }; }
  read(n) { const r = this.reel, s = this.sim, b = n * FR + C.sub * NQ + NV; s.phi = r[b]; s.th = r[b + 1]; s.slope = r[b + 2]; s.wind = r[b + 3]; s.seaT = r[b + 4]; s.dphi = r[b + 5]; s.brace = r[b + 9]; s.vx = r[b + 10]; s.gb[0] = r[b + 11]; s.gb[1] = r[b + 12]; s.g[0] = r[b + 13]; s.g[1] = r[b + 14]; s.g[2] = r[b + 15]; }
  step(n, k) { const r = this.reel, a = n * FR + k * NQ; this.prev.set(this.cur); for (let i = 0; i < NQ; i++) this.cur[i] = r[a + i]; }
  end(n) { const r = this.reel, s = this.sim, a = n * FR + C.sub * NQ, b = a + NV; for (let i = 0; i < NV; i++) s.d.qvel[i] = r[a + i]; s.d.qpos.set(this.cur); s.f = r[b + 6]; s.spill = r[b + 7]; s.dV = r[b + 8]; this.tm += C.dt * C.sub; this.dV += s.dV; if (s.dV > 1e-7) this.spillT = .5; this.spillT -= C.dt * C.sub;
    const m = r[b + 16]; if (m && this.mode == 'cross') { this.mode = m == 1 ? 'fallen' : 'served'; this.tm = 0; if (ag.on) if (m == 1) st.snd?.down(this.k == LAST ? 1 : .6); else st.snd?.bell(this.k == LAST ? 1 : .45); } }
}
function work(J, ms, need = 1e9) { // go on computing for a few ms, or until `need` ticks are ready
  const t = J.tape, e = performance.now() + ms, L = ag.lanes ||= []; while (L.length < 3) { L.push(new Lane(WHO[L.length])); if (performance.now() > e) return false; }
  if (!J.on) { J.on = true; const s = L[2].phys; s.reset(0); s.seaT = 0; s.gph = phases(t.seed); L[2].rm = L[2].wall = 0; }
  while (J.pre < J.i0) { L[2].decide(t, J.pre++); for (let k = 0; k < C.sub; k++) L[2].phys.substep(); L[2].settle(); if (performance.now() > e) return false; }
  if (!J.z) { J.z = L[2].phys.snap(); for (const l of L) { l.phys.put(J.z); l.rm = l.wall = 0; l.out = null; } }
  while (J.i0 + J.have <= t.n + TAIL) { if (J.have >= need) return true; for (const l of L) l.record(t, J.i0 + J.have, J.have); J.have++; if (performance.now() > e) return J.have >= need; } J.done = true; return true;
}
function prepare(t, ms = 3) { // true when the replay may begin
  if (!nets[0]) return false; if (ag.job?.tape != t) ag.job = { tape: t, pre: 0, i0: Math.max(0, t.n - SPAN), have: 0, z: null }; return ag.job.have > 12 || ag.job.done || ms > 0 && work(ag.job, ms, 13);
}
function rewind() { const J = ag.job; ag.tape = J.tape; st.snd?.open(); for (const l of ag.lanes) l.start(J.z); ag.i = J.i0; ag.sub = 0; ag.acc = 0; ag.A = ag.B = [J.z.k[7], J.z.k[10]]; }
function enter() { Object.assign(ag, { on: true, want: false, seen: true, fresh: false, tm: 0, close: 0, wipe: 1, bye: false, live: { sp: bot.sp, tm: bot.tm, nb: bot.nb } }); rewind(); st.held = false; st.hand = 0; st.push = 0; card('', ''); room.mess.show(false); document.body.classList.add('again'); $('agt').textContent = ag.friend ? 'A friend made this wave' : 'Same wave again'; size(); }
function leave() { ag.bye = true; ag.close = 1; }
function out() { ag.on = false; ag.friend = false; Object.assign(bot, ag.live); for (const l of ag.lanes) l.mess.show(false); room.mess.dm.visible = room.mess.sm.visible = true; document.body.classList.remove('again'); $('send').hidden = true; R.setScissorTest(false); size(); restart(0); room.clear(); st.mode = 'cross'; st.tm = 0; st.n++; st.wipeTo = 0; st.wipe = 1; st.cx = 0; st.wall = 0; st.push = 0; st.snd?.open(); }
function replay(dt) {
  ag.tm += dt; st.t += dt; const L = ag.lanes, T0 = ag.tape, J = ag.job; ag.wipe = clamp(ag.wipe + (ag.close ? 1 : -1) * dt * 2.6, 0, 1); if (ag.close && ag.wipe > .995) { if (ag.bye) return out(); ag.close = 0; rewind(); }
  ag.acc = Math.min(ag.acc + (ag.wipe > .6 && !ag.close ? 0 : dt), .1); while (ag.acc >= C.dt) { // hold still until the picture is open
    if (ag.i > T0.n + TAIL) { if (!ag.close) st.snd?.close?.(); ag.close = 1; ag.acc = 0; break; } const n = ag.i - J.i0; if (n >= J.have) work(J, 1e9, n + 1);
    ag.acc -= C.dt; if (ag.sub == 0) { for (const l of L) l.read(n); ag.A = ag.B; ag.B = [L[2].sim.phi, L[2].sim.th]; const [p] = T0.at(ag.i + 1); st.push += (p - st.push) * .3; }
    for (const l of L) l.step(n, ag.sub); if (++ag.sub == C.sub) { ag.sub = 0; ag.i++; for (const l of L) l.end(n); }
  }
  const a = ag.acc / C.dt, b = clamp(((ag.sub || C.sub) - 1 + a) / C.sub, 0, 1); ship = [0, 1].map(i => ag.A[i] + (ag.B[i] - ag.A[i]) * b); const s = L[2].sim; st.energy += (Math.min(1.3, Math.hypot(s.phi, s.dphi / C.ship_w) / .2 + s.wind * .2) - st.energy) * Math.min(1, dt * 2);
  for (const l of L) { const q = l.q; for (let i = 0; i < 17; i++) q[i] = l.prev[i] + (l.cur[i] - l.prev[i]) * a; const n = Math.hypot(q[3], q[4], q[5], q[6]); for (let i = 3; i < 7; i++) q[i] /= n; l.cx += (q[0] - l.cx) * (1 - Math.exp(-dt * 7)); l.f += ((l.mode == 'fallen' ? 1 : 0) - l.f) * (1 - Math.exp(-dt * 3)); }
}
const panel = i => { const up = W / H < .8, g = up ? 4 : 5, w = (W - g * 2) / 3, y = up ? 132 : 0; return [i * (w + g), y, w, H - y]; };
function drawAgain(dt) {
  const S = room.ship; R.setScissorTest(false); R.setClearColor(0x0b0705); R.clear(); R.setScissorTest(true); room.update(dt, ag.lanes[2].sim, { energy: st.energy, near: ag.lanes.some(l => l.mode == 'served' || l.q[0] > LEN - 1.4) }, 0);
  ag.lanes.forEach((l, i) => {
    const [X, Y, w, h] = panel(i), q = l.q, asp = w / h, near = l.mode == 'fallen' ? 0 : clamp(1 - (LEN - q[0]) / 1.9, 0, 1), e = near * near * (3 - 2 * near);
    place(q, l.cx); for (const o of ag.lanes) o.mess.show(o == l); Object.assign(bot, l.eye); bot.pupil.scale.set(1, l.eye.ps, l.eye.ps); bot.pose(q, l.sim, dt, l.mode != 'cross' ? l.mode : l.spillT > 0 ? 'spill' : ''); l.eye.tm = bot.tm; l.eye.nb = bot.nb; l.eye.ps = bot.pupil.scale.y; S.updateMatrixWorld(); blobs(q);
    if (l.dV > 0) { spillFx(l.sim, l.dV, l.mess); l.dV = 0; } l.mess.step(dt, l.sim.g);
    const wide = .55 + .22 * e + .20 * l.f, tall = Math.max(h > 500 ? 1.34 : 1.52, wide / asp), low = .37 - .10 * l.f - tall * (W / H < .8 ? .05 : .015); cam.aspect = asp; cam.fov = 2 * Math.atan(tall / 2 / 2.42) * 57.2958;
    v1.set(l.cx + 2.16, -.62, 1.20); v2.set(l.cx, e * .13 + .035 + clamp(q[1], -.7, .7) * .92, low); qh.copy(I).slerp(qs, .45); S.localToWorld(v1); S.localToWorld(v2); cam.position.copy(v1); cam.up.set(0, 0, 1).applyQuaternion(qh); cam.lookAt(v2); cam.updateProjectionMatrix();
    R.setViewport(X, H - Y - h, w, h); R.setScissor(X, H - Y - h, w, h); if (!st.dry) shot(); const n = Math.round((1 - clamp(l.sim.spill / VOL, 0, 1)) * 100) + '%', el = $('l' + i); if (el.textContent != n) el.textContent = n; el.parentNode.classList.toggle('lost', l.mode == 'fallen');
  }); water(dt); hear(dt, ag.lanes[2].sim);
}
function irises() { const w0 = ag.wipe; if (w0 > 0) for (let i = 0; i < 2; i++) { const [X, Y, w, h] = panel(i); g2.fillStyle = `rgba(11,7,5,${Math.min(1, w0 * 1.6)})`; g2.fillRect(X + w - 1, Y, 7, h); } for (let i = 0; i < 3; i++) { const [X, Y, w, h] = panel(i); if (w0 > 0) { const k = 1 - w0, r = Math.hypot(w, h) * k * k; g2.beginPath(); g2.rect(X, Y, w, h); g2.moveTo(X + w / 2 + r, Y + h * .45); g2.save(); g2.clip(); g2.beginPath(); g2.rect(X, Y, w, h); g2.arc(X + w / 2, Y + h * .45, r, 0, Math.PI * 2, true); g2.fillStyle = '#0b0705'; g2.fill(); g2.restore(); } } }
$('ba').onclick = () => { first(); if (ag.on || !ag.last) return; ag.want = true; st.wipeTo = 1; }; $('by').onclick = () => { first(); leave(); };
$('bw').onclick = async () => { first(); const u = location.href.split(/[?#]/)[0] + '?wave=' + toLink(ag.last), n = $('send'); $('url').value = u; if (navigator.share && matchMedia('(pointer:coarse)').matches) try { return await navigator.share({ title: 'You Are the Sea', url: u }); } catch (e) { if (e.name == 'AbortError') return; } n.hidden = !n.hidden; if (!n.hidden) $('url').select(); };
$('bc').onclick = async () => { $('url').select(); try { await navigator.clipboard.writeText($('url').value); $('bc').textContent = 'Copied'; } catch { $('bc').textContent = 'Press Ctrl+C'; } setTimeout(() => $('bc').textContent = 'Copy', 2500); };
// ---- hands
function first() { if (!st.touched) { st.touched = true; st.hand = 0; document.body.classList.add('playing'); setTimeout(() => $('it').style.opacity = 0, 3500); } if (!st.snd && !Q.has('mute')) try { const s = st.snd = new Sound(); s.c.onerror = () => { if (st.snd === s) { st.snd = null; s.c.close().catch(() => { }); } }; } catch { } st.snd?.c.resume(); st.idle = 0; }
let px = 0; const cv = $('w'); cv.addEventListener('pointerdown', e => { first(); px = e.clientX; if (ag.on) { ag.drag = ag.tm > 2; return; } st.held = true; st.hand = 0; cv.setPointerCapture(e.pointerId); }); cv.addEventListener('pointermove', e => { if (ag.on) { if (ag.drag && Math.abs(e.clientX - px) > 45) leave(); return; } if (st.held) st.hand = clamp((e.clientX - px) / Math.max(90, W * .16), -1, 1); }); for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => { ag.drag = false; st.held = false; st.hand = 0; });
const wind = $('wind'); wind.oninput = () => { first(); st.wind = +wind.value; }; const keys = {};
addEventListener('keydown', e => { if (ag.on && e.target.id != 'url' && (/^(Arrow|Escape)/.test(e.key) || /^[adws]$/i.test(e.key))) { first(); leave(); return e.preventDefault(); } if (e.target.tagName == 'INPUT' && e.key.startsWith('Arrow')) e.target.blur(); if (/^Arrow/.test(e.key)) { e.preventDefault(); first(); } keys[e.key.toLowerCase()] = 1; kb(); if (e.key == 'ArrowUp' || e.key == 'ArrowDown' || /^[ws]$/i.test(e.key)) { first(); st.wind = clamp(st.wind + (/up|w/i.test(e.key.replace('Arrow', '')) ? .1 : -.1), 0, 1); wind.value = st.wind; } if (e.key == 'Escape') $('nums').classList.remove('on'); if (/^[ad]$/i.test(e.key)) first(); }); addEventListener('keyup', e => { keys[e.key.toLowerCase()] = 0; kb(); }); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; kb(); st.held = false; st.hand = 0; });
function kb() { st.key = (keys.arrowright || keys.d ? 1 : 0) - (keys.arrowleft || keys.a ? 1 : 0); }
const fmt = n => n < 1 ? 'none' : n < 1e6 ? Math.round(n / 1e3) + ' thousand steps' : (n / 1e6).toFixed(n < 1e8 ? 1 : 0) + ' million steps'; const sg = $('stage'); sg.max = nets.length - 1; sg.value = st.stage; const lab = () => { $('stl').textContent = fmt(policies[st.stage].steps); document.body.classList.toggle('young', st.stage < nets.length - 1); }; lab(); sg.oninput = () => { first(); st.stage = +sg.value; lab(); card('', ''); if (st.mode != 'cross') st.wipeTo = 1; };
$('bn').onclick = () => $('nums').classList.toggle('on'); $('nx').onclick = () => $('nums').classList.remove('on'); $('bs').onclick = () => { first(); const m = st.snd; if (!m) return; m.off = !m.off; m.out.gain.setTargetAtTime(m.off ? 0 : .55, m.c.currentTime, .05); $('bs').textContent = m.off ? 'Sound off' : 'Sound on'; }; $('best').textContent = st.best + '%';
$('tab').innerHTML = results.rows.map(r => `<tr><td>${r.name}</td><td>${r.roll}°</td><td>${r.ok}%</td><td>${r.soup}%</td></tr>`).join(''); $('fact').textContent = results.text; $('plot').src = results.plot;
// ---- go
await warm; $('stage').disabled = true; rest.then(() => { $('stage').disabled = false; }).catch(() => { }); restart(0); if (MAN) await rest; const wave = Q.get('wave') || (/^#w=/.test(location.hash) ? location.hash.slice(3) : ''); if (wave) try { ag.last = fromLink(wave); await rest; while (!prepare(ag.last, 25)) await new Promise(r => setTimeout(r)); ag.friend = true; enter(); } catch (e) { console.warn('wave link:', e.message); } addEventListener('hashchange', () => location.reload());
document.body.classList.add('ready'); if (MAN) document.body.classList.add('manual');
// feed() plays a recorded wave in the normal view; clean() hides text and hand for films. Both are used by launch/capture.py only.
at('ready'); window.SEA = { mark, feed(t) { restart(0); tape.seed = t.seed; sim.gph = phases(t.seed); st.feed = t; st.touched = true; }, clean() { st.clean = true; room.card9.visible = false; document.body.insertAdjacentHTML('beforeend', '<style>#ui,#ag{display:none!important}</style>'); }, ag, get tape() { return tape; }, toLink, fromLink, enter: (t) => { ag.last = t; prepare(t, 1e9); enter(); }, leave, Sound, st, sim, room, bot, R, cam, scene, work, BOOT, casters, step(dt) { advance(dt); draw(dt); }, skip(dt) { advance(dt); }, dry(dt) { st.dry = 1; advance(dt); draw(dt); st.dry = 0; }, restart, T, pause: false, ms: [] };
BOOT.wave = () => ag.on || ag.friend ? ag.last && toLink(ag.last) : '';
if (!MAN) {
  if (BOOT.on !== undefined && !ag.on) { st.push = BOOT.push(); if (BOOT.touched) { st.touched = true; setTimeout(() => $('it').style.opacity = 0, 3500); } if (BOOT.held) { st.held = true; st.hand = BOOT.hand; px = BOOT.x0; st.t = 2; st.wipe = 0; try { cv.setPointerCapture(BOOT.id); } catch { } } } if (!ag.on) st.wipe = 0; // the still becomes the picture
  let last = 0, bad = 0; const loop = t => { requestAnimationFrame(loop); const dt = Math.min(.1, (t - last) / 1e3 || .016); last = t; if (SEA.pause || document.hidden) return; const a = performance.now();
    try { advance(dt); draw(dt); if (!SEA.ms.length) { BOOT.go(); at('first'); setTimeout(() => { Mess.join(); R.compileAsync(scene, cam).catch(() => { }); }, 60); } bad = 0; } catch (e) { console.warn(e); if (++bad > 2) { SEA.pause = true; BOOT.fail('stopped: ' + e.message); } return; }
    SEA.ms.push(dt * 1e3, performance.now() - a); if (SEA.ms.length > 1200) SEA.ms.splice(0, 2); busy += (performance.now() - a - busy) * .05; slow += ((dt > .0215 && busy < dt * 600 ? 1 : 0) - slow) * .02; if (slow > .6 && pr > .7 && st.t > 3) { pr = Math.max(.7, pr * .82); slow = 0; size(); } }; requestAnimationFrame(loop);
  document.addEventListener('visibilitychange', () => { const c = st.snd?.c; if (c) (document.hidden ? c.suspend() : c.resume()).catch(() => { }); });
} else { Mess.join(); BOOT.go(); SEA.step(.016); }
