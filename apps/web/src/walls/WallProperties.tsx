import { formatLength, wallLength } from '@space-planner/core'
import { useMeta } from '../doc/meta.ts'
import { flipDoor, useWalls } from './walls.ts'

// Properties panel section for walls, doors, and windows.

const KIND_NAMES = { wall: 'Wall', door: 'Door', window: 'Window' } as const

export function WallProperties({ ids }: { ids: readonly string[] }) {
  const walls = useWalls()
  const { units } = useMeta()
  const single = ids.length === 1 ? walls.find((w) => w.id === ids[0]) : undefined
  if (!single) return null
  return (
    <div className="space-y-2 text-gray-800">
      <p>
        <span className="font-medium">{KIND_NAMES[single.kind]}</span>{' '}
        {formatLength(wallLength(single), units)}
      </p>
      {single.kind === 'door' && (
        <div className="flex gap-2">
          <button
            type="button"
            className="rounded border border-gray-300 px-2 py-1 hover:bg-gray-100"
            onClick={() => flipDoor(single.id, 'hinge')}
          >
            Flip hinge
          </button>
          <button
            type="button"
            className="rounded border border-gray-300 px-2 py-1 hover:bg-gray-100"
            onClick={() => flipDoor(single.id, 'swing')}
          >
            Flip swing
          </button>
        </div>
      )}
    </div>
  )
}
