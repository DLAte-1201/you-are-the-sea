"""eval.py ck.npz [hand] : 200 random seas per strength, nominal robot, 20 s crossing each. Success = still standing, in lane, >= 95% of the soup left."""
import os; os.environ['OPENBLAS_NUM_THREADS'] = '1'
import sys, json, numpy as np, multiprocessing as mp
from env import Env, hand_controller; from ppo import load, norm; from model import C
VOL = C['soup_l']*1e-3
def run(a):
    ck, S, wind, sty, seed, n, hand = a
    e = Env(n, seed=seed, nthread=0, rand=False, diff=S, ep=10**9, wind=wind); e.k[:] = 0; e.vtar[:] = C['v']; r = np.random.default_rng(seed)
    if sty is not None: e.sty[:] = sty
    if sty == 1 and wind is not None: e.par[:, 0] = 1  # full force, in rhythm
    if wind is None: e.wind[:] = r.uniform(0, 1, n)
    if not hand: pi, _, ls, mu, var, *_ = load(ck)
    o = e.obs(); al = np.ones(n, bool); sp = np.zeros(n); pk = np.zeros(n); tilt = np.zeros(n)
    for i in range(1000):
        o, _, f, _ = e.step(hand_controller(e) if hand else pi.fwd(norm(o, mu, var)))
        al &= ~f; sp = np.where(al, e.spill, sp); pk = np.where(al | f, np.maximum(pk, np.abs(e.phi)), pk); tilt = np.maximum(tilt, np.where(al, np.arctan2(np.hypot(e.g[:, 0], e.g[:, 1]), -e.g[:, 2]), 0))
    left = np.where(al, 1-np.minimum(sp/VOL, 1), 0); return np.c_[al, left, np.degrees(pk), np.degrees(tilt)]
def table(ck, seas, hand=False, n=200):
    jobs = [(ck, S, w, st, 1000*k+j, n//2, hand) for k, (nm, S, w, st) in enumerate(seas) for j in range(2)]
    with mp.Pool(3) as p: R = p.map(run, jobs, chunksize=1)
    out = []
    for k, s in enumerate(seas):
        x = np.concatenate(R[2*k:2*k+2]); ok = (x[:, 0] > 0) & (x[:, 1] >= .95)
        out.append(dict(name=s[0], S=s[1], ok=round(100*ok.mean(), 1), stand=round(100*x[:, 0].mean(), 1), soup=round(100*x[:, 1].mean(), 1), roll=round(float(np.percentile(x[:, 2], 95)), 1), tilt=round(float(np.percentile(x[:, 3], 95)), 1)))
    return out
if __name__ == '__main__':
    seas = [(f'S{s}', s, None, None) for s in (.5, .8, 1.1, 1.4, 1.7, 2.0)] + [('pump1.0', 1.0, 0, 1), ('pump1.5', 1.5, 0, 1)]
    for r in table(sys.argv[1], seas, 'hand' in sys.argv, 100 if 'q' in sys.argv else 200): print(r)
