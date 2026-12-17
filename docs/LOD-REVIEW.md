# Canopy LOD engineering candidate

Base 981e593. The downloadable HTML starts in the isolated flight tour. Press 1, 2 or 3 for shafts, 4 for the overlook, 5 for the skyline and 0 for Bell Market. Use the menu to return to the adventure. The site build retains the normal adventure entry.

## Geometry and streaming

L01–L03. The 200-triangle fallback skipped all lateral limbs on braided trees. The cavern and rim passes sampled every second or fourth point. In expanded worlds the coarse timber path now retains the principal branches and uses maximum chord and radius error to select intermediate samples. Cavern and rim sweeps keep their centerlines. Fine twigs, vines and decorative foliage may still simplify.

L04–L06. Each captured section uses the generated level-zero timber mesh for a grove, including its overlapping trees. An orthographic pass stores color, occupancy and depth from eight azimuths and two poles. Cards reconstruct depth with three sampling iterations, try a second direction for missing surfaces, and write fragment depth. Interleaved screen coverage transitions between representations. The flight reserve prioritizes upcoming grove addresses. The existing multi-kilometre background still uses grouped geometry. Buildings and fungi retain separate passes.

L07–L09. Adjacent ancient leaders within a stand divide horizontal space by radius. Existing broad rim crowns retain the clear shaft. Wind offsets nine light transmission samples along the view ray. Downward rays inside a well attenuate toward near-black. Physical depth, flight, chamber routes and collision remain unchanged.

L10. One capture per frame at most. The per-renderer cache holds up to 48 day-specific atlases of ten 96-square RGBA8 views, about 16.9 MiB of texture payload. Old textures are deleted on eviction. The cache is memory-only. Capture cost and frame pacing require hardware measurement.

## Review limits

The checks exercise code paths and geometry invariants. They do not certify pixel agreement or perceptual smoothness. Orthographic captures only store the first surface, and disocclusion holes, angle switches, or dither can be visible. Crowns across stand boundaries and the horizon outside streamed grove coverage remain approximate. No visual sign-off or hardware benchmark is implied.

## L11–L14 volumetric geography

This sandbox candidate includes the prior LOD work. Open Canopy-Volume.html and press 6 to glide through natural open air at 1,500 m below the crown on seed 41731. The shortcut searches generated groves for a clear run. With other seeds it falls back to the central Skywell if no run is found. The normal adventure remains available via Menu. Tour progress is temporary.

New wilds recipes opt into volumetric:true. Existing world keys retain their original generation path. No save migration. All 36 habitat profiles participate in the warped XYZ interpolation. A 19.5 km climate field and regional variation in patch size feed habitat weights, landscape and grove density, lighting, wind and plant growth. Fine leaf and fungus details use world coordinates. The civilization field represents suitability only. Civic planning retains the original foundation and address scheme.

Chambers, narrow slots, chimneys and passages use a continuous field sampled at grove anchors. Empty groves are excluded from the existing geometry and contact systems. This limits resolution to the grove spacing, and the new openings have no dedicated continuous wall mesh. Existing Underbough paths and shaft structures remain separate. Water is a moisture and appearance signal. This does not add a flooding simulation or new wildlife, crafting or economic systems.

Run node --test --test-concurrency=3 test/*.test.js from source, then CANOPY_VOLUME=1 node --test test/region-wilds.test.js for the opt-in flight and save checks. Route counts in vtests.log are dominant habitat changes sampled every 25 m. They do not measure perceived discovery cadence. Browser logs use a controlled clock and software WebGL 2. Hardware performance, artwork, pacing, and exhaustive seed coverage remain unqualified.

## V01–V14 crown review

Open Canopy-Crowns.html directly in a WebGL 2 browser. The initial flight is the 1 km Skywell. Press 2 for the 400 m well, 3 for 50 m, 4 for Underbough, 5 for the horizon, 6 for the natural cavern or 0 for the market.

V01–V06. The Skywell rim uses lobed shells and overlapping branch clusters with separate centres along and across the rim. The near pass adds secondary lobes and folded sprays. World-space triplanar detail and close leaf veins replace single-direction streaks. The far skyline gets fuller upper and lower silhouettes.

V07–V11. Curved buttress flutes follow the collision skeleton. Forks, vines and secondary growth use the same batches as the rim or existing plant pass. Wind deforms the foliage. Backlighting, distance haze, depth absorption and darkening along the interior of a Skywell use the existing shader paths. Collision axes, world addresses and progression data are unchanged. New fine foliage and flutes are decorative.

V12–V14. Rim levels share main and satellite lobe centres and differ in tessellation. The near plant pass samples world coordinates before rebasing, avoiding a full mesh copy. A small hysteresis band reduces detail switching. Test region-crowns checks lobe retention, finite values, shaft clearance and uncompressed vertex payload for the seven rim rows. These numbers exclude fronds, textures, other scene geometry and GPU time. Browser tests cover a controlled clock on Chromium SwiftShader. Hardware frame rates and artistic approval remain open.

## S05–S20 structural continuity

This revision includes the recovered L01–L14 and V01–V14 game source. The deployment entry remains source/index.html built by Vite with base /AcrossTheCanopy/. The tracked root snapshot is separate. Regenerate locally with npm run snapshot in source. No workflow or dependency update is required.

- S05–S10. The growth factory can evaluate the two upper leaders of the primary tree directly. The distant block shares the full trunk stations, leader parents, tips and paired stems. Indexed triangles replace the crossed strips. Every address in a requested block is considered. Existing empty sites stay open. Midrange meshes retain twig parents and lateral crowns.
- S11–S14. The far arch mesh keeps roots. Rim forks retain endpoints. Low fungal detail uses closed fans attached to the stem. Ward geometry follows deck sockets, signed neighbor spans and paired lift cables. Distant buildings are still simplified.
- S15–S19. There are ten projected distance bands feeding existing mesh, block, card and regional render paths. These share three local mesh detail settings. Forward captures extend to 1.54 km and include static fungi and occupied decks. Regional cards capture grouped silhouettes from real grove addresses. The outer horizon samples nested addresses rather than inventing peaks. The depth atlas is capped at 64 records and one capture per frame. Origin changes translate ready buffers.
- S20. Run node --test --test-concurrency=3 test/*.test.js, CANOPY_VOLUME=1 node --test test/region-wilds.test.js, npm run verify:wasm and npm run build -- --base=/AcrossTheCanopy/ from source. Two old synthetic horizon assertions were replaced with actual occupied-site and terminal-height checks. The previous expectation of 330 m of artificial height variation is incompatible with exact tree heights. Empty addresses have no drawable peak.

Coverage limits. The geometry masks are orthographic 128-square occupancy tests on three groves from two directions. They do not certify every camera, seed, GPU, impostor or streaming transition. The structural fallback samples fewer addresses at extreme distances. More visible structural geometry costs memory. On seed 41731 at (0,96,0) the settled full-quality distantForest buffers alone increased from 10,493,760 to 36,363,608 bytes compared with Crowns. This includes index buffers and excludes near geometry and textures. No physical GPU performance qualification is claimed.
