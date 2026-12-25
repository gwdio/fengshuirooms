# Phase 2 — Polish

- [ ] Floorplan image import (PNG; PDF first page via pdf.js), opacity control
- [ ] Scale calibration: drag across a known dimension, type its length
- [ ] Trace walls over the background
- [ ] Layers: floor / furniture / elevated, with rendering rules from [features.md](../product/features.md#layers)
- [ ] Multi-select (shift-click, drag-box), copy/paste, keyboard nudge
- [ ] Snap to other furniture edges
- [ ] Auto clearances (door swing, drawer, chair pullout) + user-drawn clearances, global toggle
- [ ] Annotations (sticky notes)
- [ ] Multiple layouts per plan + switcher (A/B comparison). A layout holds furniture only; walls are shared by every layout (items gain a `layoutId`, with a migration)
- [ ] Room templates: rectangle, L-shape, studio with alcove
- [ ] Catalog to ~80 items; recents/favorites in the panel
- [ ] Link sharing: a "Shared plans" group in the plan menu for plans opened from a share link (the plan carries an owner id in its meta and the link); "My plans" stays the default

**Exit:** a floorplan PDF can go from upload to furnished layout without hand-measuring walls.
