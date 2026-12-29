---
name: canopy-release
description: Inspect release evidence and unresolved gates before requesting publication for Across the Canopy. Use for release requests.
---

Call `canopy.release` with `query` set to the user goal. Inspect release evidence and unresolved gates before requesting publication.
Use the returned source paths, contracts and latest decisions.
Read only the affected producer and consumer files. Cite observed evidence and mark missing proof open.
Report the result, remaining gap and next dependency. Record a completed pass through canopy.reconcile when authorized.

Kit 0.2.0 audit

Supply the WorldBuild checkpoint to `canopy.release` to re-evaluate all gates. Any failed, blocked, stale or unverified node prevents acceptance.
