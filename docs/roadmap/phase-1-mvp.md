# Phase 1 — MVP

**Goal:** usable for a real move-in, running locally (`npm run dev`). No deployment.

Suggested order — each item is roughly one PR:

### Foundations

- [x] Zoom + pan: wheel/pinch zoom to cursor, Space-drag or middle-drag pan, zoom widget (− % + Fit), Ctrl+= / Ctrl+- / Ctrl+0 / Shift+1, view saved per browser; world↔screen math in core
- [x] Pan tool: tap Space to toggle (Esc/tap returns), hold Space to pan temporarily, toolbar button
- [x] Undo/redo as forward revert commits: selective (never clobbers newer changes), labelled, Mod+Z / Mod+Shift+Z / Mod+Y and toolbar buttons (ADR-0012)
- [x] Document model + change stream; generic persistence engine (collections and local settings plug in): autosave, restore on start, per-collection versions, damaged-data tolerance (ADR-0011)
- [x] Plan list: create / rename / delete / switch plans (Plans sidebar; switching = leave / load / enter, with per-plan session state (undo history, viewport) kept in memory; undo compares by content hash)
- [x] Session persistence 2: save per-plan session state per browser (undo history, viewport, later others), reset when the plan's content hash no longer matches; stored history migrated forward with its collections
- [ ] Reversible migrations: every collection migration gets a down step, and core can turn a snapshot back into the previous version (walls v2→v1 first)

- [x] Browser tests (`npm run e2e`): headless Firefox, covering keyboard and wall editing
- [x] Keyboard engine: single capture-phase listener, chord bindings with priorities, held-modifier tracking

### Room

- [x] Wall pen: click corners or drag single walls; close on start point; click the last corner again (double-click) or Enter to finish; walls rendered with thickness
- [x] Wall snapping: existing corners → points along existing walls → grid (global toggle with G or the toolbar, Shift held inverts) → whole inches
- [x] Wall length labels (live while drawing)
- [x] Select walls (click / shift-click) and delete them
- [ ] Type exact wall length to override
- [ ] Rectangle room tool (click-drag), if the pen proves slow for simple rooms
- [x] Drag corners (select tool): snaps like the pen, drop on a corner to merge, collapsed walls removed
- [x] Selected walls detach: dragging a wall (or a selected wall's corner) moves only the selection
- [x] Junctions split automatically: a wall ending on another wall splits it into two at that point
- [x] Inline walls merge automatically: end-to-end, same direction, nothing else at the corner
- [x] Overlapping walls merge: a wall dropped onto a parallel wall snaps into line and joins it
- [ ] Insert/delete points on walls
- [x] Elements panel: click to pick Wall/Door/Window, drag in to drop one, drag off the canvas to delete (no W/D/N hotkeys)
- [x] Place mode: P returns to the last used element; ↑/↓ cycle elements (temporarily all arrows route to the panel)
- [x] Toolbar as a list of editor tools (Select V, Place P) driving both buttons and shortcuts
- [x] Doors and windows as wall segments: place on a wall, slide, resize by corner, flip door hinge/swing, delete back to wall (ADR-0013)

### Furniture

- [x] Feature registration points, driven by furniture as the second feature: palette entries and drop, canvas layers and tools, delete-selected, properties section, plan bounds for Fit; the editor core stops importing `walls/` ([frontend.md § Editor features](../architecture/frontend.md#editor-features)). Snap targets come with furniture snapping; selection remap stays a direct call (a feature may use the selection store)
- [x] Room / Furniture modes: header switch (1 / 2), per-plan session state (first visit: furniture if the plan has walls); room mode edits walls with furniture faded and locked, furniture mode locks the walls; the panel, P and ↑/↓ follow the mode
- [x] Drag from catalog panel onto canvas → `PlacedItem` (or click an entry, then click to place one); for now a hardcoded list of fixed-size pieces: twin/full/queen/king beds, tables, chairs, rugs
- [x] Custom rect / oval items (Custom group in the panel; sized by typing in Properties)
- [x] Select, move, rotate (15° snap; free with Shift) via `Konva.Transformer`
- [ ] Resizable furniture (handles and/or typed size): deferred, catalog pieces are fixed-size for now (custom shapes already take a typed size)
- [x] Properties panel: width, depth, rotation, label, color — typed input respects unit setting (single item; width/depth editable on custom shapes, read-only on fixed-size catalog pieces)
- [ ] Snap to grid and to walls
- [x] Delete (key or drag off the canvas), duplicate (Ctrl/⌘+D)

### Output & content

- [ ] Units toggle affects every displayed/entered length
- [ ] PNG export
- [ ] Catalog v1: ~30 common items with real dimensions
- [ ] URL-hash share link (gzip + base64url, includes schema version). Only usable as copy/paste import until there's a host, but it fixes the encoding early. ([ADR-0004](../decisions/0004-url-hash-sharing-first.md))

### Finish

- [ ] Minimal empty state ("draw your room" / "start from rectangle")

**Exit:** you can plan your actual move with this tool, locally. Use it before starting Phase 2.
