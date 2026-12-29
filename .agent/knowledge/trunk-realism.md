# How a giant tree changes its surroundings

**Decision under review**. Let the strength of each section, its supports and the load it carries decide what survives. Fungal coverage and wood strength are separate measurements. In this world a fungal mat can bind a damaged joint even as the wood inside weakens. Keep the giant scale and ocean as world rules. Calibrate the consequences at that scale.

## First case to prove

On the saved patch, a 479.677 m tree came to rest across two other trunks. The first support was already covered in mycelium. Does that end stay up when the wood inside softens?

| Seed 41731, address [0, 0, -18] | Observed in Trunk/1 |
|---|---|
| Bridge `base/41731/1/-13/trunk` | Lands in model year 367.267. Its only contacts are two older logs. |
| Support `base/41731/1/-11/trunk` | Covered by year 313.179. Touches the bridge near samples 21.25 to 21.625. |
| Support `base/41731/2/-14/trunk` | Covered by year 367.391. Touches the bridge near samples 66.25 to 67.25. |

In the [verified checkpoint](../evidence/trunk.json), 18 of 29 landed trees touch earlier wood. Three rest solely on other logs. The longest support chain is four logs. All 2,337 axis samples retain identical positions and radii between landing and year 451. All have full fungal coverage by then. The current test explicitly checks this rigid result. The checkpoint proves placement and coverage only.

Keep this checkpoint as a control. In a separate future version compare (1) intact bearings, (2) weakened wood with an intact fungal tie, (3) one bearing broken, (4) a second impact. Hold the seed, contacts, clock and viewpoint fixed until the intervention. A changed pose requires a recorded cause. A stable pose requires enough support. The bridge might pivot, split, lodge lower or remain braced. No outcome is guaranteed by its age.

## What the Kit should reuse

- [Planet, FungalOcean, Root and Trunk](../../docs/FUNGAL-OCEAN.md) already agree on site, seed, root sockets, feeder access, tapered axes and contact samples. [Trunk](../../source/src/living/trunk.js) schedules death and sequential falls. [The sampler](../../source/src/living/trunk-time.js) rotates intact wood, then advances a surface coating. Its slowed fall and model years are for inspection.
- [Regional growth](../../source/src/regions/growth.js) already records catches, load paths, decay, fungal binding, failure and rooting pockets. It removes a failed host and rebuilds dependents. Reuse those rules and identifiers where compatible. Translating them to moving pieces and arbitrary contact positions remains open.
- [Cohort](../../source/production/Cohort.nexus) uses [succession and rootingSoil](../../source/src/living/planet.js) to account for fallen material, bound wood, litter, soil and loss. This is a seasonal site estimate. Count a given tree's material once when reconciling detailed events with the site. The Trunk stop does not run Cohort.
- [D06](../spines/D06.jsonl) and [R16](../spines/R16.jsonl) already call for host history, competition, regeneration, support after decay and bounded catch-up. Keep those gates. No new gameplay, canopy generation or engine work is assumed here.

## Realism checks in dependency order

