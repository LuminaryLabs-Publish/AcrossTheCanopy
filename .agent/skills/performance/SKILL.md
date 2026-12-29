---
name: canopy-performance
description: Separate hardware frame timing from software captures for Across the Canopy. Use for performance requests.
---

Call `canopy.profile` with `query` set to the topic "performance" followed by the user goal. Separate hardware frame timing from software captures.
Measure flight, descent and market turns on hardware. Check stalls and memory against the hardware protocol.
Read the hardware protocol. Use mode=probe only with a running local preview and a supported GPU.
Report the result, remaining gap and next dependency. Record a completed pass through canopy.reconcile when authorized.

Kit 0.2.0 audit

Select `streaming` for lookahead. Use `canopy.profile` with the checkpoint for `hardware`. A probe is diagnostic. The display protocol opens a browser and needs an explicit hardware run request.
