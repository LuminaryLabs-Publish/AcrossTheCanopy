> Living world · Start at [the production spine](.agent/spine.jsonl). The editable game is in source/. Use npm ci with the pinned 0.0.8 dependency. Older update and deployment notes are historical. Keep publication separate from main checkpoints.

# Across the Canopy agent operating contract

Across the Canopy opens in a persistent forest. A traveler can learn to glide, trade, build, survey and enter either authored adventure from the same landing. The editable application is in `source/`. The root build is historical. Pages builds from `source/dist`.

## Read order

1. `AGENTS.md`
2. `.agent/start-here.md`
3. `.agent/spine.jsonl`, then `.agent/passes/living-world/plan.md` and the affected records in `.agent/spines/`
4. `.agent/memory.md`
5. `.agent/workflow.md`
6. `README.md`
7. `docs/LIVING-WORLD.md` and `docs/NATIVE_4K.md`
8. `source/production/AcrossTheCanopy.nexus`, relevant recipe dependencies and data
9. relevant `source/src/` and tests. Use `docs/Previous-editions.md` for older workflows.

## Architecture

- Build gameplay and rendering features through NexusEngine’s semantic domain architecture. Put reusable state, lifecycle, and contracts under the existing domain/DSK that owns them; let the game composition assemble those services. Keep story and product-specific rules in the AcrossTheCanopy product Kit. Use public domain services and avoid parallel registries or duplicate state owners. Verify the public contract at the revision recorded in the manifest and lockfile.

## Hard boundaries

- `source/` is the editable source authority. Do not hand-edit root hashed build assets as product source.
- GitHub Pages normally rebuilds `source/dist`. Check live workflow state before a main update. Preserve the no-deployment boundary and validate locally. A push must not trigger deployment.
- Keep the regional world and both adventures accessible through one main page. Preserve all three save formats.
- **The Upward Signal** has five authored locations and seven routes. Its return consequence belongs to Hanging Rows.
- The deterministic 2,300-tree forest uses cell visibility and LOD for atmosphere/streaming context and must not own authored story route placement.
- Preserve the no-visible-conventional-ground rule.
- Gameplay logic targets stable IDs and roles, not primitive mesh names/colors.
- Use the locked 0.0.8 source revision 7f5f0125d. See `.agent/goal.md` and `docs/NEXUSGL_RENDERING.md` for integration status and proof limits.
- Product-specific story/dialogue/puzzle/choice behavior remains in the AcrossTheCanopy story Kit; do not move it into reusable engine ownership casually.
- Test/build/capture evidence tiers must remain distinct from subjective final-art/gameplay-quality approval.

## Validation

Reproduce the Engine commit pinned by the manifest and lockfile.

```bash
cd source
npm ci
npm run validate
```

`npm run validate` runs the Node test suite and a Vite build. The five-minute capture adapter is a separate deterministic replay/evidence path.

## Scope discipline

Documentation findings may be corrected during Upkeep. Engine/runtime/product behavior findings belong in `.agent/feedback.md` unless separately authorized.

Push each verified major AcrossTheCanopy change to the actual default `main` as a checkpoint. Keep Actions disabled; do not wait to accumulate unrelated major changes, create branches/PRs, or deploy.
