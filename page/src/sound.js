// Real recordings (THIRD_PARTY.md) for sea, swells, soup, wood, bell and fall; the motors and the small tunes are made here. Nothing sounds before the first gesture, or with ?mute.
import index from '../sound.json';
const TAU = Math.PI * 2, R = Math.random; let bank = null, asked = null;
export class Sound {
  static load() { // once; about 250 KB, asked for by the first touch
    return asked ||= (async () => { const u = await window.PACK.sound(), c = new OfflineAudioContext(1, 1, 44100), b = {}; for (const [n, [o, l, s]] of Object.entries(index)) { const a = await c.decodeAudioData(u.slice(o, o + l).buffer), k = a.sampleRate, lead = Math.max(0, Math.min(a.length - Math.round(s * k), .032 * k | 0)); b[n] = { a, from: a.length > s * k + 600 ? lead / k : 0, len: s }; } bank = b; })().catch(e => { asked = null; console.warn('sound', e); });
  }
  constructor(ctx) {
    const c = this.c = ctx || new (window.AudioContext || window.webkitAudioContext)(), sr = c.sampleRate, g = (v, to) => { const x = c.createGain(); x.gain.value = v; x.connect(to); return x; };
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 8; lim.knee.value = 8; lim.attack.value = .003; lim.release.value = .18; lim.connect(c.destination);
    this.out = g(0, lim); this.scene = g(1, this.out); this.bed = g(1, this.scene); this.out.gain.setValueAtTime(0, c.currentTime); this.out.gain.linearRampToValueAtTime(.55, c.currentTime + .8);
    const buf = (s, f, ch = 1) => { const b = c.createBuffer(ch, sr * s | 0, sr); for (let i = 0; i < ch; i++) { const d = b.getChannelData(i); f(d, d.length, i); } return b; };
    // one small wooden cabin for everything that happens in it: early echoes, a short dark tail, a little different left and right
    const cv = c.createConvolver(); cv.buffer = buf(.8, (d, n, ch) => { let l = 0; for (let i = 0; i < n; i++) { l += ((R() * 2 - 1) - l) * .30; d[i] = l * Math.exp(-i / sr * 7.5); } for (const [t, v] of [[.006, .8], [.011, -.6], [.019, .5], [.031, -.35]]) d[t * (1 + ch * .13) * sr | 0] += v; }, 2); cv.connect(g(.36, this.out)); this.fx = g(1, this.out); this.fx.connect(cv);
    const n = this.nb = buf(3, d => { let a = 0, b = 0, e = 0; for (let i = 0; i < d.length; i++) { const w = R() * 2 - 1; a = .99765 * a + w * .0990460; b = .96300 * b + w * .2965164; e = .57000 * e + w * 1.0526913; d[i] = (a + b + e + w * .1848) * .22; } });
    { const s = c.createBufferSource(); s.buffer = n; s.loop = true; const F = c.createBiquadFilter(); F.type = 'bandpass'; F.frequency.value = 2300; F.Q.value = 14; const G = g(0, this.bed); s.connect(F).connect(G); s.start(); this.servo = { F, G }; }
    const mf = this.mf = c.createBiquadFilter(); mf.type = 'lowpass'; mf.frequency.value = 250; mf.Q.value = .3; mf.connect(this.mg = g(0, this.bed)); this.m = [1, 1.007].map(k => { const o = c.createOscillator(); o.type = 'triangle'; o.connect(mf); o.start(); return { o, k }; }); // two soft motor voices, a little apart
    this.env = 0; this.lt = c.currentTime; this.next = this.ng = this.nw = 0; this.side = this.ls = 1; this.lastOf = {}; if (bank) this.beds(); else Sound.load().then(() => bank && this.beds());
  }
  beds() { // cabin of a sailing boat and open sea, two lengths that never meet the same way twice; ends overlap with equal power
    const c = this.c, loop = (n, pan, f) => { const { a, from, len } = bank[n], sr = a.sampleRate, s = a.getChannelData(0), o = from * sr | 0, k = 1.6 * sr | 0, L = (len * sr | 0) - k, b = c.createBuffer(1, L, sr), d = b.getChannelData(0); for (let i = 0; i < L; i++) d[i] = s[o + i]; for (let i = 0; i < k; i++) { const x = i / k; d[i] = s[o + i] * Math.sin(x * TAU / 4) + s[o + L + i] * Math.cos(x * TAU / 4); }
      const q = c.createBufferSource(); q.buffer = b; q.loop = true; const F = c.createBiquadFilter(); F.type = 'lowpass'; F.frequency.value = f; F.Q.value = .3; const G = c.createGain(); G.gain.value = 0; let z = G; if (c.createStereoPanner) { z = c.createStereoPanner(); z.pan.value = pan; G.connect(z); } q.connect(F).connect(G); z.connect(this.bed); q.start(0, R() * (L / sr)); return { F, G, P: z.pan }; };
    this.hull = loop('bedA', -.25, 5000); this.sea = loop('bedB', .3, 2600);
    { const s = c.createBufferSource(), b = bank.bedB; s.buffer = b.a; s.loop = true; s.loopStart = b.from + .1; s.loopEnd = b.from + b.len - .1; s.playbackRate.value = 1.31; const F = c.createBiquadFilter(); F.type = 'bandpass'; F.frequency.value = 620; F.Q.value = 3; const G = c.createGain(); G.gain.value = 0; s.connect(F).connect(G).connect(this.bed); s.start(0, 2); this.windN = { F, G }; }
  }
  open() { const t = this.c.currentTime, g = this.scene.gain; g.cancelScheduledValues(t); g.setTargetAtTime(0, t, .02); g.setValueAtTime(0, t + .09); g.linearRampToValueAtTime(1, t + .30); this.nw = t + 1.4; this.env = 0; } // a new scene comes up in 0.2 s and never starts on a crest
  close() { this.scene.gain.setTargetAtTime(0, this.c.currentTime, .33); } // about one second of tail
  hit(name, v, { rate = 1, vary = .05, at = 0, f = 0, to = this.fx, pan = 0 } = {}) { // one of several takes, never the same twice in a row
    if (!bank) return false; const all = Object.keys(bank).filter(k => k.replace(/\d+$/, '') == name); if (!all.length) return false; let k = all[R() * all.length | 0]; if (all.length > 1 && k == this.lastOf[name]) k = all[(all.indexOf(k) + 1) % all.length]; this.lastOf[name] = k;
    const c = this.c, s = c.createBufferSource(), g = c.createGain(), b = bank[k]; s.buffer = b.a; s.playbackRate.value = rate * (1 + (R() * 2 - 1) * vary); g.gain.value = v; let x = s; if (f) { const F = c.createBiquadFilter(); F.type = 'lowpass'; F.frequency.value = f * (.85 + R() * .3); x = x.connect(F); } if (pan && c.createStereoPanner) { const P = c.createStereoPanner(); P.pan.value = pan; x = x.connect(P); } x.connect(g).connect(to); s.start(c.currentTime + at, b.from, b.len); return true;
  }
  tone(f, len, v, type = 'sine', to = f, at = 0, rise = .004) { const c = this.c, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + rise); g.gain.exponentialRampToValueAtTime(1e-4, t + len); o.connect(g).connect(this.fx); o.start(t); o.stop(t + len + .02); }
  mallet(f, len, v, at = 0) { this.tone(f, len, v, 'sine', f, at, .009); this.tone(f * 3.93, len * .22, v * .10, 'sine', f * 3.93, at, .006); }
  duck(at, len) { const t = this.c.currentTime + at, g = this.bed.gain; g.cancelScheduledValues(t); g.setTargetAtTime(.62, t, .06); g.setTargetAtTime(1, t + len, .5); } // the sea steps back for a moment
  bell(k = 1) { this.hit('clink', .217 * k, { vary: .03 }); this.duck(.1, .9); if (!this.hit('bell', .23 * k, { at: .16, vary: .004, f: 5200 })) this.mallet(1175, 2.2, .10, .16); }
  drop() { const t = this.c.currentTime; if (t < (this.nd || 0)) return; this.nd = t + .16; this.hit('drop', .30 + R() * .16, { vary: .09, f: 4800, pan: R() * .5 - .25 }); }
  chirp() { this.mallet(587, .30, .06); this.mallet(784, .42, .06, .13); }
  up() { [392, 494, 587].forEach((f, i) => this.mallet(f, .6, .07, .25 + i * .16)); }
  down(k = 1) { // body on the boards, tray and bowl, then a small sad tune
    this.tone(105, .26, .55 * k, 'sine', 44); this.hit('fall', .62 * k, { vary: .04 }); this.hit('drop', .34 * k, { at: .12, f: 4200 }); if (k == 1) [440, 349, 262].forEach((f, i) => this.mallet(f, .5, .075, 1.05 + i * .2));
  }
  creak(v) { this.hit('creak', v, { rate: .85, vary: .12, f: 2200, pan: R() * 1.2 - .6 }); }
  update(s, en) {
    const t = this.c.currentTime, v = s.d.qvel, S = (p, x, k = .05) => p.setTargetAtTime(x, t, k), w = (Math.abs(v[8]) + Math.abs(v[11])) / 2, up = s.d.qpos[2] > .25 ? 1 : 0; const dr = Math.sin(t * .37) + .6 * Math.sin(t * .83 + 1); for (const m of this.m) S(m.o.frequency, (62 + Math.min(20, w) * 3.2) * m.k * (1 + dr * .012), .18); S(this.mf.frequency, 235 + dr * 22, .2); S(this.mg.gain, .045 * Math.min(1, w / 6) * (1 + dr * .16), .16);
    const j = Math.abs(v[6]) + Math.abs(v[7]) + Math.abs(v[9]) + Math.abs(v[10]); S(this.servo.G.gain, up * Math.min(.014, j * .0016)); S(this.servo.F.frequency, 1700 + Math.min(12, j) * 140);
    // the sea breathes with the roll; every strong swing brings one real crest along the hull, on the side it comes from
    const r = Math.min(1, Math.abs(s.dphi) / .55), hv = Math.min(1, en), dt = Math.min(.1, Math.max(0, t - this.lt)); this.lt = t; this.env = Math.max(r * r, this.env * Math.exp(-dt / .7));
    if (this.hull) { S(this.hull.G.gain, .46 + hv * .22 + this.env * .30, .25); S(this.hull.F.frequency, 3200 + this.env * 2600, .25); S(this.sea.G.gain, .13 + hv * .26 + this.env * .36, .3); S(this.sea.F.frequency, 1500 + hv * 900 + this.env * 1800, .3); if (this.sea.P) S(this.sea.P, .35 * Math.sin(t * .21), .5); S(this.windN.G.gain, s.wind * .38, .2); S(this.windN.F.frequency, 480 + s.wind * 260 + s.slope * 1500 + 90 * Math.sin(s.seaT * 1.1), .2); }
    const sl = Math.hypot(v[14], v[15]), sg = Math.sign(v[14]) || 1; if (sg != this.ls && sl > 1.1 && up && t > this.ng) { this.ng = t + .7 + R() * .9; this.hit('slosh', Math.min(.30, .08 + sl * .04), { rate: .95, vary: .08, f: 3600 }); } this.ls = sg;
    const q = Math.sign(s.dphi) || 1; if (q != this.side) { this.side = q; if (en > .22 && t > this.nw) { this.nw = t + 2.3 + R() * 1.6; this.hit('swell', (.16 + .34 * hv) * (.7 + R() * .5), { rate: .92, vary: .10, f: 2600 + 2600 * hv, to: this.bed, pan: q * .45 }); } if (t > this.next && en > .15) { this.next = t + 2.2; if (R() < .45) this.creak(Math.min(.14, .04 + en * .09) * (.6 + R() * .6)); } }
  }
}
