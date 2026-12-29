# Across the Canopy at native 4K

See [Bell Market turns and the Skywell jump](MARKET-AND-JUMP.md) for earlier memory tradeoffs and timing failures. The latest [Monarch 0.0.9 comparison](../.agent/evidence/monarch-009.md) covers seven timed routes and five matched camera positions.

See the [frame pacing comparison](FRAME-PACING.md) for the paired flight and Bell Market timings, tracked memory costs and remaining qualification work.

The goal is a visible 3840 × 2160 WebGL2 playfield at 60 frames per second, with no resolution scaling or generated frames. This is a qualification target. Full-speed hardware traces, long-run memory, motion review and art approval are outstanding. The repository-root snapshot and hosted release have their own deployment history.

## Build the game

Use Node 24 and a clean checkout with access to the Engine repository. From the repository root, run the following commands.

```sh
cd source
npm ci
npm run validate
npm run factory -- --check
npm run preview -- --port 4173 --strictPort
```

Open the preview full-screen at 3840 × 2160 physical pixels. Use the query for the desired experience.

| Query | View |
| --- | --- |
| `?quality=4k` | Play the regional world with existing saves |
| `?quality=4k&wilds=1&vista=city` | Isolated settlement |
| `?quality=4k&wilds=1` | Isolated flight route |
| `?quality=4k&caverns=1` | Deep forest |
| `?quality=4k&world=lift` | The Common Lift |
| `?quality=4k&story=signal` | The Upward Signal |

The fixed preset also activates by default on supported hardware when the initial playfield is at least UHD. A smaller browser can display the fixed buffer at a reduced size. That cannot pass hardware qualification. `?quality=cinema` uses the post-processing path at window size for diagnostics. `?quality=low` selects the earlier adaptive renderer. The story retains its NexusGL WASM fallback.

Native mode uses two sun shadow volumes, a mipmapped environment probe, microfacet lighting with surface-specific roughness, normal detail, foliage transmission, atmospheric extinction, exposure, tone mapping and camera-reprojected temporal AA. Its scene color and two history textures are RGBA16F with a full-size depth attachment. History is invalidated on camera cuts or an origin change. The existing art uses an extended sRGB interface. Lighting in the material paths is linearized and highlights roll off at presentation. Transparent foliage, motion, shadow stability, fine details and close-up art still need visual review. The analytic environment and camera reprojection do not supply dynamic reflections or per-object velocity buffers.

The worker prepares bark up to 4096 and leaf maps up to 2048 with full mip chains. Projected section distance selects 1K, 2K or 4K bark at 116 m and 32 m with hysteresis. The sampler eases one level over 12 frames. BC1 applies to bark albedo when available. A complete 1K pair survives eviction. Flight keeps the fine pair available. After 150 distant grounded frames it can be released. Texture transfers are bounded at 4 MiB per step. The cell worker queues up to two cell replacements plus one depth-card bake. A 64 MiB CPU cache keeps recently hidden horizon tiles through camera turns. Changing the origin clears those hidden tiles. One oversize mesh cell can be admitted on its own. Record its actual cost before reducing the budget or adding more detail.

## Produce and replay a region

