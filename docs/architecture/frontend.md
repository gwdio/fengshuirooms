# Frontend

`apps/web`. Stack and rationale in [overview.md](overview.md#stack).

## Modules

Layout under `apps/web/src/`. Create directories as work lands; don't scaffold empty ones.

| Module         | Responsibility                                                                                                                                      |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `boot.ts`      | Startup: registers collections, settings, session state, and editor features; persistence                                                           |
| `doc/`         | The open document: store, change stream (`onChanges`), collection registry, plan meta                                                               |
| `walls/`       | The walls feature (room mode): data (`walls.ts`), canvas layer, handles, pen and opening tools, drags                                               |
| `items/`       | The furniture feature (furniture mode): data (`items.ts`), catalog + custom-shape palette, layer with rotate handle, place tool, properties section |
| `persistence/` | Generic engine: saves/restores registered collections and settings; plan list and switching                                                         |
| `input/`       | Keyboard engine (below). `keyboard.ts` is DOM-free and unit-tested                                                                                  |
| `editor/`      | Generic editor: Konva stage, feature registry, viewport, tools, palette drag, delete zone                                                           |
| `state/`       | Non-document UI stores: mode, tool and grid snap, selection, notices, sidebar view                                                                  |
| `panels/`      | Side panels, notice bar                                                                                                                             |
| `overlays/`    | Planned: clearances, visibility view                                                                                                                |
| `collab/`      | Planned (V2): WebSocket sync as another change-stream consumer                                                                                      |

Pure logic (geometry, snapping, normalization, the document model, snapshots, migrations) lives in
`packages/core`, not here.

### Dependency direction

Imports only point one way (`A ← B`: B imports A), and there are no cycles between folders in
either package:

```
core:  doc, geometry  ←  model (entities, walls, openings, wall snapping)  ←  units, catalog
web:   input, doc  ←  state  ←  persistence, editor  ←  features (walls, items)  ←  panels  ←  App / boot
```

- Generic layers never import a feature. Features plug in by registering (collections, local
  settings, session state, and an `EditorFeature`; below) or by reacting to `onChanges`.
- Features don't import each other. A cross-feature rule (e.g. furniture snapping to walls) goes
  through core geometry and the other feature's collection data.
- Features may use the generic layers directly, e.g. `walls/walls.ts` updates the selection after a
  split or merge.

### Editor features

`editor/features.ts` is the registry the editor asks instead of importing features. A feature
(`walls/feature.tsx`, `items/feature.tsx`) registers once in `boot.ts` and declares:

- `mode`: the editor mode it's edited in (`room` or `furniture`, `state/editorStore.ts`). Only that
  mode's palette entries are offered; outside it the feature's content is drawn but inert
- `palette`: elements panel entries (label, icon, toolbar `hint`, the tool it picks, an optional
  `group` heading, a `ghost` drop preview as Konva nodes, and `drop`)
- `Layers`: its Konva layers, drawn above the grid in registration order; given `active` (the
  editor is in the feature's mode) and must not listen for pointer events when inactive. Layers are
  `name`d (`walls`, `handles`, `items`) so browser tests find them by name
- `useTool`: a hook run on every canvas render, returning stage handlers and a preview when the
  active tool is one of its own (the registry is fixed at boot, so hook order is stable)
- `owns(id)`, `deleteIds`, optional `duplicateIds` (Ctrl/⌘+D), `bounds` (for Fit and first-visit
  framing), and a `Properties` section shown when everything selected belongs to it

Deleting or duplicating a selection goes to each owning feature (`deleteEntities`,
`duplicateEntities`). Drag-out delete is generic: a
feature's drag arms `editor/deleteZone.ts` (`trackPointerOffCanvas` reports when the pointer leaves
the canvas), and the elements panel shows the zone.

### Modes

The header's **Room | Furniture** switch (`editor/ModeSwitch.tsx`, keys 1 / 2) sets
`useEditorStore.mode`. Switching returns to Select and clears the selection. The mode is per-plan
session state: a plan opened for the first time in this browser starts in furniture mode if it has
walls, room mode otherwise. P and ↑/↓ work within the mode, and the last element is remembered per
mode (local setting `lastElement`, `{ room, furniture }`). Undo history is shared across modes.

## Document and change stream

See [ADR-0011](../decisions/0011-plan-as-entity-document.md) and [data-model.md](data-model.md).

- **Read** with collection hooks (`useWalls()`, `useMeta()`, or generic `useCollection(name)`); in
  handlers use the `get…()` equivalents.
- **Write** only through `commitCollection(name, next)`, which diffs and emits a batch. Feature
  modules wrap it (`walls/walls.ts`) so feature rules like normalization run first.
- **React** to changes with `onChanges(batch => …)`. Check `batch.origin`: e.g. persistence skips
  `load`, and drags cancel on non-`local` changes to what they hold.
- **Plug in a new feature's data** by registering its `CollectionSpec` in `boot.ts`. Persistence (and
  later sync) picks it up with no further code. Per-browser preferences use `registerLocalSetting`;
  per-plan, per-browser state (history, view) uses `registerSessionState`.

