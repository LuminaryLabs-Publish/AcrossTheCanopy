# 01 / Fungal Ocean

The isolated Monarch run stops after Planet and FungalOcean. One signed volume
forms the surface clumps, winding shafts, flooded chambers and connecting galleries.
No roots, game saves, live forest generation or public entry points use this preview.

## Run and inspect

Install the pinned dependencies in source. From the repository root run

```sh
node .agent/app/runtime.mjs factory '{"factory":"FungalOcean","run":true}'
node scripts/ocean.mjs evidence/ocean
node scripts/ocean.mjs evidence/replayed evidence/ocean/checkpoint.json
```

Open evidence/ocean/Fungal-Ocean.html locally in a current WebGL2 browser.
The page contains the baked volume and all preview resources. No server is needed.

| Key | Inspection |
| --- | --- |
| 1 | Above, 432 m over the ocean datum |
| 2 | Surface channel, 17 m above datum |
| 3 | Cavern, 7 m over the sixth pool at a depth of 1,529 m by default |
| 4 | Heat overlay at the overhead camera |
| G + Q / G + E | Follow the central shaft down or up |
| Drag, WASD, Q / E, Shift | Look, move, change altitude, move faster |
| Space, H | Pause animation, toggle the interface |

The free camera inspects a 1,536 m square cut from an unbounded horizontal field.
Start with the overhead view. Hold G and Q to follow the opening into the
chambers. Release G to explore laterally. The guided camera follows the shaft
axis and the free camera checks the baked volume. Neither tests player movement.

## Change one input

The optional second argument accepts a saved v2 checkpoint or a JSON recipe.

```json
{"seed":41731,"address":[0,0,-18],"ocean":{"supply":1,"maturity":1}}
```

Supply ranges from 0 to 2. Maturity ranges from 0 to 1. Both default to 1.
Zero supply or zero maturity gives open water. Maturity is an authoring control.
Use a new output folder per comparison. Reopening checks the pinned engine,
receipt, field, colony sites and a vertical transect. The CLI also prints the
baked volume hash. To reuse a v1 recipe, pass its input object. To reproduce
the old surface exactly use commit 46e770d1 with its v1 checkpoint.

## Generation contract

- source/production/FungalOcean.nexus owns the level count, depth interval
  and shaft spacing. The defaults are 8, 256 m and 384 m. The last pool is
  2,048 m below nominal sea level. Curved passages link the tiers and each
  has two crossing galleries. Local relief varies with the world seed.
- worldFactory().ocean(input) lints and executes only the Planet and
  FungalOcean prefix. Input positions use the same chart as Rimwatch.
  In the default chart the nominal ocean elevation is -20,712 m.
- sampleOcean(ocean,x,z) takes signed world metres. It reports current,
  food, mat abundance and the highest exposed support. When solid is false
  the height is the water datum. fruitingSite(ocean,i,k) selects a stable
  exposed colony or null per 36 m cell.
- inspectOcean(ocean,x,y,z) takes absolute world metres. A positive space
  is an open pore. Material distinguishes water, air and mycelium. Steam
  depends on heat and proximity to exposed water. Each tier uses a local
  water level and a dry shaft. This is a procedural model of hot pools.
- column, hydrology and clearance support repeated samples. Their vertical
  offsets are relative to the ocean datum. The viewer interpolates an 8 m
  grid of 193 x 193 x 275 signed samples, plus a 3 m surface resource map.
  Fine strands, caps, ripples and light scattering are preview detail.
  Use the continuous queries for future spatial decisions.

## Checks

Run node .agent/tests/ocean.mjs for the Kit route, saved checkpoint and
targeted tests. Run npm run validate in source for regression and build.
With PLAYWRIGHT_MODULE and CHROME_PATH configured as in docs/RIMWATCH.md,
run node scripts/inspect-ocean.mjs evidence/ocean 3840 for four stills.
It checks the WebGL2 drawing buffer and camera selection. The still captures
do not measure frame rate or qualify the game for release.
