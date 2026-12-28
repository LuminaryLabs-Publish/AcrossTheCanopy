# Dense canopy

Use the same seeded stand for offline export and live streaming. The saved world owns growth, load, collisions and resource IDs. The new layers add visual detail only.

- `source/data/canopy.json` holds density per profile, the three altitude bands, flight prediction bounds, section budgets and opening settings.
- `CanopyVolume.nexus` takes the selected stand's geometry and branch seed. It records the original child, parent, pocket and host IDs and plans crowns on the surviving axes. Walking lanes and the shaft have priority.
- `FoliageCluster.nexus` samples those crowns directly at the requested LOD. The worker and the offline graph call the same functions in `regions/dense.js`. Far meshes retain leader crowns. Medium meshes add secondary crowns. Near meshes add multiple layers of cutouts and hanging growth. A distant sample needs no full-resolution mesh.
- `TreeSection.nexus` retains continuous wood. The section worker adds detail in batches of five or fewer with a 64 KiB cap per section, 54 residents and one batch in flight. Day, section and LOD identify a reply. Origin translation happens on acceptance. Old geometry survives while refinements are pending. Changing day invalidates attachments. Worker failure returns to bounded synchronous generation.
- The Skywell has a separate, cached rim around the scripted evacuation lane. It uses the same foliage materials. It adds scenery only. The moving platforms and burning beams still follow the opening clock.

In the long view, previously unseen tiles go through the same worker in batches of at most four. A direct parent or child LOD replacement stays synchronous to avoid gaps. Changing the floating origin discards old requests. Translation is deferred until the tile is known to survive the change. New distant tiles may appear over multiple frames. Section upload limits do not cap all geometry in a frame.

See [measured hardware results](DENSE-FOREST-RESULTS.md).

## Verification

Run from a clean game checkout with the locked Monarch revision. Build and test in `source` with `npm ci`, `npm run validate`, `npm run factory -- --check` and `npm run factory -- ../evidence/forest/world`. From the repository root run the coverage and flight checks.

```sh
node scripts/check-living-coverage.mjs
node scripts/check-section-flight.mjs
```

Serve the built game via Vite preview, set `PLAYWRIGHT_MODULE` to Playwright or its core entry and `CHROME_PATH` to Chrome. Use an isolated browser profile.

```sh
node scripts/check-expedition.mjs http://127.0.0.1:4173/ evidence/forest/browser --hardware
node scripts/qualify-4k.mjs http://127.0.0.1:4173/ evidence/forest/probe --probe --forest
```

Replace `--hardware` with `--uhd` for 3840 × 2160 game captures and a drawing-buffer assertion. The default hardware journey saves 1080p presentation screenshots and checks the route through landing, gathering, the ferry decision, save restoration and context recovery. The UHD probe checks the actual render buffer, post stack and GPU and stores frame traces and full-size canvas readbacks. The extra Skywell case starts from the playable opening. Headless results are diagnostic. For qualification use the unflagged 4K script on a physical UHD monitor, including its three repetitions and 30-minute flight. Keep frame time, traversal coverage and visual approval separate.
