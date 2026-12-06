<p align="center">
  <img src="docs/media/hero.png" alt="DexHCI — Your hand. A dexterous world. Vision-based human–computer interaction for dexterous hand simulation." width="100%">
</p>

<p align="center">
  <a href="https://github.com/GZWSAMA/DexHCI/actions/workflows/ci.yml"><img src="https://github.com/GZWSAMA/DexHCI/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache_2.0-147da2" alt="License: Apache 2.0"></a>
  <img src="https://img.shields.io/badge/Node.js-22%2B-388c79" alt="Node.js 22 or newer">
  <img src="https://img.shields.io/badge/inference-in_your_browser-388c79" alt="Inference runs in your browser">
</p>

<h3 align="center">Your fingers shape the motion. Your keyboard places the hand.</h3>

<p align="center">
  <a href="https://gzwsama.github.io/DexHCI/"><b>Try on GitHub Pages ↗</b></a> ·
  <a href="https://genwm.cn/sharpa/">Alternative demo</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="docs/architecture.md">Architecture</a> ·
  <a href="docs/evaluation.md">Evaluation</a> ·
  <a href="README.zh-CN.md">简体中文</a>
</p>

**DexHCI** is an open-source browser playground for **dexterous hand human–computer interaction**. A webcam drives a Sharpa Wave hand's **22 continuous joint targets**; the keyboard controls **three-axis wrist translation**. Reach, grasp, lift, and place four upright objects into a basket—with visible contact feedback and no robot hardware required.

<p align="center"><img src="docs/media/pick-place.gif" alt="A simulated hand grasps an upright peg, lifts it from its socket, carries it above a basket, and opens to release it." width="900"></p>
<p align="center"><sub>Actual browser simulation with scripted joint and wrist inputs. This illustration is not a recording of a human webcam session.</sub></p>

## Built around interaction

| Continuous expression | Deliberate positioning | Contact-aware execution |
| :--- | :--- | :--- |
| 21 landmarks → 16 target vectors → 22 joint angles. Individual fingers remain expressive. | WASD and Q/E move the wrist. Shift provides precision. Wrist orientation stays fixed. | Blocked joints stop closing at the object while desired targets keep updating. Opening restores motion. |

- **A forgiving task layout.** Four upright shapes, guided sockets, a fixed central basket, and a palm-centered alignment cue.
- **An observable interface.** Calibration progress, tracking state, input mode, task progress, and execution feedback stay close to the scene.
- **Local vision.** Camera frames are processed in a browser worker. The application has no frame-upload endpoint, analytics, or model API key.
- **Prepared assets.** Model and engine preparation starts in the background. Verified caching and chunk checkpoints support repeat visits and interrupted downloads.
- **Inspectable research.** Retargeting, calibration, filtering, collision handling, and repeatable quantitative experiments are included.

## Quick start

Use **Node.js 22+** and a recent desktop Chrome or Edge browser.

```bash
git clone https://github.com/GZWSAMA/DexHCI.git
cd DexHCI
npm ci
npm start
```

Open **http://localhost:5173**. `npm ci` installs pinned dependencies; `npm start` builds the static application and starts a local server. The model, robot geometry, and fonts are included—there is no separate model-download step at runtime.

1. Allow the background preparation to finish. You can explore with the finger sliders first.
2. Click **开启摄像头** (Enable camera), then **开始标定** (Calibrate).
3. Hold one open hand steady, palm facing the camera. Keep using the same hand after calibration.
4. Align the palm with a peg, curl your fingers, lift vertically out of the socket, move over the basket, and open your hand.

The current interface is in Chinese; the controls and developer documentation are available in English and Chinese. Camera access requires **localhost or HTTPS**. A remote plain-HTTP IP address is not a secure camera context. See the [setup guide](docs/getting-started.md) for deployment, browser requirements, and troubleshooting.

### Controls

| Input | Action |
| :--- | :--- |
| Webcam | Continuous finger-joint targets after calibration |
| `W A S D` / arrow keys | Translate the wrist across the table |
| `Q` / `E` | Lower / raise the wrist |
| `Shift` + movement | Quarter-speed positioning |
| `G` | Optional grasp assistance when sufficiently close/in contact |
| `Space` | Pause / resume |
| `R` | Reset the task |
| Drag / scroll in the scene | Orbit / zoom the view |

## How it works

<img src="docs/media/architecture.svg" alt="Camera to landmarks, calibrated vectors, numerical retargeting, filtering, contact-limited joints, physics and rendered feedback. Keyboard translation independently controls the wrist." width="100%">

The desired pose and the executed pose are separate. The projected damped-least-squares retargeter solves the original 16 vector correspondences under the Sharpa joint limits. One Euro filtering smooths the targets. The execution layer applies the existing joint-speed limit and contact constraints before the 120 Hz simulation step.

