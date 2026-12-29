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

## Stage 03 / Bare trunks and fallen timber

Trunk.nexus consumes Root and the same FungalOcean. Reproduce this isolated
pass with the Node 22 runtime and the existing dependencies. From the project
root, reuse a saved Root checkpoint or run the first two commands above.

```sh
node scripts/trunk.mjs evidence/trunks evidence/roots/checkpoint.json
node scripts/trunk.mjs evidence/replay evidence/trunks/checkpoint.json
node scripts/inspect-trunk.mjs evidence/trunks 3840
node .agent/app/runtime.mjs factory '{"factory":"Trunk","run":true}'
node .agent/tests/trunk.mjs
```

Open Trunks.html in a WebGL2 browser. Play advances one cohort. Scrub in
either direction, or pick Roots, Mature, Collapse, Stack, Fallen or Reclaimed.
Use 1 for Grove, 2 for Surface, 3 for Above, 4 for Fall, 5 for Bank and 6 for
Pile. The Stack and Reclaimed marks with camera 6 show the same crossing on
the default chart. The exported JSON embeds the complete original parent.
Loading it verifies the field, root network and trunk history by replay.

### What controls growth

- Each viable trunk inherits a stable host ID and starts inside the top of its
  taproot. Effective brace area, balance, mat strength, food, heat, water
  access and actual submerged feeder terminals constrain its dimensions.
  Zero usable braces or feeder contacts prevent growth.
- Trunk.nexus sets the height ceiling in metres, model years to maturity,
  lifetime factor and mycelium spread in metres per model year. These are
  art-direction controls. This is a stylized growth model.
- Every trunk retains its original tapered centreline through death and fall.
  Fall direction uses root imbalance, a shared disturbance and nearby standing
  stems. For clarity the time-lapse expands each fall to 2.4 timeline units.
  The path between standing and resting is an animated rotation. The rest
  pose uses sampled contacts with the mat, water level and older logs.
- Wood in contact with the mat, broken ends and already colonised wood
  seed the fungal front. Travel along the log takes time. The viewer adds
  raised filaments over the bark as each point becomes covered. Height and
  contact checks refer to the underlying tapered stems, excluding shader detail.
- The model covers one inspection patch and one generation. The isolated run
  stops before Branch, Leaf, GiantTree or any world renderer. No gameplay
  collision, player save, engine pin or deployment is changed.
