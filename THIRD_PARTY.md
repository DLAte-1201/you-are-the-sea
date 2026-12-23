# Licences

The code, the robot model (`train/model.py`), the 3D scene (all of it is code) and the trained weights (`train/*.npz`, `page/data/policy.json`) are under the MIT licence in `LICENSE`.

## Libraries (installed by npm and pip, not copied into this repository)

| Library | Version | Licence | Used for |
|---|---|---|---|
| MuJoCo, Python package and official WebAssembly build | 4.2.0 | Apache 2.0 | physics in training and in the page |
| three.js | 0.180.0 | MIT | drawing |
| esbuild | 0.28.2 | MIT | build |
| NumPy | 2.5.5 | BSD 3-Clause | learning code |
| Matplotlib | 3.11.2 | Matplotlib licence (BSD style) | the training plot |
| Playwright | 1.66.1 | Apache 2.0 | browser tests |

`npm run build` puts MuJoCo and three.js into `page/dist`. Whoever publishes that folder has to keep their licence notices.

## Sounds in `page/sound.bin`

All are recordings from Freesound under CC0 1.0, cut, filtered and levelled.

| Part | Recording | By |
|---|---|---|
| sea along the hull | "Ammersee Sailboat Cabin ~ Gentle Lake Waves from Inside", freesound.org/s/851577 | myLoop |
| open sea and wind | "NorthSeaWaves.wav", freesound.org/s/824106 | derjuli |
| three swells | "G53-09-Steady Ocean Waves.wav", freesound.org/s/438819 | craigsmith |
| three sloshes | "metallic barge bow.wav", freesound.org/s/570927 | bruno.auzet |

The live page also plays spills, creaks, falls and a bell that were made with ElevenLabs. Those files are not in this repository. Without them the page plays its own computed bell and leaves the others out.
