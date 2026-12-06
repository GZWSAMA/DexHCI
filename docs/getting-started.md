# Getting started

## Requirements

- Node.js 22 or newer and npm. Use `npm ci` to honor the lockfile.
- A recent desktop Chrome or Edge with WebGL2, WebAssembly, Web Workers, and camera permission.
- A webcam for live hand input. Manual sliders and automated tests work without one.

The Node server only serves static files. Vision and physics run in the browser; no CUDA, Python, account, external inference service, or API key is required to run the application.

```bash
npm ci
npm start
```

`npm start` builds the app and serves it at `http://localhost:5173`. For repeated serving without a rebuild:

```bash
npm run build
npm run serve
```

On a POSIX shell, `PORT=8080 npm run serve` selects another port. `HOST=0.0.0.0` allows connections from other machines; provide HTTPS before expecting remote camera access. On Windows, set the same environment variables using PowerShell or your deployment platform.

## Your first grasp

The wrist begins above the central basket. Allow the model preparation indicator to reach ready; this does not request camera permission. Enable the camera, then calibrate one open hand. Keep the entire hand inside the image. Calibration requires at least six stable samples over 1.2 seconds and offers a retry after 25 seconds.

Translate to a peg, align the green palm marker, and curl your fingers. Once held, raise the hand with E until the stem clears its socket. Translate over the basket and open your hand. The optional G helper still requires proximity/contact and does not replace the finger targets.

Tracking loss holds the last joint target. Keyboard movement remains available. Changing hands requires calibration again; the system does not silently apply a right-hand calibration to a left hand. Reset and pause are available throughout.

## Assets and caching

`web/assets/` contains the model and source robot assets. `npm run build` prepares dependencies from `node_modules`, creates verified bundles/chunks, and writes `dist/`. No browser request needs a public CDN: assets are served from the same application origin.

The initial visit still transfers assets from your server. Background preparation makes that state visible; it does not remove the transfer. Successful chunks and complete packages are cached using the browser Cache API, with SHA256 checks before use. Private browsing may not retain the cache. A cached visit still initializes the local inference and physics engines.

After editing source, rebuild. Editing a raw JavaScript file inside `dist/` will not update the packaged application. Do not publish `node_modules`, old experiment folders, or server credentials.

## Static hosting

Upload the **contents of `dist/`** to an HTTPS static host. A subdirectory deployment is supported: runtime asset URLs are relative to the application URL. Serve `.js` / `.mjs` as JavaScript and `.wasm` as `application/wasm`; keep hashed `.bin` asset bytes unchanged. Do not rewrite missing assets to the HTML page.

The [GitHub Pages workflow](../.github/workflows/pages.yml) builds and deploys the static application whenever `main` is updated; it can also be run manually as **Deploy demo** from Actions. The project site URL is `https://gzwsama.github.io/DexHCI/`.

For a repository's first deployment, select **GitHub Actions** under **Settings → Pages → Build and deployment → Source**. This one-time repository setting requires an administrator or maintainer; a Git SSH key can push the workflow but cannot change this setting through Git. Once enabled, pushes to `main` automatically update the public HTTPS site. The site runs all vision and physics locally in the visitor's browser and uses the same-origin model assets included in the build.

After deployment, the workflow runs the browser integration checks against the **public HTTPS URL**: actual MediaPipe inference on public fixtures, keyboard input, four grasp/place cases and warm-cache loading. Screenshots and the result JSON are retained as workflow artifacts. To run the same check locally against the published site, install the Playwright browser and run `TEST_URL=https://gzwsama.github.io/DexHCI/ npm run test:browser` on a POSIX shell. Without `TEST_URL`, the test starts its own local server as usual.

If you enforce a Content Security Policy, allow the application's inline bootstrap, `blob:` workers/modules, and WASM compilation as appropriate for your host. The provided Node server is intended for local development; production TLS, access logs, and service supervision belong to your host.

## Troubleshooting

| Symptom | Check |
| :--- | :--- |
| Camera button cannot open a stream | Use localhost/HTTPS, grant browser and OS permission, close other apps using the camera. |
| Calibration keeps resetting | Show one open hand fully, improve lighting, reduce motion, and keep the same hand. |
| Fingers appear inaccurate | Recalibrate with a comfortable neutral pose; avoid occluded/overlapping fingers. See the measured limitations. |
| Peg will not move sideways | Raise it out of its guided socket before translating. |
| First visit takes time | Check visible preparation progress, asset response status and cache availability; retry preserves verified chunks. |
| Changes do not appear | Run `npm run build`; ensure the host serves fresh HTML/manifests. |
| Linux browser test cannot launch | Run `npx playwright install --with-deps chromium` in your test environment. |

The mobile layout is responsive, but the current task is designed around a physical keyboard. Layout support does not imply equivalent touchscreen task usability.
