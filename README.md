# Across the Canopy

Escape a burning Skywell, read the wind and decide how to reconnect the settlements in the trees. [Expedition controls and save compatibility](docs/EXPEDITION.md) cover the current source. The public site follows its own release schedule.

[Enter the forest](https://luminarylabs-publish.github.io/AcrossTheCanopy/)

## Build from source

Use Node 24. From `source/` run `npm ci`, then `npm run dev`. Use `npm run validate` for the tests and production build, `npm run factory -- --check` to inspect bindings and `npm run preview` for the built game. The hosted build has its own release history.

## Make a world

Start with [AcrossTheCanopy.nexus](source/production/AcrossTheCanopy.nexus) and the [world authoring guide](docs/LIVING-WORLD.md). The [active spine](.agent/spine.jsonl) records decisions and gates. [Verification](.agent/evidence/living-world.json) and [gameplay captures](.agent/evidence/living-world/) identify the tested source. The [hardware protocol](docs/NATIVE_4K.md) defines the 4K60 target. [Earlier editions](docs/Previous-editions.md) retain the older adventures and technical notes.
