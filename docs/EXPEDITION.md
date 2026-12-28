# Expedition

## First flight

A new game starts in the rented rooms at Rimwatch. Press Space or G, or tap the canvas. You are flying the regional glider immediately. A and D bank, Shift dives and F pulls up. The burning spars can damage the sail. If you want to land early, steer right toward the two lamps on Mender’s Rest. Otherwise, dive between the trees. The east and west openings stay clear throughout the 20,736 m shaft. Watch for limbs and decks deeper in the forest. You can bank back through the same opening.

There is no automatic transfer. R is a voluntary recall to your last safe deck, initially Bell Market. At Bell Market, take amber resin with H or the gold button. J opens the field journal. Offer the raft crews a bridge or ferry. The bridge keeps timber affordable. The ferry shortens cable journeys. A different errand opens for each choice. Set it aside to follow another route. The Common Lift and The Upward Signal continue to keep their own saves.

## Reading the forest

- Amber particles rise from heated air east of a grove. Bank into the updraft. The wind arrow is relative to your heading. Your airspeed and vertical speed are shown separately.
- F pulls up using airspeed. Shift dives. Brake with B. G opens or folds the glider. R recalls the most recent safe deck.
- Harvest on a landing or walkable bough. A resin tap takes three dawns to fill. Fibre returns in two, deadwood in six and brass in nine. A resource stays spent across travel and reload.
- Open Craft with C. A reinforced sail cuts drag, a harness helps running and a lantern lights the depths. Gear uses ingredients directly. Hard arrivals damage the wing. Repair on a landing through Journal → Pack with one cloth and one resin.
- A saved walking character retains the earlier training. A fresh test profile with `?training=1` starts there. Export the regional world from Journal → Field notes and backups before replacing a slot. Back up either separate adventure independently.

## Build and state ownership

The editable game lives in `source/`. The root static assets are historical. The runtime and production graph use the NexusEngine (Monarch) branch `0.0.8` at `7f5f0125d267c2b42e067b9f914b9d0c8bec60b3`. The installed package reports version `0.0.7`. Verify the commit in the lockfile and runtime when comparing builds. No external factory checkout is required.

| Data or recipe | Runtime responsibility |
| --- | --- |
| `data/expedition.json` | Opening text, vertical sections, fire, resources, equipment, wear and field notes |
| `data/campaign.json` | Two adventure links and ten regional scenes with costs, route conditions and one-time outcomes |
| Skywell.nexus | Seed, collapse, regrowth, tree anchors and signed world extent |
| Forest.nexus and Settlement.nexus | Shared tree plan, homes, refuge and Bell Market host |
| Wind.nexus and Fire.nexus | Currents, shelter, lift, ignition, collapse and evacuation timeline |
| `TreeBlueprint.nexus` | Stable per-axis spans and shared endpoints in local metres |
| `TreeSection.nexus` | Three capped shell variants and representative detail meshes, generated from the same code as the live stream |
| `Entity.nexus` | Grove-owned resource locations and material identities |
| `Encounter.nexus` | Opening and response catalogue for the campaign and home seed |
| `GameState.nexus` | Versioned initial state for a fresh slot. The saved chronicle owns subsequent changes |

WorldBuild fully generates one requested site for inspection. The browser starts from seven small chart and scenario recipes and samples the same geometry providers on demand. A cell retains a continuous structure with independent collision paths. Nearby sections add bark growth, twigs and bending leaf cards. New work is limited to five detail uploads per frame and 54 resident detail spans. Cell prediction considers velocity, bank and the change in wind ahead. A worker may compute cells while the previous version remains visible.

The regional save stays at version 1 with an optional chronicle field. It records an opening checkpoint, wear, learned observations, harvest count and spent resource addresses. New expedition saves include the exact pilot state, camera heading and fire clock. Returning restores the flight and derives destroyed decks and evacuations from that clock. Earlier saves without this record retain their last supported checkpoint. If another tab changes a slot, journal writes stop and the current session remains available for backup.

## Reproduction

See [Rimwatch](RIMWATCH.md) for the section geometry, opening controls and crossing checks.

Follow [the complete local validation procedure](LIVING-WORLD.md#repeat-the-production-checks). A job can set `scenario` to `warning`, `flying`, `landed`, `torn` or `nursery`. Exported starts never replace a real player's save. The check writes disposable save documents per seed and scenario, reopens them through the live reader and compares the result.

The two controller routes use real movement, gathering, passage, projects and crafting. Only the two external narrative return receipts are fixtures. The separate branch matrix supplies resources and prerequisites to test response logic. Neither substitutes for a timed full playthrough.

The 720-minute campaign, final story text, visual acceptance, sustained physical 4K60 and publication remain separate decisions. Simon retains the cause of the fire and the fate of the mother.
