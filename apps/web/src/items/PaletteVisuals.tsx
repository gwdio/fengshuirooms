import type { ItemShape as Shape, PlacedItem } from '@space-planner/core'
import { Group } from 'react-konva'
import { toScreen } from '../editor/viewport.ts'
import { ITEM_COLORS } from './colors.ts'
import { ItemShape } from './ItemShape.tsx'

// Drawings for the furniture palette: drop/placement previews and panel icons.

/** A translucent item, for drop and placement previews. */
export function ItemGhost({ item }: { item: PlacedItem }) {
  const at = toScreen(item.position)
  return (
    <Group x={at.x} y={at.y} rotation={item.rotation} opacity={0.6} listening={false}>
      <ItemShape item={item} stroke={ITEM_COLORS.selected} strokeWidth={2} />
    </Group>
  )
}

/** An item's outline in proportion, fitted to the panel's icon box. */
export function ItemIcon({
  shape,
  width,
  height,
}: {
  shape: Shape
  width: number
  height: number
}) {
  const scale = Math.min(24 / width, 16 / height)
  const w = width * scale
  const h = height * scale
  const props = { fill: ITEM_COLORS.fill, stroke: ITEM_COLORS.stroke, strokeWidth: 1.2 }
  return (
    <svg width={28} height={20} viewBox="0 0 28 20" aria-hidden>
      {shape === 'oval' ? (
        <ellipse cx={14} cy={10} rx={w / 2} ry={h / 2} {...props} />
      ) : (
        <rect x={14 - w / 2} y={10 - h / 2} width={w} height={h} {...props} />
      )}
    </svg>
  )
}
