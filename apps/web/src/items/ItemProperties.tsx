import {
  catalog,
  formatLength,
  itemResizable,
  parseLength,
  type PlacedItem,
} from '@space-planner/core'
import { useRef, useState, type ReactNode } from 'react'
import { useMeta } from '../doc/meta.ts'
import { ITEM_COLORS, ITEM_FILLS } from './colors.ts'
import { editItem, shapeName, useItems } from './items.ts'

// Properties panel section for one placed item: label, size (typed, in the plan's units; custom
// shapes only, catalog pieces are fixed-size), rotation, and fill color. Each field saves on Enter
// or when it loses focus, as one undo step; Escape or an unreadable value puts it back.

export function ItemProperties({ ids }: { ids: readonly string[] }) {
  const items = useItems()
  const { units } = useMeta()
  const item = ids.length === 1 ? items.find((it) => it.id === ids[0]) : undefined
  if (!item) return null
  const entry = item.catalogId ? catalog.items.find((e) => e.id === item.catalogId) : undefined
  const resizable = itemResizable(item, catalog)
  const length = (inches: number) => formatLength(inches, units)
  const size = (field: 'width' | 'height', name: string, verb: string) =>
    resizable ? (
      <TextField
        name={name}
        field={field}
        value={length(item[field])}
        commit={(text) => {
          const inches = parseLength(text, units)
          if (inches === undefined) return false
          // Re-typing the shown (rounded) value keeps the exact stored size.
          if (length(inches) !== length(item[field])) editItem(item.id, { [field]: inches }, verb)
          return true
        }}
      />
    ) : (
      <Row name={name}>
        <span data-prop={field} className="px-1">
          {length(item[field])}
        </span>
      </Row>
    )

  return (
    <div className="space-y-2 text-gray-800" data-item-properties>
      <p>
        <span className="font-medium">{entry?.name ?? shapeName(item.shape)}</span>
        {!resizable && <span className="text-gray-500"> · fixed size</span>}
      </p>
      <TextField
        name="Label"
        field="label"
        value={item.label ?? ''}
        placeholder="None"
        commit={(text) => {
          editItem(item.id, { label: text }, 'Rename')
          return true
        }}
      />
      {size('width', 'Width', 'Resize')}
      {size('height', 'Depth', 'Resize')}
      <TextField
        name="Rotation"
        field="rotation"
        value={`${Math.round(item.rotation * 10) / 10}°`}
        commit={(text) => {
          const deg = Number(text.replace(/°/g, '').trim())
          if (text.trim() === '' || !Number.isFinite(deg)) return false
          editItem(item.id, { rotation: deg }, 'Rotate')
          return true
        }}
      />
      <Row name="Color">
        <ColorChoice item={item} />
      </Row>
    </div>
  )
}

function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-16 shrink-0 text-gray-500">{name}</span>
      {children}
    </div>
  )
}

/**
 * A field that edits a copy of `value` and hands it to `commit` on Enter or blur. `commit` returns
 * false to reject the text, which puts the stored value back. A changed `value` (undo, another
 * edit) replaces whatever is being typed.
 */
function TextField(props: {
  name: string
  field: string
  value: string
  placeholder?: string
  commit(text: string): boolean
}) {
  return (
    <Row name={props.name}>
      <FieldInput key={props.value} {...props} />
    </Row>
  )
}

function FieldInput({
  name,
  field,
  value,
  placeholder,
  commit,
}: {
  name: string
  field: string
  value: string
  placeholder?: string
  commit(text: string): boolean
}) {
  const [text, setText] = useState(value)
  const skip = useRef(false)
  return (
    <input
      aria-label={name}
      data-prop={field}
      placeholder={placeholder}
      className="min-w-0 flex-1 rounded border border-gray-300 bg-white px-1 py-0.5 outline-none focus:border-teal-700"
      value={text}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setText(e.target.value)}
      // Form keys for this field only; the keyboard engine ignores typing in inputs.
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') {
          skip.current = true
          setText(value)
          e.currentTarget.blur()
        }
      }}
      onBlur={() => {
        if (skip.current) skip.current = false
        else if (text !== value && !commit(text)) setText(value)
      }}
    />
  )
}

function ColorChoice({ item }: { item: PlacedItem }) {
  return (
    <span className="flex flex-wrap gap-1" role="radiogroup" aria-label="Color">
      {ITEM_FILLS.map((c) => (
        <button
          key={c.name}
          type="button"
          role="radio"
          title={c.name}
          aria-label={c.name}
          aria-checked={item.color === c.value}
          data-color={c.value ?? 'default'}
          className={`h-5 w-5 rounded border ${
            item.color === c.value ? 'border-teal-700 ring-2 ring-teal-700/40' : 'border-gray-400'
          }`}
          style={{ background: c.value ?? ITEM_COLORS.fill }}
          onClick={() => editItem(item.id, { color: c.value }, 'Recolor')}
        />
      ))}
    </span>
  )
}
