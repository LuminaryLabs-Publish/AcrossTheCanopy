# Across the Canopy · The Underbough

Sandbox review of S01–S04 on seed 41731, Confluence. The ordinary game still opens in Braidwood. The cavern route lives in the regional game and uses its controller, glider, WebGL 2 renderer, camera and sound. It starts on a timber overlook 2,592 m below the crown. The route has no save slot. Returning to the overlook resets the pilot, while the world clock keeps advancing.

## Fly it

From `source`, run `npm run dev` with the pinned dependencies installed. Append `?caverns=1&seed=41731` to the local URL. Add `&quality=review` for a fixed 1,280-pixel-wide capture on a landscape screen.

1. Hold **Space** and face north. The prevailing current carries a fully deployed glider under the first bough. **G** toggles the glider for hands-free cruising.
2. Use **A/D** to bank and drag to aim. Look up at the arch where the two light shafts cross, then look below for the lower canopy. **Shift** dives, **F** pulls up, and **B** brakes.
3. **V** changes camera. **X** or **Section** shows a 10 km north–south slice through x = 0. The dot projects the pilot onto that plane. Green shows density, strokes follow decreasing density, gold traces the air boundary and brown marks intersecting wood. Toggle it off to continue looking around.
4. Continue north through the narrowing between root bundles. The North Vault opens at the far end of the passage. **R** or **Recall** returns to the overlook.

## What changed

| Stage | Implementation |
| --- | --- |
| S01 | Audited the pinned NexusEngine 0.0.5 procedural generation descriptors, wind field and visibility service alongside the region atlas, gyroid, octree, swept camera, stand generation and vertex pipeline. Atlas interpolation controls existing biome identities. The seeded-noise descriptor in the engine does not supply the continuous 3D samples needed here. |
| S02 | Added a bounded, seed-keyed field in `source/src/regions/caverns.js`. Quintic interpolation smooths lattice derivatives. Domain warping combines two scales of 3D value noise with the existing gyroid. World metre coordinates stay independent of mesh detail and camera rebasing. |
| S03 | Sample forest mass, density, density gradients and opening values. Reserve a margin for neighboring crowns. Empty stands suppress ordinary stems, colonies, settlements, deck collision, discoveries, skyline and light blockers. Sample the same field for local currents and atmospheric blending. |
| S04 | Connect a central volume to 16 peripheral chambers with spokes and an outer circuit. Thirteen overlapping groups of canopy limbs frame the main opening. Secondary roots, hanging strands, moss and luminous shelves provide scale. Side rooms have transverse arches. Wood sweeps, collision capsules and camera queries share their paths. Three mesh detail levels and a dedicated bough shader bound rendering work. |

## Reproduce the checks

Run from the repository root with Node 24 and the existing dependencies.

```sh
node scripts/cavern-census.mjs
cd source
node --test --test-concurrency=2 test/*.test.js
npm run build -- --base=/AcrossTheCanopy/
```

The [census](../.agent/evidence/caverns/census.json) searches a 10 km cube centered at (0, −2660, 0) on a 52 m lattice. Each accepted point must have a positive opening above 15 and pass an 18 m margin around modeled wood. Three additional samples check each new edge against wood. The 17 room centers are snapped to this lattice. This measures sampled connectivity. It does not establish a turn radius, a safe landing or a flown route to every room. The reported 7,243 m longitudinal opening includes the northern connection. The central chamber alone has nominal axes of 5,620 m longitudinally, 3,640 m laterally and 1,874 m vertically before warping.

See [browser evidence](../.agent/evidence/caverns/playback.json) for input, frame sampling, route length and build results. The contact model approximates large limbs. Leaves, strands and shelf decorations lack individual collision. The light shafts approximate scattering. Close inspection still shows polygonal surfaces and mesh detail transitions. Physical GPU performance, every peripheral route and seamless generation beyond this review region remain unqualified. This review ends at S04.

## Underbough Gardens preview

On seed 41731, press **V** on the overlook. Walk toward the right rail and look down to see the ferns and leaf veins. Recall and switch back to chase view before launching. Two supporting branches run along the overlook. Smaller decorative plants use the slope, material and moisture of the generated wood. A 2048 px sheet holds four plant cutouts. Broad leaves and petals use folded geometry. The wind shader displaces tips while stems stay attached. Reduced detail removes the smallest species, then drops the plant meshes entirely.

