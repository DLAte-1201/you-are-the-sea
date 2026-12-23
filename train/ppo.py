"""PPO in plain numpy (hand-written backward pass). usage: ppo.py NAME MINUTES [resume.npz] [n]"""
import os
for k in ('OPENBLAS_NUM_THREADS', 'OMP_NUM_THREADS'): os.environ.setdefault(k, '3')
import sys, time, csv, numpy as np, ctypes
from env import Env, NOBS, NACT
def lower_priority():  # Windows only; elsewhere use nice
    if os.name == 'nt': ctypes.windll.kernel32.SetPriorityClass(ctypes.windll.kernel32.GetCurrentProcess(), 0x4000)
lower_priority()
f4 = np.float32
class Net:
    def __init__(s, sizes, out, rng):
        s.W = [np.linalg.qr(rng.normal(size=(max(a, b), max(a, b))))[0][:a, :b].astype(f4)*(out if i == len(sizes)-2 else 1.3) for i, (a, b) in enumerate(zip(sizes, sizes[1:]))]
        s.b = [np.zeros(b, f4) for b in sizes[1:]]
    def fwd(s, x, keep=False):
        h = [x]
        for i, (W, b) in enumerate(zip(s.W, s.b)):
            x = x@W+b
            if i < len(s.W)-1: x = np.tanh(x)
            h.append(x)
        return (x, h) if keep else x
    def back(s, h, g):
        gW, gb = [], []
        for i in range(len(s.W)-1, -1, -1):
            if i < len(s.W)-1: g = g*(1-h[i+1]**2)
            gW.append(h[i].T@g); gb.append(g.sum(0)); g = g@s.W[i].T
        return gW[::-1]+gb[::-1]
    def p(s): return s.W+s.b
class Adam:
    def __init__(s, ps): s.ps, s.m, s.v, s.t = ps, [np.zeros_like(p) for p in ps], [np.zeros_like(p) for p in ps], 0
    def step(s, gs, lr, mx=1.0):
        n = np.sqrt(sum((g**2).sum() for g in gs)); c = min(1, mx/(n+1e-8)); s.t += 1
        k = lr*np.sqrt(1-.999**s.t)/(1-.9**s.t)
        for p, g, m, v in zip(s.ps, gs, s.m, s.v):
            g = g*c; m += .1*(g-m); v += .001*(g*g-v); p -= (k*m/(np.sqrt(v)+1e-7)).astype(f4)
def save(path, pi, vf, ls, mu, var, steps, diff):
    np.savez(path, **{f'pW{i}': w for i, w in enumerate(pi.W)}, **{f'pb{i}': w for i, w in enumerate(pi.b)},
             **{f'vW{i}': w for i, w in enumerate(vf.W)}, **{f'vb{i}': w for i, w in enumerate(vf.b)}, ls=ls, mu=mu, var=var, steps=steps, diff=diff)
def load(path):
    z = np.load(path); rng = np.random.default_rng(0)
    pi, vf = Net([1]*4, 1, rng), Net([1]*4, 1, rng)
    pi.W, pi.b = [z[f'pW{i}'] for i in range(3)], [z[f'pb{i}'] for i in range(3)]
    vf.W, vf.b = [z[f'vW{i}'] for i in range(3)], [z[f'vb{i}'] for i in range(3)]
    return pi, vf, z['ls'], z['mu'], z['var'], int(z['steps']), z['diff']
def norm(x, mu, var): return np.clip((x-mu)/np.sqrt(var+1e-6), -6, 6).astype(f4)
def worker(c, n, seed, T, diffs):
    lower_priority()
    env = Env(n, seed=seed, nthread=0); rng = np.random.default_rng(seed+50)
    if diffs is not None: env.diff[:] = rng.choice(diffs, n)
    o = env.obs(); eplen = np.zeros(n)
    while True:
        msg = c.recv()
        if msg is None: return
        pi, vf, ls, mu, var = msg; s = np.exp(ls)
        raw, A, LP, R, V, D = [np.zeros((T, n)+k, f4) for k in ((NOBS,), (NACT,), (), (), (), ())]; comp, L, sp = {}, [], []
        for t in range(T):
            x = norm(o, mu, var); m = pi.fwd(x); e = rng.normal(size=m.shape).astype(f4); a = m+s*e
            raw[t], A[t], V[t], LP[t] = o, a, vf.fwd(x)[:, 0], (-.5*e*e-ls).sum(1)
            o2, r, fall, tout = env.step(a)
            for k, v in env.rw.items(): comp[k] = comp.get(k, 0)+v.mean()/T
            if tout.any(): r = r+tout*.99*vf.fwd(norm(o2, mu, var))[:, 0]
            done = fall | tout; R[t], D[t] = r, done; eplen += 1
            if done.any():
                ok = tout & (env.spill < 4e-5) & (eplen > 600)
                L += list(eplen[done]); sp += list(env.spill[done]*1e3)
                env.diff[ok] = np.minimum(env.diff[ok]+.16, 2.5); env.diff[fall] = np.maximum(env.diff[fall]-.05, 0)
                eplen[done] = 0; env.reset(done); o2 = env.obs()
            o = o2
        c.send((raw, A, LP, R, V, D, vf.fwd(norm(o, mu, var))[:, 0], comp, L, sp, env.diff.copy()))
