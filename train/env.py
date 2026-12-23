"""Vectorised ferry sea + waiter. The same equations are ported line by line to page/src/sim.js."""
import numpy as np, mujoco
from mujoco import rollout
from model import C, xml
F = np.float64
NOBS, NACT = 50, 8
A0 = np.array([-C['a0'], 2*C['a0'], 0, -C['a0'], 2*C['a0'], 0, 0, 0])
ASC = np.array([0.45, 0.8, 14.0, 0.45, 0.8, 14.0, 0.5, 0.5])
RIM = np.linspace(0, np.pi/2, 9)  # half of the wet arc, by symmetry
DT = C['dt']*C['sub']

def rotm(q):
    w, x, y, z = q.T
    return np.stack([1-2*(y*y+z*z), 2*(x*y-w*z), 2*(x*z+w*y), 2*(x*y+w*z), 1-2*(x*x+z*z), 2*(y*z-w*x),
                     2*(x*z-w*y), 2*(y*z+w*x), 1-2*(x*x+y*y)], -1).reshape(-1, 3, 3)

class Env:
    def __init__(s, n, seed=0, nthread=4, rand=True, diff=0.0, ep=1000, wind=None):
        s.n, s.rng, s.rand, s.ep, s.wind_fix = n, np.random.default_rng(seed), rand, ep, wind
        base = mujoco.MjModel.from_xml_string(xml())
        s.models = [mujoco.MjModel.from_xml_string(xml()) if i else base for i in range(n)]
        s.base = base
        s.gv = [m.opt.gravity for m in s.models]
        s.datas = [mujoco.MjData(base) for _ in range(max(1, nthread))]
        s.pool = rollout.Rollout(nthread=nthread)
        s.nst = mujoco.mj_stateSize(base, mujoco.mjtState.mjSTATE_FULLPHYSICS)
        s.S = np.zeros((n, s.nst)); s.out = np.zeros((n, C['sub'], s.nst))
        s.warm = np.zeros((n, base.nv))
        s.diff = np.full(n, diff, F)
        z = lambda *a: np.zeros((n,)+a)
        s.phi, s.dphi, s.ddphi, s.th, s.dth, s.ddth, s.slope, s.brace = [z() for _ in range(8)]
        s.act, s.prev, s.prev2 = z(NACT), z(NACT), z(NACT)
        s.f, s.spill, s.vcmd, s.vtar, s.t, s.push, s.wind = [z() for _ in range(7)]
        s.k = np.zeros(n, int)
        s.sty = np.zeros(n, int); s.par = z(4); s.gph = z(6); s.hold = z()
        s.g = z(3); s.g[:, 2] = -C['g']
        s.q0 = np.zeros(base.nq); s.q0[2] = C['z0']; s.q0[3] = 1
        s.q0[7:15] = [-C['a0'], 2*C['a0'], 0, -C['a0'], 2*C['a0'], 0, 0, 0]
        s.nominal = [(m.body_mass.copy(), m.geom_friction.copy(), m.actuator_gainprm.copy(), m.actuator_biasprm.copy(), m.dof_damping.copy()) for m in [base]][0]
        s.reset(np.ones(n, bool)); s.k = s.rng.integers(0, ep, n)

    def reset(s, mask):
        idx = np.nonzero(mask)[0]
        if not len(idx): return
        r = s.rng; m = len(idx)
        q = np.tile(s.q0, (m, 1)); v = np.zeros((m, s.base.nv))
        if s.rand:
            q[:, 1] = r.uniform(-.2, .2, m); yaw = r.uniform(-.25, .25, m); p = r.uniform(-.12, .12, m)
            q[:, 3] = np.cos(yaw/2)*np.cos(p/2); q[:, 6] = np.sin(yaw/2); q[:, 5] = np.sin(p/2)
            q[:, 7:9] += r.uniform(-.08, .08, (m, 2)); q[:, 10:12] += r.uniform(-.08, .08, (m, 2))
            v[:, 0] = r.uniform(-.2, .8, m); v[:, 3:6] = r.uniform(-.3, .3, (m, 3))
            bm, fr, gp, bp, dd = s.nominal
            for i in idx:
                M = s.models[i]
                M.body_mass[:] = bm*r.uniform(.85, 1.15, bm.shape)
                M.geom_friction[:] = fr; M.geom_friction[:, 0] = fr[:, 0]*r.uniform(.55, 1.15)
                k = r.uniform(.88, 1.12, (M.nu, 1)); M.actuator_gainprm[:] = gp*k; M.actuator_biasprm[:] = bp*k
                M.dof_damping[6:] = dd[6:]*r.uniform(.7, 1.4)
        s.S[idx] = 0; s.S[idx, 1:1+s.base.nq] = q; s.S[idx, 1+s.base.nq:1+s.base.nq+s.base.nv] = v
        s.warm[idx] = 0
        for a in (s.phi, s.dphi, s.ddphi, s.th, s.dth, s.ddth, s.slope, s.brace, s.spill, s.t, s.push, s.k, s.hold): a[idx] = 0
        for a in (s.act, s.prev, s.prev2): a[idx] = 0
        s.f[idx] = r.uniform(.018, .028, m) if s.rand else C['freeboard']
        s.vtar[idx] = np.where(r.random(m) < .85, C['v'], 0) if s.rand else C['v']; s.vcmd[idx] = 0
        s.sty[idx] = r.integers(0, 4, m); s.gph[idx] = r.uniform(0, 2*np.pi, (m, 6))
        s.par[idx, 0] = r.uniform(.45, 1, m)                       # strength of this hand
        s.par[idx, 1] = r.uniform(.16, .45, m)                     # Hz
        s.par[idx, 2] = r.uniform(0, 2*np.pi, m); s.par[idx, 3] = r.uniform(.6, 1.0, m)
        s.wind[idx] = r.uniform(0, 1, m)*np.minimum(1, s.diff[idx]) if s.wind_fix is None else s.wind_fix

    def hand(s):
        """The imagined player: four ways of pushing the sea."""
        r, p = s.rng, s.par
        x = np.sin(2*np.pi*p[:, 1]*s.t + p[:, 2])
        a = x                                                       # steady rocking
        b = np.where(s.dphi + .02*x >= 0, 1., -1.)                  # pumps in phase with the ship: the worst sea
        new = r.random(s.n) < DT/p[:, 3]; s.hold = np.where(new, r.uniform(-1, 1, s.n), s.hold)
        c = s.hold                                                  # jerks and holds
        d = np.where(np.sin(2*np.pi*p[:, 1]*s.t/2.5+p[:, 2]) > .3, np.sign(x), 0)  # lulls and slams
        return p[:, 0]*np.choose(s.sty, [a, b, c, d])*s.diff

    def sea(s, push):
        w, g = s.wind, s.gph; t = s.t
        gust = .5*np.sin(1.1*t+g[:, 0]) + .3*np.sin(2.3*t+g[:, 1]) + .2*np.sin(4.1*t+g[:, 2])
        tgt = C['slope_max']*.62*push + w*(C['wind_heel']*.6 + .035*gust)
        s.slope += (tgt - s.slope)*DT/.22
        W = C['ship_w']
        s.ddphi = -W*W*(s.phi + C['ship_cub']*s.phi**3) - 2*(.12+C['ship_z'])*W*s.dphi + W*W*s.slope
        s.dphi += s.ddphi*DT; s.phi += s.dphi*DT
        P = C['pitch_w']
        ptgt = .25*np.abs(s.slope)*np.sin(1.7*t+g[:, 3]) + w*(.035*np.sin(2.0*t+g[:, 4]) + .02*np.sin(3.9*t+g[:, 5]))
        s.ddth = -P*P*s.th - 2*C['pitch_z']*P*s.dth + P*P*ptgt
        s.dth += s.ddth*DT; s.th += s.dth*DT
        G = C['g'] + 6*s.slope*np.sin(1.9*t+g[:, 0])
        s.g[:, 0] = G*np.sin(s.th) - C['arm_h']*s.ddth
        s.g[:, 1] = -G*np.sin(s.phi) + C['arm_h']*s.ddphi
        s.g[:, 2] = -G*np.cos(s.phi)*np.cos(s.th)
        b = np.clip((np.abs(s.ddphi)+.5*np.abs(s.ddth))/.8 - .15, 0, 1)
        s.brace += (b - s.brace)*DT/np.where(b > s.brace, .12, .7)

    def split(s):
        nq = s.base.nq
        return s.S[:, 1:1+nq], s.S[:, 1+nq:1+nq+s.base.nv]

    def obs(s):
        q, v = s.split(); R = rotm(q[:, 3:7]); s.R = R
        yaw = np.arctan2(R[:, 1, 0], R[:, 0, 0]); cy, sy = np.cos(yaw), np.sin(yaw)
        gl = np.linalg.norm(s.g, axis=1, keepdims=True); up = -s.g/gl
        gb = np.einsum('nji,nj->ni', R, up)                         # felt "up" in the body
        fb = R[:, 2, :]                                             # deck normal in the body
        s.yaw, s.gb, s.fb = yaw, gb, fb
        vx, vy = cy*v[:, 0]+sy*v[:, 1], -sy*v[:, 0]+cy*v[:, 1]; s.vx = vx
        s.h = q[:, 2]; s.htar = C['z0'] - C['h_lo']*s.brace
        o = np.concatenate([gb*3, fb*3, v[:, 3:6]*.5, np.stack([vx*2, vy*2, v[:, 2]*2, yaw*2, q[:, 1]*3, s.vcmd*2,
            (s.h-s.htar)*10, s.brace], 1), (q[:, [7, 8, 10, 11, 13, 14]]-A0[[0, 1, 3, 4, 6, 7]])*2,
            v[:, [6, 7, 9, 10, 12, 13]]*.15, v[:, [8, 11]]*.08, q[:, 15:17]*4, v[:, 14:16]*.3, s.act, s.phi[:, None]*5,
            s.dphi[:, None]*3, s.ddphi[:, None], s.th[:, None]*8, s.dth[:, None]*4, (gl-C['g'])*.3, s.f[:, None]*20,], 1)
        return o.astype(np.float32)

    def step(s, a, push=None):
        """a in network units; smoothed by the arm's own lag, then servo targets."""
        a = np.clip(a, -2, 2)
        s.prev2[:] = s.prev; s.prev[:] = s.act
        s.act += (a - s.act)*.5
        s.vcmd += np.clip(s.vtar-s.vcmd, -.9*DT, .9*DT)
        s.push = s.hand() if push is None else push
        s.sea(s.push)
        for i, g in enumerate(s.gv): g[:] = s.g[i]
        ctrl = A0 + ASC*s.act
        s.pool.rollout(s.models, s.datas, s.S, np.repeat(ctrl[:, None], C['sub'], 1), state=s.out, skip_checks=False,
                       initial_warmstart=s.warm)
        s.S[:] = s.out[:, -1]; s.t += DT; s.k += 1
        bad = ~np.isfinite(s.S).all(1); s.S[bad] = 0; s.S[bad, 4] = 1
        q, v = s.split()
        amp = C['bowl_r']*np.tan(np.clip(np.hypot(q[:, 15], q[:, 16]), 0, 1.2))
        head = np.maximum(amp[:, None]*np.cos(RIM) - s.f[:, None], 0)
        Q = .6*2/3*np.sqrt(2*C['g'])*(head**1.5).mean(1)*np.pi*C['bowl_r']  # weir over the wet arc
        dV = np.minimum(np.minimum(Q*DT, 2e-5), np.maximum(0, C['soup_l']*1e-3-s.spill)); s.f += dV/(np.pi*C['bowl_r']**2); s.spill += dV
        o = s.obs(); act = s.act
        fall = bad | (s.R[:, 2, 2] < .55) | (q[:, 2] < .19) | (np.abs(q[:, 1]) > .62) | (np.abs(s.yaw) > 1.2)
        qd = v[:, [6, 7, 9, 10, 12, 13]]
        sl = np.hypot(q[:, 15], q[:, 16])
        dq = act-s.prev; ddq = act-2*s.prev+s.prev2
        s.rw = dict(alive=np.ones(s.n), vel=1.2*np.exp(-((s.vx-s.vcmd)/.25)**2)-1.2*np.abs(s.vx-s.vcmd), lane=.5*np.exp(-(q[:, 1]/.15)**2),
            yaw=.5*np.exp(-(s.yaw/.2)**2), up=.8*np.exp(-(s.gb[:, 0]**2+s.gb[:, 1]**2)/.02),
            h=.5*np.exp(-((s.h-s.htar)/.03)**2), soup=1.6*np.exp(-(sl/.10)**2), spill=-9e4*dV,
            ang=-.04*(v[:, 3:6]**2).sum(1), vz=-1.*v[:, 2]**2, qd=-.004*(qd**2).sum(1), da=-.25*(dq**2).sum(1), dda=-.25*(ddq**2).sum(1),
            twin=-.6*((q[:, 7]+.5*q[:, 8])**2+(q[:, 10]+.5*q[:, 11])**2))
        rew = sum(s.rw.values())*.1; rew = np.where(fall, -2., rew)
        tout = (s.k >= s.ep) & ~fall
        return o, rew.astype(np.float32), fall, tout

