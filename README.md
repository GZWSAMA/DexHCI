<h1 align="center">DexHCI</h1>
<p align="center"><strong>Vision-based Human–Computer Interaction for Dexterous Hands</strong></p>

<p align="center">
  <a href="https://github.com/GZWSAMA/DexHCI/actions/workflows/pages.yml"><img src="https://github.com/GZWSAMA/DexHCI/actions/workflows/pages.yml/badge.svg?branch=main" alt="Pages deployment and browser verification"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Apache_2.0-2563eb" alt="Apache-2.0 license"></a>
  <a href="#quick-start"><img src="https://img.shields.io/badge/Node.js-22%2B-43853d" alt="Node.js 22 or newer"></a>
</p>

<p align="center">
  <a href="https://gzwsama.github.io/DexHCI/"><strong>Live demo</strong></a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="docs/getting-started.md">Documentation</a> ·
  <a href="#evaluation">Evaluation</a> ·
  <a href="README.zh-CN.md">简体中文</a>
</p>

**DexHCI** is a browser-based platform for hand retargeting and interactive object manipulation. It maps webcam observations to **22 joint targets** on a simulated Sharpa Wave hand, while the keyboard controls **three-axis wrist translation**. The reference task is to grasp upright objects, lift them from guided sockets, and place them in a central basket.

The complete pipeline—hand tracking, retargeting, contact handling, physics, and rendering—runs in the browser. A webcam and keyboard are sufficient for live interaction; manual sliders support exploration without a camera.

<p align="center"><a href="https://gzwsama.github.io/DexHCI/"><img src="docs/media/overview.png" alt="DexHCI task sequence: grasp an upright cylinder, lift it clear of its socket, and release it into the basket." width="100%"></a></p>
<p align="center"><sub>Actual browser simulation with scripted joint and wrist inputs. <a href="https://gzwsama.github.io/DexHCI/">Try it yourself →</a></sub></p>

<details>
<summary><strong>Watch the complete pick-and-place sequence</strong></summary>

![Scripted pick-and-place demonstration](docs/media/pick-place.gif)

The animation illustrates the interaction sequence using scripted inputs. Camera-driven control is available in the live application.

</details>

## Features

- **Continuous finger control.** Convert 21 estimated hand landmarks into 16 calibrated target vectors and solve for 22 joint angles under the robot's joint limits.
- **Independent wrist positioning.** Translate with the keyboard while keeping wrist orientation fixed. A palm-centered marker and precision mode support alignment.
- **Contact-aware execution.** Keep updating the desired pose while limiting further closure of blocked joints. Free joints and opening motions remain responsive.
- **A complete manipulation task.** Four graspable shapes, guided sockets, a fixed basket, contact visualization, and placement counting provide a repeatable interaction scenario.
- **Local inference and reproducible experiments.** Process camera frames in a browser worker; inspect the solver, run numerical evaluations, and reproduce integration checks from source.

## Quick start

