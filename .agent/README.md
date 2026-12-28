# AcrossTheCanopy-Kit 0.1.0

Start in a trusted AcrossTheCanopy checkout with Node 24, Codex CLI and the game dependencies installed. The existing Monarch 0.0.8 source pin is authoritative even though the package labels itself 0.0.7.

```sh
(cd source && npm ci)
codex plugin marketplace add "$PWD/.agent"
codex plugin add across-the-canopy-kit@canopy-local
node .agent/tests/check.mjs
node .agent/app/runtime.mjs inspect '{"query":"Explain the Skywell"}'
```

Start a fresh Codex session in the repository. If the MCP process starts elsewhere, set CANOPY_ROOT to the absolute checkout path before starting Codex. Register this trusted local marketplace once. Reinstall the plugin after updating its cached skill files. The server runs the checked-out Kit and reads the active project spine. No game startup hook is needed.

## Operating the Kit

1. Call canopy.bootstrap and canopy.inspect with the goal as query. The Router matches project vocabulary and reads up to three topic records. Search returns related recent decisions. Read the referenced source and historical spines when details matter.
2. Use canopy.dependencies and canopy.plan. Extend the earliest shared producer first. Check its consumers in source/production and the listed runtime providers. The root .nexus document orders the work. Codex performs authorized edits, while the Kit supplies the file list and tests.
3. Batch related edits. Call canopy.factory with factory set to Forest and run true for an in-memory production replay. Call canopy.validate with query and run true to execute selected tests. Run the full game validation before accepting a game change.
4. Use canopy.diagnose with log and query. Fix shared causes and repeat. Use canopy.references and canopy.compare for human review of matched shots. Reference descriptions preserve the two supplied views. No photo files are bundled.
5. With a local preview on port 4173, Playwright and Chrome configured per docs/RIMWATCH.md, canopy.capture with run true captures the opening. canopy.profile with run true defaults to one software frame. Use mode probe for a hardware diagnostic. Generated reports land under .agent/evidence/capture or profile. Neither diagnostic grants release approval.
6. After each pass use canopy.reconcile with an entry containing goal, decision, evidence, gaps and next as strings. Supply only approved factual updates. Read canopy.spine to confirm. New directions supersede prior decisions by reference. Preserve existing lines. Maintain knowledge records separately when design intent changes.
7. Use canopy.release for a readiness report. It checks the game fingerprint and recorded visual and hardware gates. Publishing always requires separate authorization.

## Ownership

app/AcrossTheCanopyKit.nexus sequences Bootstrap, Router and 15 production documents. app/runtime.mjs owns the registered providers and isolates writes from sequence evaluation. tools/server.mjs exposes the same contracts over newline-delimited JSON-RPC. The CLI accepts the tool suffix and optional JSON arguments. Tests launch the configured MCP command, enumerate skills and tools, replay Forest and run focused checks. The game evidence baseline is evidence/rimwatch.json. Refresh it only from measured outcomes. Treat a changed build as unverified until reconciled.

The Skywell is an irregular opening through overlapping crowns. A solid-looking canopy viewed from above must still permit side flight among trees. The ring of exposed stems is a known visual gap. Preserve working movement while correcting forest growth, then verify visual density across detail levels.
