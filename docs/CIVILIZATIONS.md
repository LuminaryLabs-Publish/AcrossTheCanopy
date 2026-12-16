# Across the Canopy · The Braidwood crossing

This is the first playable civilization pass. Open the [game](https://luminarylabs-publish.github.io/AcrossTheCanopy/) with WebGL 2. A new default journey uses Confluence and seed 41731. Any movement key or tap skips the arrival. The menu can replay it from the starting market.

## First trip

1. Press **J** on the round deck and accept Ada Elm’s commission. The stock in a new pack is enough for a first delivery.
2. Walk north. The first shop on the left sells resin. Press **E** at a shop or workshop, then **C** to open the crafting book. One hinge unlocks the sail, harness and lantern. Finished equipment fits automatically.
3. Return to the deck with **R**. Use **E** to descend by lift or open **M** and take passage to the marked destination. **J** completes the delivery there. With two units you can fund a public lantern instead of taking payment.
4. Use the atlas to face a destination, then hold **Space** to glide. Aim down to dive, pull up to open the wings, brake with **B** and release to fold. A wilderness lead requires flying. Passage is a time skip between inhabited decks, charged to the world clock at 25 m/s.

Regional saves remain in their original browser storage. The city edition has a separate configuration key. The [classic edition](https://luminarylabs-publish.github.io/AcrossTheCanopy/?classic=1) and World tools retain access to older journeys. The existing authored stories remain available from the menu.

## What the numbers mean

Run `node scripts/civilization-census.mjs` from the repository root to reproduce the [census](../.agent/evidence/civilizations/census.json). From `source`, run `npm test` and `npm run build -- --base=/AcrossTheCanopy/`.

- The geography planner assigns founding catchments at eight different scales independently of forest streaming. Local wind, age, openings, water, transport opportunities and the growth field contribute to the plan. Host cells still supply the physical placement grid. Distances between comparable settlements are design ranges with possible exceptions. Local charts show selected ports within and beyond the visible region.
- 28,917 out of 30,000 uniformly sampled grove addresses were uninhabited on the default seed. This measures equal-volume cell occupancy. Actual travel distances and visibility vary along each route. Discoveries such as ruins do not count as populated.
- Braidwood has 75 connected landings across 1,567 m horizontally and 800 m vertically. A breadth-first walk covers every landing. Terrain tests sample 67 bridges in both directions and sweep 580 open entrances. The 1,200 plots include 120 shops and 100 daily work opportunities. Public decks, turbines and their existing trade fixtures are shared infrastructure.
- The catalogue contains 500 building uses in 25 modular families. Braidwood uses 180 entries. Five histories, five forms and twenty specialties give 500 settlement recipes. They share meshes and behaviors. Only a subset has received a visual review.
- A stable census produces identities, households, work sites and schedules on demand. Braidwood has 8,000 identities. A limited set appears on nearby streets. Existing workshops catch up against the world clock and local scarcity changes by day. The population does not run thousands of independent pathfinding or economic simulations.
- Seventy-five named givers feature in 100 recombined personal commissions and 15 regional episodes. These use delivery mechanics with a payment or civic contribution choice. Twelve wilderness events include physical landmarks, text and salvage. The opening is an in-engine camera move with captions. The full narrative and ecosystems remain in production.

## Five recorded reviews

Each row describes the issue seen in that build and the ten changes applied for the next build. The sixth recording checks the integrated result. See [playback evidence](../.agent/evidence/civilizations/playback.json) for the separate bundle IDs and video digests.

| Review | Observation | Ten refinements |
| --- | --- | --- |
| 1 | Rows lacked a distinct skyline and interiors were bare. | Pitched roofs and ridges, end windows, post shoes, knee braces, paneled doors, stocked shelves, balcony rails, striped awnings, hanging signs, studded plank walks. |
| 2 | Windows clipped to yellow and materials read alike. | 1,024 pixel maps, directional wood relief, pore occlusion, weathered timber, filtered cloth weave, textile sheen, oxidized metal, roughness-dependent GGX highlights, foot contact shading, varied window luminance. |
| 3 | Bridge ends dropped below the streets and distant districts lost shape. | Street-aligned spans, cached collision segments, staggered homesteads, larger untouched regions, twelve landmark compositions, rotating turbine proxies, window bands, shared pipes, underslung additions, walkable overhead galleries. |
| 4 | Outposts looked like the market and pedestrians blocked the lens. | Settlement specialties and histories, district zoning, local scarcity, distinct regional stories, alternate lantern outcomes, storefront goods, staffed counters, staggered gait and body scale, camera clearance, district sound cues. |
| 5 | It was hard to locate vendors or judge vertical travel. | Skippable arrival, projected lift map, shop directory, grouped landings, headings and elevation, route times, commission tracking, crafting folio, narrow-screen controls, cached and combined distant silhouettes. |

## Rendering and qualification

The existing octree retains bounded detail levels with view and speed hysteresis. It streams close interiors, medium exteriors and simplified residents, then grouped streets and lit silhouettes with a distance fade to 10 km. The bands are approximate, with a 390 m forest search and a 295 m start for far proxies. The material shader uses procedural 1,024 by 1,024 maps and a microfacet response. It is still stylized. Some storefronts share silhouettes, generated structures can intersect nearby foliage, and distant representation changes can be visible.

Recordings use the production Pages bundle in Chromium with SwiftShader at reduced quality, 960 by 540 output, fixed 60 Hz simulation, and two captured frames per second. Each file contains 180 seconds of interaction including paused menus. No audio is recorded. Frame submission measurements exclude GPU completion and screenshot encoding. They cannot establish presented FPS or the physical GPU rendering budget.

The sandbox pass covers 217 automated tests and browser interaction. Physical GPU timing, hardware memory limits, all class spacing distributions, sustained dense capital play and device-specific accessibility still need qualification. R09 and final art and release gates remain open. Shared Kits, the engine pin and deployment workflow are unchanged.
