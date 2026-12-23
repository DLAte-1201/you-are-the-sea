"""finalize.py ck.npz PUSH : 200 random seas per strength (3 processes), hand-made controller as baseline, plot, page/data/results.json, results.md"""
import os; os.environ['OPENBLAS_NUM_THREADS'] = '1'
import sys, re, json, io, base64, numpy as np
from eval import table; from ppo import load
def main():
    ck, P = sys.argv[1], float(sys.argv[2]); steps = load(ck)[5]
    seas = [('Light swell', .6, None, None), ('Fresh swell', 1.0, None, None), ('Heavy swell', 1.4, None, None), ('Storm', 1.8, None, None), ('The worst sea it trained in', 2.5, None, None), ('Beyond its training', 3.2, None, None), ('You, in perfect rhythm', P, 0, 1), ('Perfect rhythm and full wind', P, 1, 1)]
    if 'cached' in sys.argv: T, H = json.load(open('logs/tables.json'))
    else:
        T = table(ck, seas); H = table(ck, seas, True); json.dump([T, H], open('logs/tables.json', 'w'), default=float)
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    rows = []
    for r in 'abcd':  # the four parts of the one training run, in order
        L = [[float(v) for v in l.split(',')] for l in open(f'logs/{r}.csv').read().split('\n')[1:] if l]
        rows = [x for x in rows if x[0] < L[0][0]] + L
    X = np.array(rows); s = X[:, 0]/1e6; plt.rcParams.update({'font.family': 'Georgia', 'font.size': 12, 'text.color': '#2c1710', 'axes.labelcolor': '#6b5344', 'xtick.color': '#6b5344', 'ytick.color': '#6b5344'})
    f, ax = plt.subplots(2, 1, figsize=(7.2, 4.7), dpi=130, sharex=True, facecolor='#f5ecd9')
    for a, y, t in ((ax[0], X[:, 3]*.02, 'Seconds on its feet (a try ends at 20 s; dips: training restarted)'), (ax[1], X[:, 5], 'Strength of the sea it practised in (raised only after a dry crossing)')):
        a.set_facecolor('#f5ecd9'); a.plot(s, y, color='#0d5a5e', lw=2); a.set_title(t, loc='left', fontsize=12, color='#2c1710'); a.grid(axis='y', color='#d5c4a3', lw=.8); a.set_ylim(0, None); [a.spines[k].set_visible(False) for k in ('top', 'right', 'left')]; a.spines['bottom'].set_color('#d5c4a3'); a.tick_params(length=0)
    st = [x for x in (1.0, 2.2, 6.9)]; [ax[0].annotate('restart', (x+.14, 4.2), xytext=(x+.42, 5.2), fontsize=10, color='#6b5344') for x in (2.2, 6.9)]
    ax[1].set_xlabel('million training steps'); ax[1].set_xlim(0, s.max()); f.tight_layout(); f.savefig('../docs/learning.png'); b = io.BytesIO(); f.savefig(b, format='png'); u = 'data:image/png;base64,'+base64.b64encode(b.getvalue()).decode()
    txt = (f'The robot is a MuJoCo simulation with eight motors, running in your browser. A small neural network, trained by us from zero for {steps/1e6:.1f} million steps on a desktop processor, decides 50 times a second. '
           'It reads its own joints and balance, the slosh in the bowl, and the roll of the ship and the wave against the hull. It is not told what you will do next. The soup is a simplified free surface that pushes back on the bowl; what goes over the rim is gone. '
           'Below: 200 random seas per row, 20 seconds each, physics settings identical to this page. "Served" means it is on its feet with at least 95% of the soup.')
    json.dump(dict(push=P, rows=[dict(name=r['name'], roll=r['roll'], ok=r['ok'], soup=r['soup']) for r in T], text=txt, plot=u), open('../page/data/results.json', 'w'))
    md = ['# Results', f'policy steps={steps} checkpoint={ck}; 200 random seas per row, 20 s each, nominal robot, seeds fixed (train/eval.py). S = sea strength; page full push = {P}. Roll and felt tilt = 95th percentile of the peak.', '', '| Sea | S | roll deg | felt tilt deg | served % (policy) | on its feet % | soup left % | served % (hand-made controller) |', '|---|---|---|---|---|---|---|---|']
    md += [f"| {r['name']} | {r['S']} | {r['roll']} | {r['tilt']} | **{r['ok']}** | {r['stand']} | {r['soup']} | {h['ok']} |" for r, h in zip(T, H)]
    open('../RESULTS.md', 'w').write('\n'.join(md)+'\n'); print('\n'.join(md))
if __name__ == '__main__': main()
