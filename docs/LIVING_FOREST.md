# Living Forest

WebGL2 draws the environment beneath the bitmap HUD. The existing game session owns story, traversal, saves, camera and picking. Add `?renderer=wasm` for the 2,300-tree reference scene. No engine pin or deployment configuration changed.

[Before](../.agent/evidence/living-forest/beforestill.webp) · [After](../.agent/evidence/living-forest/afterstill.webp) · [Trunk](../.agent/evidence/living-forest/local-trunk.webp) · [Market](../.agent/evidence/living-forest/local-market.webp) · [Lower station](../.agent/evidence/living-forest/local-lower.webp) · [Blender](../.agent/evidence/living-forest/tree.webp)

## Reproduce

From source, run `npm ci`, `npm run snapshot` and `npm run build -- --base=/AcrossTheCanopy/`. Serve source/dist at /AcrossTheCanopy/. Keep the default dist path as Vite copies the NexusGL artifacts there. Test E, Space, V, W, save, reset and load. Inspect `__ACROSS_THE_CANOPY__.getPerformanceSnapshot().provider` in the browser.

After `npm ci` in `source`, run the exporter from the repository root. The optional `--4k` map bake uses ImageMagick convert. The inspection scene needs Blender 5.3.1.

```sh
node scripts/forest-factory.mjs /tmp/living-forest --4k
blender -b --factory-startup --python-exit-code 1 -P scripts/forest-blender.py -- /tmp/living-forest
```

The game registers its tree and habitat operations with Engine Sequence. Both runs must agree for each of ten requests. Keep the blend file beside the four generated maps. The runtime starts with coarse local maps and streams a 4096-pixel bark pair in [native mode](NATIVE_4K.md). Optional offline maps are 4096 pixels per side. Roughness is shader driven and runtime occlusion uses normal texture alpha.

## Shared goals and evidence

[Evidence folder](../.agent/evidence/living-forest/) includes Nex goal map, generation hashes, raw timings, browser checks and WASM replay. Source modules live under source/src/forest.

| Goal | Implementation | Review |
| --- | --- | --- |
| LF1 | Transported rings, tapered branches, roots and authored skeleton | Deterministic geometry, normals, UVs and budgets. Intersecting branch collars are not a watertight union. |
| LF2 | Folded leaves, clustered sprays, moss and vines | Replaced triangular crowns and reviewed route images. Individual contacts still need exhaustive checking. |
| LF3 | Seeded cells, hidden height field and route exclusions | Start sightline cleared. Decorative trees never change traversal collision. |
| LF4 | Bark, normal detail, occlusion, specular response, wind and haze | Reviewed daylight renders. Story props retain greybox colors. |
| LF5 | Five detail tiers, culling, instancing and panorama | Inspect counts separately from visible pixels. |

## Performance qualification

Baseline a1e35eef and candidate in sandbox Chromium at 1280×720. Sample for six seconds stationary then six seconds with drag look. Median of reported FPS samples follows. Different internal resolutions and rolling windows make this directional. Rows store timestamp, session frame, completed frame, render duration, FPS and yaw. WebGL submission time excludes GPU completion.

| Renderer | Internal resolution | Still | Moving |
| --- | --- | ---: | ---: |
| NexusGL WASM | 1024×576 | 3 | 3 |
| WebGL2 SwiftShader | 576×324 | 16 | 15 |

At spawn 46,515 trees populate the streamed window. 34,651 contribute to a panoramic bake and 10,172 fall within the horizontal sector before occlusion. 73 nearer trees were submitted separately. These counts do not prove 10,000 individually visible trees. The software test missed 30 and 60 FPS. Repeat on named hardware and measure sustained frame pacing, memory, transitions and visibility before qualification. Quest 2 at 72 FPS remains a future check.
