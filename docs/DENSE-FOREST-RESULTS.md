# Dense forest verification

**Native 4K60 remains open.** Chrome 159.0.8154.113 on an RTX 4070 SUPER and Core i9-14900K rendered all seven cases with 3840 × 2160 buffers, native temporal resolution and hardware GPU timing. The physical display was 2560 × 1440 at 60 Hz. The headless viewport requested UHD. This is one diagnostic sample per route, without the repeated physical display trials or 30-minute endurance test.

The measured game content digest is `7ead265fd416640663f590806935f2124e45148b939c7c6f588b48ebfd9beb41`. The probe ran on `ad90a638d623` plus the local horizon and favicon edits. Recompute the digest from the checked-out `source` directory with `node --input-type=module -e "import {buildId} from './build-id.mjs'; console.log(buildId())"`. The independent test tools and these notes are outside that digest. The engine remained at `7f5f0125d267c2b42e067b9f914b9d0c8bec60b3`.

| Workload | FPS | 1% low | Frame p99 ms | GPU p99 ms | Worst frame ms | Stream stalls |
|---|---:|---:|---:|---:|---:|---:|
| Settlement | 59.88 | 30.46 | 28.60 | 10.28 | 44.90 | 23 |
| Banked flight | 59.59 | 25.19 | 25.60 | 7.97 | 135.80 | 16 |
| Cavern | 60.00 | 46.45 | 20.20 | 6.19 | 25.50 | 0 |
| Common Lift | 60.00 | 37.80 | 22.30 | 6.81 | 33.20 | 0 |
| Upward Signal | 44.37 | 25.14 | 36.90 | 8.38 | 43.80 | 0 |
| Signal capture | 44.03 | 23.80 | 39.60 | 8.24 | 46.80 | 0 |
| Skywell escape | 59.27 | 19.26 | 27.90 | 14.15 | 255.70 | 3 |

Each route ran 18 seconds except flight, which ran 30 seconds. The flight script deliberately changes viewpoints at 10 and 20 seconds. The game records a stream stall when a frame exceeds 25 ms during streaming work. Correlation does not establish which operation caused the delay. The full release gate requires at least 60 FPS, a 1% low of at least 55 FPS, enough GPU samples, GPU p99 at or under 16.67 ms and the other checks in `scripts/frame-criteria.mjs`.

## What changed during measurement

The initial game probe at `db171c374af9` showed a 352.80 ms worst flight frame. The first canopy version reached 354.10 ms. Both had a peak of 78,586,320 bytes in the game geometry counter. These earlier runs included missing browser icon errors. The first game checkout used Windows line endings. Treat these figures as diagnostics, without inferring a controlled speedup.

After discarding departing cells before translating coordinates, translating only surviving scenery and preparing cold horizon tiles in worker batches, the final peak was 18,562,320 bytes. The longest frame was 135.80 ms. Those geometry bytes include CPU generation and copies, not just GPU transfers. Individual rim meshes and full parent-to-child swaps can still exceed the 4 MiB target. At the opening-to-settlement transition, the slowest frame lasted 255.7 ms with 43,297,920 geometry bytes at 4.38 seconds into the sample. The separate section stream stayed within its cap. No browser or WebGL errors were reported in the final seven runs.

## Next work

1. In AcrossTheCanopy, time rim generation, actor updates, physics, buffer copies and submission separately around viewpoint changes, landing and turns. Split oversize rim and cell work while preserving shell continuity. Profile the two Signal paths independently.
2. Keep Monarch unchanged. Start with 0.0.8’s `createRenderGpuTimingKit`, `createFrameTimingKit`, `createFrameBudgetKit` and `createResourceBudgetKit`. If the game integration cannot explain a remaining stall, isolate it with a minimal trace. Only propose a shared engine change if the trace reproduces an engine limitation.
3. Run physical UHD endurance and motion review after addressing frame pacing. Large rim branches and crown cores still show angular silhouettes, and smoke uses cutouts. Coverage and traversal tests do not give final art approval.

## Browser checks

The scripted journey passed the opening, glider descent, Bell Market landing, amber resin pickup, ferry decision, save reload and deliberate WebGL recovery. The hardware screenshot run used 3840 × 2160. See [the reproducible procedure](DENSE-CANOPY.md) and [the diagnostic report](dense-forest-results.json).
