import type { Facing, PlacedItem } from '@space-planner/core'
import { Ellipse, Line, Rect, Text } from 'react-konva'
import { pxPerInch } from '../editor/viewport.ts'
import { ITEM_COLORS } from './colors.ts'

// How a placed item is drawn: its outline (rect or oval) centred on the origin, unrotated, in
// screen pixels at the current zoom. The caller positions and rotates it.

export function ItemShape({
  item,
  stroke = ITEM_COLORS.stroke,
  strokeWidth = 1.5,
}: {
  item: PlacedItem
  stroke?: string
  strokeWidth?: number
}) {
  const w = item.width * pxPerInch()
  const h = item.height * pxPerInch()
  const fill = item.color ?? (item.layer === 'floor' ? ITEM_COLORS.floorFill : ITEM_COLORS.fill)
  const outline = {
    fill,
    stroke,
    strokeWidth,
    // Rugs and other floor items: dashed, so furniture on them reads as on top.
    dash: item.layer === 'floor' ? [6, 4] : undefined,
  }
  return (
    <>
      {item.shape === 'oval' ? (
        <Ellipse radiusX={w / 2} radiusY={h / 2} {...outline} />
      ) : (
        <Rect x={-w / 2} y={-h / 2} width={w} height={h} {...outline} />
      )}
      {item.frontFace && <FrontEdge facing={item.frontFace} w={w} h={h} color={stroke} />}
      {item.label && w > 36 && h > 14 && (
        <Text
          text={item.label}
          x={-w / 2 + 2}
          y={-h / 2}
          width={w - 4}
          height={h}
          align="center"
          verticalAlign="middle"
          fontSize={11}
          fill="#44403c"
          wrap="none"
          ellipsis
          listening={false}
        />
      )}
    </>
  )
}

/** A heavier line along the side people use (a sofa's seat, a dresser's drawers). */
function FrontEdge({
  facing,
  w,
  h,
  color,
}: {
  facing: Facing
  w: number
  h: number
  color: string
}) {
  const x = w / 2
  const y = h / 2
  const inset = 3
  const points = {
    south: [-x + inset, y - inset, x - inset, y - inset],
    north: [-x + inset, -y + inset, x - inset, -y + inset],
    east: [x - inset, -y + inset, x - inset, y - inset],
    west: [-x + inset, -y + inset, -x + inset, y - inset],
  }[facing]
  return <Line points={points} stroke={color} strokeWidth={2} listening={false} />
}