def main():
    name, mins = sys.argv[1], float(sys.argv[2]); os.makedirs(f'runs/{name}', exist_ok=True)
    nw = 4; n = int(sys.argv[4]) if len(sys.argv) > 4 else 256; T = 48; H = 128; rng = np.random.default_rng(2); steps = 0
    pi, vf = Net([NOBS, H, H, NACT], .01, rng), Net([NOBS, H, H, 1], 1., rng); ls = np.full(NACT, -1.0, f4)
    mu, var, cnt, diff = np.zeros(NOBS), np.ones(NOBS), 1e-2, None
    if len(sys.argv) > 3 and sys.argv[3] != '-':
        pi, vf, ls, mu, var, steps, diff = load(sys.argv[3]); cnt = 1e6
    import multiprocessing as mp
    W = []
    for i in range(nw):
        p, q = mp.Pipe(); pr = mp.Process(target=worker, args=(q, n//nw, 100+i+steps % 997, T, diff), daemon=True); pr.start(); W.append(p)
    opt = Adam(pi.p()+vf.p()+[ls]); lr = 3e-4; t0 = time.time(); it = 0; ts = tl = 0
    log = csv.writer(open(f'runs/{name}/log.csv', 'a', newline='')); epsp, L = [], []; marks = [x for x in [0, 1e5, 3e5, 1e6, 3e6, 1e7] if x >= steps]
    diff = np.zeros(1) if diff is None else diff
    while time.time()-t0 < mins*60:
        if marks and steps >= marks[0]: save(f'runs/{name}/ck_{steps:09d}.npz', pi, vf, ls, mu, var, steps, diff); marks.pop(0)
        ta = time.time()
        for p in W: p.send((pi, vf, ls, mu, var))
        rs = [p.recv() for p in W]; tb = time.time(); ts += tb-ta
        raw, A, LP, R, V, D = [np.concatenate([r[i] for r in rs], 1) for i in range(6)]
        lastv = np.concatenate([r[6] for r in rs]); comp = {k: np.mean([r[7][k] for r in rs]) for k in rs[0][7]}
        for r in rs: L += r[8]; epsp += r[9]
        diff = np.concatenate([r[10] for r in rs]); O = norm(raw, mu, var)
        steps += T*n; adv = np.zeros((T, n), f4); g = 0
        for t in range(T-1, -1, -1):
            nv = lastv if t == T-1 else V[t+1]; nd = 1-D[t]
            g = R[t]+.99*nv*nd-V[t]+.99*.95*nd*g; adv[t] = g
        ret = adv+V; b = raw.reshape(-1, NOBS); bm, bv, bn = b.mean(0), b.var(0), min(len(b), 1e6)
        O, A, LP, adv, ret = O.reshape(-1, NOBS), A.reshape(-1, NACT), LP.ravel(), adv.ravel(), ret.ravel()
        adv = (adv-adv.mean())/(adv.std()+1e-6); kls = []
        for ep in range(4):
            pm = rng.permutation(len(O))
            for i in range(0, len(O), 3072):
                j = pm[i:i+3072]; B = len(j); s = np.exp(ls)
                m, h = pi.fwd(O[j], True); z = (A[j]-m)/s; lp = (-.5*z*z-ls).sum(1); ra = np.exp(lp-LP[j])
                kls.append(float((LP[j]-lp).mean())); ad = adv[j]
                use = ~(((ra > 1.2) & (ad > 0)) | ((ra < .8) & (ad < 0))); c = (-ad*ra*use/B)[:, None]
                gp = pi.back(h, c*z/s); gls = (c*(z*z-1)).sum(0)-.002
                v, h = vf.fwd(O[j], True); gv = vf.back(h, (v-ret[j][:, None])/B)
                opt.step(gp+gv+[gls.astype(f4)], lr)
            if np.mean(kls[-4:]) > .03: break
        np.clip(ls, -2.6, 0, out=ls); kl = np.mean(kls[-4:]); lr = float(np.clip(lr*(1/1.4 if kl > .02 else 1.25 if kl < .006 else 1), 5e-5, 1e-3))
        if steps < 3e7:
            tot = cnt+bn; dl = bm-mu; mu = mu+dl*bn/tot; var = (var*cnt+bv*bn+dl**2*cnt*bn/tot)/tot; cnt = min(tot, 3e6)
        it += 1; tl += time.time()-tb
        if it % 10 == 0:
            row = [steps, round(time.time()-t0), round(float(R.mean()), 3), round(np.mean(L[-300:] or [0])), round(np.mean(epsp[-300:] or [0]), 4), round(diff.mean(), 3), round(np.exp(ls).mean(), 3), round(kl, 4), f'{lr:.1e}', round(ts), round(tl)]
            log.writerow(row); open(f'runs/{name}/last.txt', 'w').write(str(row)+' '+str({k: round(float(v), 3) for k, v in comp.items()}))
            print(row, flush=True)
            save(f'runs/{name}/last.npz', pi, vf, ls, mu, var, steps, diff)
if __name__ == '__main__': main()
