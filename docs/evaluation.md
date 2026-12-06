# Evaluation: separate the errors

All distances below use the same metric, unless explicitly stated:

$$
E_v(q)=1000\sqrt{\frac{1}{16}\sum_{i=1}^{16}\|v_i(q)-\hat v_i\|_2^2}\quad\text{mm}.
$$

The denominator is **16 vectors**, not 48 scalar components. The first five pairs are wrist-to-fingertip vectors. This is not 21-landmark MPJPE or measured anatomical joint-angle error. The solver's returned `residual` is computed before its final update; the experiment instead recomputes FK at the returned `q`.

## Reproduce

```bash
npm ci
npm run vendor
npm run analyze
```

Results are written to ignored `research/results/`: per-sample JSON and CSV, synthetic time series, image-fit traces, and an explanatory convergence sequence. The script imports the actual [`Kinematics`, `LandmarkMapper`, and `OneEuro`](../web/kinematics.js). The reference tables are checked in under [`docs/benchmarks/`](benchmarks/).

The source snapshot used for the presentation was reproduced twice with byte-identical result files. Small platform floating-point differences are possible across JS engines; the protocol and all targets are deterministic.

## 1. Reachable-target numerical stress test

Seed: **20261205**. Independently sample each of 22 joints uniformly over its URDF bounds, for **384 poses**. Generate each target with the same FK and initialize the solver at zero. Sampling the joint box guarantees kinematic representability, not absence of self-collision or similarity to human motions.

| Method | Median (mm) | P95 (mm) | Max (mm) |
| :--- | ---: | ---: | ---: |
| 7 iterations, cold start | 24.620 | 46.506 | 59.394 |
| 28 iterations, one call, fixed zero prior | 1.942 | 2.609 | 10.065 |
| Four 7-iteration updates, refreshing the prior | 0.323 | 0.830 | 12.357 |

All 384 samples remain in the statistics, including the tail. The large cold-start error reflects a challenging abrupt jump and a small iteration budget. Four updates and one 28-iteration call solve different regularized sequences. Neither result proves human hand tracking accuracy.

## 2. Temporal following

Generate 40 seconds at 30 Hz of deterministic joint-space sinusoids, with frequencies 0.10–0.202 Hz and a two-second startup envelope. Each update runs seven solver iterations from the last solution. Compare raw `q`, One Euro-filtered targets, and execution after four 120 Hz steps at a 4 rad/s joint-speed limit. There is no object contact in this numerical experiment. Exclude the first two seconds from statistics, retaining 1,140 frames.

| Stage | Median (mm) | P95 (mm) | Max (mm) |
| :--- | ---: | ---: | ---: |
| Raw solver | 0.111 | 3.487 | 8.913 |
| After One Euro | 3.521 | 5.665 | 9.577 |
| After joint-speed limit | 3.523 | 5.680 | 9.577 |

Filtering adds tracking deviation on this trajectory; the additional speed-limit effect is small here. A notable transient remains in the raw solver curve, so the median does not describe every instant.

A separate 0→0.8 rad step with seeded uniform ±0.05 rad noise measures the filter in isolation: static noise RMS falls by about **64.0%**, while the output first crosses 90% of the step at about **233 ms**. This is **not end-to-end webcam latency**.

## 3. Real-image mapped-target residual

Two MediaPipe example images were passed through the actual CPU Hand Landmarker. The open-hand image is a single-image neutral calibration reference; the thumbs-up image is a different test pose. They are not known to show the same person. This deliberately simple mapping probe differs from the UI's stable multi-frame calibration procedure.

The test image's 16-vector RMSE falls from **57.751 mm** after one update to **30.892 mm** after 60 updates. Its final wrist-to-tip vector residuals are:

| Thumb | Index | Middle | Ring | Little |
| ---: | ---: | ---: | ---: | ---: |
| 68.288 mm | 34.357 mm | 24.640 mm | 27.273 mm | 29.105 mm |

The open calibration reference has near-zero residual **by construction** and is not an independent accuracy measurement. The test residual combines landmark estimation, cross-image calibration, morphology mismatch, target feasibility and local optimization. There is no 3D ground truth to isolate these factors or report visual accuracy.

## 4. Contact regression evidence

The inherited contact-limited controller was previously exercised on **four shapes × two initial closure amplitudes**. All eight scripted sequences reached placement. Across 24,582 physics steps, including 9,582 held steps, the maximum measured held-object overlap was **0.369 mm**. The checks also preserved desired targets and allowed one finger to open while the others continued holding.

The [retained regression report](benchmarks/contact-regression.json) includes each pose/placement snapshot and aggregate measurements. The [standalone release check](../validation/browser-v1.0.0.json) records the independently tested build.

These are finite scripted regression results with assisted constraints, not a human success rate, force-closure measurement or proof of zero penetration. The current repository browser test independently exercises the shipped standalone build; it does not relabel its shorter test as the original full 24,582-step experiment.

## What is not established

- Real-user accuracy across users, cameras, lighting, occlusion and hand shapes.
- Human task completion rate, task time, learning curve or perceived agency.
- Hardware correspondence, tactile accuracy or calibrated frictional grasping.
- A universal bound on collisions or all-frame retargeting residuals.

A useful next study should keep the same user and calibration, record diverse poses against independent 3D ground truth, and evaluate task outcomes separately from geometric errors.
