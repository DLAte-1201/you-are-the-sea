import * as T from 'three'; import { collect, bake, dress, casters } from './batch.js';
// Frame: x forward, y left, z up (metres). Every slot below is a joint frame; parts/<slot>.glb replaces its placeholder.
export const enamel = (c, r = .22) => new T.MeshPhysicalMaterial({ color: c, roughness: r, clearcoat: 1, clearcoatRoughness: .12, envMapIntensity: .9 });
export const brass = (r = .3) => new T.MeshStandardMaterial({ color: 0xc8953f, metalness: 1, roughness: r });
const dark = () => new T.MeshStandardMaterial({ color: 0x1d1a19, roughness: .72 });
const mk = (g, m, p = [0, 0, 0], r = [0, 0, 0]) => { const o = new T.Mesh(g, m); o.position.set(...p); o.rotation.set(...r); o.castShadow = o.receiveShadow = true; return o; };
const lathe = (pts, n = 48) => { let ar = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; ar += p[0] * q[1] - q[0] * p[1]; }); if (ar < 0) pts = pts.slice().reverse(); const g = new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), n); g.rotateX(Math.PI / 2); return g; }; // axis = z
const spring = (s, to, w, z, dt) => { s.v += (w * w * (to - s.x) - 2 * z * w * s.v) * dt; s.x += s.v * dt; return s.x; };

