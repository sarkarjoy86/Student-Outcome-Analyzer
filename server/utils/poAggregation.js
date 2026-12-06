/**
 * Single source of truth for "CO % -> PO %" aggregation (student level) - SERVER copy.
 *
 * NOTE: identical copy of `src/utils/poAggregation.js` (the server cannot import from `src/`).
 * Keep both files in sync - `scripts/testPoAggregation.mjs` checks they match.
 *
 * Rule (default): PO% = weighted mean of the MEASURED COs mapped to that PO
 *                 = sum(w_c * CO%_c) / sum(w_c)
 *   - w_c is the CO-PO matrix cell value (today the matrix is binary 0/1, so w = 1 and the
 *     result is the plain arithmetic mean; a future 1/2/3 matrix works with no code change).
 *   - COs that were never assessed (no marks allocated) are NOT counted - otherwise an
 *     unassessed CO would silently count as 0% and drag the PO down.
 *   - A single mapped CO -> PO% equals that CO%.
 *   - No measured mapped CO -> 0 (same as the previous behaviour).
 *
 * `max` is kept only as a one-line rollback (set PO_AGGREGATION_METHOD = 'max').
 * CO% calculation is NOT touched by this module.
 */

export const PO_AGGREGATION_METHOD = 'weighted_mean' // 'weighted_mean' | 'max'

/** CO-PO cell -> numeric weight. 1/'1'/true -> 1, 2/3 -> 2/3, anything else (0, '', null) -> 0 (not mapped). */
export const getMappingWeight = (cell) => {
  if (cell === true) return 1
  const n = Number(cell)
  return Number.isFinite(n) && n > 0 ? n : 0
}

/**
 * @param {Array<{co:string,pct:number,weight:number}>} items measured, mapped COs only
 * @returns {number|null} null when nothing to aggregate
 */
export const aggregatePO = (items, method = PO_AGGREGATION_METHOD) => {
  const valid = (items || []).filter((i) => i && i.weight > 0 && Number.isFinite(Number(i.pct)))
  if (valid.length === 0) return null
  if (method === 'max') return Math.max(...valid.map((i) => Number(i.pct)))
  const sw = valid.reduce((s, i) => s + i.weight, 0)
  return valid.reduce((s, i) => s + i.weight * Number(i.pct), 0) / sw
}

/**
 * Compute one PO% for one student.
 * @param {string} poKey e.g. 'PO2'
 * @param {Object} coMapping { CO1: { PO1: 1, ... }, ... }
 * @param {Object} coPercentages { CO1: 72.5, ... } (student's CO %)
 * @param {Set<string>|string[]|null} measuredCOs COs that actually have marks allocated.
 *        null/undefined = treat every mapped CO as measured (legacy behaviour).
 * @returns {number} 0 when no measured CO is mapped
 */
export const computePOFromCOs = (poKey, coMapping, coPercentages, measuredCOs = null, method = PO_AGGREGATION_METHOD) => {
  const measured = measuredCOs ? new Set(measuredCOs) : null
  const items = []
  Object.keys(coMapping || {}).forEach((coKey) => {
    const weight = getMappingWeight(coMapping[coKey]?.[poKey])
    if (weight <= 0) return
    if (measured && !measured.has(coKey)) return
    items.push({ co: coKey, pct: Number(coPercentages?.[coKey]) || 0, weight })
  })
  const v = aggregatePO(items, method)
  return v === null ? 0 : v
}