The game pins [Monarch 0.0.9](https://github.com/LuminaryLabs-Dev/NexusEngine/tree/c4820cd95900292ed1a704b8fbbc41e8580e0e51). This commit reports package version 0.0.8. The lockfile and runtime commit identify the installed revision.

`source/production/AcrossTheCanopy.nexus` composes 56 versioned child documents. The game registers its operations with `defineRuntimeKit` and executes through `engine.n.sequence`. Shared foundations feed natural and manufactured components, then complete assets, the region and production checks. Some components produce dimensions, material bindings or placement data consumed by the larger assemblies. The graph builds a selected cell. The browser uses the same cell mesh producers during streaming. No other factory checkout is required.

From the repository root, use an empty scratch directory for each export.

```sh
node source/production/world.mjs /tmp/atc-region
node scripts/region-factory.mjs > /tmp/atc-census.json
node scripts/forest-factory.mjs /tmp/atc-forest
node scripts/lift-factory.mjs /tmp/atc-lift
```

An optional second argument to `world.mjs` is a JSON job. The default has seed 41731, day 1, address `[0,0,0]`, map size 256 and the version 2 living city and wilderness recipe. Supported map sides are 64, 256, 1024, 2048 and 4096. A solid grove is required for geometry. Review the execution lock, receipt and `world.json`. Content-addressed binaries contain interleaved float32 mesh vertices or texture bytes. Engine replay rebuilds the data and compares outputs. The exporter reopens each binary and checks its SHA-256 and the JSON payloads. Screen-space impostors are captured in the live renderer. The census varies layout, biome and depth with small maps, so it checks coverage independently of the high-resolution bake.

## Qualify a release candidate

Run the built preview above. Use a second terminal at the repository root with Playwright available and Chrome installed. If needed set `PLAYWRIGHT_MODULE` to the absolute module URL for Playwright and `CHROME_PATH` to the browser executable. Use an isolated browser and a unique output directory per GPU.

```sh
node scripts/qualify-4k.mjs http://127.0.0.1:4173/ evidence/native-4k
```

For a short GPU diagnostic on a smaller display, append `--probe` to that command. It requests a headless hardware context, warms for three seconds after texture residency and measures five 18-second scenes and a 30-second flight. The pilot switches views every ten seconds during this flight. The full release route uses fifteen-second intervals. The diagnostic records its own timing result but always leaves the release flag false. See the [evidence summary](../.agent/evidence/native-4k.json).

The runner compares the live game fingerprint with the source and lockfile. It records the revision, CPU, memory, graphics renderer, display and browser. It uses fresh browser storage, waits for the large material to become resident and warms each route. It repeats six 120-second routes three times, then flies for 30 minutes through the existing review vistas. The last route uses actual keyboard controls to cross cells and change views. Each run writes frame data, a full-size playfield PNG and a rolling `report.json`. The `--smoke` mode caps software graphics at three submissions to check allocation and readback. Its times have no performance significance. It always leaves qualification false. `SMOKE_ROUTE` optionally limits that diagnostic to settlement, flight, cavern, lift, storyNormal or signal. The two Signal routes cover the standard player view and scripted camera separately.

Use `--readback` to inspect a single full-size framebuffer on each route without collecting timings. This mode checks the build, graphics errors, size, color variation and context state. It cannot qualify a device. See [the living world checks](LIVING-WORLD.md#repeat-the-production-checks) for the complementary player and factory tests.

Require all routes to complete visibly at 1:1 scale with at least 60 FPS on average, at least 55 FPS for the slowest 1% of frames, GPU p99 at or below 16.67 ms and sufficient distinct timer results. The 55 FPS low and 128 MiB retained-heap growth limit are proposed engineering checks. Inspect the frame trace, GPU memory and streaming stalls even when these pass. Heap data alone cannot certify stable VRAM. Treat unavailable timer data, CPU rasterization, resolution mismatches, shader errors and missing fast flight as failed qualification. The 16.67 ms envelope allocates 3.5 ms to geometry, 2.5 ms to shadows, 4 ms to lighting, 2 ms to atmosphere and 2 ms to post-processing. Whole-frame timers measure the total. Use a GPU profiler to check each allocation separately.

On an RTX 4080 Super with a Ryzen 7 7800X3D and 32 GB RAM, then on a second AMD machine, disable driver scaling and frame interpolation, confirm the active display mode and document the driver. Compare matched views and capture motion separately from timed runs. Check all 16 profiles, deck and flight clearances, story choices, save restoration, wind transitions, temporal ghosting, hidden ground and sustained travel before visual sign-off. Software captures or passing unit tests alone do not establish 4K60 or final art approval.

## Results from development

The [diagnostic record](../.agent/evidence/native-4k.json) contains the source fingerprints and route measurements. A headless RTX 4070 SUPER rendered 3840 × 2160 RGBA16F on a host set to 2560 × 1440. These short probes measure distinct frame submissions. A physical 4K display and sustained hardware runs are still required.

| View | Average FPS | Slowest 1% FPS | GPU p99 in ms |
| --- | ---: | ---: | ---: |
| Settlement turn | 59.93 | 31.45 | 9.85 |
| Glider with two view changes | 59.34 | 21.17 | 7.95 |
| Common Lift | 60.05 | 36.29 | 6.73 |
| Cavern | 60.04 | 42.85 | 5.97 |
| Upward Signal player view | 48.73 | 23.89 | 7.28 |
| Upward Signal scripted view | 45.46 | 24.28 | 7.96 |

The first four measurements followed the streaming change. The final two followed the story-specific cache change. The settlement originally averaged 32.48 FPS. Moving preview construction to the worker lowered median CPU submission time from 17.17 to 1.11 ms. The glider test visited four sites and reached a worst frame of 228 ms. Two deliberate review-camera jumps make it important to measure continuous traversal separately. The scripted view varied across runs. No measured route met the low-FPS target.

All 262 tests passed and the production build completed. The version 2 export at seed 41731, day 1 and address `[0,0,0]` reproduced 23 binary resources with matching hashes at map size 4096. The census matched on 114 jobs across 16 profiles. Comparisons against the earlier game source at `403e96b` matched 12 synthetic story payloads, one Lift restore, 18 regional saves, 108 solid terrain records and the authored locations, routes and object identities. Three fallback runs reached the same ending and capture state. The timing-dependent HUD means final-frame hashes can differ.
