# Data model

## Plan document (client-side)

A plan is a **document of entity collections** keyed by id, not a nested tree
([ADR-0011](../decisions/0011-plan-as-entity-document.md)). Generic machinery lives in
[`packages/core/src/doc/`](../../packages/core/src/doc/), and entity types in
[`packages/core/src/model/entities.ts`](../../packages/core/src/model/entities.ts). The code wins if it
and this doc disagree.

| Collection    | Entity     | Status                                                                                                                        |
| ------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `meta`        | `PlanMeta` | Live. A single entity `plan`: name, units, createdAt                                                                          |
| `walls`       | `Wall`     | Live (v2). Straight segments of kind `wall`, `door`, or `window` ([ADR-0013](../decisions/0013-openings-as-wall-segments.md)) |
| `layouts`     | Layout     | Planned: named furniture arrangements                                                                                         |
| `items`       | PlacedItem | Planned: furniture, referencing `layoutId`                                                                                    |
| `clearances`  | Clearance  | Planned: referencing `itemId`                                                                                                 |
| `annotations` | Annotation | Planned                                                                                                                       |

Changes are batches of `{ collection, id, value | null }` with an origin (`local`, `load`, `remote`,
`undo`). Per-browser state (selection, tool, grid snap) is not in the document.

### Invariants

- **All lengths are inches** ([ADR-0008](../decisions/0008-canonical-unit-inches.md)). `units` is display only.
- **Coordinates**: +x right, +y down (canvas convention). `PlacedItem.position` is the item's center.
  `rotation` is degrees clockwise.
- **Walls** are straight segments, never curved. Connected walls share exact endpoint coordinates
  (the pen snaps to existing endpoints and rounds to 1"), so "same corner" means equal `x`/`y`.
  Local edits are normalized before commit: no two walls overlap on a line (they get merged), no
  endpoint lies strictly inside another wall (it gets split there), and no two inline walls meet at
  an otherwise bare corner (they get merged). There is
  no separate corner/vertex entity ([ADR-0010](../decisions/0010-walls-as-segments.md)).
- **IDs** are `crypto.randomUUID()` strings. Entities refer to each other by id, and **a reference may
  dangle** (a peer deleted the target). Readers must cope.
- **Unchanged entities keep their object identity** through edits. Change detection diffs by reference,
  so a function that copies untouched entities would report them all as changed.
- **Versioning is per collection.** Changing an entity's stored shape means bumping that
  `CollectionSpec.version` and adding a `migrations[oldVersion]` step. Never edit an existing step.
- **Migrations go forward for the app, and must be reversible for the data.** It's a web app, so
  everyone runs the latest version: an older app never has to read newer data, and there are no
  forward-compatibility fields or downgrade paths in the app. But every migration must have a way
  back, so a bad release's data can be rolled back: newer JSON can be turned into the previous
  version. A down step may lose what the older version can't represent (e.g. doors become plain
  wall), but it must produce valid older data. Down steps in code are a roadmap item; until then,
  add one with each new migration.

## Stored form (browser)

`writeSnapshot`/`readSnapshot` in core:

```json
{ "format": 1, "collections": { "walls": { "version": 1, "entities": [ ... ] }, "meta": { ... } } }
```

Reading drops invalid entities individually, keeps unknown or newer collections verbatim (and writes
them back), and throws only if the data isn't a snapshot at all. localStorage keys are documented in
[`apps/web/src/persistence/docStorage.ts`](../../apps/web/src/persistence/docStorage.ts).

A browser keeps any number of plans (the plan list shows them). Undo history and the viewport are
**not** stored with a plan. They're per-plan **session state**, saved per browser under
`session:<planId>` as `{ v, planHash, versions, states }`:

- `planHash` is a hash of the plan's saved data at the time. If the plan's data has changed since
  (another tab, an import), the session state is ignored and the plan opens as on a first visit.
- `versions` records each collection's version, so entities saved in the history are upgraded
  through the same migrations as the plan. History that can't be upgraded is dropped whole.
- The latest 200 undo steps (plus redo) are kept. Session state isn't shared or synced, and a
  failed save (storage full) is ignored. It's removed with its plan.
- It's per plan and browser, not per tab. A tab only saves it while storage still holds the plan
  data that tab last read or wrote, so a tab never ties its history to another tab's save.

**Tabs don't merge (known limitation).** Each tab saves its whole snapshot of the plan and never
reads other tabs' saves, so the last tab to save an edit overwrites the others (last writer wins on
the whole plan). Per-entity merging is the Phase 6 sync design; a tab-to-tab version (three-way diff
on the `storage` event, applied as `remote` batches) was considered and deferred.

## Catalog (static, bundled)

Source: [`packages/core/src/catalog/types.ts`](../../packages/core/src/catalog/types.ts).
`Catalog → categories[] + items[]`. A category sets `defaultLayer` and `defaultTall`; an item carries
default dimensions, `frontFace`, and `autoClearances` templates. A `PlacedItem` copies what it needs at
drop time and keeps `catalogId` as a reference — editing the catalog never mutates saved plans.

## Backend storage (V2)

> Written before ADR-0011. The `DATA` blob would hold a snapshot as above, and realtime edits are
> change batches. Revisit the key design in Phase 5.

Single DynamoDB table, single-table design:

| PK              | SK              | Attributes                           |
| --------------- | --------------- | ------------------------------------ |
| `PLAN#<planId>` | `META`          | name, ownerId?, createdAt, updatedAt |
| `PLAN#<planId>` | `DATA`          | gzipped Plan blob                    |
| `PLAN#<planId>` | `CONN#<connId>` | connectionId, joinedAt, ttl          |
| `USER#<userId>` | `PLAN#<planId>` | lookup for "my plans" (V3)           |

- GSI on `connectionId` → plan, so `$disconnect` can find the room
- TTL on `CONN#` items (30 min idle)
- Access is always `GetItem` / `Query` on PK — never `Scan`
- DynamoDB items cap at 400 KB; gzipped plans should be far under, but the API enforces a size limit.
  Background images are **not** stored in the blob (see [open questions](../decisions/open-questions.md)).
