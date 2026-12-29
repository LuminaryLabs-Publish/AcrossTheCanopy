---
name: canopy-reconcile
description: Append verified decisions, gaps and the next action to the spine for Across the Canopy. Use for reconcile requests.
---

Call `canopy.reconcile` with `query` set to the user goal. Append verified decisions, gaps and the next action to the spine.
Use the returned source paths, contracts and latest decisions.
Use entry with goal, decision, evidence, gaps and next strings. Submit only when authorized, then reread canopy.spine.
Report the result, remaining gap and next dependency. Record a completed pass through canopy.reconcile when authorized.

Kit 0.2.0 audit

Record the checkpoint, failed node, measured result and remaining gate. Do not append unrelated raw reports.
