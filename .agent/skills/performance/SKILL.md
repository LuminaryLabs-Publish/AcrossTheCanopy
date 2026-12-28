---
name: canopy-performance
description: Separate hardware frame timing from software captures for Across the Canopy. Use for performance requests.
---

Call `canopy.profile` with `query` set to the topic "performance" followed by the user goal. Separate hardware frame timing from software captures.
Measure flight, descent and market turns on hardware. Check stalls and memory against the hardware protocol.
Read the hardware protocol. Use mode=probe only with a running local preview and a supported GPU.
Report the result, remaining gap and next dependency. Record a completed pass through canopy.reconcile when authorized.
