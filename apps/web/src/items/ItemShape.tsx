import { labelPlacement, type Facing, type PlacedItem } from '@space-planner/core'
import Konva from 'konva'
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
      {item.label && <Label item={item} text={item.label} w={w} h={h} />}
    </>
  )
}

const FONT_SIZE = 11
const measurer = new Konva.Text({ fontSize: FONT_SIZE })

/**
 * The item's label: horizontal on screen when it fits inside the item, otherwise along its longer
 * side, never upside down (core `labelPlacement`). Drawn inside the item's rotated group, so it
 * turns back by the item's rotation.
 */
function Label({ item, text, w, h }: { item: PlacedItem; text: string; w: number; h: number }) {
  const size = measurer.measureSize(text)
  const place = labelPlacement(item, { width: w, height: h }, size)
  if (!place || place.maxLength < FONT_SIZE * 2) return null
  const width = Math.min(size.width, place.maxLength)
  return (
    <Text
      name="item-label"
      text={text}
      width={width}
      height={size.height}
      offsetX={width / 2}
      offsetY={size.height / 2}
      rotation={place.angle - item.rotation}
      align="center"
      fontSize={FONT_SIZE}
      fill="#44403c"
      wrap="none"
      ellipsis
      listening={false}
    />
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
