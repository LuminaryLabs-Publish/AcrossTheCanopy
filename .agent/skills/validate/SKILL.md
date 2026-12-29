---
name: canopy-validate
description: Run affected tests, then batch regression and inspect logs for Across the Canopy. Use for validate requests.
---

Call `canopy.validate` with `query` set to the user goal. Run affected tests, then batch regression and inspect logs.
Use the returned source paths, contracts and latest decisions.
Read only the affected producer and consumer files. Cite observed evidence and mark missing proof open.
Report the result, remaining gap and next dependency. Record a completed pass through canopy.reconcile when authorized.

Kit 0.2.0 audit

For Kit audits call `canopy.validate` with `checkpoint`, `node` and `run:true`. Retry one unresolved node with `retry:true`. Use `node:all` only for explicit batch verification.
