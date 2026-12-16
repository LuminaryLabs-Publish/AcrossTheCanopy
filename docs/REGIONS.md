# Across the Canopy · The open world

[Regional edition 2 · Living Forest, Sky and Civilizations](R08.md) covers the R08 build, depth controls, metal trade and qualification status.

[Play the open world](https://luminarylabs-publish.github.io/AcrossTheCanopy/?world=regions) or use the **Open world** sign in The Common Lift. WebGL2 is required. The two authored stories keep their own entry points and saves.

## A first journey

1. Press **M** and choose **North**. Launch with **G**, then hold **W**. The turquoise seeds rise in the strongest part of the updraft. The top sign shows the approaching deck and its distance.
2. Release W and hold **S** or **B** around 25 metres out. Allow extra room for a tailwind or a high approach. If you touch down on a span, walk the rest of the way. **R** returns to the last safe deck.
3. Open **Deck** with **E**. Take a spanner, mark a shelter and build it. Weak forks need another brace. A shelter makes rest free. Placing the marker reserves space without spending beams.
4. Fit the cargo frame, load a crate and take the lift down. Deliver to the next crew and refit your glider. The freight frame occupies the same back slot. A mill and a hoist share a belt. With the hoist stopped, a slower hand winch keeps the return route usable.
5. Ask the crew to sign the roll call and bring the reply back, or decline the request and continue travelling.

| In play | Controls |
| --- | --- |
| Walk and look | WASD, drag or arrow keys |
| Launch or fold | G or Glide. Space jumps, then opens the wings on a second press |
| Turn | A and D bank. Drag or use the arrows to steer |
| Trade speed for height | Shift dives, F pulls up, S or B applies airbrakes |
| On touch screens | Left pad moves and banks. Drag the scene to look. Hold Dive, Climb or Brake |
| Find a deck | M opens the atlas. Select a horizontal neighbour to face it |
| Accessibility | Menu offers reduced camera motion, mute and first person. V changes viewpoint |
| Stories | Menu links to The Common Lift and The Upward Signal |

## Authoring

**Regions** previews the axes of three vertical layers. Change the seed, arrangement, profile weights, opening, density, moisture, wind, maturity, bearing, disturbance, blend, depth bias or region size. Ratios are dimensionless, angles are degrees and world distances are metres. A weight of zero excludes a profile. Eight profiles are enabled initially. Eight starred profiles are experimental and share existing construction and ecology families.

The preview and game both call `makeConfig`, `siteAt` and `growStand`. The preview shows the initial growth state. The playable state advances over time. Use Undo for one edit or Revert for the loaded configuration. Export writes a versioned JSON recipe for the offline factory. Play recipe opens a separate browser save. Select a saved world and apply it to resume.

| Starting arrangement | At the origin | North | Below |
| --- | --- | --- | --- |
| Confluence | Braidwood | Skywells | Fungal Canopy |
| Deadwood | Fallen Canopy | Fungal Canopy | Hanging Forest |
| High sails | Windlands | Hanging Forest | Hollow Giants |

These examples use the initial weights and bearing. The paired openings, eastward transitions and their lower neighbours are control points in a single blended field. Travel continues horizontally and below the crowns. The generator owns no ground plane.

## Implementation and verification

The game owns the recipes under `source/src/regions`. The engine stays at the pinned NexusEngine 0.0.5 commit `0c393ff8d936af59ee330355c860f218b459503b`. Public wind and visibility services supply the wind curves and frustum tests. The product controls behaviour and content. NexusFactory works offline, and Blender reads the exact runtime vertex arrays.

| Plan | Production code | What to verify |
| --- | --- | --- |
| R01 A–C | atlas, chart, play | Restore opening settings, reopen the previous save, compare the day-one cutaway and the destination across each layout |
| R02 A–C | growth, growth-audit | Follow a rooted child through its pocket to a host. Check storm, catch, rot, fungal binding and loss of dependent wood |
| R03 A–C | timber, timber-wood, village, forest surface | Review junctions, moss, bark, fungal shelves, stepped foliage, atmospheric depth and silhouettes. Round-trip the structural wood in Blender |
| R04 A–C | soar-air, soar, routes, view, courier | Reverse wind, shade a rim, fly the glider, brake and walk the span both ways. Compare control with reduced motion |
| R05 A–C | trade-community, trade, village-motion | Change shifts and belt position. Verify one owner per tool and crate, real stock, vent repair, shelter and optional roll call |
| R06 A–C | stream, view, journey | Dive across signed octree roots, reverse and re-enter. Match the saved home, inventory, growth and production at the same clock tick |
| R07 A–C | regional tests, census, factory and Blender checks | Record controlled journeys, bounded residency, clean rebuild, software performance and remaining device checks |

One lattice owner covers 112 × 72 × 112 metres. Each signed cell owns its deck, north and east spans, and descent cables. The main saddle connects to an ancient trunk. Its deep anchor extends beyond the cell. Descendants have explicit local parents and cannot form cycles. Historical falls and a scheduled storm per site create a bounded succession model. The simulation supports tree axes, decks and bridge tops, with collision proxies for steep trunks and structures. Thin decorative twigs, cables and foliage have no blocking collider.

Only a sparse neighbourhood is loaded. A maximum of two close, eight intermediate and 32 distant sites are selected. The renderer retains the previous mesh until its replacement is ready. World positions stay in doubles and mesh coordinates are rebased away from the origin. The game stores a recipe, last docked address, clock, changed workshops, people-related choices and item ownership under `atc:regions:v1:`. Unloaded growth is regenerated by day. Unattended workshops settle against the same elapsed weather and shift intervals. Malformed saves stay protected. A reload returns to the last dock, including when interrupted during a lift.

## Reproduction

Run the tests and production build inside `source/` with the locked dependency installed. The standalone checks below start from the repository root. Use a scratch directory outside the checkout for generated evidence. The factory validation used the read-only NexusFactory ProceduralKit at `e26a5a80eb85a0102ad728d7552f23b72a9e22f1`.

```bash
cd source
npm ci
node --test --test-concurrency=1 test/*.test.js
npm run build -- --base=/AcrossTheCanopy/
cd ..
node scripts/region-census.mjs "$OUTPUT/census"
node scripts/region-factory.mjs "$NEXUS_FACTORY" > "$OUTPUT/manifest.json"
node scripts/region-factory.mjs "$NEXUS_FACTORY" "$RECIPE" > "$OUTPUT/recipe-manifest.json"
for layout in 0 1 2
do
  blender -b --factory-startup -t 4 --python-exit-code 1 -P scripts/region-timber-blender.py -- "$OUTPUT/wood" "$layout"
done
```

Inspect `window.__REGIONS__.snapshot()` for read-only game, streaming and rendering measurements. Use normal controls for journeys. Fixed-clock runs isolate behaviour. Measure frame pacing at wall-clock speed. GPU time is reported only when a non-disjoint timer sample exists.

## Recovery and release limits

The pre-regional baseline is `555fd0451e3d3e734190bf840d4a554915d14756`. To isolate the new mode, open the default route or `?story=signal`. To roll back an entire release, rebuild the prior commit and preserve all browser storage. The new namespace can be reopened when the regional build returns. Never clear a user's profile as a migration step.

The numerical census measures branch geometry, usable branch categories and host topology. Similar-looking silhouettes can remain distinct under those measures. Runtime weather, sway and shadows are assessed in the game. The exported meshes do not contain those effects. A software renderer supports functional inspection. Hardware frame pacing, physical touch devices and human art review remain separate acceptance checks.


## Regional build evidence · 15 December 2026

| Check | Observed result |
| --- | --- |
| Automated suite | 158 passed, 0 failed or skipped. Production build succeeded with the pinned engine |
| Generation | 8,192 stands, 4,470 distinct structural and traversal arrangements, zero invalid graphs. The eight initial contexts yielded 413, 425, 788, 521, 472, 861, 722 and 580 arrangements in profile order |
| Repeatability | Normal, reversed, shuffled, low detail and fresh runs produced the same digest. A second checkout reproduced it |
| Authoring | Changed the opening, restored it, switched to seed 424242 and confirmed the new active slot. The offline factory repeated 57 samples. Blender round-tripped all three structural models |
| Exploration | Four direct landings after adjusting updrafts near decks. Each run aimed north, launched from a deck and braked on approach |
| Construction and trade | The four builder runs finished a shelter. Four separate merchants delivered a crate to a lower deck. These were tested before final landing and editor adjustments |
| Saves | The complete settlement and equipment record compared equal immediately after reload with a spanner, shelter, lead and shipment. Time resumed on the next frame |
| Stories and controls | The Common Lift crossing reached Reedbank and survived reload. The Upward Signal opened. Emulated touch banking and portrait and landscape controls worked in Chromium |
| Residency | 72,000 simulation steps over 20 simulated minutes visited 475 addresses. Peak selected sites stayed at 42. This excludes rendering |
| Rendering | The wall-clock SwiftShader flight sample ended at 2 FPS with a 608 × 342 internal buffer. The desktop target of 60 FPS is unverified. Repeat on hardware and review unlabelled routes with human players before claiming qualification |

The census digest was `f1d2827f8213ffd1cd20cef10aaca7500ec9bb60aff71486b8148ff4eba1d6a0`. Browser checks used ordinary inputs and a controlled frame clock except for the timed flight. The four held-out seed and layout pairs were 310963/0, 746081/1, 504899/2 and 921461/0.
