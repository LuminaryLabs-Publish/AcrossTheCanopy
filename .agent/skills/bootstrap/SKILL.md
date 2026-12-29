---
name: canopy-bootstrap
description: Check the lock, chart and last decision before starting a new session for Across the Canopy. Use for bootstrap requests.
---

Call `canopy.bootstrap` with `query` set to the user goal. Check the lock, chart and last decision before starting a new session.
Use the returned source paths, contracts and latest decisions.
Read only the affected producer and consumer files. Cite observed evidence and mark missing proof open.
Report the result, remaining gap and next dependency. Record a completed pass through canopy.reconcile when authorized.

Kit 0.2.0 audit

For 0.2.0 audits request the failure summary from `canopy.diagnose` with only `checkpoint`. Follow one failing node at a time.
