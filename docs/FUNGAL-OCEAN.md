# Fungal Ocean and Root

Two stops on the same Monarch 0.0.8 production sequence let you inspect a
single location before and after roots grow. Both stop before branch, trunk,
world mesh or gameplay generation. The live forest and saves are unchanged.

## Reproduce the pair

Install the pinned dependencies in source. Run from the repository root.

```sh
node scripts/ocean.mjs evidence/ocean
node scripts/ocean.mjs evidence/roots evidence/ocean/checkpoint.json --roots
node scripts/ocean.mjs evidence/reopened evidence/roots/checkpoint.json
```

Open Fungal-Ocean.html in either output directory in a WebGL2 browser. Each
file contains its own field, geometry inputs and shaders. The second viewer
has a Roots on/off button. Press Space to pause time, then R to compare the
same camera and water surface. The heat overlay always hides roots.

| Key | View or action |
| --- | --- |
| 1 | Overhead, 432 m above sea level |
| 2 | Surface, 14 m above a pool |
| 3 | Cave, 8 m above the sixth pool at a depth of 1,528 m by default |
| 4 | Heat overlay |
| 5 | Close bank, 99 m above datum |
| 6 | Original surface channel, 17 m above datum |
| G + Q or G + E | Descend or climb along the central shaft |
| Drag, WASD, Q / E, Shift | Look, move, change altitude, move faster |
| H | Hide or show controls |

To change the chart, pass a recipe as the optional second argument of the
first command. Save a new pair in separate folders.

```json
{"seed":41731,"address":[0,0,-18],"ocean":{"supply":1,"maturity":1}}
```

Supply ranges from 0 to 2 and maturity from 0 to 1. Both default to 1.
Zero supply or zero maturity leaves open water and no root bases.
Maturity is an authoring control. The preview covers a 1,536 m square in
the same signed chart as Rimwatch. It has a free camera and no player physics.

## Stage 01 / Planet to FungalOcean

- FungalOcean.nexus sets eight tiers, 256 m between pools and 384 m between
  shafts. The last pool is 2,048 m below the default datum of -20,712 m.
  Set substrate to a linear RGB triplet and fogDensity to a number from 0
  to 5. The default is a tan mat with raised fibres, no cap meshes, cool
  low fog and heavier hot steam. Style never enters site selection.
- sampleOcean(ocean,x,z) returns horizontal current, food, mat and exposed
  support. With solid false, height is the water datum. colonySite returns
  stable ecological samples. inspectOcean(ocean,x,y,z) takes absolute metres
  and returns air, mycelium or water with heat and potential steam.
- The authoring view uses an 8 m volume grid and a 3 m surface resource map.
  Query the underlying field for placement. The fog, filaments, fine bark,
  wrapping fibres and ripples are visual detail. Pools are procedural.

## Stage 02 / FungalOcean to Root

- Root.nexus consumes FungalOcean directly. The recipe sets candidate cell
  size, spacing, reach, minimum score and preferred heat. Stable signed cell
  IDs, candidate scoring and competition with neighbours outside the chart
  let adjacent crops agree on shared hosts.
- Each base needs a supported mat, a nearby wet site and viable temperature.
  Growth favours food and moderate heat. Buttresses follow the banks.
  Branch tips seek different flooded pockets. The visible tap follows feeders
  to deeper levels while reserving the winding shaft. A dry or inaccessible
  level can end its descent.
- Root.trees stores future host IDs, base positions, radii, vigour and habitat.
  Root.paths stores tap, buttress, lateral, feeder and uptake paths. Each path
  names its host. Parent and join refer to a path index and point index in
  this checkpoint. Each point is [x,y,z,radius] in world metres.
- worldFactory().ocean and worldFactory().roots project two and three steps
  from AcrossTheCanopy.nexus. The CLI verifies the saved ocean, reruns the
  prefix, compares the complete ocean field descriptor and embeds the
  original checkpoint in the rooted result. Monarch reproduces each run.
  To replay the older cap-bearing v2 viewer use commit 6241c0ea. To migrate
  use only its input object. Earlier v1 data is available at 46e770d1.

## Checks

```sh
node .agent/app/runtime.mjs factory '{"factory":"FungalOcean","run":true}'
node .agent/app/runtime.mjs factory '{"factory":"Root","run":true}'
node .agent/tests/ocean.mjs
npm --prefix source run validate
node scripts/inspect-ocean.mjs evidence/ocean 3840
node scripts/inspect-ocean.mjs evidence/roots 3840 evidence/ocean
```

For capture, configure PLAYWRIGHT_MODULE and CHROME_PATH as in RIMWATCH.md.
The capture test checks the WebGL2 drawing buffer, waits for stable stills
and compares the raw WebGL pixels of every roots-off view to the independently rendered ocean on
the same machine. Paused frames can vary on the GPU. The harness records eight
reads and requires at least two exact reproductions for every view. The Kit returns a small summary for Root. The full paths
remain in the local checkpoint. Still captures do not measure frame rate.
