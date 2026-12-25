import type { Point } from '@space-planner/core'
import type Konva from 'konva'
import { Layer } from 'react-konva'
import { create } from 'zustand'
import { useViewport } from '../editor/viewport.ts'
import { PRIORITY } from '../input/keyboard.ts'
import { useKeyBindings } from '../input/useKeyboard.ts'
import { useSelection } from '../state/selectionStore.ts'
import { addItem } from './items.ts'
import { ItemGhost } from './PaletteVisuals.tsx'
import { templateFor, templateItemAt } from './palette.tsx'

// Click-to-place for a furniture piece or custom shape (`item:` tools): a preview follows the pointer, a click
// places one there, selects it, and returns to Select. Esc leaves without placing. Hover state is
// in a store so the Konva handlers read it synchronously.

const useHover = create<{ screen: Point | null }>()(() => ({ screen: null }))

const handlers = {
  onMouseMove(e: Konva.KonvaEventObject<MouseEvent>) {
    useHover.setState({ screen: e.target.getStage()?.getPointerPosition() ?? null })
  },
  onMouseLeave() {
    useHover.setState({ screen: null })
  },
}

export function usePlaceItem(tool: string, done: () => void) {
  const template = templateFor(tool)
  const screen = useHover((s) => s.screen)
  useViewport()

  useKeyBindings(
    [{ keys: ['Escape'], description: 'Stop placing', priority: PRIORITY.tool, run: done }],
    template !== undefined,
  )

  if (!template) return undefined

  function onClick(e: Konva.KonvaEventObject<MouseEvent>) {
    const pos = e.target.getStage()?.getPointerPosition()
    const current = templateFor(tool)
    if (e.evt.button !== 0 || !pos || !current) return
    const id = addItem(templateItemAt(current, pos))
    done()
    useSelection.getState().select([id])
  }

  return {
    ...handlers,
    onClick,
    preview: screen && (
      <Layer listening={false}>
        <ItemGhost item={templateItemAt(template, screen)} />
      </Layer>
    ),
  }
}
