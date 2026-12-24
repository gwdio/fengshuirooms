// Content hash of an entity: canonical JSON (sorted keys) hashed with cyrb53 (53 bits, fits a JS
// number). Undo uses it to tell whether an entity still holds the value an edit gave it, even when
// the document was re-read from storage and every entity is a new object.

/** Hash of an entity's content; key order doesn't matter. Null hashes to null. */
export function entityHash(value: unknown): number | null {
  if (value === null || value === undefined) return null
  return cyrb53(canonicalJson(value))
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  if (value !== null && typeof value === 'object') {
    const obj = value as Record<string, unknown>
    const keys = Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort()
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}

/** Hash of a string, e.g. a stored snapshot, to tell whether it changed. */
export function hashString(str: string): number {
  return cyrb53(str)
}

function cyrb53(str: string): number {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return 4294967296 * (2097151 & h2) + (h1 >>> 0)
}
