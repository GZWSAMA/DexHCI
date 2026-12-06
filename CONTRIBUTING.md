# Contributing to DexHCI

Thanks for helping make dexterous interaction easier to understand and use. Focused improvements to usability, reproducibility, accessibility, documentation and measured retargeting behavior are welcome.

## Develop locally

Use Node.js 22+, then run:

```bash
npm ci
npm start
```

Edit `web/`, not generated files in `dist/` or `web/vendor/`. Rebuild to see changes. The [architecture guide](docs/architecture.md) explains the control path and source modules.

Before submitting:

```bash
npm test
npm run build
npm run check
npx playwright install chromium
npm run test:browser
```

Run `npm run analyze` when changing retargeting, calibration or filtering. Include the protocol and results, including regressions and limitations. Timings depend on the machine; deterministic geometric errors are the useful comparison.

CI uses the official Playwright `v1.56.1-noble` container with preinstalled browsers. Keep its version aligned with the pinned `playwright` package when updating browser tooling. This avoids installing Linux browser dependencies separately on each hosted runner.

## Behavioral contracts

- Camera input must retain continuous, individual joint targets. Do not reduce the camera path to an open/closed gesture switch.
- Wrist translation belongs to keyboard/position controls. Camera pose must not silently translate or rotate the wrist.
- Keep desired joint targets separate from contact-limited execution. A blocked joint is not permission to overwrite the retargeter's target.
- Preserve original joint limits and explicitly document changes to geometry, units, calibration, correspondences, grasp assistance or release rules.
- Keep runtime assets local to the application origin. Do not add telemetry or camera uploads without an explicit, reviewed product change.

The inherited-module hash manifest is a release baseline. For an intentional change to one of those files, explain the change, update its hash, and retain the relevant regression evidence; it is not a ban on future development.

## A useful pull request

Describe the problem, the resulting user-visible behavior, and the checks you ran. UI changes benefit from before/after screenshots at a desktop viewport. Physics changes need a reproducible scenario and contact/pose evidence, not only a still image.

Keep generated output, recordings of people, local machine configuration, credentials and dependency folders out of commits. Obtain permission before sharing identifiable camera footage; synthetic or public fixtures usually suffice for bug reports. Contributions are provided under the project's Apache-2.0 license.

For an issue, include the browser/OS, steps to reproduce, expected and actual behavior, and whether the problem occurs in camera or manual mode. Please be respectful and discuss concrete behavior and evidence.