**Grasping uses a fixed-joint assist.** This is an interaction prototype, not a validated force-closure or hardware-control simulator. The browser solver is distinct from the upstream Sharpa SDK's optimizer. See [architecture and implementation boundaries](docs/architecture.md) for the exact control path, contact behavior, and source map.

## Measured, with the limits visible

Retargeting evaluation separates numerical fitting, temporal following, and real-image mapping residuals. The metric below is the **RMSE of 16 three-dimensional vectors**, in millimeters, recomputed at the returned joint angles.

| Synthetic reachable targets · 384 poses | Median | P95 | Maximum |
| :--- | ---: | ---: | ---: |
| Cold start · 7 iterations | 24.620 | 46.506 | 59.394 |
| Offline · one 28-iteration call | 1.942 | 2.609 | 10.065 |
| Static target · four consecutive 7-iteration updates | 0.323 | 0.830 | 12.357 |

The four-update method refreshes the prior each time; it is not equivalent to one 28-iteration call. Uniform joint-limit sampling is a numerical stress test, not a human pose distribution or a collision-free pose guarantee.

On a **40-second synthetic continuous trajectory**, median vector error was **0.111 mm before filtering** and **3.521 mm after filtering**. A separate **two-image mapping probe** retained **30.892 mm** of residual after 60 updates. These images have no 3D ground truth and are not known to show the same person; those residuals are **not human tracking accuracy**.

Eight historical scripted grasp/place cases completed across four shapes and two closure amplitudes, with a maximum measured held-object overlap of **0.369 mm** over 9,582 held physics steps. This is finite regression evidence, not a user-study success rate or a universal penetration bound.

**[Read the protocol, raw tables, and limitations →](docs/evaluation.md)**

```bash
npm run analyze     # Deterministic CPU experiments using the actual retargeter
```

## Develop and contribute

```bash
npm test                           # Kinematics, calibration, controls, cache recovery
npm run build                      # Rebuild dist/ from source and pinned dependencies
npm run check                      # Asset hashes, inherited algorithms, local links
npx playwright install chromium
npm run test:browser                # Real MediaPipe fixtures + actual Rapier execution
```

The browser check starts and stops its own local server. A physical webcam is not required for CI. The hand model is bundled in Git; generated WASM copies, package archives, and `node_modules` are not. No Git LFS setup is needed.

| Explore | Start here |
| :--- | :--- |
| Setup, caching, static hosting | [Getting started](docs/getting-started.md) |
| Control pipeline and module map | [Architecture](docs/architecture.md) |
| Metrics and reproducible data | [Evaluation](docs/evaluation.md) |
| Robot/model provenance and licenses | [Third-party notices](THIRD_PARTY_NOTICES.md) |
| Changes, tests, pull requests | [Contributing](CONTRIBUTING.md) |
| Illustrated explanation | [16-slide presentation and notes](https://genwm.cn/sharpa/presentation-20261205/preview.html) |

### Project status

The first release packages the working browser prototype and its evaluations. Useful next steps include same-user calibration studies, better handling of occlusion and extreme finger poses, broader browser coverage, and controlled HCI task studies. Contributions should preserve continuous retargeting and explicitly distinguish desired joint targets from contact-limited execution.

## Contributors

See the [project contributor record](AUTHORS.md).

| [<img src="https://avatars.githubusercontent.com/u/87168098?s=96" width="72" alt="GZWSAMA">](https://github.com/GZWSAMA) | [<img src="https://avatars.githubusercontent.com/u/321021274?s=96" width="72" alt="chenhanning2026">](https://github.com/chenhanning2026) | [<img src="https://avatars.githubusercontent.com/u/205317756?s=96" width="72" alt="Daybreak-css">](https://github.com/Daybreak-css) |
| :---: | :---: | :---: |
| **[Zheng Geng](https://github.com/GZWSAMA)** | **[chenhanning2026](https://github.com/chenhanning2026)** | **[Daybreak-css](https://github.com/Daybreak-css)** |
| Maintainer | Co-contributor | Co-contributor |
| [@GZWSAMA](https://github.com/GZWSAMA) | [chenhanning2026@ia.ac.cn](mailto:chenhanning2026@ia.ac.cn) | [chenshushen22@mails.ucas.ac.cn](mailto:chenshushen22@mails.ucas.ac.cn) |

## Acknowledgments and license

Built with [Sharpa's model and retargeting configuration](https://github.com/sharpa-robotics/sharpa-vision-retargeting-sdk), [MediaPipe](https://github.com/google-ai-edge/mediapipe), [Three.js](https://threejs.org/), [Rapier](https://rapier.rs/), and the [1€ Filter](https://gery.casiez.net/1euro/). Independent project; not an official Sharpa product.

DexHCI's project code is licensed under **[Apache-2.0](LICENSE)**. Third-party models, fonts, images, and libraries retain their own notices; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). If you use this project, see [CITATION.cff](CITATION.cff).