## Undo / redo

`doc/history.ts` feeds core's append-only `History` from the change stream ([ADR-0012](../decisions/0012-undo-as-revert-commits.md)).
Undo and redo apply new batches (origins `undo`/`redo`) rather than rewinding, so persistence and
later sync need no special cases. Shortcuts: Mod+Z, Mod+Shift+Z, Mod+Y; Undo/Redo toolbar buttons
show the label of what they'll do. Give every commit a `label` (`commitCollection(name, next, { label })`).
One action is one batch: drags commit once on drop.

History starts empty whenever a plan loads. It's never part of the plan; it's saved per plan and
browser as session state (below) and handed back when the plan is opened again, including after a
reload. Undo compares entities by content hash (`entityHash` in core), so a saved history still
works after its plan is re-read from storage; `History.toJSON`/`fromJSON` save it and upgrade its
entities to the current collection versions.

## Plan list and switching

Opening a plan is one fixed sequence in `persistence/engine.ts`, on startup and when switching:
save the current plan, then its **session state**: every state registered in
`persistence/sessionState.ts` `leave`s it, and what they hand back is saved for this browser. Then
the next plan loads, and every session state `enter`s it with what it saved last time, or
`undefined` on a first visit (or if the plan's data changed since; see data-model.md). So arriving
somewhere new is a plain load, and coming back is a plain load plus recovered state. The open
plan's session state is also saved when the page is hidden or closed. Registered in `boot.ts`: undo
history (first visit: empty) and viewport (first visit: frame the plan). A plan that has never been
saved (nothing edited yet) has no session state. A per-browser preference that isn't tied to a plan
is a `LocalSetting` instead.

The engine also creates and deletes plans and mirrors the stored index in
`persistence/planIndex.ts`; the UI calls `persistence/plans.ts`. `panels/PlanName.tsx` is the
header's fixed-width plan name (click to rename; names must be unique; the rename is committed with
`undoable: false`, so it's saved but not in undo history) and the **Plans**
button, which swaps the left sidebar to `panels/PlansPanel.tsx` (`state/sidebarStore.ts`). Any
undoable `local`/`undo`/`redo` batch swaps it back to the elements.

## Editor tools

`editor/editorTools.ts` lists the editor's top-level tools: currently **Select (V)**, **Pan (Space)**,
and **Place (P)**. Place is active for any element tool, and its button shows what it will place. Each entry
has a label, key, `isActive`, and `activate`. `bindKey: false` means the key is displayed but handled
elsewhere: Space is tap-to-toggle Pan and hold-to-pan-briefly (`editor/panTool.ts`, decided on release:
under 400ms without panning counts as a tap). The toolbar renders a button per entry, and
`useEditorShortcuts` binds each key, so adding a tool (e.g. grouping) is one entry here. Element
choice lives in the elements panel, not the toolbar.

## Elements panel

`panels/ElementsPanel.tsx` lists the current mode's palette entries, under their `group` headings;
`editor/paletteDrag.ts` is the drag.
Pointer events, not HTML5 drag-and-drop, so mouse and touch behave the same and browser tests can
drive it. A press that barely moves is a click (pick the tool); otherwise releasing over the canvas
calls the entry's `drop`, and the canvas shows the entry's `ghost` meanwhile. New droppable kinds
are new `PaletteEntry`s in a feature.

## Persistence

`persistence/engine.ts`. On start it restores local settings and the last document (via core's
forgiving snapshot reader) and enters its session state, then saves after every non-`load` batch: debounced, and flushed on
`pagehide`/hidden. Problems go to the notice bar: a damaged entity is dropped (the original save is
backed up first), an unreadable document is left untouched while a fresh one starts, and a failed save
(e.g. storage full) shows a notice until saving works again.

## Keyboard

All shortcuts go through one engine (`src/input/`). Nothing else adds `keydown` listeners.

- **Register** with `useKeyBindings([...], enabled)`: chords like `"w"`, `"Mod+z"`, `"Shift+Enter"`
  (Mod = Cmd on macOS, Ctrl elsewhere). Modifiers match exactly.
- **Priority**: `PRIORITY.global` < `PRIORITY.tool` < `PRIORITY.modal`. Among matches the highest
  priority wins, then the most recently registered. A handler can return `false` to pass the key on.
  Tools register their keys only while active.
- Handled keys are `preventDefault()`ed and stopped. The engine listens on `window` in the capture
  phase, so browser features (find-as-you-type, button activation) and page elements never see them.
- Text inputs, IME composition, and auto-repeat are ignored unless a binding opts in.
- **Temporary routing: all ArrowUp/ArrowDown go to the elements panel** (bindings live in
  `ElementsPanel.tsx`). When nudging or lists want arrows, route by focus or context there instead of
  adding competing global bindings.
- **Held modifiers**: `useHeldKey('Shift')` in render, `keyboard.isHeld('Shift')` in handlers.
  Cleared on window blur so Shift can't get stuck after alt-tab.

## Viewport (zoom and pan)

The world↔screen transform is `screen = world × PX_PER_INCH × scale + offset` (`core/geometry/viewport.ts`,
pure and tested). `editor/viewport.ts` holds the current `Viewport` in a store, and **everything converts
through `toScreen`/`toWorld`/`pxPerInch`/`screenToWorldDistance`**. Nothing hard-codes a pixel scale.

- Rendering stays in screen space (no Konva stage transform), so handles, labels, and snap radii
  keep their on-screen size at any zoom while wall thickness scales. Components that draw with
  `toScreen` must call `useViewport()` so they redraw on zoom/pan.
- Input (`editor/useCanvasNavigation.ts`) uses DOM listeners on the canvas container. Wheel zooms
  toward the pointer. Middle-drag or Space+left-drag pan, and those presses are stopped in the
  capture phase so tools and Konva never see them.
- The grid draws only the visible area and coarsens (×5, ×2, …) when lines would be under 10px apart.
- The view is per-plan session state, saved per browser. A plan opened for the first time is framed
  (`showPlan`, which waits for the canvas to have a size on startup).

## Canvas event handlers

Konva delivers mouse events outside React's event system, so React may not re-render between a
fast mousedown and mouseup. **Canvas handlers must read state with `store.getState()`, never from a
render closure.** Interactive tool state (e.g. the wall pen's chain and press) lives in a small Zustand
store for this reason, and render code subscribes to it.

Drags that change the plan (e.g. corner drags) keep their in-progress state in a store and render a
preview (`previewWalls` in `walls/drag.ts`, `previewItems` in `items/drag.ts`), committing once on drop.
Item rotation uses a Konva `Transformer` with only its rotate handle enabled. It rotates the node
itself; on release the node is put back as React last drew it and the result is committed from the
document.
Preview and commit use the same core function, so what you see is what you get.

Draggable Konva nodes whose position comes from props must be put back on drag end
(`e.target.position(...)`). Konva moves the node itself, and if the drop leaves the prop value
unchanged, React won't reset it, leaving a node displayed somewhere it doesn't belong.

**Never unmount a Konva node while it's being dragged.** Konva ends the drag immediately (a
`dragend` with no mouse-up). Show "pending" states by restyling the node instead. Drag-out deletion
renders the dragged items faded red rather than removing them from the preview.

Konva also stops reporting drag movement once the pointer leaves the stage. Code that needs to know
where the pointer is outside the canvas (drag-out) uses its own window listener for the duration of
the drag.

Don't use Konva's `dblclick`: it fires for any two clicks within 400ms, even far apart. Detect
"same spot again" by position instead.

## Testing

- **Unit** (Vitest): `packages/core` logic and `apps/web/src/input/keyboard.ts`. Run with `npm test`.
- **Browser** (`apps/web/e2e/*.e2e.ts`, `node:test` + `puppeteer-core`): drives the real app in
  headless Firefox, using the system install (`FIREFOX_PATH`, default `/usr/bin/firefox`); no browser
  download. `npm run e2e` starts Vite in-process, runs every file, and stops it. `npm run e2e -- corners`
  runs only files whose name contains `corners`. Tests use plan inches (at the default view) or
  `canvasPx` for raw pixels. Wall geometry is read from each wall Line's `world` attr via `window.Konva`,
  so it's correct at any zoom. Tests also assert invariants such as "one handle per corner".
- `npm run e2e` is deliberately **not** in `npm run check` or CI. It's slow, and fast iteration
  matters more right now than making GitHub runners do it on every push. Run it locally for any
  canvas or keyboard change. If it's wired into CI later, the plan is to run it only on merges to
  `main`.

## Performance rules

- Render only the active layout
- Cap drag updates at one per animation frame
- Memoize visibility; recompute only on relevant changes, and only on drag end
- Static layers (grid, background image, walls) get `listening={false}` and are cached when stable
- Lazy-load catalog icons
