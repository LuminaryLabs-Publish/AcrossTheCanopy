# Native UHD frame pacing

The worst frames in flight and at Bell Market improved. **Sustained 4K60 remains open.** This is one matched pair of hardware probes on an i9-14900K and GeForce RTX 4070 SUPER, using Chrome 159.0.8154.113 with ANGLE D3D11. No display settings changed. The desktop monitor is 2560 × 1440. The offscreen drawing buffer, HDR post stack and presentation viewport were 3840 × 2160 at 1:1 throughout. No upscaling, frame generation or adaptive resolution was used.

![Peak frame times before and after](frame-pacing.svg)

## Where the hitches happened

- The two flight transitions dropped from 115.5 and 137.0 ms to 30.1 and 35.3 ms. The existing flight probe banks for 30 seconds and uses the game's instant viewpoint changes at 10 and 20 seconds. Those jumps stress cold streaming more than continuous flight.
- The first frame at Bell Market after the Skywell descent dropped from 304.1 ms to 35.4 ms. The measurement uses the transition into site `0:0:0`. Counted geometry work on that frame changed from 43,297,920 to 0 bytes. The deck now uploads during the opening. The landing frame also submitted 1,675,200 bytes of market animation, which is outside the geometry counter. The 18-second escape result includes time before and after that frame.
- Turning in the settlement produced 12 frames over 25 ms, down from 28. Peak tracked geometry rose from 139.4 MB to 169.7 MB. That counter measures mesh buffers and excludes textures and driver overhead.

The Skywell run also had a 112.9 ms stall about 0.50 seconds after landing, when the GPU timer reported two long samples. The escape had 18 frames over 25 ms, up from 10. Zero geometry bytes on the arrival frame does not imply hitch-free gameplay.

Two more 18-second Skywell runs on the same build measured 35.3 and 36.0 ms at touchdown, both with zero counted geometry bytes. Those were also the slowest frames from 250 ms before arrival through one second after it. The worst frames across the two complete runs were 54.8 and 40.6 ms. The 112.9 ms stall did not recur in these repeats. Both runs still missed the timing targets, with 1% lows of 31.83 and 29.11 FPS.

## Before → after

| Route | FPS | 1% low FPS | Frame p99 ms | Worst ms | Frames >25 ms | GPU p99 ms | Streaming stalls |
|---|---:|---:|---:|---:|---:|---:|---:|
| Skywell escape | 59.09 → 59.70 | 19.02 → 26.82 | 24.4 → 27.3 | 304.1 → 112.9 | 10 → 18 | 19.41 → 25.82 | 4 → 2 |
| Banked flight | 59.57 → 60.00 | 24.53 → 38.39 | 25.3 → 22.3 | 137.0 → 35.3 | 20 → 9 | 9.55 → 8.79 | 17 → 3 |
| Settlement turn | 59.86 → 60.06 | 29.63 → 30.35 | 28.6 → 27.1 | 48.3 → 38.1 | 28 → 12 | 10.09 → 18.22 | 19 → 9 |
| Cavern | 60.02 → 60.02 | 55.87 → 55.28 | 17.2 → 17.3 | 22.1 → 22.4 | 0 → 0 | 10.16 → 8.48 | 0 → 0 |
| Common Lift | 59.99 → 59.98 | 40.56 → 39.27 | 19.8 → 20.1 | 38.3 → 39.5 | 3 → 6 | 10.73 → 8.34 | 0 → 0 |
| Upward Signal | 42.57 → 60.00 | 26.60 → 48.50 | 36.0 → 17.6 | 43.7 → 26.8 | 314 → 1 | 11.19 → 12.40 | 0 → 0 |
| Signal capture | 44.40 → 60.00 | 24.69 → 46.69 | 38.7 → 19.2 | 46.0 → 27.9 | 280 → 1 | 10.01 → 23.22 | 0 → 0 |

Only Cavern met all timing thresholds in this offscreen run. The unchanged timing test requires 60 FPS, a 1% low of at least 55 FPS and GPU p99 at most 16.67 ms. It evaluates unrounded values. A streaming stall is a frame over 25 ms with counted geometry or texture work. This is a correlation. The geometry counter excludes some actor, skyline and driver work. [Paired measurements](frame-pacing.json) include each timing failure, exact input digests and the site changes. A single run cannot establish a performance trend for small differences.

## Changes and limits

- Stage the day-specific home mesh on the existing cell worker. Reuse the uploaded record at arrival. Preserve the Skywell rim across a jump from the same launch position.
- Move large rim sweeps, gardens, arches, port layouts and deep shadow traces to an independent scenery worker. Keep prior detail through a replacement. Cold rims use trunk and bridge outlines and a cold, deep sun trace starts occluded. Discard obsolete transfers. Shift surviving buffers in the shader at origin changes.
- Keep up to 32 MiB each of hidden horizon tiles and recent rim rows available for a quick turn. Validate every atlas attachment and reuse the oldest texture when the atlas fills.
- Generate market poses in a worker from the current visible wards and workshop state. Keep poses shared by successive views until the next worker result. During a full settlement turn the final build submitted market poses in all 1083 measured frames. Animation can lag the simulation by a worker response. Collision, trading, movement and saves stay authoritative in the game. The fallback uses the same pose generator.
- Keep Signal's 60 Hz simulation and accumulate fractional display time. Use a bounded tolerance for clock jitter and reuse authored object descriptions between story revisions. Refresh placements every frame.
- The settlement GPU p99 rose above budget. Inspect the slower cases alongside the improvements. Repeat under controlled GPU load before assigning cause. Check missed-frame traces, memory pressure, quick-turn residency and full-display endurance before making a 4K60 claim. This test established no need to change Monarch.

## Gameplay and regression checks

The production build and all 301 tests passed. Three section routes replayed deterministically. The factory check reopened 33 resources. The UHD browser journey reached Bell Market, retained inventory and the ferry choice after reloading and restored the scene after a deliberate WebGL context loss.

## Reproduction

Use the same Chrome version and hardware for both runs. Install the locked dependencies in `source`, build the production bundle, serve it locally on port 47962, and point `PLAYWRIGHT_MODULE` to Playwright's module if necessary. From the repository root run the following commands against each build, with a separate evidence directory for each.

```sh
node scripts/qualify-4k.mjs http://127.0.0.1:47962/ evidence/forest/probe --probe --forest
node scripts/check-expedition.mjs http://127.0.0.1:47962/ evidence/forest/journey --uhd
```

The baseline was clean main `025fa93ff8e476428377257e3cf2d09e2506dd98`. The candidate was measured before committing on that base. Match the exact game content with `source/build-id.mjs`.

- Before build `7ead265fd416640663f590806935f2124e45148b939c7c6f588b48ebfd9beb41`
- After build `a3e6bff3da58a92a8ee1c0e147504982c8dd801a4d68f8b0d034f9af71abf1a0`
- Unchanged Monarch 0.0.8 `7f5f0125d267c2b42e067b9f914b9d0c8bec60b3`

Full qualification still requires the repeated on-display routes and the 30-minute flight run. The diagnostic does not grant that pass.
