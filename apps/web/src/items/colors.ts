export const ITEM_COLORS = {
  fill: '#f5f5f4',
  stroke: '#57534e',
  selected: '#0f766e',
  deleting: '#dc2626',
}

/** Fill choices offered in the properties panel; undefined is the default fill. */
export const ITEM_FILLS: readonly { name: string; value: string | undefined }[] = [
  { name: 'Default', value: undefined },
  { name: 'Sand', value: '#fde68a' },
  { name: 'Sky', value: '#bfdbfe' },
  { name: 'Sage', value: '#bbf7d0' },
  { name: 'Rose', value: '#fecaca' },
  { name: 'Lilac', value: '#e9d5ff' },
  { name: 'Stone', value: '#d6d3d1' },
]