The [garden review](../.agent/evidence/caverns/gardens.json) supplements the earlier S04 playback. The census now includes the two forks. All 17 sampled chambers remain connected. The 210 second run is a simulation test. The new browser captures cover close inspection, takeoff and flight controls with controlled frame timing. The launch view still submits 426,107 triangles, including 89,378 for plants. The video cannot establish real-time frame rate. The plants remain decorative and some leaves intersect the rail. This work applies to the opt-in cavern region only.

## Great Skywells sandbox

Launch the regional game with `?wilds=1` or open Great-Skywells.html locally in a WebGL 2 browser. Default seed 41731 uses Confluence. This preview has storage disabled. Use 0 for Bell Market, 1 for the 1 km opening, 2 for 400 m, 3 for 50 m, 4 for the Underbough overlook, and 5 for an elevated panorama. V changes camera, drag steers, Shift dives, G toggles the glider and R recalls. Each shortcut moves the pilot in the same journey.

The seeded field warps horizontal coordinates at a 680 m scale and elevation at a 390 m scale. Up to eight neighboring sources blend wind, moisture, light, maturity, density, openness and foliage color. The 20 new profiles inherit growth habits and depth controls from the original 16. The editor still uses 16 ancestry weights. The influence increases between 550 and 1,350 metres from the starting area. Civic planning uses the underlying regional recipe. The Underbough remains a regional cluster of 17 linked chambers. That specific garden and its launch platform occur at one location.

Skywell widths are clear diameters. The reference wells are centered at (0, −2016), (4032, −2016) and (−4032, −2016) in x,z metres. Each extends from y=96 to y=−1632. Other wells use deterministic offsets, diameters and depths. Rim mesh and collision derive from shared branch paths. Decorative leaves have no individual collision.

Ordinary stands retain three near detail levels and the grouped forest pass. Rims have three levels based on distance to the opening and height. Beyond 1.3 km, nested groups use 240, 960 and 3,840 m sample spacing. Haze fades the horizon from 17 to 22.7 km. The high canopy view is approximate. Distant clusters can change shape when detail changes and the visual horizon does not imply object-level simulation at distance. The expanded skyline is restricted to the upper forest.

See [sandbox measurements](../.agent/evidence/caverns/wilds.json). Before promotion, check physical GPU pacing, test the transitions over longer routes, audit non-Braidwood towns against shaft exclusions, and replace distant stands with silhouettes derived from their exact near-field branches. The current browser captures use controlled timing.

## Canopy Ridges sandbox

The preview starts in flight at the largest opening. Press 5 for the upper skyline. Drag to look around or press 1 to return to the rim. The forest now follows a warped ridge field with separate height, crown and prevailing wind variation. A retained group takes its size from its world address. The three sampling intervals select which surrounding groups remain visible. A screen-door fade at 1,300 to 1,940 metres leaves the more distant forest visible through the transition.

The regression tests compare the same landmark mesh at nine signed tile positions across all three pitches and check geometry after a render-origin change. These tests concern the distant representation only. Near-field stands still have their own tree geometry. Individual groups may appear or disappear at tile transitions, and dithering may be visible. Timings in the offline review use a controlled clock on software rendering. Validate on a physical GPU before promotion.

## Adventure integration and wide crowns

This section supersedes the sandbox launch instructions above. Fresh adventures use the expanded geography, the opening at Bell Market and persistent storage. Existing city slots retain their original geography. Use [the expanded adventure](https://luminarylabs-publish.github.io/AcrossTheCanopy/?canopy=1) to start a separate slot with the expanded terrain. A [flight tour](https://luminarylabs-publish.github.io/AcrossTheCanopy/?wilds=1) is also available from the game menu. The tour retains the 0 through 5 shortcuts and never saves. The original cavern review is available at `?caverns=1`.

The upper forest spreads laterally at stand, rim and horizon distances. Rim crowns expand along the tangent and away from the shaft. The projected coverage probe runs with `node scripts/crown-coverage.mjs` from the repository root. It samples vertical projections every 8 metres over a 3.84 km square of the finest distant groups on seed 41731. It excludes ordinary stands, deliberate openings and airborne viewing angles. GPU frame pacing remains unqualified.

GitHub Pages builds source/ using the existing deployment workflow. The historical root snapshot does not represent the current Pages build.
