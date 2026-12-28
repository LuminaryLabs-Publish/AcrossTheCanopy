# Expedition

## First flight

A fresh main-page world starts above Rimwatch. Wait for the warning, press Space or tap the canvas to jump. Bank with A and D or the touch stick. Dive with Shift or the Dive control. Three collisions or a missed descent restart the approach. R retries immediately. The current rescue checks a 108 m descent with the wing open. The nets are a visual cue. The transfer to Braidwood is scripted.

At Bell Market, take amber resin with H or the gold button. J opens the field journal. Offer the raft crews a bridge or ferry. The bridge keeps timber affordable. The ferry shortens cable journeys. A different errand opens for each choice. Set it aside to follow another route. The Common Lift and The Upward Signal continue to keep their own saves.

## Reading the forest

- Amber particles rise from heated air east of a grove. Bank into the updraft. The wind arrow is relative to your heading. Your airspeed and vertical speed are shown separately.
- F pulls up using airspeed. Shift dives. Brake with B. G opens or folds the glider outside the escape. R recalls the most recent safe deck.
- Harvest on a landing or walkable bough. A resin tap takes three dawns to fill. Fibre returns in two, deadwood in six and brass in nine. A resource stays spent across travel and reload.
- Open Craft with C. A reinforced sail cuts drag, a harness helps running and a lantern lights the depths. Gear uses ingredients directly. Hard arrivals damage the wing. Repair on a landing through Journal → Pack with one cloth and one resin.
- A saved walking character retains the earlier training. A fresh test profile with `?training=1` starts there. Export the regional world from Journal → Field notes and backups before replacing a slot. Back up either separate adventure independently.

## Build and state ownership

The editable game lives in `source/`. The root static assets are historical. The runtime and production graph use the NexusEngine (Monarch) branch `0.0.8` at `7f5f0125d267c2b42e067b9f914b9d0c8bec60b3`. The installed package reports version `0.0.7`. Verify the commit in the lockfile and runtime when comparing builds. No external factory checkout is required.

| Data or recipe | Runtime responsibility |
| --- | --- |
| `data/expedition.json` | Launch timing, text, drop, resources, equipment, wear and field notes |
| `data/campaign.json` | Two adventure links and ten regional scenes with costs, route conditions and one-time outcomes |
| `TreeBlueprint.nexus` | Stable per-axis spans and shared endpoints in local metres |
| `TreeSection.nexus` | Three capped shell variants and representative detail meshes, generated from the same code as the live stream |
| `Entity.nexus` | Grove-owned resource locations and material identities |
| `Encounter.nexus` | Opening and response catalogue for the campaign and home seed |
| `GameState.nexus` | Versioned initial state for a fresh slot. The saved chronicle owns subsequent changes |

WorldBuild fully generates one requested site for inspection. The browser starts from the four small narrative recipes and samples the same geometry providers on demand. A cell retains a continuous structure with independent collision paths. Nearby sections add bark growth, twigs and bending leaf cards. New work is limited to five detail uploads per frame and 54 resident detail spans. Cell prediction considers velocity, bank and the change in wind ahead. A worker may compute cells while the previous version remains visible.

The regional save stays at version 1 with an optional chronicle field. It records an opening checkpoint, wear, learned observations, harvest count and spent resource addresses. Reopening a flight restarts the approach. If another tab changes a slot, journal writes stop and the current session remains available for backup.

## Reproduction

Follow [the complete local validation procedure](LIVING-WORLD.md#repeat-the-production-checks). A job can set `scenario` to `warning`, `flying`, `landed`, `torn` or `nursery`. Exported starts never replace a real player's save. The check writes disposable save documents per seed and scenario, reopens them through the live reader and compares the result.

The two controller routes use real movement, gathering, passage, projects and crafting. Only the two external narrative return receipts are fixtures. The separate branch matrix supplies resources and prerequisites to test response logic. Neither substitutes for a timed full playthrough.

The 720-minute campaign, final story text, visual acceptance, sustained physical 4K60 and publication remain separate decisions. Simon retains the cause of the fire and the fate of the mother.
