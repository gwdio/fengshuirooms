# Features

Version tags: **V1** = Phases 1–3 (static site), **V2** = Phases 5–6 (backend), **V3** = Phase 7.
Untagged items are V1. Which phase builds what lives in [the roadmap](../roadmap/README.md).

## Modes

- The header switch picks **Room** (key 1) or **Furniture** (key 2). Once the walls are done people
  rarely touch them again, so each mode locks the other's content:
  - **Room**: walls, doors, and windows are editable; furniture is faded and can't be selected.
  - **Furniture**: furniture is editable; walls are drawn normally but can't be selected or dragged
    (no corner handles).
- Switching returns to Select and clears the selection. Undo/redo covers both modes.
- The mode is remembered per plan in this browser. A plan opened here for the first time starts in
  Furniture mode if it has walls, Room mode if it's empty.

## Elements panel and drag in / drag out

- The left panel lists the current mode's elements: Wall, Door, and Window in Room mode; the
  furniture catalog, grouped by category, in Furniture mode. **Click** an entry to pick its tool, or
  **drag** it onto the canvas to drop one in: doors and windows onto the wall under the pointer, a
  wall as a 4′ segment at the drop point, furniture centred on the drop point. Whatever is dropped is
  selected. There are no per-element hotkeys. Instead **P** ("place") returns to the mode's last used
  element (the first entry if none yet; remembered per mode and browser), and **↑/↓** step through
  the mode's entries, wrapping around (from Select they act like P). V returns to Select.
- **Drag out = delete**: drag a wall, door, window, or piece of furniture off the canvas. While it's
  armed, the item turns faded red and the panel shows "Release to delete". Releasing deletes
  (doors/windows turn back into wall); moving back onto the canvas first cancels.

## Room construction

- Wall pen: click corners, or press-drag-release for a single wall; chains can stay open or close
  back on their start. New walls can start or end anywhere along an existing wall.
