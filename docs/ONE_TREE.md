# Across the Canopy · One tree

The player starts high on the tree. Follow the gold edges down or click a landing. The seven original route markers remain. A loop around the bole leaves the Hanging Rows. At the market, open the crew lock to access the descent line and the outer walking switchback. Make the choice before walking back up or riding the lift. A saved return can be explored on foot.

## What the game owns

Run `node scripts/prepare-canopy.mjs` from the repository root to regenerate the tree data. The reviewed GLB stays in the authoring directory. The extractor checks its SHA before using its exact ring topology. It recovers a tapered 82 m trunk, ten buttresses, 48 limbs and 48 crown placements. The runtime uses simplified curved sections and clustered foliage. The original leaf cards, mesh normals and textures are not the runtime art. Additional load-bearing branches fit the five existing story locations. The seven journey IDs, two endings and save schema remain stable.

The playable surfaces are the marked bough paths, ramps, decks and landings. A downward multi-ray query chooses reachable support. The render boxes and support boxes share transforms. Both keyboard and assisted movement validate travel against this geometry. Guided traversal still samples the route for its intended position. The player uses overlapping sphere probes along its height. Trunk and limb proxies are approximate. This does not establish continuous rigid-body capsule simulation or free climbing on every visible surface.

The 2,300 seeded scenery records remain in 96-unit draw batches. Near and far representations share IDs and use transition hysteresis. Scene resources are retained in a bounded cache for the slice. The 100-unit metadata tags, 128-unit world grid and 4-unit guidance cells serve separate purposes. Walkability comes from the local 3D support volumes. No world-grid elevation is used to ground the player.

The horizon is a continuous directional backdrop, with seeded receding tree silhouettes and parallax layers below the walkable world. It fills transparent world pixels before HUD composition. Looking down reveals more forest and atmospheric depth. Falling below the playable band triggers recovery. The forest outside this tree is scenery.

## Integration and validation

Use the exact engine revision in source/package.json. Engine main at ab9870ee lacks the required public sweep entry. The 0.0.5 development revision cb61b578 still declares package version 0.0.4. Reconcile the dependency with the released engine only after confirming those exports. The game imports no NexusEngine-Kits package. Both the worker and deterministic replay use Core NexusGL. Six reference frame hashes cover the retired local execution provider.

From source, run `npm ci`, `npm run validate`, `npm run verify:wasm` and `npm run snapshot`. The test suite covers the rotated recipe, gated route, both glide landings, invalid save recovery, keyboard round trip, both story endings via session actions, camera corner and horizon seam. The scripted replay drives poses separately. Browser captures use the real build, with saved test positions for inspection. See [browser evidence](../.agent/evidence/one-tree/) and [replay](../.agent/evidence/wasm-migration-proof.json).

## Read-only review of NexusEngine-Kits at d824620b

| Entry | Evidence | Decision |
|---|---|---|
| Camera Collision | The factory resolves to camera-occlusion-kit. The terrain probe raised the camera from Y 1 to 2.13. Height sampling cannot disambiguate multiple layers at one XZ. | Use Core sweeps here. Preserve the staged terrain policy pending consumer review. |
| Forest Placement | A seed 41731 test moved a two-point route from X 0 to X 25. The snapshot stayed identical because invalidation checks route length. | Keep game-owned stands. Flag route invalidation for repair before reuse. |
| Procedural Object Body | The descriptor serialized the object identity and recipe. It supplies no branch curve generation. | Use Core object transforms and game-owned authored data. Review metadata preservation before migration. |
| Procedural Object Material | The material descriptor round-tripped. The live scene already uses Core Material and NexusGL. | Retain the staged schema for external readers pending lossless mapping. |
| Procedural Object Capture Profile | The serialized profile includes views, pivots and atlas configuration. | Keep atlas baking separate from runtime camera policy. |
| Procedural Object LOD | Empty sources were rejected. Two valid sources produced a distance selection descriptor with default hysteresis zero. | Use the existing game thresholds. Compare switch behavior before moving any shared policy. |

Six reviewed. No public exports removed, promoted or added. External consumer coverage remains open. The performance target is 30 presented FPS at 1024×576. Final art, full browser story qualification, physical GPU and headset performance remain open.

## Browser measurements

[Timing samples](../.agent/evidence/one-tree/browser.json) from one 60 second trial per workload in headless Chromium at 1024×576 internal resolution. The WASM worker missed the 30 FPS target in both trials. M05 remains open.

| Station workload | Estimated FPS | Median interval | p95 interval |
|---|---:|---:|---:|
| still | 5.96 | 158.3 ms | 259.4 ms |
| orbit | 4.54 | 203.3 ms | 356.3 ms |
