---
name: canopy-debug
description: Trace the failing check back through upstream bindings for Across the Canopy. Use for debug requests.
---

Call `canopy.diagnose` with `query` set to the user goal. Trace the failing check back through upstream bindings.
Use the returned source paths, contracts and latest decisions.
Read only the affected producer and consumer files. Cite observed evidence and mark missing proof open.
Report the result, remaining gap and next dependency. Record a completed pass through canopy.reconcile when authorized.

Kit 0.2.0 audit

Pass `checkpoint` alone for failures, then add `node` to inspect one report. After repair call `canopy.validate` with that checkpoint, node, `run:true` and `retry:true`. Never change a receipt to mark success.
