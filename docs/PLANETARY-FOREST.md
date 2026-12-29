# The planetary forest

Use the AcrossTheCanopy Kit query `planetary`. This is a bare-timber history study with a standalone field viewer. Monarch 0.0.8 remains locked to `7f5f0125d`. The game entry point and its save files stay separate.

## Reproduce a stop

Use Node 22 with dependencies installed by `npm ci` under `source/`. Run these commands from the repository root.

```sh
node .agent/app/runtime.mjs inspect '{"query":"planetary"}'
node scripts/planet.mjs 10
node scripts/verify-planet.mjs
```

Choose a stop from 1 through 10. The first command inspects the current production spine. The second uses the Kit factory tool and the registered operation in `source/production/PlanetHistory.nexus`. It checks the preceding checkpoint if available and otherwise rebuilds its ancestry. The third replays from the authored seed and compares each digest with the committed Kit evidence. Local checkpoints and pictures are also checked when present. The binary payloads are compressed data inside JSON, with no mesh dependency. Do not overwrite an accepted checkpoint with a new seed or atlas. Keep each field study and its evidence together.

To capture the selected stop, run `node scripts/inspect-planet.mjs 10` with a WebGL 2 hardware browser. Set `CHROME_PATH` to Chrome and `PLAYWRIGHT_MODULE` to the file URL of an installed Playwright module if these tools are outside the default paths. Outputs go to `evidence/Planet/P10.*` and adjacent run and capture records. Screenshots show the scene rendered from the checkpoint. The repository stores the receipts in `.agent/evidence/planet.json`. The production spine stores decisions and gaps.

## Read the result

Open `P10.html` locally. Drag to rotate and scroll to zoom. Move the slider between generations 1, 10, 30, 47, 100, 116 and 160. The map uses elevation, water, woody biomass and fire. The surface shading adds local variation. Only the saved cell values are simulation data.

Choose **Fly through Rimwatch** to explore the final survey. Drag to look, use WASD to move and Q/E to change height. H hides the controls. The lower buttons compare stages inside the selected stop. Use the individual P01–P09 files for the original earlier states. The viewer has one detailed landing area, at Rimwatch.

## How the history is formed

- The chart in `source/data/planet.json` supplies scale and Skywell anchors. `forest-atlas.json` adds geological fields, water and heat controls, four events and a 145-year generation.
- Planet, FungalOcean, Root, Trunk and the five verified Wood operations provide a checked local control. The history reducer reads the completed products without changing earlier receipts. There are no branches, foliage, actors or settlements in this sequence.
- Stops 1–5 expand the same coordinate census from 1 to 10,000 representative host sites. The close pile resolves individual beam loads and fractures. Regional rolling, sinking, cavities, burial and migration use reduced models. Site counts describe the census, including empty or dead hosts.
- Stops 6–9 continue from the previous population. New cohorts inherit traits, host conditions and moisture. Seed donors spend one transfer at most per tick. The two-dimensional neighbourhood and underground flow estimates feed the vertical strata. Regional water stores warm up from the authored past, then 187 catchments exchange runoff and receive wind and fire disturbances.
- Stop 10 runs 160 generations over a 256 × 128 equal-area grid. Summary records cover every generation. Seven maps store compressed channels. The Rimwatch survey informs its coarse home cell through generation 100 and receives planetary climate for the final 60 generations. Its detailed record includes 10,000 sites. The viewer rebuilds representative timber over the local fungal geometry and the existing 24 trunk axes.
- The viewer predicts up to 1.75 seconds or 180 metres ahead. Its working set holds up to 90 refined bodies. Far geometry uses shared control points. The four-octave material lookup saves GPU work while retaining 3840 × 2160 colour and depth buffers. The current test samples 300 animation-frame intervals across three short out-and-back moves. It does not certify long-duration gameplay, other hardware or arbitrary planetary landings.
