# Rimwatch in the regional forest

## Fly the route

Start a fresh default expedition. During the fire, press Space or tap to release the glider. Shift dives, A and D steer, F pulls up at speed and B slows the approach to a surface. The two lamps right of the falling spans mark Mender’s Rest. Land there or continue into the shaft. The east and west breaks in the regrowth extend the whole way down. The forest still has solid branches. You can turn in either direction, land or come back out.

R voluntarily recalls the last regional dock, initially Bell Market. The escape no longer ends at a depth or damage threshold. Legacy saves and separate story slots stay in their existing formats.

## One chart, two consumers

- Planet supplies the seed and anchor to Skywell. The Rimwatch profile uses the collapse cause, elapsed growth, support and depth to shape a roughly circular opening. The authored extent is 72 sections of 288 m. The mouth has a charted diameter and an irregular living edge.
- Forest, Settlement, Wind and Fire bind the same chart in the production graph. Browser startup runs the lightweight chart and encounter recipes through Monarch Sequence. The forest streams lazily from the same seeded providers. There is no second forest for the camera.
- The mesher and collision index share woody paths. Sections meet at the same ring even when detail changes. Look-ahead uses vertical velocity and the existing regional stream. The 14-row geometry cache and the GPU draw cache have separate limits. The surface pass shades wood and leaf masses. Close foliage uses the frond atlas.
- The home, neighboring platforms and refuge use the opening trees. Bell Market retains its existing site and host. A saved incident clock drives beam damage, evacuation and failing platforms. A regional save records the glider state and view along with the existing book and survey progress.

## Repeat the checks

Use the pinned engine commit in the lockfile. From the repository root, with Node 24, run the following in a disposable checkout.

```sh
cd source
npm ci
npm run validate
npm run factory -- --check
npm run factory -- ../evidence/sky/replay
node test/check-expedition-states.mjs ../evidence/sky/states
cd ..
node scripts/check-rimwatch.mjs evidence/sky/crossings
node scripts/check-expedition-routes.mjs
node scripts/check-section-flight.mjs
node scripts/check-living-coverage.mjs
node --expose-gc scripts/check-living-flight.mjs
```

Serve the validated bundle with `npm run preview` from source. Use Playwright with Chromium and the preview URL. Run from the repository root with PLAYWRIGHT_MODULE and CHROME_PATH set if needed.

```sh
node scripts/capture-rimwatch.mjs http://127.0.0.1:4173/ evidence/sky
node scripts/check-expedition.mjs http://127.0.0.1:4173/ evidence/sky/journey
SMOKE_ROUTE=skywell node scripts/qualify-4k.mjs http://127.0.0.1:4173/ evidence/sky/gpu --probe --forest
SMOKE_ROUTE=skywell node scripts/qualify-4k.mjs http://127.0.0.1:4173/ evidence/sky/uhd --readback --forest
```

The crossing report separates three kinds of evidence. The opening flight and full-depth dive start at home. The boundary cases start in flight at the specified heights and use control inputs for both legs. The metre sweep samples terrain on each side and bounds the branch capsules. It does not simulate 41,474 flights or guarantee that every direction is free of branches.

The image script advances the browser clock for repeatable software screenshots. Later views reopen actual flight saves. The expedition browser route uses R to reach Bell Market. The separate Mender’s Rest test lands by steering and diving. Only the [hardware protocol](NATIVE_4K.md) qualifies sustained performance.
