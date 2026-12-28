# Expedition gameplay review

These are frames captured in Chromium 138 on the local production build using SwiftShader. The [automated report](../expedition.json) ties them to the source fingerprint. This run covers a fresh save using normal requestAnimationFrame timing. Software frame rate does not measure high-end PC performance.

## The warning

![A traveler standing in a rented room looks out toward the first fires.](warning.jpg)

## Emergency flight

![A glider dives over the rescue nets as burning spars fall through the Skywell.](flight.jpg)

## Bell Market

![The pilot stands beside an amber resin tap at Braidwood.](landing.jpg)

## The ferry choice

![A field journal records the decision and offers the next errand.](crew.jpg)

## Cold reload and graphics recovery

![Braidwood after reloading the saved game.](resume.jpg)

![A replacement graphics surface renders the same landing after a deliberate context loss.](recovered.jpg)

The journal retained the ferry decision. The spent tap stayed absent. The context-loss check waits for a newly created forest layer, resumed section uploads and a valid gameplay snapshot. A separate fault test forces a failed atlas allocation path.

## Still open

The current escape has a scripted rescue threshold. A visual review of the collapsing settlement, fire, faces, moving canopy transitions and the sense of scale remains open. Regional scenes are playable drafts. Final narrative, timed complete player routes and sustained hardware checks are still required.
