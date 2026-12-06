# Architecture

![Control pipeline](media/architecture.svg)

## Observation and retargeting

The camera controller owns permission, lifecycle, calibration progress and frame submission. MediaPipe runs in a worker and returns 21 estimated landmarks and handedness. A palm-local frame removes overall hand translation/orientation from the finger-shape representation. Neutral calibration adapts per-finger scale, direction and vector correspondence.

`LandmarkMapper` produces 16 target vectors. `Kinematics` uses the Sharpa joint tree, axes and bounds to evaluate 22-DOF forward kinematics. Each video update warm-starts from the previous solution and runs seven projected damped-least-squares iterations:

```text
r = 10 × (robot_vectors(q) − target_vectors)
(JᵀJ + 0.035 I) Δq = −Jᵀr − 0.012 (q − q_previous)
q ← joint_limit_projection(q + clamp(Δq, −0.22, +0.22))
```

The numerical solver is this browser project's implementation. The original Sharpa SDK supplies model/configuration provenance, but uses a different optimizer; the two are not claimed to be numerically equivalent. Targets remain continuous joint vectors, not a binary open/closed gesture label.

## Desired targets and physical execution

One Euro filtering (`minCutoff=1.5`, `beta=0.12`) produces the desired target vector. The execution layer first limits joint speed to 4 rad/s and then stops joint increments that would intersect the grasped/contacted object. Unblocked and separating movements remain possible. This layer does not overwrite the camera retargeter's output.

The wrist translates along three axes under keyboard input. Its side-facing, thumb-up orientation is fixed. Key aliases and diagonal input are normalized; Shift scales speed to one quarter; blur/pause clears held keys.

Rapier advances at 120 Hz. The visual hand uses converted original meshes. Peg-mode collisions use convex hulls derived from the original hand geometry. The older palm exercise uses its existing box proxies. The basket is fixed, the pegs are dynamic, and prismatic socket guides prevent initial toppling until a peg is lifted clear.

## Assisted grasp and release

Sustained multi-finger contact can establish a fixed-joint grasp assist; G provides an optional assisted route with its own reach/contact checks. The held object remains a dynamic body. Small numerical object corrections are bounded relative to the original grasp reference (3 mm), so accumulated correction cannot translate the object arbitrarily away from the grip.

Opening releases the object. During release, hand–object collision is temporarily masked until separation clears 4 mm for 0.1 s; gravity and world contacts continue. The separate penetration guard retains its failure fallback. Contact-limited joints are intended to prevent ordinary over-closing from entering that fallback, not to prove that every possible pose can hold an object.

These constraints improve controllability and appearance. They are not force sensing, impedance control, or a measured frictional force-closure model. No hardware commands are sent.

## Loading and privacy

The build separates stable engine, application, scene and tracking packages. Each package includes a byte count and SHA256. The browser loader prefers verified complete compressed downloads; retained verified chunks can resume after interruption. Initialization has bounded error handling and visible retry controls.

The application contains no camera-upload or analytics endpoint. Webcam inference occurs in the browser; ordinary static requests still reach your hosting server. Asset caching is origin-local. The build uses dependencies installed through npm, while the deployed application serves all runtime assets locally.

## Module map

| Responsibility | Source |
| :--- | :--- |
| Scene and physics loop | [`web/app.js`](../web/app.js) |
| Forward kinematics, solver, mapping, filter | [`web/kinematics.js`](../web/kinematics.js) |
| Camera lifecycle and UI | [`web/camera-controller.js`](../web/camera-controller.js) |
| Stable neutral calibration | [`web/calibration.js`](../web/calibration.js) |
| Vision worker | [`web/tracking-worker.js`](../web/tracking-worker.js) |
| Keyboard translation | [`web/keyboard-control.js`](../web/keyboard-control.js) |
| Task state and grasp assist | [`web/pick-place.js`](../web/pick-place.js) |
| Joint contact constraints | [`web/contact-joints.js`](../web/contact-joints.js) |
| Bounded penetration correction | [`web/penetration-guard.js`](../web/penetration-guard.js) |
| Verified downloads | [`web/vision-loader.js`](../web/vision-loader.js), [`web/startup-assets.js`](../web/startup-assets.js) |
| Static distribution build | [`scripts/build.mjs`](../scripts/build.mjs) |

The first open-source release preserves the inherited numerical/control modules byte for byte; their baselines are in [`validation/original-modules.json`](../validation/original-modules.json). Packaging, documentation, branding and static serving were prepared for standalone use.
