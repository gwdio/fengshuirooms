import type { Units } from '../model/entities.ts'

export const CM_PER_INCH = 2.54

/** Formats a stored length (inches) for display in the given unit system. */
export function formatLength(inches: number, units: Units): string {
  if (units === 'metric') {
    const cm = inches * CM_PER_INCH
    return cm >= 100 ? `${(cm / 100).toFixed(2)} m` : `${Math.round(cm)} cm`
  }
  const rounded = Math.round(inches)
  const ft = Math.floor(rounded / 12)
  const inch = rounded % 12
  if (ft === 0) return `${inch}"`
  return inch === 0 ? `${ft}'` : `${ft}' ${inch}"`
}

const NUM = String.raw`(\d+(?:\.\d*)?|\.\d+)`
const METRIC = new RegExp(String.raw`^${NUM}\s*(mm|cm|m)$`)
const IMPERIAL = new RegExp(
  String.raw`^(?:${NUM}\s*(?:'|ft|feet|foot)\s*)?(?:${NUM}\s*(?:"|''|in|inch|inches)?)?$`,
)
const METRIC_FACTOR = { mm: 0.1, cm: 1, m: 100 } as const

/**
 * Reads a typed length as inches, or undefined if it isn't one (or isn't positive). Units may be
 * written out in either system (`5' 3"`, `5ft 3in`, `63"`, `160 cm`, `1.6 m`); a bare number is
 * inches in imperial plans and centimetres in metric ones.
 */
export function parseLength(text: string, units: Units): number | undefined {
  const s = text.trim().toLowerCase().replace(/[′’‘]/g, "'").replace(/[″”“]/g, '"')
  if (s === '') return undefined
  let inches: number | undefined
  if (/^\d+(?:\.\d*)?$|^\.\d+$/.test(s)) {
    inches = units === 'metric' ? Number(s) / CM_PER_INCH : Number(s)
  } else {
    const metric = METRIC.exec(s)
    const imperial = metric ? null : IMPERIAL.exec(s)
    if (metric) {
      inches =
        (Number(metric[1]) * METRIC_FACTOR[metric[2] as keyof typeof METRIC_FACTOR]) / CM_PER_INCH
    } else if (imperial && (imperial[1] !== undefined || imperial[2] !== undefined)) {
      inches = Number(imperial[1] ?? 0) * 12 + Number(imperial[2] ?? 0)
    }
  }
  return inches !== undefined && Number.isFinite(inches) && inches > 0 ? inches : undefined
}