def hand_controller(e):
    """The step-1 controller: pitch cascade on the wheels, legs level the body, tray gimbal follows felt gravity."""
    q, v = e.split(); a = np.zeros((e.n, 8))
    lean = np.arctan2(-e.gb[:, 0], e.gb[:, 2])                  # + = leaning forward against felt gravity
    e.ivel = getattr(e, 'ivel', 0)*.995 + (e.vcmd-e.vx)*DT
    want = np.clip(.22*(e.vcmd-e.vx) + .15*e.ivel, -.2, .2)
    w = v[:, 4]
    base = (e.vx + 6.0*(lean-want) + .8*w)/C['wheel_r']
    turn = (-2.2*e.yaw - 1.5*q[:, 1] - .5*v[:, 5])*C['track']/C['wheel_r']
    a[:, 2] = (base - turn)/14; a[:, 5] = (base + turn)/14
    roll = np.arctan2(e.gb[:, 1], e.gb[:, 2]) ; froll = np.arctan2(e.fb[:, 1], e.fb[:, 2])
    e.lv = getattr(e, 'lv', 0) + (np.clip(-roll*1.0, -.3, .3))*DT*4
    e.lv = np.clip(e.lv, -.35, .35)
    d = e.lv*C['track']
    for i, s in ((0, 1), (3, -1)):
        L = np.clip((C['z0']+C['hip_z']-C['wheel_r'] - .5*C['h_lo']*e.brace + s*d)/(2*C['thigh']), .4, .99); ang = np.arccos(L)
        a[:, i] = (-ang - A0[i])/ASC[i]; a[:, i+1] = (2*ang - A0[i+1])/ASC[i+1]
    a[:, 6] = -(roll)/ASC[6]; a[:, 7] = np.arctan2(e.gb[:, 0], e.gb[:, 2])/ASC[7]
    return a
