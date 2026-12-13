# The Common Lift

[Play](https://luminarylabs-publish.github.io/AcrossTheCanopy/) · [Original adventure](https://luminarylabs-publish.github.io/AcrossTheCanopy/?story=signal) · [Editable assembly](../art/common-lift/Common-Lift.blend) · [Evidence](../.agent/evidence/common-lift/)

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
