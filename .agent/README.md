# AcrossTheCanopy-Kit 0.2.0

Start with one checkpoint. Ask for the failed node, then follow its immediate inputs. All 19 skills share the same 15 MCP tools. No gameplay process loads this Kit.

## Quick start

From the repository root use Node 24, or Node 22.23 with module hooks for the compatibility check. Keep the game lock at Monarch 0.0.9 (`c4820cd95`).

```sh
(cd source && npm ci)
node .agent/tests/check.mjs
node .agent/tests/workflows.mjs
node .agent/app/runtime.mjs factory '{"node":"checkpoint","run":true,"seed":41731}'
```

Copy the 64-character checkpoint digest into `ID` in the examples. The CLI command name is also the suffix of each `canopy.*` MCP tool.

```sh
node .agent/app/runtime.mjs inspect '{"audit":true,"query":"check tree supports"}'
node .agent/app/runtime.mjs validate '{"checkpoint":"ID","node":"structure","run":true}'
node .agent/app/runtime.mjs diagnose '{"checkpoint":"ID"}'
node .agent/app/runtime.mjs diagnose '{"checkpoint":"ID","node":"structure"}'
node .agent/app/runtime.mjs validate '{"checkpoint":"ID","node":"structure","run":true,"retry":true}'
```

The last command requires an unresolved node. Correct the input or provider first. Rebuild the checkpoint after game changes. Recreate a damaged slice by running WorldBuilder with its original recipe. Retry rechecks only the selected fault, affected nodes previously attempted and any missing prerequisites. A failed upstream check blocks its consumers. The Kit never edits a game file as part of recovery.

## Node directory

| Workflow | Select one node | Source of truth |
| --- | --- | --- |
| WorldBuilder | checkpoint, replay | Production recipe, stages, content digest and Sequence lock |
| WorldInspector | structure, ecology, economy | Deck sockets, hosts, habitat, trade and supply |
| SimulationLab | wind, fire, collapse | Live wind sampling, evacuation timeline and wood ledger |
| VisualLab | shading, foliage, visual | PBR samples, connected LODs and reviewed views |
| PerformanceLab | streaming, hardware | Flight forecast, upload limits and measured frame traces |

Use `workflow` instead of `node` for a whole named workflow. Use `audit:true` with a specific query for free-text routing. When a summary gives a failing node, use its exact name. The route directory is `contracts/audits.json`. Only selected factory steps and their QualityContract checks enter the projected Monarch sequence. Non-audit calls retain the original tools below.

WorldBuilder accepts `seed`, three integer cell coordinates in `address`, `day`, `scenario` and `stage`. Stops are FungalOcean, Root, Trunk, WoodStructure, WoodDecay, WoodCollapse, WoodRenewal, WoodValidation, PlanetHistory, TreeBlueprint, Vegetation, TreeSection and WorldBuild (default). Use a populated grove for WorldBuild. The checkpoint stores compact per-node facts under ignored `evidence/workflows/ID/`. It contains no baked mesh buffers. A partial stop cannot certify later stages. The 64px production map samples test contracts only.

## Evidence and acceptance

Use the default warning checkpoint, seed 41731, day 1 and address [0,0,0] for the reference set. Build the game first. Set PLAYWRIGHT_MODULE to the installed Playwright ESM URL and CHROME_PATH if Chrome is outside its default location. Capture and profile reserve the local preview port 4281. They use isolated browser state.

```sh
node .agent/app/runtime.mjs capture '{"checkpoint":"ID","run":true}'
node .agent/app/runtime.mjs compare '{"checkpoint":"ID"}'
node .agent/app/runtime.mjs profile '{"checkpoint":"ID","run":true,"mode":"probe"}'
node .agent/app/runtime.mjs validate '{"checkpoint":"ID","node":"all","run":true}'
node .agent/app/runtime.mjs release '{"checkpoint":"ID"}'
```

Review the five original PNGs in `capture/` against `references/canopy.json` and `references/audit.json`. Also inspect streaming in motion. Record an actual human decision as `review.json` alongside `checkpoint.json` with strings `reviewer`, `notes`, ISO `reviewedAt`, the exact `checkpoint`, game `build`, `capture` digest from compare, boolean `approved`, and a `criteria` object with individual booleans for shading, foliage, stacking, fungalOcean, streaming and cohesion. This is a human attestation, not a digital signature. Any capture change requires review again. Validate the visual node after review.

Still captures hold the simulation clock at the reference pose while actual GPU uploads and worker queues settle. They require the original pose within one centimetre. Timing probes and live play always use the real clock.

