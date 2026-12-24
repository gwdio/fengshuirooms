import { MIN_ITEM_SIZE, ROTATION_STEP, type PlacedItem, type Point } from '@space-planner/core'
import type Konva from 'konva'
import { useEffect, useRef } from 'react'
import { Group, Layer, Transformer } from 'react-konva'
import { trackPointerOffCanvas } from '../editor/deleteZone.ts'
import { setStageCursor } from '../editor/stageCursor.ts'
import { pxPerInch, toScreen, toWorld, useViewport } from '../editor/viewport.ts'
import { useHeldKey } from '../input/useKeyboard.ts'
import type { Tool } from '../state/editorStore.ts'
import { useSelection } from '../state/selectionStore.ts'
import { previewItems, setItemDrag, useItemDrag } from './drag.ts'
import { ITEM_COLORS } from './colors.ts'
import { ItemShape } from './ItemShape.tsx'
import { deleteItems, getItems, transformItem, translateItems, useItems } from './items.ts'

// Placed furniture on the canvas. In furniture mode's Select: click to select (Shift toggles),
// drag to move the selection (off the canvas to delete), and a single selected item gets handles
// to resize and rotate (15° steps; Shift for any angle). In room mode items are faded and inert.
//
// Each item is a Group named "item" carrying `itemId`, `itemLabel`, and its world geometry as a `world` attr
// ([x, y, width, height, rotation]) for browser tests. Its child group, id `item-<id>`, is placed
// at the item's centre and rotated; the Transformer works on that.

const LAYER_ORDER = { floor: 0, furniture: 1, elevated: 2 } as const
const ROTATION_SNAPS = Array.from({ length: 360 / ROTATION_STEP }, (_, i) => i * ROTATION_STEP)

export function ItemsLayer({ tool, active }: { tool: Tool; active: boolean }) {
  const drag = useItemDrag((s) => s.drag)
  useViewport() // redraw on zoom/pan
  const items = previewItems(useItems(), drag)
  const selectedIds = useSelection((s) => s.selectedIds)
  const editable = active && tool === 'select'
  const ordered = [...items].sort((a, b) => LAYER_ORDER[a.layer] - LAYER_ORDER[b.layer])
  const deleting = drag?.outside ? drag.ids : []
  const single = selectedIds.length === 1 ? selectedIds[0] : undefined
  const transformable = editable && !drag && items.some((it) => it.id === single)

  return (
    <Layer name="items" listening={editable} opacity={active ? 1 : 0.35}>
      {ordered.map((item) => (
        <ItemNode
          key={item.id}
          item={item}
          selected={active && selectedIds.includes(item.id)}
          deleting={deleting.includes(item.id)}
        />
      ))}
      {transformable && <ItemTransformer id={single!} />}
    </Layer>
  )
}

function ItemNode({
  item,
  selected,
  deleting,
}: {
  item: PlacedItem
  selected: boolean
  deleting: boolean
}) {
  const at = toScreen(item.position)
  return (
    <Group
      name="item"
      itemId={item.id}
      itemLabel={item.label}
      world={[item.position.x, item.position.y, item.width, item.height, item.rotation]}
      opacity={deleting ? 0.4 : 1}
      {...interaction(item.id)}
    >
      <Group id={`item-${item.id}`} x={at.x} y={at.y} rotation={item.rotation}>
        <ItemShape
          item={item}
          stroke={
            deleting ? ITEM_COLORS.deleting : selected ? ITEM_COLORS.selected : ITEM_COLORS.stroke
          }
          strokeWidth={selected ? 2.5 : 1.5}
        />
      </Group>
    </Group>
  )
}

