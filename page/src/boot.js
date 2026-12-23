// Runs before the game: shows a still of the scene, lets the hand rock it at once, and brings the page back when the game cannot start or loses the graphics.
import { wave, water } from './water.js';
const $ = i => document.getElementById(i), box = (() => { try { sessionStorage.setItem('t', 1); sessionStorage.removeItem('t'); return sessionStorage; } catch { const m = {}; return { getItem: k => m[k] ?? null, setItem(k, v) { m[k] = String(v); }, removeItem(k) { delete m[k]; }, lost: true }; } })();
const now = Date.now(), run = (() => { try { return JSON.parse(box.getItem('sea') || '{}'); } catch { return {}; } })(), Q = new URLSearchParams(location.search);
// a run that never said goodbye was killed (memory, graphics): the next one is lighter
const died = !!run.live && now - run.live < 3e5; let fails = now - (run.at || 0) < 12e4 ? (run.fails || 0) + (died && !run.told ? 1 : 0) : died ? 1 : 0;
const save = o => { Object.assign(run, o); try { box.setItem('sea', JSON.stringify(run)); } catch { } }; save({ live: 0, told: false, at: fails ? run.at || now : 0, fails });
const B = window.BOOT = { lite: fails > 0 || Q.has('lite'), fails, held: false, hand: 0, x0: 0, id: null, on: true, touched: false };
const still = $('still'), W2 = $('w'), g2 = W2.getContext('2d'); let push = 0, tilt = 0, tv = 0, slope = 0, last = 0, W = 0, H = 0, d = 1, over = null, dead = false;
const size = () => { if (!B.on) return; W = innerWidth; H = innerHeight; d = Math.min(devicePixelRatio || 1, 2); W2.width = W * d; W2.height = H * d; }; size(); addEventListener('resize', size);
const at = x => Math.max(-1, Math.min(1, (x - B.x0) / Math.max(90, W * .16)));
W2.addEventListener('pointerdown', e => { if (!B.on) return; B.held = B.touched = true; B.x0 = e.clientX; B.hand = 0; B.id = e.pointerId; document.body.classList.add('playing'); }); W2.addEventListener('pointermove', e => { if (B.on && B.held) { B.hand = at(e.clientX); roll(); } }); for (const n of ['pointerup', 'pointercancel']) W2.addEventListener(n, () => { if (B.on) { B.held = false; B.hand = 0; roll(true); } });
const N = 360, S = 1 / 60; let P = null, t0 = 0, ph = 0, anim = null; // the next six seconds, worked out at once: the browser plays them even while the game's code keeps the page busy
const now2 = () => { if (P) { const i = Math.min(N, Math.floor((performance.now() - t0) / 1e3 / S)) * 4; push = P[i]; slope = P[i + 1]; tilt = P[i + 2]; tv = P[i + 3]; } };
function roll(force) {
  if (!B.on || dead || !still || !force && Math.abs(B.hand - ph) < .05) return; now2(); ph = B.hand; const q = new Float32Array(N * 4 + 4), K = []; let a = push, s = slope, l = tilt, v = tv;
  for (let i = 0; i <= N; i++) { q.set([a, s, l, v], i * 4); if (i % 5 == 0) K.push({ transform: `rotate(${(l * -26).toFixed(3)}deg)` }); a += (ph - a) * (1 - Math.exp(-S * (ph ? 14 : 5))); s += (.2 * .62 * 2.2 * a * .6 - s) * S / .22; v += ((s - l) * 3.05 - v * .45) * S; l += v * S; }
  P = q; t0 = performance.now(); const o = anim; anim = still.animate(K, { duration: N * S * 1e3, fill: 'forwards' }); o?.cancel();
}
function tick(t) { // the still rolls like the ship: same slope, same pendulum
  if (!B.on || dead) return; requestAnimationFrame(tick); const dt = Math.min(.05, (t - last) / 1e3 || .016); last = t; now2();
  wave(g2, W, H, d, true, dt, slope, Math.min(1, Math.abs(tilt) * 6), 0, push, true);
} requestAnimationFrame(tick);
B.push = () => push; B.water = water;
B.go = () => { // the first real picture is there
  if (!B.on) return; B.on = false; clearTimeout(slow); if (over) { over.remove(); over = null; } if (still) { still.style.transition = 'opacity .25s'; still.style.opacity = 0; setTimeout(() => { still.style.visibility = 'hidden'; }, 260); } save({ live: Date.now() }); setInterval(() => { if (!document.hidden && !dead) save({ live: Date.now() }); }, 5e3); setTimeout(() => save({ fails: 0, at: 0 }), 45e3);
};
const bye = () => save({ live: 0 }); addEventListener('pagehide', bye); document.addEventListener('visibilitychange', () => { if (B.on) return; if (document.hidden) bye(); else save({ live: Date.now() }); });
function ask(a, b) { // one tap to start again
  if (over) over.remove(); over = document.createElement('div'); over.id = 'halt'; over.setAttribute('role', 'alert'); const p = document.createElement('p'), k = document.createElement('button'); p.textContent = a; k.textContent = b; k.onclick = () => B.again(); over.append(p, k); document.body.append(over); return over;
}
B.wave = null; // the game sets it: which wave was on the screen
let trying = false; // never leave for the browser's own error page: look first whether the net is there
B.again = async () => { if (trying) return; trying = true; let on = false; try { const c = new AbortController(), k = setTimeout(() => c.abort(), 8e3); on = (await fetch(location.pathname, { cache: 'no-store', signal: c.signal })).ok; clearTimeout(k); } catch { } trying = false; if (!on) { ask('No connection right now.', 'Try again'); return; } leave(); };
addEventListener('online', () => { if (dead && over) B.again(); });
const leave = () => { save({ live: 0, told: true }); const w = B.wave?.(), u = new URL(location.href); if (w) { u.searchParams.set('wave', w); u.hash = ''; } if (u.href == location.href) location.reload(); else location.replace(u.href); };
B.fail = (why, text) => { // recover alone twice, then ask; never loop
  if (dead) return; dead = true; console.warn('sea: ' + why); const n = fails + 1; save({ fails: n, at: run.at || Date.now(), told: true, live: 0 }); if (still) { still.style.visibility = ''; still.style.opacity = 1; anim?.cancel(); } document.body.classList.add('halt');
  const go = () => { if (document.hidden) document.addEventListener('visibilitychange', () => !document.hidden && B.again(), { once: true }); else B.again(); };
  if (n <= 2 && !box.lost && !text) { ask('One moment, the sea is coming back.', 'Start again'); setTimeout(go, n == 1 ? 350 : 1500); } else ask(text || 'The sea went still.', 'Start again');
};
const slow = setTimeout(() => { if (B.on && !dead) ask('Still loading.', 'Start again'); }, 30e3);
addEventListener('unhandledrejection', e => { if (B.on) B.fail('start ' + (e.reason?.message || e.reason)); }); document.addEventListener('DOMContentLoaded', () => { if (document.querySelector('script[data-game]') && !window.PACK) B.fail('code did not arrive'); }); // its error event may come before this line runs
if (!window.DecompressionStream || !window.WebAssembly) B.fail('old browser', 'This browser is too old for the ship. A newer one will do.');
