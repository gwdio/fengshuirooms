import type { Wall } from '@space-planner/core'
import { Line } from 'react-konva'
import { pxPerInch, toScreen } from '../editor/viewport.ts'

// Drawings for the walls feature's elements panel entries: drop previews and panel icons.

/** A segment drawn as a translucent drop preview. */
export function SegmentGhost({ wall }: { wall: Wall }) {
  const a = toScreen(wall.start)
  const b = toScreen(wall.end)
  return (
    <Line
      points={[a.x, a.y, b.x, b.y]}
      stroke="#0f766e"
      opacity={0.5}
      strokeWidth={wall.thickness * pxPerInch() + 4}
      lineCap="round"
    />
  )
}

const iconProps = { width: 28, height: 20, viewBox: '0 0 28 20', 'aria-hidden': true }

export function WallIcon() {
  return (
    <svg {...iconProps}>
      <rect x="2" y="8" width="24" height="4" fill="#374151" />
    </svg>
  )
}

export function DoorIcon() {
  return (
    <svg {...iconProps} fill="none" stroke="#475569">
      <rect x="0" y="16" width="6" height="3" fill="#374151" stroke="none" />
      <rect x="22" y="16" width="6" height="3" fill="#374151" stroke="none" />
      <path d="M6 17.5V2" strokeWidth="1.5" />
      <path d="M6 2A15.5 15.5 0 0 1 21.5 17.5" strokeDasharray="2 2" />
    </svg>
  )
}

export function WindowIcon() {
  return (
    <svg {...iconProps} fill="none" stroke="#0284c7">
      <rect x="0" y="8" width="6" height="4" fill="#374151" stroke="none" />
      <rect x="22" y="8" width="6" height="4" fill="#374151" stroke="none" />
      <path d="M6 9H22M6 11H22" strokeWidth="1" />
    </svg>
  )
}
