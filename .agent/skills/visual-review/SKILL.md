---
name: canopy-visual-review
description: Compare opening and flight captures with both reference views for Across the Canopy. Use for visual review requests.
---

Call `canopy.compare` with `query` set to the user goal. Compare opening and flight captures with both reference views.
Use the returned source paths, contracts and latest decisions.
Open the actual frames and report each mismatch. Never infer art approval from a render or flight pass.
Report the result, remaining gap and next dependency. Record a completed pass through canopy.reconcile when authorized.
