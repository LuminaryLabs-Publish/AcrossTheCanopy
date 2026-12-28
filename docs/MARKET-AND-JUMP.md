# Bell Market turns and the Skywell jump

The two 18-second market turns had **zero measured streaming stalls** after the change. First-input frame times roughly halved. **Sustained native 4K60 is still open.** The remaining long frame in the descent occurs at touchdown, when gameplay changes from flight to the market.

## What changed on screen

| Event | Before, two runs | After, two runs |
|---|---:|---:|
| Skywell jump, worst interval in the first 200 ms | 45.5 / 46.7 ms | 22.2 / 21.8 ms |
| First frame at Bell Market | 36.8 / 37.4 ms | 38.4 / 34.6 ms |
| Market turns, frames over 25 ms | 9 / 9 | 0 / 2 |
| Market turns, streaming stalls | 5 / 6 | 0 / 0 |
| Market turns, counted geometry work | 688.9 / 689.6 MB | 106.6 / 106.6 MB |
| Market turns, peak tracked geometry | 169.8 / 169.5 MB | 242.5 / 242.5 MB |

The market work counter fell by about 85%. Each turn reused 584 previously displaced cell meshes. The reserve peaked at 79,837,440 bytes. It retains CPU and GPU data for a quick turn, so the geometry peak alone understates total memory use. It excludes textures, driver overhead and worker memory. The unchanged stall metric counts frames longer than 25 ms with cell or texture work. A zero count leaves room for other hitches.

## Measured routes

| Route | Build | FPS | 1% low FPS | Worst ms | Frames over 25 ms | Streaming stalls | GPU p99 ms |
|---|---|---:|---:|---:|---:|---:|---:|
| Skywell 1 | Before | 59.849 | 31.0 | 45.5 | 14 | 1 | 19.7 |
| Skywell 2 | Before | 59.799 | 30.8 | 46.7 | 12 | 2 | 21.9 |
| Skywell 1 | After | 60.007 | 41.5 | 38.4 | 1 | 0 | 10.7 |
| Skywell 2 | After | 60.000 | 41.8 | 34.6 | 3 | 0 | 20.2 |
| Market 1 | Before | 60.066 | 36.5 | 33.0 | 9 | 5 | 19.5 |
| Market 2 | Before | 60.046 | 35.7 | 33.6 | 9 | 6 | 19.3 |
| Market 1 | After | 59.995 | 47.4 | 22.1 | 0 | 0 | 15.9 |
| Market 2 | After | 60.005 | 42.9 | 27.5 | 2 | 0 | 13.3 |

The 30-second banked flight probe, with two scripted changes of viewpoint, recorded 59.995 FPS, a 40.5 FPS 1% low, a 34.2 ms peak and two streaming stalls. The previous live probe recorded 60.04 FPS, a 38.9 FPS 1% low, a 36.4 ms peak and four streaming stalls. The probe includes discontinuous jumps and cannot substitute for a long flight.

## Interpreting the measurements

- Chrome 159.0.8154.113 ran on a Core i9-14900K and RTX 4070 SUPER through ANGLE D3D11. The unchanged hardware probe verified the 3840 × 2160 drawing buffer, HDR post stack and 1:1 presentation on every frame. Rendering was offscreen. Desktop settings stayed unchanged.
- The paired table uses local production builds from the same base. The earlier Pages measurements are separate. The Windows checkout of the baseline used CRLF. Restoring Git line endings reproduced the live input digest before any source edits. Each probe checked its own source digest. The benchmark script and thresholds are unchanged. The [measurement file](market-and-jump.json) includes both baselines, source digests, run failures and per-second peaks.
- The jump window starts at the first recorded frame after the probe sends Space and Shift. It measures frame intervals, not end-to-end input latency. Touchdown uses the transition to site `0:0:0`. Both arrivals still submitted a 1,675,200 byte crowd pose and zero newly counted cell bytes. The market pose was present on every measured settlement frame.
- Qualification requires at least 60 FPS, a 55 FPS 1% low and GPU p99 no higher than 16.67 ms, evaluated before rounding. A physical 4K display pass and endurance test remain outstanding.

## Why the fixes work

1. Profiling found a 47.3 ms device open in a first key handler. The silent audio graph is prepared at startup. Playback and resume still require user input. A browser that denies early device access can retry on the gesture.
2. With audio isolated, the first HUD transition could still block. Removing the blurred shadows from the live HUD kept the controls and reduced the worst interval to 20 ms in a diagnostic pass. The fire scene also reuses its vertex storage. Landing resource locations and the branch plan are prepared from the known destination. Actual selection, depletion and motion stay live.
3. Two grove framebuffer checks blocked for 22 and 32.7 ms. High-end profiles validate permanent colour attachments before play. The targets share a depth buffer. A failure releases the entire pool and preserves the ordinary geometry path. At 160 slots the colour storage is 56.25 MiB, allocated earlier within the existing limit.
4. Recent non-hero cells retain their exact GPU buffers across camera reversals. Matching requires the same owner, LOD, day and coordinate origin. Reserve limits are 80 MiB and 192 records. Hidden cells never enter the draw or shadow lists. Only retired crowd buffers transfer back to the worker.

## Repeat runs and limits

The first attempt at a market probe after a Skywell probe ended with Chrome reporting `keyboard.down: Target crashed` before it recorded a timing sample. A new browser completed both market turns, a second descent and the flight probe. A separate same-browser sequence then completed a 9-second descent and fresh 60-second and 12-second market pages. The crash did not reproduce. Its cause remains unknown.

The **60-second market turn** averaged 60.001 FPS with a 47.4 FPS 1% low. Two frames exceeded 25 ms, including one streaming stall. The worst frame took 35.0 ms. GPU p99 was 21.68 ms. All 3,600 frames included crowd data. In ten-second windows, peak tracked geometry held at 242.5 MB. New nearby cell uploads fell to zero after the first window. The JS heap ended 12.9 MB below its starting value. This is a short stability check. It cannot establish long-session memory safety.

## Regression checks

All 309 tests and the production build passed. Factory preflight passed and 33 resources replayed and reopened. Section replay handled the simulated atlas failure and released both allocations. World coverage included 36 habitats, 36 seasonal openings, 918 meshes and 1,134 runtime meshes. The 4K expedition landed at Bell Market and kept the gathered item and ferry choice through reload and forced WebGL context recovery. The browser reported no errors on that route.

## Reproduce

Follow [the native setup](NATIVE_4K.md) with the locked Monarch 0.0.8 revision `7f5f0125d267c2b42e067b9f914b9d0c8bec60b3`. In a clean checkout, install dependencies and build in `source`. Serve the bundle at the origin below. Set `PLAYWRIGHT_MODULE` and `CHROME_PATH` if needed. Run from the repository root and keep the raw frame arrays. Compare complete sets of runs with the same hardware and browser.

```powershell
foreach ($route in @('skywell1','settlement1','skywell2','settlement2','flight1')) {
  $env:SMOKE_ROUTE = $route -replace '[0-9]+$', ''
  node scripts/qualify-4k.mjs http://127.0.0.1:47965/ "evidence/turn/$route" --probe --forest
}
node scripts/check-expedition.mjs http://127.0.0.1:47965/ evidence/turn/journey --uhd
```
