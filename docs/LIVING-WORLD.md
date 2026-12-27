# Living world

Open the main page to start in Braidwood. Walk six metres using WASD or the touch stick. Open Journal with J, fit the glider, launch with G and brake with S or B. Use R to return to the last landing. Free flight skips training. Journal also leads to the two existing adventures. The Deck and Craft menus keep the regional jobs, lifts, equipment, workshops and cargo routes.

A signal mast reduces cable time at either end of a route. The hanging nursery stores up to six bundles. Every third dawn contributes a crop according to the season and local moisture. A traveler can take the resin or share a crop to keep it affordable here. These projects consume real supplies and have rendered and collision geometry. The new orders are optional.

## World ownership

Edit source/data/ and source/production/ in this repository. Run from source/ with Node 24 and the pinned NexusEngine 0.0.7 dependency. Keep production output under the ignored evidence/ directory.

```text
data/planet.json + profiles.json + habitats.json + seasons.json + campaign.json
  AcrossTheCanopy.nexus
    Planet -> Campaign
    Planet -> Geometry -> Variation, LOD -> finishes and components
    Forest -> Biome -> Cohort, Airflow -> Atmosphere
    Settlement + Campaign + Cohort -> Community
    Region -> Optimization -> Streaming -> Validation -> WorldBuild
```

The browser executes Planet and Campaign with Sequence on living-world startup. The streaming code builds nearby cells from the same generators as the offline job. The offline graph has 38 child documents. Its root output includes assets, byte references, diagnostics, normalized inputs and the Engine revision. The lock binds the recipes, data and providers. A build replays before export and reads back every generated resource.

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

Use stable IDs. Dependencies refer to earlier records. Omitting choice accepts any recorded ending. Conditions include day, landings, delivered, masts, gardens, commissions and flight. A chapter can be paused or set aside. Each resolution stores one choice and day, charges inventory and grants its reward once. Keep prior choice keys readable when extending the graph.

## Recovery and checks

Each world key holds the seed, recipe, last landing, trade book, civic ledger and sparse changes. Previous worlds retain their own keys. Use `?living=1` to open the living edition alongside an existing volumetric save. Journal → Field notes and backups transfers the regional slot. Load validates the slot before replacement and asks before overwriting an existing world. Each adventure retains a separate device save. Its ending is imported when returning to a world that selected that adventure. A disabled storage provider limits play to this session. Back up before changing devices.

Use `node scripts/check-living-world.mjs http://127.0.0.1:4173/` from the repository root with Playwright and Chromium. The script uses a fresh context and paced software frames. Its screenshots check layout, visible actors, transitions and persisted projects. Timing and physical display qualification follow [the hardware protocol](NATIVE_4K.md). The root static snapshot is historical. CI builds from source/ for a separately authorized release.