function normals(g) { // same result as computeVertexNormals, without its per-vertex objects
  if (!g.attributes.normal) g.computeVertexNormals(); const p = g.attributes.position.array, n = g.attributes.normal.array, x = g.index.array; n.fill(0);
  for (let i = 0; i < x.length; i += 3) { const a = x[i] * 3, b = x[i + 1] * 3, c = x[i + 2] * 3, ux = p[c] - p[b], uy = p[c + 1] - p[b + 1], uz = p[c + 2] - p[b + 2], vx = p[a] - p[b], vy = p[a + 1] - p[b + 1], vz = p[a + 2] - p[b + 2], X = uy * vz - uz * vy, Y = uz * vx - ux * vz, Z = ux * vy - uy * vx; n[a] += X; n[a + 1] += Y; n[a + 2] += Z; n[b] += X; n[b + 1] += Y; n[b + 2] += Z; n[c] += X; n[c + 1] += Y; n[c + 2] += Z; }
  for (let i = 0; i < n.length; i += 3) { const l = 1 / (Math.sqrt(n[i] * n[i] + n[i + 1] * n[i + 1] + n[i + 2] * n[i + 2]) || 1); n[i] *= l; n[i + 1] *= l; n[i + 2] *= l; } g.attributes.normal.needsUpdate = true;
}
export class Robot {
  constructor(C, model, fit) {
    this.C = C; this.root = new T.Group(); this.slots = {}; const B = brass(), B2 = brass(.42), D = dark(), teal = enamel(0x0d5a5e), cream = enamel(0xf2e2c0, .28), red = enamel(0xb0301f, .3);
    const slot = (n, parent, p = [0, 0, 0]) => { const g = new T.Group(); g.position.set(...p); g.userData.ph = new T.Group(); g.add(g.userData.ph); parent.add(g); this.slots[n] = g; return g; };
    const ph = (s, ...o) => s.userData.ph.add(...o);
    // body: ellipsoid .13 .135 .15, same as the collision shape
    const body = slot('body', this.root), S = (a, b, m) => { const g = new T.SphereGeometry(1, 64, 32, 0, Math.PI * 2, a, b); g.rotateX(Math.PI / 2); g.scale(.13, .135, .15); return mk(g, m); };
    ph(body, S(0, 1.66, teal), S(1.66, Math.PI - 1.66, cream));
    const band = mk(new T.TorusGeometry(.1335, .0055, 12, 80), B, [0, 0, -.013]); ph(body, band);
    for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283 + .17; ph(body, mk(new T.SphereGeometry(.0036, 10, 8), B2, [Math.cos(a) * .1385, Math.sin(a) * .1405, -.013])); }
    ph(body, mk(lathe([...Array.from({ length: 15 }, (_, i) => { const a = Math.PI / 2 * (1 - i / 14); return [.050 * Math.cos(a), .139 + .024 * Math.sin(a)]; }), [.055, .1385], [.055, .134]]), B));            // cap
    for (let i = -1; i < 2; i++) ph(body, mk(new T.SphereGeometry(.0085, 16, 12), B, [.118 - Math.abs(i) * .001, 0, -.055 - i * .021 - .0], [0, 0, 0])); // waistcoat buttons
    const bow = new T.Group(); bow.position.set(.134, 0, -.010);                                                       // bow tie
    { const h = new T.Shape(); h.moveTo(0, .004); h.bezierCurveTo(.012, .007, .024, .016, .034, .017); h.quadraticCurveTo(.040, 0, .034, -.017); h.bezierCurveTo(.024, -.016, .012, -.007, 0, -.004); for (const s of [0, Math.PI]) { const g = new T.ExtrudeGeometry(h, { depth: .004, bevelThickness: .003, bevelSize: .002, bevelSegments: 4, curveSegments: 16 }); g.rotateZ(s); g.rotateX(Math.PI / 2); g.rotateZ(Math.PI / 2); bow.add(mk(g, red, [-.002, 0, 0], [0, 0, s ? .22 : -.22])); } } bow.add(mk(new T.SphereGeometry(.008, 16, 12), red)); ph(body, bow);
    // eye lamp on a ball socket
    const eye = slot('eye', this.root, [.082, 0, .062]);
    ph(eye, mk(new T.SphereGeometry(.062, 40, 28), B2), mk(lathe([[.052, .030], [.068, .034], [.0725, .045], [.070, .056], [.060, .058], [.053, .048]]).rotateY(Math.PI / 2), B));
    const glow = this.glow = new T.MeshStandardMaterial({ color: 0x2a1a08, emissive: 0xffc46a, emissiveIntensity: 1.6, roughness: .2, side: T.DoubleSide }); glow.userData.own = true;
    const lens = new T.SphereGeometry(.0535, 40, 20, 0, 6.2832, 0, 1.15); lens.rotateX(Math.PI / 2).rotateY(Math.PI / 2); lens.scale(.55, 1, 1); this.eyeIn = new T.Group(); eye.add(this.eyeIn);
    this.eyeIn.add(mk(lens, glow, [.037, 0, 0])); this.iris = mk(new T.SphereGeometry(.0285, 36, 20).scale(.22, 1, 1), new T.MeshStandardMaterial({ color: 0x8a3c10, emissive: 0x7a2c06, emissiveIntensity: .5, roughness: .3 }), [.0595, 0, 0]); this.eyeIn.add(this.iris); this.pupil = mk(new T.SphereGeometry(.020, 28, 20).scale(.22, 1, 1), new T.MeshStandardMaterial({ color: 0x140b06, roughness: .12 }), [.0625, 0, 0]);
    this.spark = mk(new T.SphereGeometry(.0052, 12, 10), new T.MeshBasicMaterial({ color: 0xffffff }), [.071, .009, .010]); this.eyeIn.add(this.pupil, this.spark); this.eyeIn.children.forEach(o => o.castShadow = false);
    this.lidU = this.mkLid(teal, 1); this.lidD = this.mkLid(teal, -1); eye.add(this.lidU, this.lidD); this.lidU.position.x = this.lidD.position.x = .0145;
    // tray arm, from the right shoulder up to the gimbal
    const arm = slot('arm', this.root), cv = new T.CatmullRomCurve3([[-.01, -.120, .035], [-.015, -.172, .075], [-.02, -.178, .150], [-.018, -.115, .222], [-.004, -.026, .252], [0, 0, .272]].map(p => new T.Vector3(...p)));
    ph(arm, mk(new T.TubeGeometry(cv, 60, .0095, 16), B), mk(new T.SphereGeometry(.026, 28, 20), teal, [-.01, -.126, .037]), mk(new T.SphereGeometry(.0175, 24, 16), B, [-.02, -.178, .140]), mk(new T.SphereGeometry(.016, 24, 16), B2, [0, 0, .28]));
    // cloth arm, left
    const ca = slot('cloth_arm', this.root), c2 = new T.CatmullRomCurve3([[.0, .125, .035], [.015, .170, .015], [.055, .182, -.005], [.112, .165, .012]].map(p => new T.Vector3(...p)));
    ph(ca, mk(new T.TubeGeometry(c2, 40, .009, 14), B), mk(new T.SphereGeometry(.024, 28, 20), teal, [0, .128, .037]), mk(new T.SphereGeometry(.015, 20, 14), cream, [.118, .163, .014]));
    this.cloth(ca);
    // legs
    this.legs = [];
    for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
      const hip = slot('thigh' + n, this.root, [0, s * .145, C.hip_z]), knee = slot('shank' + n, hip, [0, 0, -C.thigh]), wh = slot('wheel' + n, knee, [0, s * (C.track - .145), -C.shank]);
      const cyl = (r, h, m, p) => mk(new T.CylinderGeometry(r, r, h, 32), m, p);
      const bar = (a, b, h, m) => { const g = lathe([[0, 0], [a, .0], [a * 1.05, -.02], [b, -h + .02], [b, -h], [0, -h]], 28); return mk(g, m); };
      ph(hip, cyl(.030, .030, teal, [0, 0, 0]), cyl(.013, .040, B, [0, s * .004, 0]), bar(.0205, .0145, C.thigh, cream));
      ph(knee, cyl(.0215, .034, B, [0, 0, 0]), cyl(.009, .042, D, [0, 0, 0]), bar(.013, .0115, C.shank, B2), cyl(.013, .05, B, [0, s * .008, -C.shank]));
      // tyre: same ellipsoid as the collision shape, so what you see is what touches
      const pr = []; for (let i = 0; i <= 24; i++) { const a = -Math.PI / 2 + Math.PI * i / 24, r = C.wheel_r * Math.cos(a), z = C.wheel_w * Math.sin(a); if (r > .058) pr.push([r, z]); }
      pr.unshift([.056, pr[0][1] * .7]); pr.push([.056, pr.at(-1)[1] * .7]); const Y = [Math.PI / 2, 0, 0];
      ph(wh, mk(lathe(pr, 72), D, [0, 0, 0], Y), mk(lathe([[.058, -.013], [.061, -.010], [.061, .010], [.058, .013], [.050, .010], [.050, -.010], [.058, -.013]], 64), B, [0, 0, 0], Y), mk(lathe([[0, .016], [.014, .016], [.018, .010], [.018, -.010], [.014, -.016], [0, -.016]]), B, [0, 0, 0], Y));
      for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; const g = new T.CapsuleGeometry(.0052, .036, 6, 12); g.rotateX(Math.PI / 2); g.translate(0, 0, .034); g.rotateY(a); ph(wh, mk(g, cream)); }
      this.legs.push([hip, knee, wh, s]);
    }
    // tray and bowl
    this.gim = new T.Group(); this.gim.position.set(0, 0, .28); this.root.add(this.gim); const tray = slot('tray', this.gim);
    ph(tray, mk(lathe([[0, .007], [.125, .007], [.131, .012], [.135, .020], [.137, .019], [.134, .009], [.128, .003], [0, .003]], 72), brass(.2)), mk(new T.TorusGeometry(.046, .004, 10, 48), B2, [0, 0, .013]));
    const bowl = slot('bowl', tray), R = C.bowl_r, white = enamel(0xf4f1e8, .18); this.rim = .092;
    white.side = T.DoubleSide; ph(bowl, mk(lathe([[0, .012], [.040, .012], [.042, .018], [.056, .030], [.071, .052], [R, .083], [R + .004, .092], [R + .001, .0925], [R - .004, .083], [.066, .054], [.05, .034], [.03, .025], [0, .023]], 72), white), mk(new T.TorusGeometry(R + .0025, .0021, 10, 90), enamel(0x1f3f8a, .25), [0, 0, .0925]));
    this.bowl = bowl; this.soup(bowl);
    this.sp = Object.fromEntries('gy gp lid cx cy'.split(' ').map(k => [k, { x: 0, v: 0 }])); this.sp.lid.x = 1; this.tm = 0; this.nb = 2; this.look = 0;
    // draw the whole placeholder body in one go; every joint stays a group that moves its part
    for (const s of Object.values(this.slots)) s.userData.box = this.box(s.userData.ph);
    const mv = new Set([...Object.values(this.slots), this.gim, this.eyeIn, this.lidU, this.lidD, this.iris, this.pupil, this.spark, ...this.crou]); this.src = collect(this.root, mv, o => o === this.clothM || o === this.soupM || o.material === glow, o => { for (let p = o; p && p !== this.root; p = p.parent) { if (p === this.eyeIn) return 'eyeIn'; if (p.parent?.userData.ph === p) return Object.keys(this.slots).find(k => this.slots[k] === p.parent); } return null; });
    this.skins = new T.Group(); if (model) this.snap(model, fit); else this.bake();
  }
  box(o) { const b = new T.Box3(), t = new T.Box3(), m = new T.Matrix4(); o.updateWorldMatrix(true, true); const inv = new T.Matrix4().copy(o.matrixWorld).invert(); o.traverse(c => { if (c.isMesh) { c.geometry.computeBoundingBox(); b.union(t.copy(c.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(inv, c.matrixWorld))); } }); return b; }
  bake() { for (const m of this.skins.children) { m.geometry.dispose(); m.skeleton.dispose(); const i = casters.indexOf(m); if (i >= 0) casters.splice(i, 1); } this.skins.clear(); const L = this.src.filter(e => e.tag == 'eyeIn' ? this.eyeIn.visible : !this.slots[e.tag]?.userData.glb); if (L.length) this.skins.add(...bake(L, this.root, { skin: true })); }
  mkLid(m, s) { // quarter-sphere shutter hinged on the eye's y axis
    const g = new T.SphereGeometry(.0665, 40, 14, 0, Math.PI, 0, Math.PI / 2); g.rotateX(Math.PI / 2); g.rotateZ(Math.PI / 2); if (s < 0) g.rotateX(Math.PI); // dome over z, half facing +x
    const mm = m.clone(); mm.side = T.DoubleSide; const o = mk(g, mm); const p = new T.Group(); p.add(o); return p;
  }
  cloth(par) {
    const g = this.cg = new T.PlaneGeometry(.075, .19, 9, 28), c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#f7f3ea'; x.fillRect(0, 0, 64, 256); x.fillStyle = '#a8301f'; for (const y of [18, 26, 226, 234]) x.fillRect(0, y, 64, 4);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const o = this.clothM = mk(g, new T.MeshStandardMaterial({ map: t, roughness: .9, side: T.DoubleSide })); o.frustumCulled = false; dress(o); par.add(o); this.cb = g.attributes.position.array.slice();
  }
  clothPose(sx, sy, t) { // hangs over the forearm at (.062,.181,.004); swings with felt gravity
    const p = this.cg.attributes.position.array, b = this.cb, r = .0125; sx = .42 * Math.tanh(sx / .42); sy = .42 * Math.tanh(sy / .42);
    if (!this.ck) { this.ck = new Float64Array(p.length); this.c0 = new Float64Array(p.length); for (let i = 0; i < p.length; i += 3) { // what does not move is worked out once
      const u = b[i], s = b[i + 1] - .02, side = s > 0 ? 1 : -1, a = Math.abs(s), arc = r * Math.PI / 2, th = Math.min(a, arc) / r, h = Math.max(0, a - arc);
      const fold = .0045 * Math.sin(u * 150 + side) * Math.min(1, h * 14); this.ck[i] = h * (1 + h * 3); this.c0[i] = .062 + u + .1 * u * h * 4; this.c0[i + 1] = .181 + side * (r * Math.sin(th) + .002) + fold; p[i + 2] = .003 + r * Math.cos(th) - h;
    } } const K = this.ck, c0 = this.c0; for (let i = 0; i < p.length; i += 3) { p[i] = c0[i] + sx * K[i]; p[i + 1] = c0[i + 1] + sy * K[i]; } this.cg.attributes.position.needsUpdate = true; normals(this.cg);
  }
  soup(par) {
    const nr = 14, na = 56, v = [0, 0, 0], ix = []; for (let i = 1; i <= nr; i++) for (let j = 0; j < na; j++) v.push(i / nr * Math.cos(j / na * 6.28318), i / nr * Math.sin(j / na * 6.28318), 0);
    for (let j = 0; j < na; j++) ix.push(0, 1 + j, 1 + (j + 1) % na); for (let i = 0; i < nr - 1; i++) for (let j = 0; j < na; j++) { const a = 1 + i * na + j, b = 1 + i * na + (j + 1) % na; ix.push(a, a + na, b, b, a + na, b + na); }
    const g = this.sg = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setIndex(ix); this.sb = v.slice();
    const uv = []; for (let i = 0; i < v.length; i += 3) uv.push(v[i] * .5 + .5, v[i + 1] * .5 + .5); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), gr = x.createRadialGradient(256, 256, 30, 256, 256, 256); gr.addColorStop(0, '#e8641c'); gr.addColorStop(.8, '#dc4f12'); gr.addColorStop(1, '#b8380c'); x.fillStyle = gr; x.fillRect(0, 0, 512, 512);
    x.strokeStyle = '#ffe9c4'; x.lineCap = 'round'; x.lineWidth = 15; x.beginPath(); for (let a = 0; a < 13; a += .08) x.lineTo(256 + Math.cos(a) * (18 + a * 10.5), 256 + Math.sin(a) * (18 + a * 10.5)); x.stroke(); let s = 7; const R = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 70; i++) { x.fillStyle = ['#3f7d2a', '#5a9a35', '#2f6420'][i % 3]; const a = R() * 6.28, r = 40 + R() * 175; x.save(); x.translate(256 + Math.cos(a) * r, 256 + Math.sin(a) * r); x.rotate(R() * 6); x.fillRect(-6, -3, 12, 5); x.restore(); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; const m = new T.Mesh(g, new T.MeshPhysicalMaterial({ map: t, roughness: .28, clearcoat: .6, clearcoatRoughness: .15 })); m.receiveShadow = true; m.frustumCulled = false; dress(m); par.add(m); this.soupM = m;
    this.crou = [[.4, .3, .4], [-.35, .42, 1.3], [-.1, -.5, 2.2], [.5, -.28, .1]].map(([a, b, r]) => { const o = mk(new T.BoxGeometry(.017, .017, .013), new T.MeshStandardMaterial({ color: 0xc98a3a, roughness: .85 })); par.add(o); o.userData = { a, b, r }; return o; });
  }
  soupPose(sx, sy, f, rate, t) { // first slosh mode from physics; ripples (under 2 mm) are drawn on top
    const n = [Math.sin(sy), -Math.sin(sx) * Math.cos(sy), Math.cos(sx) * Math.cos(sy)], kx = -n[0] / n[2], ky = -n[1] / n[2], lv = this.rim - f, p = this.sg.attributes.position.array, b = this.sb;
    const Rl = z => z > .083 ? .078 : .066 + Math.max(0, (z - .054)) / .029 * .010, am = Math.min(.0022, rate * .0007), mode = r => 1.18 * r - .18 * r * r * r; // close to J1(1.84 r)/J1(1.84)
    const at = (x, y) => { const r = Math.hypot(x, y) || 1e-6, q = mode(r) / r, h = lv + this.C.bowl_r * q * (kx * x + ky * y) + am * Math.sin(r * 16 - t * 17) * (1 - r * .5); return Math.max(.030, Math.min(h, this.rim + .003)); };
    for (let i = 0; i < p.length; i += 3) { const z = at(b[i], b[i + 1]), R = Rl(z); p[i] = b[i] * R; p[i + 1] = b[i + 1] * R; p[i + 2] = z; }
    this.sg.attributes.position.needsUpdate = true; normals(this.sg);
    for (const o of this.crou) { o.scale.setScalar(1); const { a, b: c, r } = o.userData; o.position.set(a * .07, c * .07, at(a, c) + .003); o.rotation.set(Math.atan(ky), -Math.atan(kx), r + t * .05); }
  }
  // q: interpolated qpos; s: Sim
  pose(q, s, dt, mood) {
    this.root.position.set(q[0], q[1], q[2]); this.root.quaternion.set(q[4], q[5], q[6], q[3]);
    this.legs.forEach(([h, k, w], i) => { h.rotation.y = q[7 + i * 3]; k.rotation.y = q[8 + i * 3]; w.rotation.y = q[9 + i * 3]; });
    this.gim.rotation.x = q[13]; this.slots.tray.rotation.y = q[14]; const t = this.tm += dt, S = this.sp, v = s.d.qvel;
    this.soupM.visible = s.spill < this.C.soup_l * .97e-3; if (this.soupM.visible) this.soupPose(q[15], q[16], s.f, Math.hypot(v[14], v[15]) + Math.hypot(q[15], q[16]) * 4, t); else for (const o of this.crou) o.scale.setScalar(1e-4);
    // the eye: on the bowl; a glance at the side the wave comes from; expression from the same state the policy sees
    const side = Math.sign(s.slope) || 1, wave = Math.min(1, Math.abs(s.slope - s.phi) * 9); let gy = q[13] * .5 + wave * .30 * -side, gp = -.74 + q[14] * .5 + wave * .30, lid = .92 - .30 * s.brace;
    if (mood == 'proud') { gy = -.34; gp = -.14; lid = .50; } if (mood == 'served') { gy = .35; gp = .05; lid = .78; } if (mood == 'fallen') { gy = 0; gp = -.1; lid = .34; } if (mood == 'spill') lid = 1.12;
    if (t > this.nb) { if (t > this.nb + .13) this.nb = t + 1.6 + (Math.sin(t * 91) + 1) * 1.8; else lid = 0; }
    for (let i = 0, h = dt / 4; i < 4; i++) { spring(S.gy, gy, 15, .75, h); spring(S.gp, gp, 14, .8, h); spring(S.lid, lid, 42, .85, h); spring(S.cx, Math.max(-.6, Math.min(.6, s.gb[0] * -1.6 - s.vx * .12)), 8, .16, h); spring(S.cy, Math.max(-.6, Math.min(.35, s.gb[1] * -1.6)), 8, .16, h); }
    this.slots.eye.rotation.set(0, S.gp.x, S.gy.x, 'ZYX'); this.pupil.position.y = S.gy.v * .0015; this.pupil.position.z = .013 * Math.max(0, -S.gp.x / .62); { const a = this.pupil.position; a.x = .037 + .0294 * Math.sqrt(1 - Math.min(.8, (a.y * a.y + a.z * a.z) / .00286)); } this.iris.position.z = this.pupil.position.z * .9; this.iris.position.x = this.pupil.position.x - .0032; this.spark.position.z = this.pupil.position.z + .010; this.spark.position.x = this.pupil.position.x + .0035; const o = Math.max(0, S.lid.x);
    this.lidU.rotation.y = .45 - 1.65 * o; this.lidD.rotation.y = .47 + .75 * o; this.spark.scale.setScalar(o > .5 ? 1 : 1e-4); this.glow.emissiveIntensity = mood == 'fallen' ? .55 : 1.55 + .5 * s.brace;
    { const k = mood == 'spill' ? .70 : 1 + .10 * s.brace, c = this.pupil.scale.y, n = c + (k - c) * Math.min(1, dt * 14); this.pupil.scale.set(1, n, n); } this.clothPose(S.cx.x, S.cy.x, t);
  }
  // Generated parts arrive at any size and pivot. Each is scaled to its placeholder's longest side and centred on it,
  // so it lands on the joint. thigh/shank/wheel.glb serve both sides (right = mirror). parts/fit.json can add {"slot":{"rot":[x,y,z] degrees,"scale":1,"move":[x,y,z]}}.
  snap(models, fit = {}) {
    for (const [n, g] of Object.entries(models)) for (const [k, mir] of this.slots[n] ? [[n, 1]] : [[n + 'L', 1], [n + 'R', -1]]) {
      const s = this.slots[k], ph = s?.userData.ph; if (!s) continue; const F = fit[n] || {};
      const turn = new T.Group(), hold = new T.Group(), out = new T.Group(), body = g.clone(true); turn.add(body); turn.rotation.set(...(F.rot || [0, 0, 0]).map(d => d * Math.PI / 180)); const ax = new T.Group(); ax.matrixAutoUpdate = false; ax.matrix.set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1); ax.add(turn); hold.add(ax); // glTF y up, z forward -> z up, x forward
      const want = s.userData.box, have = this.box(hold), ws = want.getSize(new T.Vector3()), hs = have.getSize(new T.Vector3()), kx = ws.x >= ws.y && ws.x >= ws.z ? 'x' : ws.y >= ws.z ? 'y' : 'z', sc = ws[kx] / hs[kx] * (F.scale || 1), c = want.getCenter(new T.Vector3()); if (mir < 0) c.y *= -1;
      hold.position.copy(c).sub(have.getCenter(new T.Vector3()).multiplyScalar(sc)); if (F.move) hold.position.add(new T.Vector3(...F.move)); hold.scale.setScalar(sc); out.add(hold); out.scale.y = mir;
      out.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); s.add(out); s.userData.glb = out;
      if (k == 'eye' && body.getObjectByName('lens')) this.eyeIn.visible = false;
    } this.bake();
  }
}
