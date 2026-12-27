# Across the Canopy

[Native 4K renderer, Engine factories and qualification](docs/NATIVE_4K.md) · Run the built game with `?quality=4k` for a fixed 3840 × 2160 frame. Hardware performance and final art approval are still open.

[Regional edition 2 · Living Forest, Sky and Civilizations](docs/R08.md) covers the R08 build, depth controls, metal trade and qualification status.

[Explore the open world](https://luminarylabs-publish.github.io/AcrossTheCanopy/) · [Regional controls, authoring and validation](docs/REGIONS.md)

Launch with **G**, bank with **A/D**, dive with **Shift** and pull up with **F**. Hold **S** to flare on approach. **M** opens the atlas, **E** visits a deck and **R** returns to your last landing.

[Play The Common Lift](https://luminarylabs-publish.github.io/AcrossTheCanopy/?world=lift) · [Controls, progression and build instructions](docs/COMMON_LIFT.md) · [Play The Upward Signal](https://luminarylabs-publish.github.io/AcrossTheCanopy/?story=signal)

The Common Lift connects five inhabited decks with plank bridges, gliding and cable transit. Press E to meet the crew, M for travel, I for inventory and J for the journal.

## The Upward Signal

Across the Canopy is a third-person (with optional first-person), point-and-click 3D story adventure set in a forest with no visible ground. This repository contains the playable greybox vertical slice **The Upward Signal**.

See [the traversable tree and validation notes](docs/ONE_TREE.md) for the 82 m specimen, lower switchback, return climb and rendering limits.

The authored route follows this sequence.

`Starter Perch → Branch & Trunk Route → Hanging Rows → Low Market → Old Descent Station → changed return`

The [Living Forest](docs/LIVING_FOREST.md) streams a larger WebGL2 forest around the route. The 2,300-tree stress scene remains available with `?renderer=wasm`. Authored objects use stable IDs and a color language so final assets can replace primitives without changing their gameplay roles.

## Play

- `WASD` or arrow keys — move on authored routes
- Drag — orbit/look
- `V` — switch third-person / first-person
- Click or `E` — focus and interact
- `Space` — advance dialogue
- `Escape` — cancel any interaction safely
- `J` — journal
- `P` — pause
- `[` / `]` or the on-screen control — FOV from 60–120

## Development

```bash
cd source
npm ci
npm run dev
```

Run the local validation and check the factory lock from the game checkout.

```bash
cd source
npm run validate
npm run factory -- --check
```

The editable Vite application lives in `source/`. In fallback mode, NexusEngine's Graphics Language Kit loads NexusGL WASM and presents its RGBA framebuffer through the browser canvas. The game adapter owns packet-to-resource conversion and stable-ID picking; Three.js is not a runtime dependency. See [NexusGL rendering](docs/NEXUSGL_RENDERING.md) for supported mappings, measured limits and known visual gaps.

The repository root contains an older generated snapshot. Build and test `source/dist` for this revision. The real fallback replay (`npm run verify:wasm`) writes to `.agent/evidence/wasm-migration-proof.json`. Preserve prior evidence before running it.

## Capture

`scripts/gameplay-video-adapter.mjs` runs the real Nexus runtime, story Kit, presentation projection, and NexusGL WASM provider through a deterministic 300-second replay. It contains ten exact 30-second beats and finishes the `answer_signal` consequence. The adapter returns completed RGBA frames instead of a Three.js scene.

## Rendering evidence

WebGL2 draws the regional world, Common Lift and Upward Signal. The fixed 4K path renders a 3840 × 2160 playfield with HDR lighting, shadows and temporal anti-aliasing. See [build and test instructions](docs/NATIVE_4K.md) and the [latest diagnostic measurements](.agent/evidence/native-4k.json). Full-speed presentation and final art approval remain open.

The [original migration](.agent/evidence/README.md), [third-person implementation](docs/PERFORMANCE_AND_THIRD_PERSON.md) and [earlier performance data](.agent/evidence/performance-third-person/README.md) cover previous renderer configurations. The software fallback uses a smaller internal world buffer and is excluded from native qualification.