**Try online:** [GitHub Pages](https://gzwsama.github.io/DexHCI/) · [Alternative host](https://genwm.cn/sharpa/)

**Run locally:** install Node.js 22+ and use a recent desktop Chrome or Edge browser.

```bash
git clone https://github.com/GZWSAMA/DexHCI.git
cd DexHCI
npm ci
npm start
```

Open **http://localhost:5173**. The start command builds and serves the application. Robot assets, the vision model, and fonts are included in the repository; dependencies are pinned in the lockfile. No Python environment, robot SDK, or inference server is required.

### Your first interaction

1. **Prepare.** Open the demo and let background resource preparation finish. Finger sliders are available for manual exploration.
2. **Calibrate.** Click **开启摄像头** (Enable camera), then **开始标定** (Calibrate). Hold one open hand steady with the palm facing the camera.
3. **Grasp and lift.** Use `WASD` and `Q/E` to align the palm marker with a peg. Curl your fingers, then press `E` to lift it clear of the socket.
4. **Place.** Move above the basket, open your hand, and wait for the object to settle.

The interface currently uses Chinese. Camera access requires **HTTPS or localhost**. Keep using the same hand after calibration. See [setup and troubleshooting](docs/getting-started.md) for browser permissions and calibration advice.

<details>
<summary><strong>Keyboard, camera, and view controls</strong></summary>

| Input | Action |
| :--- | :--- |
| Webcam | Continuous finger-joint targets after calibration |
| `W A S D` / arrow keys | Move the wrist across the table |
| `Q` / `E` | Lower / raise the wrist |
| `Shift` + movement | Move at one-quarter speed |
| `G` | Optional grasp assist, subject to proximity and contact checks |
| `Space` / `R` | Pause or resume / reset the task |
| Drag / scroll | Orbit / zoom the view |
| Finger and wrist sliders | Adjust the pose and position manually |

Tracking loss holds the last joint target; keyboard movement remains available. The layout adapts to small screens, while the task is designed primarily for desktop use with a keyboard.

</details>

## Architecture

![DexHCI control pipeline](docs/media/architecture.svg)

The camera branch estimates landmarks, calibrates them into a palm-local representation, solves the vector correspondences with projected damped least squares, and applies One Euro filtering. The keyboard branch supplies wrist translation independently.

**Desired pose and executed pose are separate states.** The retargeter continues to produce joint targets during contact. The execution layer applies a joint-speed limit and contact constraints before the 120 Hz physics step. This separation lets the user keep expressing a grasp while blocked joints stop closing at the object.

Grasping includes a **fixed-joint assist**. DexHCI is an interaction prototype; frictional force closure, hardware behavior, and real-user task performance have not been validated. The browser optimizer is distinct from the upstream Sharpa SDK optimizer. See [architecture](docs/architecture.md) for equations, contact/release rules, and the source-module map.

## Evaluation

Evaluation separates **numerical fitting**, **temporal following**, and **real-image mapping**. Reported distances are the RMSE of **16 three-dimensional vectors**, in millimeters, recomputed at the solver's returned joint angles.

**Numerical fitting — 384 synthetic reachable poses**

| Solver protocol | Median ↓ | P95 ↓ | Maximum ↓ |
| :--- | ---: | ---: | ---: |
| Cold start, 7 iterations | 24.620 | 46.506 | 59.394 |
| One 28-iteration call | 1.942 | 2.609 | 10.065 |
| Four consecutive 7-iteration updates | 0.323 | 0.830 | 12.357 |

Targets are generated with the same forward kinematics after uniform sampling over joint limits. The four-update protocol refreshes its prior between calls; it is not equivalent to one 28-iteration call. This is a numerical stress test rather than a distribution of human poses.

<details>
<summary><strong>Temporal following and real-image mapping results</strong></summary>

**Temporal following — 40-second synthetic trajectory, 1,140 evaluated frames**

| Stage | Median (mm) | P95 (mm) | Maximum (mm) |
| :--- | ---: | ---: | ---: |
| Raw solver | 0.111 | 3.487 | 8.913 |
| After One Euro filtering | 3.521 | 5.665 | 9.577 |
| After joint-speed limiting | 3.523 | 5.680 | 9.577 |

These results measure following error without object contact. The first two seconds are excluded. Filtering trades noise reduction for additional tracking deviation on this trajectory.

**Real-image mapping — two MediaPipe example images**

Using one open-hand image as the calibration reference, the test image's mapped-target residual falls from **57.751 mm** after one update to **30.892 mm** after 60 updates. The images have no independent 3D ground truth and are not known to depict the same person. This probe combines estimation, calibration, morphology, and optimization effects; it cannot establish human tracking accuracy.

</details>

**Scope.** The experiments characterize this implementation under stated inputs. Real-user accuracy, task completion rates, and end-to-end webcam latency remain open evaluation questions. [Protocols, raw tables, contact regressions, and limitations →](docs/evaluation.md)

Reproduce the numerical experiments after installing dependencies:

```bash
npm run vendor
npm run analyze
```

Results are written to `research/results/`. Reference data is available in [`docs/benchmarks/`](docs/benchmarks/).

## Development

```bash
npm test          # Kinematics, calibration, keyboard input, cache recovery
npm run build     # Create the static distribution in dist/
npm run check     # Verify source assets, module baselines, bundles, and links
```

<details>
<summary><strong>Browser integration checks</strong></summary>

```bash
npx playwright install chromium
npm run test:browser
```

The test starts a local server, runs actual MediaPipe inference on public image fixtures, and exercises keyboard control and four Rapier grasp/place cases. It also checks target preservation, responsive layout, and cached revisits. No physical webcam is needed. On Linux, see the [browser dependency instructions](docs/getting-started.md#troubleshooting).

To test a deployed site instead, set `TEST_URL` to its full URL with a trailing slash. The [Pages workflow](.github/workflows/pages.yml) uses this route to verify the public deployment.

</details>

<details>
<summary><strong>Repository structure</strong></summary>

```text
web/                  Browser application and interaction UI
  kinematics.js       Forward kinematics, retargeting, mapping, filtering
  tracking-worker.js  Hand landmark inference and pose solving
  contact-joints.js   Contact constraints on executed joint motion
  pick-place.js       Wrist movement, sockets, grasping, placement
  assets/             Robot geometry, collision data, model, fonts
scripts/              Static build, local server, integrity checks
tests/                Unit checks, image fixtures, browser integration
research/             Reproducible numerical evaluation
docs/                 Technical guides, reference results, media
validation/           Asset/module hashes and release evidence
```

Edit application source in `web/` and rebuild. Generated `dist/`, `web/vendor/`, and experiment outputs are excluded from Git.

</details>

## Deployment

`npm run build` produces a self-contained static site in **`dist/`**. Publish its contents on an HTTPS host; subdirectory hosting such as `/DexHCI/` is supported. The Node server is only needed for local development.

The project deploys to [GitHub Pages](https://gzwsama.github.io/DexHCI/) when `main` changes. The first visit downloads assets from the site and initializes the engines. Verified browser caching and resumable downloads reduce repeat transfers. Camera frames are processed locally; the supplied application has no frame-upload or analytics endpoint.

[Static hosting, first-time Pages setup, and cache behavior →](docs/getting-started.md#static-hosting)

## Documentation

| Resource | Contents |
| :--- | :--- |
| [Getting started](docs/getting-started.md) | Requirements, controls, calibration, hosting, troubleshooting |
| [Architecture](docs/architecture.md) | Solver, control states, contact handling, implementation map |
| [Evaluation](docs/evaluation.md) | Protocols, reproducible measurements, interpretation |
| [Third-party notices](THIRD_PARTY_NOTICES.md) | Asset provenance, transformations, dependency licenses |
| [Presentation](https://genwm.cn/sharpa/presentation-20261205/preview.html) | Illustrated explanation of interaction and retargeting |
| [Changelog](CHANGELOG.md) | Release history |

## Contributing

Contributions are welcome in calibration, occlusion handling, interaction design, browser compatibility, and reproducible evaluation. For behavior changes, include a minimal reproduction and the relevant geometric or interaction measurements. Start with the [contribution guide](CONTRIBUTING.md) or [open an issue](https://github.com/GZWSAMA/DexHCI/issues/new/choose).

### Project contributors

- [<img src="https://avatars.githubusercontent.com/u/87168098?s=64" width="28" height="28" alt=""> **Zheng Geng**](https://github.com/GZWSAMA) — Maintainer
- [<img src="https://avatars.githubusercontent.com/u/321021274?s=64" width="28" height="28" alt=""> **chenhanning2026**](https://github.com/chenhanning2026) — Co-contributor · [Email](mailto:chenhanning2026@ia.ac.cn)
- [<img src="https://avatars.githubusercontent.com/u/205317756?s=64" width="28" height="28" alt=""> **Daybreak-css**](https://github.com/Daybreak-css) — Co-contributor · [Email](mailto:chenshushen22@mails.ucas.ac.cn)

[Contributor record](AUTHORS.md) · [GitHub contribution history](https://github.com/GZWSAMA/DexHCI/graphs/contributors)

## Citation

If you use DexHCI in research or teaching, cite the software using [CITATION.cff](CITATION.cff) or GitHub's **Cite this repository** option. Record the version or commit used for reproducible experiments.

## Acknowledgments and license

DexHCI builds on [Sharpa's robot assets and retargeting configuration](https://github.com/sharpa-robotics/sharpa-vision-retargeting-sdk), [MediaPipe](https://github.com/google-ai-edge/mediapipe), [Three.js](https://threejs.org/), [Rapier](https://rapier.rs/), and the [1€ Filter](https://gery.casiez.net/1euro/). It is an independent project.

Project code is licensed under **[Apache-2.0](LICENSE)**. Models, fonts, images, and dependencies retain their upstream licenses and notices; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
