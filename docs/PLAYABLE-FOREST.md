# Playable forest foundations

AcrossTheCanopy-Kit owns the pass ledger in `.agent/spine.jsonl`. Query the Kit with `substrate skywell` to load the production files and tests. The eight build receipts live in [foundations.json](../.agent/evidence/foundations.json). A receipt's parent is the revision the pass started from. The build field identifies the playable bundle.

## How one world reaches the pilot

1. The Monarch 0.0.8 production composition runs Planet, FungalOcean, Root, Trunk, the wood lifecycle and PlanetHistory. The approved survey uses seed 41731 and the habitat placement policy. The archived ten checkpoints retain their original placement policy.
2. The browser reads 12 continuous fields from the survey in `source/data/substrate.json`. A missing survey cell fades into the seeded climate. Other seeds use their own climate. The 10,000 records describe ecological history in the survey region. They are not 10,000 resident meshes.
3. The Root and Trunk projection in `bearings.json` supplies hosts to the opening stand. Its claimants share each host's uptake. FungalOcean's dimensions are mirrored in `ocean.json` and checked against the production recipe. Geometry and contact queries interpolate the same tetrahedra. The open galleries continue below the last flight band.
4. The original trunk sockets locate census records. The resulting support drives taper, lean and the strength of each sector. The forest regrows into the Skywell except at the authored crown anchors and the two continuous main routes. Four more crosswind openings are selected from weaker interlocks.
5. `fallen.json` supplies candidate tree records. A log appears only when two local supports can hold it, and its successor needs nutrient mass. This reconstructs historical positions by sector and height. The ordinary grove simulation still tracks day-dependent decay.
6. A turn and wind forecast feeds the section worker, the Skywell band window and the ocean tile queue. Contact queries remain available during a worker miss. Water has a visible surface and thermal lift. Swimming and new foliage are outside this pass.

## Reproduce

Use Node 22 and the locked dependency in `source/`. Run the following from the repository root after installing dependencies. Survey commands rewrite the three generated data files. Run them in a clean checkout and review the diff before committing.

```sh
node -e "require('node:fs').mkdirSync('evidence/Foundations',{recursive:true})"
node scripts/survey-foundations.mjs
node scripts/survey-bearings.mjs
node scripts/survey-falls.mjs
node scripts/verify-planet.mjs
npm --prefix source test
npm --prefix source run build
node scripts/check-rimwatch.mjs evidence/Foundations/crossings
```

The crossing check exercises the normal controller in 72 bands and both directions, including the bottom boundary. It sweeps both primary channels at one-metre intervals, checks wood clearance, flies the four new outlets and reloads fixtures. The sample matrix does not establish traversability for every conceivable heading.

For a local hardware capture provide Chrome via `CHROME_PATH` and a Playwright installation via `PLAYWRIGHT_MODULE` if needed. Use the build that matches the pass receipt. Each batch creates save fixtures for its own build.

```sh
node scripts/inspect-foundations.mjs 8 descent-bottom
node scripts/inspect-foundations.mjs 8 gallery
```

The capture harness advances the normal renderer in controlled steps. Its screenshots are not frame timing evidence. For timing, serve the production bundle and run the existing [native 4K procedure](NATIVE_4K.md). The short hardware diagnostic uses `scripts/qualify-4k.mjs` with `--probe --forest` and `SMOKE_ROUTE` set to `skywell` or `flight`. A diagnostic cannot certify display presentation or endurance.