Run the focused Skywell GPU probe using `canopy.profile` with a current checkpoint, `run:true` and `mode:"probe"`. Set `CANOPY_PROBE_ALL=1` for a seven-route offscreen diagnostic on that checkpoint. The original default remains the single Skywell route. The per-route JSON and raw traces are in the checkpoint profile directory. Use a separate checkpoint directory to preserve prior local measurements before a rerun.

Use profile mode `display` only on a physical native 4K display for the full protocol (three repetitions of six routes plus 30 minutes in flight). The other modes cannot grant approval. PerformanceLab remeasures recorded traces with the game's frame criteria and checks the stricter shared policy. No upscaling. The release command re-evaluates every node without writing or publishing. Overall evidence is open until every gate passes. A passing test suite alone is insufficient.

For compatibility, run `node .agent/tests/compat.mjs PATH_TO_CLEAN_ENGINE_CHECKOUT` at the exact commit in `contracts/kit.json`. The 0.0.9 branch labels the package 0.0.8. The installed game and compatibility test must resolve the same commit. Test-only module hooks load the candidate into the Kit and the game production graph within one process.

## Plugin installation and existing tools

```sh
(cd source && npm ci)
codex plugin marketplace add "$PWD/.agent"
codex plugin add across-the-canopy-kit@canopy-local
node .agent/tests/check.mjs
node .agent/app/runtime.mjs inspect '{"query":"Explain the Skywell"}'
```

Start a fresh Codex session in the repository. If the MCP process starts elsewhere, set CANOPY_ROOT to the absolute checkout path before starting Codex. Register this trusted local marketplace once. Reinstall the plugin after updating its cached skill files. The server runs the checked-out Kit and reads the active project spine. No game startup hook is needed.

## Animated main menu

Use the factory tool for the Rimwatch flight. Planet and Skywell feed CityLayout, Industry, Transit and Wind in both the title and the playable world. The seven title outputs retain their IDs. IsometricCamera now controls a perspective flight. Reduced motion holds the city view. The game starts on selection. Explicit chapter, capture, seed and benchmark routes continue to open directly.

```sh
node .agent/app/runtime.mjs inspect '{"query":"main menu"}'
node .agent/app/runtime.mjs factory '{"factory":"MainMenu","run":true}'
node .agent/app/runtime.mjs validate '{"query":"main menu","run":true}'
(cd source && npm run validate)
node .agent/tests/main-menu.mjs
```

The last command uses the production build on port 4281 and an empty Chrome profile. Use the same Playwright and hardware setup as VisualLab. Run captures and profiles sequentially. Check `evidence/city/verification.json` and the full-size PNGs. The tracked run summary is `.agent/evidence/rimwatch-flight.json`. Compare its build with the current source before reusing it. Menu frame timing is independent of the physical display gate for gameplay.

The first journey uses the existing regional save. Each subsequent campaign keeps the same seed and opening with a separate storage key. Selection checks the saved bytes again after world generation. Broken saves are skipped and kept intact. From gameplay, press Escape and choose Main menu. Reduced motion freezes the illustration and skips camera travel.

## Operating the Kit

1. Call canopy.bootstrap and canopy.inspect with the goal as query. The Router matches project vocabulary and reads up to three topic records. Search returns related recent decisions. Read the referenced source and historical spines when details matter.
2. Use canopy.dependencies and canopy.plan. Extend the earliest shared producer first. Check its consumers in source/production and the listed runtime providers. The root .nexus document orders the work. Codex performs authorized edits, while the Kit supplies the file list and tests.
3. Batch related edits. Call canopy.factory with factory set to Forest and run true for an in-memory production replay. Call canopy.validate with query and run true to execute selected tests. Run the full game validation before accepting a game change.
4. Use canopy.diagnose with log and query. Fix shared causes and repeat. Use canopy.references and canopy.compare for human review of matched shots. Reference descriptions preserve the two supplied views. No photo files are bundled.
5. With a local preview on port 4173, Playwright and Chrome configured per docs/RIMWATCH.md, canopy.capture with run true captures the opening. canopy.profile with run true defaults to one software frame. Use mode probe for a hardware diagnostic. Generated reports land under .agent/evidence/capture or profile. Neither diagnostic grants release approval.
6. After each pass use canopy.reconcile with an entry containing goal, decision, evidence, gaps and next as strings. Supply only approved factual updates. Read canopy.spine to confirm. New directions supersede prior decisions by reference. Preserve existing lines. Maintain knowledge records separately when design intent changes.
7. Use canopy.release with a checkpoint for a readiness report. Without a checkpoint it reports the historical gaps. Publishing always requires separate authorization.

