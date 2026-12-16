# The Common Lift

[Play](https://luminarylabs-publish.github.io/AcrossTheCanopy/?world=lift) · [Original adventure](https://luminarylabs-publish.github.io/AcrossTheCanopy/?story=signal) · [Editable assembly](../art/common-lift/Common-Lift.blend) · [Evidence](../.agent/evidence/common-lift/)

## First trip

At Stonewake press E, choose Meet crew, and talk to the rope-maker. Complete the first task and meet the rigging hand. Before leaving, gather three branchwood, two stones and six fibers. Walk the plank bridge up to Reedbank or press M to buy a cable ride. Take resin and cloth there. The freight mill in Brassmarket can build a lift kit from three wood, two stones, two ropes and a gear. Carry another gear and ore up to Ventworks. The final hearing at Crown Hall determines who can ride the line for free. The ending is saved. Keep exploring or use Menu to start a new expedition.

| Control | Action |
| --- | --- |
| WASD, Shift | Walk, run |
| Drag, left/right arrows, V | Aim, turn, switch perspective |
| Space | Jump and hold for gliding. Use the gold rings for lift. |
| E, M, R | Deck, routes, return to safe deck |
| N, I, C | Residents, pack, workshop |
| K, J, Esc | Skills, journal, menu or return |

The expedition saves in this browser at intervals and on actions, independently of The Upward Signal. A new game replaces the expedition after confirmation. Use desktop WebGL2. WASM fallback and capture mode retain the earlier adventure.

## World and systems

| Community | Technology and power | Public work |
| --- | --- | --- |
| Stonewake | Flint, rope, makeshift sling homes beneath toll houses | Roof the sling houses |
| Reedbank | Tenant gardens and textile looms | Open an orchard |
| Brassmarket | Freight rights, mills and standardized parts | Buy back the line |
| Ventworks | Steam pressure and regulated updrafts | Install vanes |
| Crown Hall | Optical signals and inherited transit rights | Found a lens school |

Each place has an essential trade. Household class affects the housing and access stories that residents tell. The player's standing changes through public service, reducing fares and increasing delivery pay. Crew shifts rotate after rest while witnesses remain available. The five resident registers generate 1,000 records each on demand. Only nearby crews have bodies. Travel between unconnected decks uses a station menu. Four bridges form a continuous climbing route. The direct return uses the line or free flight.

The game composes a Nexus product service with runtime data and persistence. Gameplay logic is under source/src/world. The renderer consumes that state. Four physical crossings use the flight solver for acceptance. Crew assignments and materials are validated against actual people, stock and crafting rules. A separate public-world save key avoids replacing original story saves.

## Rebuild and review

Use npm ci then npm run snapshot inside source. Build Pages with npm run build -- --base=/AcrossTheCanopy/ using default dist. Run from the repository root with the NexusFactory ProceduralKit checkout at e26a5a80eb85a0102ad728d7552f23b72a9e22f1 and Blender 5.3.1.

```sh
node scripts/lift-factory.mjs ../NexusFactory /tmp/atc-art
blender -b -t 2 --factory-startup --python-exit-code 1 -P scripts/lift-blender.py -- /tmp/atc-art
```

The factory repeats 15 recipes, comparing mesh hashes. The Blender file is an inspection assembly of the game geometry with basic material slots. Browser shading and motion remain runtime code. The Nex map describes the work breakdown. Results are recorded in the spine and evidence directory. The visual passes cover three generator families, with paired views of each settlement and representative actors. No claim of individual manual review of every possible seed.

## Scope and limits

This is a bounded open exploration chapter with two endings, repeatable freight and five community improvements. The world master informed the mobility and class model. Settlement names, specific technologies and quest details are game proposals implemented for this chapter. The larger 12-region plan remains open. The background forest is scenery. Workshops and rooms use menus. Buildings have no authored interiors or dedicated collision meshes. The population is a deterministic roster with rotating crews, without continuous individual simulation. Geometry is stylized, with shared house silhouettes and compact faces. The trunk has 225 growth intervals. Its attachments are joined by intersection. Physical GPU, XR, play length and production art approval remain unqualified.

## Wave 1 local build

Use the build in `source/dist` for this revision. The previous repository-root snapshot remains unchanged. The dependency in `source/package.json` and its lockfile is NexusEngine 0.0.5 at `0c393ff8d936af59ee330355c860f218b459503b`.

* Open **Market** on a deck to barter local goods for imports. At Stonewake on the first day, gather three forest fibers for one sunfruit. Each crew trades once per shift. Rest to change the order. Complete three trades at the same site to open a second stall and reduce that site's material charge by one, down to a minimum of one. The offer changes with the shift. Existing sales, quests, fares and public works remain separate.
* Hold **F** beside the launch ladder to climb. Hold **Shift** to climb faster. The boards above the ladder support a standing launch. Jump with **Space** and keep holding it to glide, then hold **B** to slow your approach. Reversing direction costs altitude. The flight deck preserves your last safe settlement for **R** recovery. The continuous bridges and cable stations still serve all five decks.
* Each completed public work adds fruit to the local tree. Market expansions and public works persist in the existing expedition save. Earlier saves start with empty trade histories. The story at `?story=signal` retains its own save.

Rebuild the market assets from the game repository root with Blender 4.3.2. Substitute an existing absolute directory for the evidence destination.

```sh
blender -b -t 2 --factory-startup --python-exit-code 1 -P scripts/market.py -- /absolute/evidence/directory
```

The exporter saves `Market.blend` there and writes the runtime mesh module in `source/src/world`. It checks that the remeshed wood is one connected manifold before exporting. The scene places these trees on settlement decks and support limbs. The giant tree's trunk and limbs still use separate intersecting tubes with centreline attachments and flared collars. The renderer varies material response with elevation and moisture. No collision meshes were added for the decorative trees or stalls. The launch boards and ladders have traversal logic. No physical GPU, mobile or XR qualification is implied.

## M02 candidate, private sandbox

Use the editable source directory. Run npm run validate, then serve the resulting dist directory at the root or at a nested path with a trailing slash. Keep the engine pinned at 0c393ff8d936af59ee330355c860f218b459503b. The earlier root snapshot is retained for comparison.

- Open Menu and Settings to select touch controls, larger reading size, high contrast, reduced motion, status transparency and independent wind, action and mute options. Settings use a separate atc-options key. Keyboard and touch share the same fixed-step controls. Drag the scene to turn. Push to the outside of the pad to run. Hold Climb at the east tower. Hold Glide to launch and Brake to slow a descent. Rescue returns to your last safe deck.
- In Deck, accept freight for the named receiver. Gather at least one unit. Use the normal carry method, reserve the outside strap and four extra weight, or send it for three coins. The loose method consumes one item on delivery. A strap or cable removes the unit at dispatch and carries it separately. Unload or cancel at the dispatch deck to reclaim reserved goods and unused fare. Delivery is still confirmed in person on the receiving deck. File saved receipts from Deck, Journal or Pack.
- From Stonewake follow lamps west past the striped awning. Walk back uphill or recover. Ask a local about the knot. The repair does not change the eleven-task order.
- The Common Lift needs WebGL2. The Upward Signal remains separate at ?story=signal with its own saves.

### Reproduce the market bake

From the checkout root, supply an absolute output directory that already exists. The Blender command rewrites the baked market-mesh.js. The blend file retains the authored meshes on separate offsets. Export precedes the layout offsets. The verification command reads the same arrays as scene.js, writes binaries to the audit directory and compares two generations per seed. Replace --verify with a NexusFactory checkout path to use the external ProceduralKit registry.

```sh
blender -b -t 2 --factory-startup --python-exit-code 1 -P scripts/market.py -- "$OUTPUT"
node scripts/lift-factory.mjs --verify "$OUTPUT/recipes"
```
