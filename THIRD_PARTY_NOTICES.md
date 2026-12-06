# Third-party notices

DexHCI project code is licensed under [Apache-2.0](LICENSE). The following assets and dependencies retain their upstream licenses. Build tools bundle dependencies for local browser delivery; this does not change their licensing.

| Component | Version / source | License and retained notice |
| :--- | :--- | :--- |
| Sharpa Wave robot geometry and configuration | [Sharpa models](https://github.com/sharpa-robotics/sharpa-urdf-usd-xml), via [vision retargeting SDK](https://github.com/sharpa-robotics/sharpa-vision-retargeting-sdk) commit `18e5304eb897798999dc5ed4eecec703de5ae5f5` | Apache-2.0; [model license](licenses/sharpa-model.txt), [upstream NOTICE](licenses/sharpa-NOTICE.txt) |
| Retargeting correspondence/configuration | Same Sharpa SDK source | Apache-2.0; [SDK license](web/assets/licenses/sharpa-vision.txt) |
| MediaPipe Tasks Vision | `0.10.22-rc.20250304`, [Google AI Edge](https://github.com/google-ai-edge/mediapipe) | Apache-2.0; [license](web/assets/licenses/apache-2.0.txt) |
| MediaPipe Hand Landmarker float16 model | Official pinned [model bundle, version 1](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task) | Apache-2.0; [official model card, license on page 2](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20Hand%20Tracking%20%28Lite_Full%29%20with%20Fairness%20Oct%202021.pdf) |
| MediaPipe example hand images | Google MediaPipe test assets: [right_hands.jpg](https://storage.googleapis.com/mediapipe-assets/right_hands.jpg), [thumb_up.jpg](https://storage.googleapis.com/mediapipe-assets/thumb_up.jpg) | MediaPipe Apache-2.0 sample assets; used as inference fixtures |
| Three.js | `0.180.0`, [upstream](https://github.com/mrdoob/three.js) | MIT; [license](web/assets/licenses/three.txt) |
| Rapier 3D compatibility package | `0.19.0`, [upstream](https://github.com/dimforge/rapier.js) | Apache-2.0; [license](web/assets/licenses/apache-2.0.txt) |
| Noto Sans CJK font subsets | [Noto CJK](https://github.com/notofonts/noto-cjk) | SIL Open Font License 1.1; [license](web/assets/licenses/noto.txt) |
| esbuild, development only | `0.28.2`, [upstream](https://github.com/evanw/esbuild) | MIT; included in its npm package |
| Playwright, development only | `1.56.1`, [upstream](https://github.com/microsoft/playwright) | Apache-2.0; included in its npm package |

## Asset transformations

The Sharpa URDF was serialized into `web/assets/robot.json`; original visual meshes were converted to GLB. The application includes derived collision approximations for interactive simulation. Source URDF SHA256: `7a9ab7f824482d23765b2da40b7e96fc605e7e70eda4615a5ca51fea88afb845`. The robot data retains joint names, limits, transforms, vector correspondences and upstream attribution. These conversions are not an official Sharpa simulator or a hardware safety model.

The browser retargeter implements a projected damped-least-squares solver. It is distinct from the upstream SDK optimizer. The proprietary Sharpa hardware-control SDK is not part of this distribution.

The model is unmodified, 7,819,105 bytes, SHA256 `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`. Build-time gzip compression/chunking preserves the original bytes when decoded. Font subsets reduce download size. Fixture landmarks in `tests/fixtures/` and `research/fixtures.json` were produced by actual CPU inference on the two example images.

`validation/assets.json` records hashes for the distributed source assets. `validation/original-modules.json` records the inherited application modules at the initial open-source release. Source and generated packages can be checked with `npm run check`.

## Algorithm acknowledgment

The temporal filter follows Casiez, Roussel and Vogel, **“1€ Filter: A Simple Speed-based Low-pass Filter for Noisy Input in Interactive Systems”**, CHI 2012. See the [authors' project page](https://gery.casiez.net/1euro/). Mentioning this work does not imply endorsement or a new claim of tracking accuracy.
