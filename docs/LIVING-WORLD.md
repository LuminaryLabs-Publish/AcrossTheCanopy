# Living world

A fresh default world opens in the burning Skywell. Press Space or tap to jump. Steer with A and D, then hold Shift to dive below the burning spars. At any depth, bank east or west into the trees and turn back. [Rimwatch](RIMWATCH.md) covers the full descent. Use R for an optional return to the last safe deck. At Braidwood take the resin with H and press J for the raft crews. See [the expedition guide](EXPEDITION.md) for controls and recovery.

An older walking save retains training. Walk six metres using WASD or the touch stick. Open Journal with J, fit the glider, launch with G and brake with S or B. Use R to return to the last landing. Journal also leads to both adventures. The Deck and Craft menus keep the regional jobs, lifts, equipment, workshops and cargo routes.

Open Atlas with M and choose Face beside Needle Eye, Rimwatch or Copper Throat. The bearing points to the opening. Wind can carry the glider sideways. Turn into a crosswind, hold Shift to dive and brake before landing. The atlas keeps the deepest sounding reached inside each shaft. Recall takes you to your last safe landing.

A signal mast reduces cable time at either end of a route. The hanging nursery stores up to six bundles. Every third dawn contributes a crop according to the season and local moisture. A traveler can take the resin or share a crop to keep it affordable here. These projects consume real supplies and have rendered and collision geometry. The new orders are optional.

## World ownership

Edit source/data/ and source/production/ in this repository. Run from source/ with Node 24 and the pinned NexusEngine 0.0.8 dependency. Keep production output under the ignored evidence/ directory.

```text
data/planet.json + profiles.json + habitats.json + seasons.json + campaign.json + expedition.json
  AcrossTheCanopy.nexus
    Planet -> Campaign + Skywell
    Skywell -> Wind -> Fire
    Campaign + Skywell + Wind + Fire -> Encounter -> GameState
    Branch + Geometry -> TreeBlueprint -> TreeSection + Entity
    Planet -> Geometry -> Variation, LOD -> finishes and components
    Skywell -> Forest -> Biome -> Cohort, Airflow + Wind -> Atmosphere
    Skywell + Forest -> Settlement
    Settlement + Campaign + Cohort -> Community
    Region -> Optimization
    Optimization + GameState + TreeSection + Entity -> Streaming -> Validation -> WorldBuild
```

The browser executes Planet, Campaign, Skywell, Wind, Fire, Encounter and GameState with Sequence on living-world startup. The streaming code builds nearby cells from the same generators as the offline job. The offline graph has 48 child documents. Its root output includes assets, byte references, diagnostics, normalized inputs and the Engine revision. The lock binds the recipes, data and providers. A build replays before export and reads back every generated resource.

```sh
npm ci
npm run factory -- --check
npm run factory -- ../evidence/world
npm run validate
npm run preview
```

An optional second argument after the export directory is a JSON job path. A minimal job is `{"seed":41731,"address":[0,0,0],"day":1,"size":4096}`. A job addresses one solid grove and its surroundings. Air cells fail explicitly. A recipe can choose a layout and opt into previous editions. Existing addresses, city planning and authored story IDs are preserved. The long-range climate wraps over a sphere. Traversal and collisions use the original signed coordinate chart.

## Authoring chapters

The campaign target of 720 minutes is a planning value. The two shipped story controllers own their narrative. Append local scenes to the chapters array in data/campaign.json. For example, the following optional contract shows how an author can wire a choice. It is outside the shipped story.

```json
{
  "id": "landing-offer",
  "title": "Landing offer",
  "requires": [{"id":"lift","choice":"commons"}],
  "scene": {
    "site": "0:0:0",
    "body": "The crew can use a spare coil.",
    "options": {
      "give": {"label":"Supply the crew","cost":{"cord":1},"needs":{"masts":1}},
      "pass": {"label":"Keep the coil"}
    }
  },
  "outcomes": {"give":{"credits":2},"pass":{}}
}
```

Use stable IDs. Dependencies refer to earlier records. Omitting choice accepts any recorded ending. Conditions include day, landings, delivered, masts, gardens, commissions, flight, gathered, thermals, depth, lantern, shared, lift and signal. A chapter can be paused or set aside. Each resolution stores one choice and day, charges inventory and grants its reward once. Keep prior choice keys readable when extending the graph.

## Recovery and checks

Each world key holds the seed, recipe, last landing, trade book, civic ledger and sparse changes. Previous worlds retain their own keys. Use `?living=1` to open the living edition alongside an existing volumetric save. Journal → Field notes and backups transfers the regional slot. Load validates the slot before replacement and asks before overwriting an existing world. Each adventure retains a separate device save. Its ending is imported when returning to a world that selected that adventure. A disabled storage provider limits play to this session. Back up before changing devices.

