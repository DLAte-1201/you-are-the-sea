# Results
policy steps=10690560 checkpoint=final.npz; 200 random seas per row, 20 s each, nominal robot, seeds fixed (train/eval.py). S = sea strength; the page at full force = 2.2. Roll and felt tilt = 95th percentile of the peak.

| Sea | S | roll deg | felt tilt deg | served % (policy) | on its feet % | soup left % | served % (hand-made controller) |
|---|---|---|---|---|---|---|---|
| Light swell | 0.6 | 11.3 | 16.3 | **100.0** | 100.0 | 100.0 | 32.0 |
| Fresh swell | 1.0 | 15.5 | 23.0 | **100.0** | 100.0 | 100.0 | 8.5 |
| Heavy swell | 1.4 | 20.2 | 29.9 | **100.0** | 100.0 | 100.0 | 2.5 |
| Storm | 1.8 | 23.8 | 36.5 | **100.0** | 100.0 | 99.9 | 0.5 |
| The worst sea it trained in | 2.5 | 31.0 | 44.6 | **89.0** | 91.0 | 90.6 | 0.5 |
| Beyond its training | 3.2 | 34.3 | 48.4 | **72.0** | 76.0 | 75.2 | 0.0 |
| You, in perfect rhythm | 2.2 | 29.4 | 45.2 | **0.0** | 5.0 | 3.6 | 0.0 |
| Perfect rhythm and full wind | 2.2 | 31.7 | 47.6 | **0.0** | 0.5 | 0.1 | 0.0 |
