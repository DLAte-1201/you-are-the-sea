# You Are the Sea

A small robot has learned to carry soup across a rolling ship. You are the sea, and you try to knock it over.

![One wave, three robots: no practice, 3.0 million steps, 10.7 million steps](docs/play.gif)

**Play it:** https://hardcoalgames.com/you-are-the-sea/ (phone or desktop, no account, needs WebGL 2)

It is a hands-on way to feel two words from reinforcement learning: *reward* and *robust*. The robot is the policy. You are the disturbance. After a crossing, "Same wave again" sends the same wave at three robots: one with no practice, one with 3.0 million training steps and one with 10.7 million.

## Run it

Needs Node.js 20 or newer.

```
npm install
npm run build
```

Then open `page/dist/index.html`. It works from disk, without a server. To host it, upload the whole `page/dist` folder.

Drag left and right, or use the arrow keys, to rock the ship. The sliders set the wind and how much practice the robot has had.

## How it works

| Part | What it is |
|---|---|
| Physics | MuJoCo 4.2, 250 steps a second, in Python for training and as WebAssembly in the page |
| Policy | neural network 50-128-128-8 with tanh, 50 decisions a second |
| It sees | felt gravity, its joints and wheels, its speed and place in the corridor, the slosh in the bowl, the ship's roll and pitch, its last action (50 numbers) |
| It controls | two hips, two knees, two wheels, two tray joints (8 numbers) |
| Learning | PPO with a hand-written backward pass in NumPy, `train/ppo.py` |
| Training | 10,690,560 steps, about 40 minutes in total on a desktop processor, no graphics card |
| Curriculum | the sea gets stronger for a robot only after a dry crossing |
| Varied in training | masses, friction, motor strength, damping, the way the sea is pushed |

The page runs the same model file and the same weights as the Python code. `npm test` compares the two engines over 10 seconds.

### The reward that failed

The first version paid `exp(-(speed error / 0.22)^2)` for moving at the target speed. From a standstill that curve is almost flat, so after a million steps the robot could stand but hardly moved. `train/env.py` has the version that worked: the same kind of curve plus a penalty that grows in a straight line with the error.

## Results

200 random seas per row, 20 seconds each. "Served" means on its feet with at least 95% of the soup. The full table is in [RESULTS.md](RESULTS.md).

| Sea | Ship rolls (95th percentile) | Served |
|---|---|---|
| Storm | 23.8° | 100% |
| Worst sea it trained in | 31.0° | 89% |
| Beyond its training | 34.3° | 72% |
| A player in perfect rhythm at full force | 29.4° | 0% |

![Training curve](docs/learning.png)

## Train it

```
python -m venv .venv
.venv/bin/pip install -r requirements.txt        # Windows: .venv\Scripts\pip
cd train
python ppo.py myrun 40                           # name, minutes; four processes
python ppo.py myrun2 20 runs/myrun/last.npz      # go on from a checkpoint
python eval.py runs/myrun/last.npz               # 200 random seas per strength
```

The published run was made in four parts (`train/logs`), and the reward was changed after the first. A new run will not give the same numbers.

To put weights into the page, `cd train` and run `python export.py checkpoints/ck_00000000.npz checkpoints/ck_00110592.npz checkpoints/ck_00307200.npz checkpoints/ck_01007616.npz checkpoints/ck_03010560.npz final.npz`, then `npm run build`. `python finalize.py final.npz 2.2` makes the results table and the plot again; add `cached` to use the stored numbers.

## Tests

```
npm test                          # Python against browser engine; wave links
python tests/test_replay_exact.py # 12 crossings, each repeated from its link, equal to the last bit
python tests/test_same_wave.py    # play, replay, link, second visitor
python tests/test_inputs.py       # mouse, keys, touch, sliders, offline
```

The Python tests need `npm run build` and an installed Google Chrome. They draw in software and take about a minute each.

## Limits

- It is a simulation. Nothing here shows that a real robot would be safe or stable.
- The soup is a simplified slosh model with overflow. Ripples, cloth and eye are drawn, not simulated.
- The robot does not stand up by itself after a fall; it is reset.
- The replay is tested for exact repeats in Chrome only.
- The 0-step and 3.0-million-step robots do not always end the same way: in 72 simulated crossings the first fell 72 times, the second 31 times.

## AI disclosure

The robot's behaviour is learned. The simulation, training code, page and texts were written with AI coding agents under the author's direction.

## Licence

MIT for code, model and weights. Libraries and sounds: [THIRD_PARTY.md](THIRD_PARTY.md).
