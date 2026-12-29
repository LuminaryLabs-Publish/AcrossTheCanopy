---
name: canopy-plan
description: Order affected producers before consumers and define failure gates for Across the Canopy. Use for plan requests.
---

Call `canopy.plan` with `query` set to the user goal. Order affected producers before consumers and define failure gates.
Use the returned source paths, contracts and latest decisions.
Read only the affected producer and consumer files. Cite observed evidence and mark missing proof open.
Report the result, remaining gap and next dependency. Record a completed pass through canopy.reconcile when authorized.

Kit 0.2.0 audit

Choose a workflow or pass `audit:true` with a specific query to `canopy.plan`. Prefer a single node. Read only the reported prerequisites.
