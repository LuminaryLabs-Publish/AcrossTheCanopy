# 01 / Fungal Ocean

The production graph starts with Planet and FungalOcean. The ocean supplies a
seeded ecological field. No trees, towns, game saves or flight rules consume it yet.
This is a local authoring view. There is no new public game entry point.

## Stop and look

With the pinned dependencies installed in source, run these from the repository root.

```sh
node .agent/app/runtime.mjs factory '{"factory":"FungalOcean","run":true}'
node scripts/ocean.mjs evidence/ocean
node scripts/ocean.mjs evidence/replayed evidence/ocean/checkpoint.json
```

Open evidence/ocean/Fungal-Ocean.html in a WebGL2 browser. The file includes all
data for the local preview. Use 1–4 for the views, drag to turn, WASD to move,
Q/E to descend or rise, Space to pause waves and H to hide controls. Compare
Above and Currents at the same camera. Arrows show flow, teal shows food
concentration, amber indicates established mat. The viewport is a 1,536 m
square beneath Rimwatch by default. The inspection camera stays within it.

The optional second argument accepts a saved checkpoint or a JSON recipe.

```json
{"seed":41731,"address":[0,0,-18],"ocean":{"supply":1,"maturity":0.35}}
```

Supply ranges from 0 to 2. Maturity ranges from 0 to 1. Both default to 1.
Set supply to zero to isolate water and currents. Change one variable per run
and use different output folders. Maturity is an authoring control, not a time
simulation. Reopening regenerates the field and compares the recorded output
and preview patch hashes. Retain the code revision for historical playback.

## Contract

- worldFactory().ocean(input) projects the first two steps from the production
  document. Monarch lints, executes and reproduces that prefix. The CLI and Kit select
  the same Rimwatch chart address.
- sampleOcean(ocean,x,z) takes signed absolute metres. Its result contains
  horizontal velocity vx/vz in m/s, food and mat fractions, and height in
  world metres. Currents follow a seeded stream function. Food distribution is sampled
  upstream and stored where heat, moisture and low shear promote growth.
- The nominal surface sits one vertical cell below the deepest Rimwatch band.
  It is a design choice for this pass. Only the occupancy of the fungal mat
  changes the support height. The preview adds cosmetic ripples.
- fruitingSite(ocean,i,k) gives a stable parent colony per 36 m square or null.
  Small caps, glow and threads are preview detail. The colony centre count is
  independent of camera, mesh resolution and draw order.
- The viewer samples a 513 × 513 texture in 3 m increments. The authoritative
  field stays continuous beyond it. For future spatial queries, use the field
  directly rather than the quantized preview or its decorative meshes.

## Checks

Run node .agent/tests/ocean.mjs for the Kit route, saved field and targeted tests.
Run npm run validate in source for full game regression.
With PLAYWRIGHT_MODULE and CHROME_PATH configured as in docs/RIMWATCH.md,
run node scripts/inspect-ocean.mjs evidence/ocean 3840 to capture four stills.
The inspection harness checks WebGL2 and view selection. It does not measure
frame pacing or qualify gameplay.