- Global snap-to-grid toggle (12" grid; G or toolbar); holding Shift inverts it.
  Walls are always straight (no curves, ever).
- Type exact wall lengths to override drag-defined dimensions
- Unit toggle (imperial / metric), per-project setting — display only, storage is inches ([ADR-0008](../decisions/0008-canonical-unit-inches.md))
- Edit walls after creation: drag corners (every wall at that corner follows; drop onto another
  corner to merge), drag walls (only the selection moves, detaching from neighbours; a selected
  wall's corners also detach), insert/delete points (not yet)
- Walls that meet partway along another wall split it, so every junction is a normal corner; walls
  that meet end-to-end in a straight line (nothing else at that corner) merge into one, and a wall
  dropped on top of a parallel wall merges with it
- Templates for common shapes: rectangle, L-shape, studio with alcove
- **Floorplan image import** — upload PNG/PDF, scale by dragging over a known dimension, trace walls
  over it. The image stays as a reference layer.

## Wall features

Doors and windows are segments of the wall itself ([ADR-0013](../decisions/0013-openings-as-wall-segments.md)).

- Door and Window (elements panel): click to pick the tool, then hover a wall to preview and click to
  cut the opening in (36" default), or drag one straight onto a wall.
  It fits itself inside the wall near an end; walls shorter than the opening are skipped.
- Doors show their leaf and swing arc. Flip hinge / Flip swing are in the properties panel.
- Drag a door or window to slide it along its wall. Drag its corner to resize it along the wall.
- Delete a door or window to turn it back into wall.
- Fixed features (outlets, vents, radiators, closets): not yet

## Furniture placement

- Drag a catalog item in, or click it and then click the canvas: one is placed at its catalog size,
  selected, and the tool returns to Select. For now the catalog is a short hardcoded list (twin, full,
  queen, and king beds; a few tables, chairs, and rugs) and pieces are fixed-size
- Click to select, Shift-click to add/remove; drag to move every selected item
- A single selected item gets a rotate handle above it (15° steps; hold Shift for any angle). No
  resize handles: furniture isn't resizable yet
- Delete / Backspace or drag off the canvas removes; Ctrl/⌘+D duplicates (offset 1′, copy selected)
- Items show their label, and a heavier line on their front side (chairs). The label
  stays horizontal when it fits inside the item; otherwise it runs along the item's longer side,
  turned so it never reads upside down; vertical labels read bottom to top, so every label
  sits in the same arc (-90° up to, not including, 90°), truncated with … if needed
- Items draw in the order they were placed; floor/furniture/elevated layering comes with Layers
  (below, Phase 2)
- Snap to grid, walls, and other furniture edges (not yet)
- Custom shapes: Rectangle (3′ × 2′) and Oval (2′ 6″ round) under Custom at the end of the
  panel, placed like catalog pieces and labelled with their shape (rename or clear in Properties); their size is typed in the properties panel
- Properties panel (one item selected): name and size; Label (empty removes it), Width and Depth
  (custom shapes only; catalog pieces show their fixed size), Rotation in degrees, and a fill
  color from a few swatches. Fields save on Enter or leaving the field, one undo step each;
  Escape or a value that can't be read puts the field back. Lengths display in the plan's units
  and accept either system: `5' 3"`, `5ft 3in`, `63"`, `160 cm`, `1.6 m`; a bare number is inches
  in imperial plans and centimetres in metric ones. Several items selected: no section yet

## Layers

Three z-levels (no true 3D):

| Layer               | Examples                             | Behavior                                                            |
| ------------------- | ------------------------------------ | ------------------------------------------------------------------- |
| Floor               | rugs, mats                           | Visual only, never blocks placement                                 |
| Furniture (default) | everything else                      | Normal                                                              |
| Elevated            | lofted beds, wall shelves, bunk tops | Semi-transparent / dashed; may overlap lower layers without warning |

## Clearances

- **Auto-shown**: door swing arcs, drawer pullout (front face of dressers/desks/files), chair pullout
  (auto-attached to dining/office chairs)
- **User-defined**: select item → "add clearance" → drag a rectangle, optionally label it
  ("get out of bed", "open closet")
- All clearances render as faint dashed regions, toggleable globally

## Visibility view

Toggleable overlay. Full spec in [visibility.md](visibility.md).

## Editing & UX

- Undo / redo (deep stack)
- Multi-select (shift-click, drag-box), copy / paste
- Keyboard nudging: arrows = 1 unit, shift+arrows = 10 units
- Zoom (wheel or pinch toward the pointer, Ctrl+= / Ctrl+-, the zoom widget) and pan: the **Pan tool**
  (toolbar, or tap Space to toggle it; Esc or another tap returns to the previous tool), holding Space
  for a temporary pan in any tool, or middle-drag. 100% (Ctrl+0) and Fit (Shift+1) in the corner widget. The view is remembered
  per browser.
- Empty state with starter templates

## Persistence

- Auto-save to localStorage on every edit
- Multiple plans per browser. The header shows the plan's name (fixed width; click to rename) and
  a **Plans** button that turns the left sidebar into the plan list: switch, rename, delete, or
  start a new plan (at the top of the list). Esc, ×, or any edit to the design goes back to the
  elements; selecting doesn't. Plan names are unique (ignoring case), and renaming isn't undoable.
- Each plan keeps its undo history (latest 200 steps) and view in this browser, across switching
  plans and reloads. Opening a plan for the first time is the same as loading it fresh (empty
  history, plan framed), and so is opening one whose data changed elsewhere since (e.g. in another
  tab). History is never part of the plan, so it isn't shared
- Known limitation: two tabs on the same plan don't merge. Each tab saves its whole copy, so the
  last tab to save an edit wins. A tab that made no edits leaves the other tab's save alone and
  shows it after a reload or switching back
- Multiple layouts per plan (Option A vs Option B)
- Annotations / sticky notes
- Cloud save, anonymous-friendly — **V2**

## Sharing

- Plan encoded in URL hash (gzip + base64), works up to ~30 KB ([ADR-0004](../decisions/0004-url-hash-sharing-first.md))
- Short URLs via backend; anonymous plans get a slug, optional password — **V2**
- Read-only vs editable links — **V2**
- Real-time collab — **V2**

## Export

- PNG (canvas snapshot)
- PDF with measurements — **V3**
- Shopping / item list (CSV or markdown) — **V3**
