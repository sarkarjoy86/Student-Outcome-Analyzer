/**
 * labScoring.js
 * Pure utility functions for computing lab marks — no DB calls.
 * Used by labRoutes.js and labAttainment.js
 */

/**
 * Given a component config and an evaluation score entry,
 * returns the scaled score for that one evaluation.
 *
 * scaledScore = (rawScore / maxPerEval) * (componentMaxMarks / numEvaluations)
 *
 * @param {Object} evalScore  - { evaluationNumber, totalScore, isAbsent }
 * @param {Object} component  - { maxMarks, numEvaluations, rubricCriteria, scoringMode }
 * @returns {number} scaled score (capped at per-eval allocation)
 */
export function computeEvalScaledScore(evalScore, component) {
  if (!evalScore || evalScore.isAbsent) return 0

  const { maxMarks, rubricCriteria, scoringMode } = component
  // Each evaluation session is scored out of component maxMarks (e.g. 20 for CPE, 10 for Lab Report)
  const evalMax = maxMarks || 20

  let rawScore = 0
  if (scoringMode === 'rubric' && rubricCriteria && rubricCriteria.length > 0) {
    // Sum of criterion scores (each criterion has its own maxScore)
    const totalCriterionMax = rubricCriteria.reduce((s, c) => s + c.maxScore, 0)
    rawScore = Number(evalScore.totalScore) || 0
    // Scale to evalMax
    return totalCriterionMax > 0
      ? Math.min((rawScore / totalCriterionMax) * evalMax, evalMax)
      : 0
  } else {
    // Unified/Direct: teacher enters score out of evalMax directly
    rawScore = Number(evalScore.totalScore) || 0
    return Math.min(rawScore, evalMax)
  }
}

/**
 * Compute the final scaled score for a component for one student.
 *
 * For simple components (directScore): just return Math.min(directScore, maxMarks)
 * For CPE/Lab Report: AVERAGE of all active evaluations (each evaluated out of maxMarks, averaged to maxMarks)
 *
 * @param {Object} componentScore - { componentKey, directScore, evaluationScores[] }
 * @param {Object} componentConfig - from LabAssessmentConfig
 * @returns {number} finalScaledScore (out of componentConfig.maxMarks)
 */
export function computeComponentScaledScore(componentScore, componentConfig) {
  if (!componentScore || !componentConfig) return 0

  const { maxMarks } = componentConfig

  // Simple components
  if (componentScore.directScore !== null && componentScore.directScore !== undefined) {
    return Math.min(Number(componentScore.directScore) || 0, maxMarks)
  }

  // CPE / Lab Report — Average of active evaluations
  const evals = componentScore.evaluationScores || []
  if (evals.length === 0) return 0

  let total = 0
  evals.forEach(ev => {
    const s = computeEvalScaledScore(ev, componentConfig)
    ev.scaledScore = s
    total += s
  })
  const avg = total / evals.length
  return Math.min(Math.round(avg * 100) / 100, maxMarks)
}

/**
 * Recompute ALL component scaled scores and totalMark for one student's lab marks doc.
 * Mutates and returns the updated componentScores array + totalMark.
 *
 * @param {Object} labMarksDoc - Mongoose doc or plain object with componentScores[]
 * @param {Object} labConfig   - LabAssessmentConfig plain object
 * @returns {{ componentScores, totalMark }}
 */
export function recomputeLabMarks(labMarksDoc, labConfig) {
  const configMap = {}
  ;(labConfig.components || []).forEach(c => {
    configMap[c.key] = c
  })

  let totalMark = 0
  const componentScores = (labMarksDoc.componentScores || []).map(cs => {
    const cfg = configMap[cs.componentKey]
    if (!cfg || !cfg.isEnabled) return cs

    const scaledScore = computeComponentScaledScore(cs, cfg)
    totalMark += scaledScore
    return { ...cs, scaledScore }
  })

  return { componentScores, totalMark: Math.round(totalMark * 100) / 100 }
}

/**
 * Build a CO → weighted score map for one student from their lab marks.
 * Used by labAttainment.js for CO/PO calculation.
 *
 * @param {Object} labMarksDoc   - with componentScores[].scaledScore
 * @param {Object} labConfig     - LabAssessmentConfig
 * @param {Array}  evalCOs       - LabEvaluationCO[] — evaluation-level CO mappings
 * @returns {Object} { CO1: { obtained, max }, CO2: { obtained, max }, ... }
 */
export function buildCOScoreMap(labMarksDoc, labConfig, evalCOs) {
  const coMap = {}

  const addToMap = (co, obtained, max) => {
    if (!co || co === 'NONE' || co === '') return
    if (!coMap[co]) coMap[co] = { obtained: 0, max: 0 }
    coMap[co].obtained += obtained
    coMap[co].max += max
  }

  const configMap = {}
  ;(labConfig.components || []).forEach(c => {
    configMap[c.key] = c
  })

  // Build evalCO lookup: { `cpe-1`: 'CO1', `cpe-2`: 'CO2', ... }
  const evalCOMap = {}
  ;(evalCOs || []).forEach(e => {
    if (e.isActive && e.co) {
      evalCOMap[`${e.componentKey}-${e.evaluationNumber}`] = e.co
    }
  })

  ;(labMarksDoc.componentScores || []).forEach(cs => {
    const cfg = configMap[cs.componentKey]
    if (!cfg || !cfg.isEnabled) return

    if (['cpe', 'labReport'].includes(cs.componentKey)) {
      // Per-evaluation CO mapping
      ;(cs.evaluationScores || []).forEach(ev => {
        const co = evalCOMap[`${cs.componentKey}-${ev.evaluationNumber}`]
        const perEvalMax = cfg.maxMarks / cfg.numEvaluations
        addToMap(co, ev.scaledScore || 0, perEvalMax)
      })
    } else {
      // Simple component: use component-level CO (not stored here, teacher sets in config)
      // We'll skip for now — CO mapping for simple components TBD in lab setup UI
    }
  })

  return coMap
}