/** Resize and rotate handles for one item. Commits once, when the handle is released. */
function ItemTransformer({ id }: { id: string }) {
  const ref = useRef<Konva.Transformer>(null)
  const free = useHeldKey('Shift')
  const items = useItems()

  useEffect(() => {
    const tr = ref.current
    const node = tr?.getLayer()?.findOne(`#item-${id}`)
    tr?.nodes(node ? [node] : [])
  }, [id, items])

  return (
    <Transformer
      ref={ref}
      name="item-transformer"
      rotationSnaps={free ? [] : ROTATION_SNAPS}
      rotationSnapTolerance={ROTATION_STEP / 2}
      shiftBehavior="none"
      keepRatio={false}
      flipEnabled={false}
      ignoreStroke
      rotateAnchorOffset={24}
      anchorSize={9}
      anchorStroke={ITEM_COLORS.selected}
      borderStroke={ITEM_COLORS.selected}
      boundBoxFunc={(oldBox, box) =>
        Math.abs(box.width) < MIN_ITEM_SIZE * pxPerInch() ||
        Math.abs(box.height) < MIN_ITEM_SIZE * pxPerInch()
          ? oldBox
          : box
      }
      onTransformEnd={() => {
        const node = ref.current?.nodes()[0]
        const item = getItems().find((it) => it.id === id)
        if (!node || !item) return
        const next = {
          position: toWorld({ x: node.x(), y: node.y() }),
          width: item.width * node.scaleX(),
          height: item.height * node.scaleY(),
          rotation: node.rotation(),
        }
        // Put the node back as React last drew it; the commit re-renders it from the document.
        const at = toScreen(item.position)
        node.setAttrs({ x: at.x, y: at.y, rotation: item.rotation, scaleX: 1, scaleY: 1 })
        transformItem(id, next)
      }}
    />
  )
}

/** Pointer position at the last mousedown on an item; the origin for drags. */
let pressScreen: Point | null = null
let stopTracking = () => {}

/**
 * Select and move. The node stays put (dragBoundFunc); the layer re-renders the items at the
 * dragged offset, and the document changes once, on drop.
 */
function interaction(id: string) {
  return {
    draggable: true,
    dragDistance: 3,
    dragBoundFunc: () => ({ x: 0, y: 0 }),
    onClick: (e: Konva.KonvaEventObject<MouseEvent>) => {
      e.cancelBubble = true
      const { selectedIds, select } = useSelection.getState()
      if (!e.evt.shiftKey) select([id])
      else if (selectedIds.includes(id)) select(selectedIds.filter((s) => s !== id))
      else select([...selectedIds, id])
    },
    onMouseDown: (e: Konva.KonvaEventObject<MouseEvent>) => {
      pressScreen = e.target.getStage()?.getPointerPosition() ?? null
    },
    onDragStart: (e: Konva.KonvaEventObject<DragEvent>) => {
      const start = pressScreen ?? e.target.getStage()?.getPointerPosition()
      if (!start) return
      const { selectedIds, select } = useSelection.getState()
      let ids = selectedIds
      if (!ids.includes(id)) {
        ids = e.evt.shiftKey ? [...ids, id] : [id]
        select(ids)
      }
      // Only items move; anything else selected (there shouldn't be) stays.
      const itemIds = new Set(getItems().map((it) => it.id))
      ids = ids.filter((i) => itemIds.has(i))
      setItemDrag({ ids, startScreen: start, delta: { x: 0, y: 0 }, outside: false })
      stopTracking = trackPointerOffCanvas((outside) => {
        const drag = useItemDrag.getState().drag
        if (drag && outside !== drag.outside) setItemDrag({ ...drag, outside })
      })
    },
    onDragMove: (e: Konva.KonvaEventObject<DragEvent>) => {
      const drag = useItemDrag.getState().drag
      const pos = e.target.getStage()?.getPointerPosition()
      if (!drag || drag.outside || !pos) return
      const ppi = pxPerInch()
      const delta = {
        x: (pos.x - drag.startScreen.x) / ppi,
        y: (pos.y - drag.startScreen.y) / ppi,
      }
      setItemDrag({ ...drag, delta })
    },
    onDragEnd: (e: Konva.KonvaEventObject<DragEvent>) => {
      stopTracking()
      const drag = useItemDrag.getState().drag
      setItemDrag(null)
      if (drag?.outside) deleteItems(drag.ids)
      else if (drag) translateItems(drag.ids, drag.delta)
      setStageCursor(e, 'default')
    },
    onMouseEnter: (e: Konva.KonvaEventObject<MouseEvent>) => setStageCursor(e, 'move'),
    onMouseLeave: (e: Konva.KonvaEventObject<MouseEvent>) => {
      if (!useItemDrag.getState().drag) setStageCursor(e, 'default')
    },
  }
}
