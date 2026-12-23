# Package 8: camera barcode scanning, and browser checks of the scan flow

Model: Sonnet. Runs alone, after step 2 (packages 5 to 7).

Read `docs/agent-prompts/00-conventions.md`, `docs/plan-step-2-scan-and-match.md`, then `src/app/scan/page.tsx`, `src/app/scan/scan-input.tsx`, `src/app/scan/merchant-select.tsx`, `src/app/scan/layout.tsx` and `src/app/scan/check/[productId]/check-form.tsx`.

## Why

The Scan screen only accepts a code typed by a handheld scanner or a keyboard. The user has no handheld scanner and wants to read barcodes with the device camera (tablet, phone or laptop). The existing input stays; camera scanning is added beside it.

## Part A: build camera scanning

1. A client component `src/app/scan/camera-scanner.tsx`, used on the Scan page next to the input: a large "Scan with camera" button, disabled with the same hint as the input when no merchant is selected.
2. Pressing it opens a full-width panel (not a new route) with the live camera picture, a framing guide, a "Close" button, and a status line. Request the rear camera (`facingMode: { ideal: "environment" }`), a resolution good enough for small EAN bars, and `playsInline` and `muted` on the video so iOS Safari plays it inline.
3. Decoding: one code path that works in Chrome, Edge, Firefox and Safari on iPad and iPhone. The native `BarcodeDetector` API is missing in Safari and Firefox, so use a maintained library. Evaluate the `barcode-detector` package (a ponyfill of the native API built on zxing-wasm) first; check its current docs. Requirements:
   - Formats: EAN-13, EAN-8, UPC-A, UPC-E, Code 128, Code 39, ITF and QR.
   - The decoder's WebAssembly file must be served by this app, not fetched from a public CDN at run time: the bench may have a restricted network, and the app should not call third parties. Find the library's documented way to point at a self-hosted file and wire it so the file is copied from `node_modules` at install or build time rather than committed by hand. If that proves impossible, say so in the report and explain what loads from where.
   - Load the decoder only when the panel opens (dynamic import), so the Scan page stays light for handheld-scanner users.
4. Scan loop: decode frames a few times per second, not every animation frame. Accept a value only when the same value is read in two consecutive successful decodes. On acceptance: stop the camera, give feedback (`navigator.vibrate` where available, and a short visual flash), and navigate to `/scan?code=<value>` exactly as the form submit does, so the existing lookup handles match, candidates and not-found.
5. Always release the camera: on close, on acceptance, on unmount, and when the page is hidden (`visibilitychange`); resume or ask the operator to reopen when it becomes visible again.
6. Clear messages, each in plain words with what to do: camera permission denied; no camera found; the camera is in use by another app; the page is not on a secure origin (`window.isSecureContext` false or `navigator.mediaDevices` missing), which happens when the tablet opens the app over plain `http://` on a network address.
7. A torch toggle when the camera track supports it (`getCapabilities().torch`); hide it otherwise.
8. `scan-input.tsx` refocuses the text input when the page background is tapped. Make sure it does not fight the camera panel: no refocus while the panel is open, and focus returns to the input when the panel closes.
9. Keep the tablet rules: targets at least 44px, plain Tailwind in the existing style. No changes to libraries, actions or the check screen.
10. README, in the "Scanning and checking" section: how to scan with the camera; that a camera needs `https://` or `localhost`; how to serve the dev app over HTTPS to a tablet on the same network with the installed Next.js version (check `node_modules/next/dist/docs/` for the dev HTTPS option) and that `BETTER_AUTH_URL` must then be that HTTPS origin; and that a handheld scanner is still faster for volume.

## Part B: test in a real browser

No test browser is installed in the project, but Google Chrome is in `/Applications`. Drive it headless from a script in the scratchpad:

- Install `puppeteer-core` (and `bwip-js` for generating barcodes) into a folder inside the scratchpad with its own `package.json`. Do not add either to this project.
- Launch Chrome with `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream --use-file-for-fake-video-capture=<file>`, where the file is a video of a barcode. Generate an EAN-13 barcode image for a code that exists in `samples/catalog-example.csv`, with generous white margin, and turn it into a format Chrome's fake capture accepts (`.mjpeg` or `.y4m`; macOS has `sips` for image conversion; check whether `ffmpeg` is installed before assuming it).
- Sign in as a throwaway operator created with `createUser`, through the real login form in the browser.

Check and report each:
1. Camera scan end to end: open the panel, the fake camera shows the barcode, the code is accepted, the browser lands on `/scan/check/<id>` of the right product, and the camera is released.
2. A barcode whose code is not in the catalog lands on the "No product found" result.
3. With camera permission denied (launch without the fake-UI flag, or override permissions), the denied message shows.
4. The decoder file is requested from this app's own origin; no request goes to another host while scanning (collect the page's network requests).
5. The earlier untested behaviours of step 2:
   - the scan input has focus on load, after "Back to scan" from an item summary, and after tapping the page background;
   - typing a code and pressing Enter opens the check screen;
   - on the check screen the answered count updates, flaw chips appear for a condition other than "No flaws" and clear on "No flaws", a refused save keeps the answers, the order number and the note, and marks the missing check;
   - a complete save reaches the summary;
   - at a tablet viewport in landscape (1180 by 820) the check screen is two columns and in portrait (820 by 1180) the layout is usable; take screenshots of the Scan page, the camera panel, and the check screen in both orientations into the scratchpad and name the paths in your report.

Fix what these checks show to be broken in the scan flow (small fixes, inside `src/app/scan/**`), and say what you fixed. If the fake camera cannot be made to work after a reasonable effort, stop, say exactly how far you got, and report which checks ran and which did not; do not describe unrun checks as passed.

## Done when

`pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test` and `pnpm build` pass; throwaway users, items and sessions you created are deleted; the Demo Merchant and its 12 products are unchanged; only a server you started is stopped. Report per check: ran and passed, ran and failed, or not run, with the reason.