The original checklist below defines the target. See [the five-stop evidence](../evidence/wood.json) and [scope and limits](../../docs/FUNGAL-OCEAN.md#reading-the-limits) for later results. The first timber pass covers projected vertical loading through one new bare generation. Continuous dynamics, regional integration and player effects remain open. Each row asks for an observable difference with one input changed. Reuse the same saved patch and also exercise an empty, dry or extreme case where relevant.

| Stage | Cause and visible consequence | Evidence to collect |
|---|---|---|
| 1. Habitat | Water table, current, temperature, nutrients, oxygen and mat thickness vary across caves, banks and exposed surfaces. | A wet bank, dry ridge and oxygen-poor submerged pocket produce different histories. Preserve open shafts. |
| 2. Anchoring | Buttress reach, asymmetry, feeder access and substrate strength limit the mass a root can carry. Roots can loosen or be torn up. | Remove a brace or feeder. Compare carrying capacity, lean and failure mode. |
| 3. Growth | Local supply, competition, transport height and exposure constrain taper, growth rings, lean and survival. | Two trees competing for a finite patch cannot each spend all its resources. Preserve the original socket. |
| 4. Injury and death | Age, drought, heat, disease, fire, wind and lost support can wound a living tree. Dead trees can remain standing. | Distinguish a scar, hollow, dead standing stem, broken top and uprooted tree under different loads. |
| 5. Wood condition | Track bark, cracks, exposed ends, moisture, density, grain, sound outer shell and decayed core by section. | Compare a hollow section with an intact one under the same load. Check bending, shear and crushing separately. |
| 6. Fungal spread | Contact, wounds and climate govern spread. Internal decay and external binding act on different timescales. | Hold visible coverage constant while changing structural condition. A bound joint can outlast a bare one. |
| 7. Support and stress | Use actual bearing positions, span, overhang, self-weight, trapped water and weight from above. Distribute forces and turning effects through contacts. | Compare a supported span, a long overhang and a fresh load. Validate balance and capacity at each bearing. |
| 8. Failure | Sag, creep, splitting, crushing, slip or root pullout precede local failure. A sound short section can survive beside a rotten one. | Break only where demand exceeds remaining strength. Keep parent ID, break location, grain direction, cause and retained stump. |
| 9. Fall and impact | Gravity, lean, wind and strikes choose the path. Pieces can pivot, glance off, lodge, splinter, roll or slide. | Check the entire swept path and impact speed. A struck neighbour may fail. No passing through supports or gaining energy from rest. |
| 10. Water and mat | Soft mat compresses or tears. Water displaces floating wood. Current moves it, saturation changes buoyancy and dense pieces sink. | Compare a floating dry fragment with waterlogged wood and a piece spanning a real void. Water level alone cannot be a hard floor. |
| 11. Pile collapse | Removing one support redistributes weight, sometimes stabilising the pile. New contact can load an older piece. | Recheck connected pieces until stable. An unrelated pile stays unchanged. Reject floating pieces, penetration and endless motion. |
| 12. Breakdown | Bark falls away, fibres separate, cavities collect water and wood becomes fragments, trapped litter or transported debris. | Preserve dry mass across fractures. Account for material transferred, decomposed or carried away. Track absorbed water separately. |
| 13. Return and renewal | Retained debris changes local nutrients, moisture, support and drainage. Suitable pockets become seedbeds. | Compare trapped and washed-away debris. Only viable sites establish new roots. New growth adds load. Never mutate the old checkpoint. |
| 14. World response | Gaps redirect air, light, fog and rain. Broken supports alter paths, shelter and later settlement anchors. | Later integration must update visual geometry, collision, airflow and affected routes together. Keep the isolated test free of branches and foliage. |
| 15. Player evidence | Frayed wood, strained fungal cords, sag, creaks, dust, ripples and exposed fracture faces reveal causes. | Match physical events to warnings and aftermath from a fixed camera. The player should be able to identify which support failed. |
| 16. Persistence and cost | One authoritative time and event history must survive saving, streaming and changes in detail. Animate falls separately from ecological time. | Compare continuous, paused, reloaded and unloaded runs across a season boundary. Preserve IDs, supports, mass and outcomes. Limit detailed motion to affected pieces and measure the cost of a cascade. |

## How to run the review

1. Use Kit bootstrap, inspect, dependencies and plan with the query `trunks roots fungal ocean deadwood`. Read the latest spine entry. Keep the original four-stage stop. Distinguish existing regional behavior from evidence for this patch.
2. Run `node .agent/app/runtime.mjs factory '{"factory":"Trunk","run":true}'` from the repository root. Compare output to the stored receipt. Follow [the checkpoint procedure](../../docs/FUNGAL-OCEAN.md) for local views. Sample `trunkLine(t, trunkAt(t, year))` at each landing and at the end. Compare position and radius separately from coverage. Group contacts by `on` and deduplicate adjacent samples of the same support.
3. Validate the baseline with the Kit. For serial checks from `source/` use `node --test --test-concurrency=1 test/ocean.test.js test/root.test.js test/trunk.test.js test/region-growth.test.js test/region-intergrowth.test.js test/living-world.test.js`. Current tests cover the older contracts. Add separate checks for changed behavior before claiming it works.
4. At each future pass save the input, state just before failure, first fracture, final stable pile and later regrowth. Record the affected IDs, model time, cause, load, capacity, supports, material balance and matched images. Compare a control and a changed case. On failure repair the earliest producer and replay its consumers.
5. Use Kit reconcile to append the goal, decision, evidence, gaps and next dependency. Reread the spine. Keep world state in checkpoints and use the spine for decisions and proof. Leave untested rows open.
