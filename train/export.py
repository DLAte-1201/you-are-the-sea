"""export.py out.json ck.npz ... : weights to JSON. Also writes model.json and a parity trace."""
import sys, json, numpy as np, os
from model import C, xml
from ppo import load
def net(p):
    pi, _, ls, mu, var, steps, _ = load(p); r = lambda a: [float(f'{x:.6g}') for x in np.asarray(a, float).ravel()]
    return dict(steps=steps, mu=r(mu), var=r(var), layers=[dict(W=r(w), b=r(b)) for w, b in zip(pi.W, pi.b)])
if __name__ == '__main__':
    P = '../page/data/'; json.dump(dict(C=C, xml=xml()), open(P+'model.json', 'w'))
    json.dump([net(p) for p in sys.argv[1:]], open(P+'policy.json', 'w'), separators=(',', ':'))
    from env import Env
    from ppo import norm
    e = Env(1, rand=False, diff=0, ep=10**9, nthread=0, wind=.5); e.k[:] = 0; e.gph[:] = 0; pi, _, ls, mu, var, *_ = load(sys.argv[-1]); o = e.obs(); tr = []
    for i in range(500):
        o, _, f, _ = e.step(pi.fwd(norm(o, mu, var)), push=np.array([.8*np.sin(i*.02*1.75)])); q, v = e.split(); tr.append([*q[0].tolist(), float(e.spill[0])])
    json.dump(tr, open(P+'trace.json', 'w')); print('final x', q[0, 0], 'z', q[0, 2], 'spill', e.spill)