Use `node scripts/check-living-world.mjs http://127.0.0.1:4173/` from the repository root with Playwright and Chromium. The script uses a fresh context and paced software frames. Its screenshots check layout, visible actors, transitions and persisted projects. Timing and physical display qualification follow [the hardware protocol](NATIVE_4K.md). The root static snapshot is historical. CI builds from source/ for a separately authorized release.

## Repeat the production checks

Use Node 24, Python 3, Blender with glTF support and a Playwright installation with Chromium. Run from the repository root. Each run uses a fresh directory. Keep the checkout unchanged until all reports have closed. The tests do not need the published site or saved browser data.

```sh
set -eu
mkdir -p evidence
run=$(mktemp -d evidence/candidate.XXXXXX)
(cd source && npm ci)
node --input-type=module -e "import {buildId} from './source/build-id.mjs'; console.log(buildId())" > "$run/build.id"
(cd source && npm run build -- --outDir "../$run/dist") > "$run/build.log" 2>&1
(cd source && npm run validate) > "$run/validate.log" 2>&1
(cd source && npm run verify:wasm -- "../$run") > "$run/wasm.log" 2>&1
printf '%s\n' '{"size":4096}' > "$run/uhd.json"
node source/production/world.mjs --check > "$run/preflight.log"
node source/production/world.mjs "$run/world" "$run/uhd.json"
node scripts/forest-factory.mjs "$run/forest"
node scripts/lift-factory.mjs "$run/lift"
node scripts/region-factory.mjs > "$run/region.log"
node scripts/audit-world.mjs "$run" > "$run/audit.json"
node --expose-gc scripts/region-r08-check.mjs "$run/region-check" integration
node scripts/check-living-coverage.mjs > "$run/habitats.json"
node scripts/check-world-continuity.mjs > "$run/continuity.json"
node --expose-gc scripts/check-living-flight.mjs > "$run/flight.json"
for lod in 0 1 2
do
  for layout in 0 1 2
  do
    CANOPY_LIVING=1 CANOPY_LOD=$lod blender -b --factory-startup -t 2 --python-exit-code 9 \
      -P scripts/region-timber-blender.py -- "$run/blender/detail-$lod" "$layout"
  done
done
python3 -m http.server 4173 --bind 127.0.0.1 --directory "$run/dist" > "$run/server.log" 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
sleep 1
node source/test/check-expedition-states.mjs "$run/states"
node scripts/check-section-flight.mjs > "$run/section-flight.json"
node scripts/check-expedition-routes.mjs > "$run/routes.json"
node scripts/check-expedition.mjs http://127.0.0.1:4173/ "$run/browser"
node scripts/check-living-world.mjs http://127.0.0.1:4173/ "$run/play"
node scripts/qualify-4k.mjs http://127.0.0.1:4173/ "$run/uhd" --readback
node scripts/review-living-world.mjs "$run" > "$run/review.json"
node scripts/review-expedition.mjs "$run" > "$run/expedition.json"
```

When Playwright is installed elsewhere, set `PLAYWRIGHT_MODULE` to its absolute module URL and `CHROME_PATH` to its Chromium executable. Software rendering can take several minutes per view. Keep browser screenshots in `play/` and the large diagnostic frames in `uhd/`.

### Read the results

- **Production** compares the graph, operation IDs, locks, data, resource names, lengths, finite geometry and hashes. A second build must reproduce the same output files. The regional compatibility census and the living habitat checks have separate scopes.
- **Living coverage** finds solid examples of every named habitat. The actual stream and the selected factory must agree byte for byte on every static mesh at three levels. Three seeds, three layouts and four seasons also exercise the opening market.
- **Blender** consumes the actual GiantTree and TextureGeneration outputs. Near branches use joined collars. Lower details preserve one closed solid per axis. Each audit checks the expected component count, direction, volume and boundaries. Export and reimport must retain each directed triangle.
- **Continuity** uses player commands to earn flight, build, trade, repair, decline an assignment and sleep in a shelter. It reopens the slot through four seasons, returns to share a harvest and checks repeated actions. Rest accelerates calendar time.
- **Flight** follows the atlas bearing through Rimwatch into deeper forest, uses Recall at 10 km, then approaches another deck in crosswind and reloads there. The controller runs at 60 simulation steps per second. Camera and streaming selection run at 10 Hz. This measures neither GPU throughput nor a powered ascent.
- **Browser** checks the player-facing controls, saved changes, both adventure returns, portrait layout and old slots. The separate readback verifies one nonblank buffer per route. The [hardware protocol](NATIVE_4K.md) remains the release test.

If a check fails, put the first broken input, seed, address, day and source fingerprint in the spine. Repair the earliest owner. Repeat its consumers and the full batch under a fresh fingerprint. Keep unresolved review items visible.