## Ownership

app/AcrossTheCanopyKit.nexus sequences Bootstrap, Router and 15 original documents. Audit projections use the same entry point plus the selected workflow documents and QualityContract. app/runtime.mjs owns the registered providers and isolates writes from sequence evaluation. tools/server.mjs exposes the same contracts over newline-delimited JSON-RPC. The CLI accepts the tool suffix and optional JSON arguments. Tests launch the configured MCP command, enumerate skills and tools, replay Forest and run focused checks. The game evidence baseline is evidence/rimwatch.json. Refresh it only from measured outcomes. Treat a changed build as unverified until reconciled.

The Skywell is an irregular opening through overlapping crowns. A solid-looking canopy viewed from above must still permit side flight among trees. The ring of exposed stems is a known visual gap. Preserve working movement while correcting forest growth, then verify visual density across detail levels.

## Check the same tree at three stops

Start with Glass Ferns, seed 41731, day 1, address `[10,-2,-18]`. The preview isolates `10:-2:-18/giant1` and its direct children. All three recipes project the required dependencies from the same production graph. Use the same input and compare the skeleton digest in `facts/tree.json` before comparing images.

| Stop | Run and inspect |
| --- | --- |
| A · `TreeBlueprint` | Structure, collapse and replay. Check parent sockets and overlapping span endpoints. |
| B · `Vegetation` | Repeat A, then shading and foliage. Inspect the near and middle cutout widths and the common skeleton. |
| C · `TreeSection` | Repeat B. Check `TreeConnections` contacts and confirm streamed mesh hashes agree with the production output. |

```sh
node .agent/app/runtime.mjs factory '{"node":"checkpoint","run":true,"seed":41731,"day":1,"stage":"TreeBlueprint","address":[10,-2,-18]}'
node .agent/app/runtime.mjs validate '{"node":"structure","run":true,"checkpoint":"CHECKPOINT_ID"}'
(cd source && node --test test/organic-tree.test.js test/woven.test.js)
node .agent/tests/tree-grid.mjs
node .agent/tests/tree-cover.mjs
node .agent/tests/tree-view.mjs ABC
```

For the photo and coverage scripts, install Playwright with a hardware-capable Chromium or set `PLAYWRIGHT_MODULE` to its file URL and `CHROME_PATH` to the browser executable. The inspection camera uses the game's renderer and fixed light. Counts in its sidecars cover just the specimen, including maximum section detail at C. The live game streams nearby sections selectively.

For the full route set, build the client, then use a default `WorldBuild` checkpoint at `[0,0,0]` from the same revision. The repeat script uses the 50 fixed poses in `references/tree-views.json`. It checks the build, position, view, residency, native buffer and WebGL state before saving under `evidence/tree-pass02/after` in the checkout. A repeat verifies matching hashes before reusing completed photos.

```sh
(cd source && npm run build)
node .agent/tests/tree-repeat.mjs WORLD_CHECKPOINT_ID
```

Exit photo mode before timing. Use the profile tool in probe mode with `CANOPY_PROBE_ALL=1` for the seven routes. Only the separate physical display protocol can qualify 4K60.

### Pass 02 · The Woven Forest

Use the same seed, address and day at each stop. TreeBlueprint weighs fallen timber and inherited soil against each pocket's remaining capacity. Vegetation adds cutout clusters, hanging growth and damp undersides. TreeConnections binds both runner endpoints before TreeSection publishes the connected instance buffer. Changing days rebuilds the plan. Camera motion changes only the representation.

- Check support or persistence with `tree-grid.mjs`. It scans 351 cells, checks the two flight lanes and well envelope, and compares Monarch and stream digests on days 1, 61 and 1.
- Check density with `tree-cover.mjs`. It projects every matched target bud onto a fixed inner disk of radius 0.72R, with the game atlas and 0.32 alpha cutoff. Suppress the new layer for the Pass 01 control. This measures isolated crown gaps, excluding intended open sky and flight paths. Compare the 50 full game photos separately.
- Review the three fixed camera stops in `evidence/tree-pass02/`. Triangle totals exclude the repeated instances. The near, middle and far instance bands end at 15, 77 and 166 metres. Farther out the cell silhouettes and world horizon take over.
- Run the seven performance routes without photography. Report frame pacing, concurrent uploads and GPU time independently. A native offscreen buffer alone cannot establish display or endurance performance.
