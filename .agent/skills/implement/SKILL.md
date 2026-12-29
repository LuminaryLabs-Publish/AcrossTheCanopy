---
name: canopy-implement
description: Edit scoped providers and their bindings in one batch, then rerun failed gates for Across the Canopy. Use for implement requests.
---

Call `canopy.plan` with `query` set to the user goal. Edit scoped providers and their bindings in one batch, then rerun failed gates.
Use the returned source paths, contracts and latest decisions.
Use Codex edits only in the authorized scope. Use canopy.validate with run=true and fix failures before recording evidence.
Report the result, remaining gap and next dependency. Record a completed pass through canopy.reconcile when authorized.

Kit 0.2.0 audit

Read `canopy.diagnose` for the failed node. Fix its producer and rerun that node with `retry:true`. Regenerate the checkpoint after game edits.
