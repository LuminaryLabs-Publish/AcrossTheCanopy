# Monarch 0.0.9 on the canopy routes

The release remains open. The renderer produced real 4K frames on all seven routes. The slowest frames still miss the target.

![Five matched views of the Skywell, descent, flight, stacked generations and fungal ocean](monarch-009-comparison.jpg)

Kit 0.2.0 used the same five cameras, seed 41731 and day 1 on both builds. The still adapter held the pilot in place during worker uploads. The timing harness ran with the live gameplay clock.

## Matched timing runs

Both builds used Chrome 159.0.8154.113 on the same RTX 4070 SUPER at a native 3840 x 2160 WebGL2 drawing buffer, with no upscaling or frame generation. The installed physical display was 2560 x 1440. The numbers are offscreen GPU diagnostics.

The 30 s flight includes two review-camera jumps. Other routes ran for 18 s each. One run per route on each build cannot establish sustained performance. Each pair reads before / after.

| Route | FPS | 1% low | GPU p99 (ms) | Stalls | Peak geometry transfer (MB) | Frames over 25 ms |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| Bell Market | 59.956 / 60.000 | 41.32 / 42.11 | 9.15 / 10.33 | 1 / 0 | 3.03 / 3.09 | 2 / 2 |
| Flight | 59.994 / 59.930 | 41.80 / 38.04 | 7.75 / 8.55 | 0 / 3 | 10.53 / 3.83 | 3 / 7 |
| Cavern | 60.001 / 60.000 | 45.32 / 49.59 | 5.87 / 6.08 | 0 / 0 | 0.00 / 0.00 | 1 / 1 |
| Common Lift | 59.963 / 60.035 | 37.43 / 37.74 | 6.66 / 6.90 | 0 / 0 | 0.00 / 0.00 | 4 / 5 |
| Upward Signal | 60.004 / 59.948 | 46.24 / 42.00 | 6.06 / 6.15 | 0 / 0 | 0.00 / 0.00 | 1 / 2 |
| Signal capture | 60.000 / 60.002 | 46.67 / 43.79 | 6.41 / 6.75 | 0 / 0 | 0.00 / 0.00 | 1 / 1 |
| Skywell | 59.995 / 59.940 | 45.72 / 40.95 | 6.33 / 9.66 | 1 / 1 | 21.82 / 2.10 | 1 / 5 |

The 1% low is the frame rate over the slowest 1% of intervals. A streaming stall is an interval over 25 ms that coincides with a geometry or texture upload. Coincidence does not prove the upload caused the delay.

Native 4K60 still requires at least 60 FPS, a 55 FPS low, GPU p99 at most 16.67 ms, zero stalls and the physical-display protocol. All seven 1% lows missed target. Review the crowns, exposed trunks, stacked wood and pool silhouettes in motion before accepting the art.

## What changed

The factory passes texture policy to streaming, which forecasts the nearest section and stages complete mip pairs. The renderer caps texture uploads at 4 MiB per frame and the staged Skywell detail pages at 2 MiB. The first sight of a row can add an outline while detail is pending. In flight the largest aggregate rim update was 2,208,000 bytes. Cell and horizon transfers have separate budgets. Wood and its plants swap together.

The initial combined build c069caf transferred 293.47 MB of rim geometry on the settlement turn. The existing 64 MiB of idle GPU storage now allows the rim to borrow up to 12 MiB from the horizon. Reordering depth draws and reusing buffers brought this transfer down to 5.87 MB. The baseline was 5.87 MB. The 64 MiB allowance is separate from the CPU horizon cache.

Flight still showed three upload-associated intervals over 25 ms, compared with zero in the original run. The longest interval was 53.2 ms and had no upload. The trace showed a 29 MB heap decrease on that frame. Investigate main-thread scheduling, allocations and the two camera jumps before attributing stalls to one system.

A separate test compared 240 glider poses against 34d430c. All mesh bytes matched. Reusing the two pose buffers reduced the test's backing arrays from 126.60 MB to 1.07 MB. This counts glider pose output only. The particle generator also reuses view-local storage.

The stills show more distinct crowns and bark, greater depth at the rim and steam around flooded caverns. Repeated canopy shapes, exposed stretches of trunk and angular pool edges remain visible.

## Reproduction

The control is 34d430c9c5e5f946a047a7e5e88ed620c5dbc1de and the candidate is fe9badd718fb8a76ad04816e43a10135d8e0d1dd. Source fingerprint 41662a7e5c4a7a3fede19f2238456852a5ce2d96401aabae676dfebe34a5b030 and Kit checkpoint 06933a9da828660d8c01b2e162106e7099f792362a6cffc592f209d642cf830c bind the evidence to the game. The baseline still export normalized Windows line endings. All 947 tracked source files matched after normalization.

Use the [Kit procedure](../README.md) with CANOPY_PROBE_ALL=1 and profile mode probe for the diagnostic. Use the separate [display protocol](../../docs/NATIVE_4K.md) for qualification. The [measurement record](monarch-009.json) includes the matched poses, per-route data, trace digests, engine and source revisions, and the two unresolved release checks.
