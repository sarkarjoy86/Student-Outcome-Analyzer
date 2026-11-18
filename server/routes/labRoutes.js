import express from 'express'
import mongoose from 'mongoose'
import { requireAuth } from '../middleware/auth.js'
import CourseOffering from '../models/CourseOffering.js'
import LabAssessmentConfig from '../models/LabAssessmentConfig.js'
import LabEvaluationCO from '../models/LabEvaluationCO.js'
import LabStudentMarks from '../models/LabStudentMarks.js'
import { recomputeLabMarks } from '../utils/labScoring.js'
import LabQuestionPaper from '../models/LabQuestionPaper.js'
import { recalculateAttainments } from './teacherRoutes.js'

const router = express.Router()

// ─── Helper: verify offering belongs to the requesting teacher ──────────────
async function verifyOfferingAccess(offeringId, userId) {
  const offering = await CourseOffering.findById(offeringId)
    .populate('course', 'courseType')
    .lean()
  if (!offering) throw { status: 404, message: 'Course offering not found' }
  if (offering.teacher?.toString() !== userId.toString()) {
    throw { status: 403, message: 'Access denied: not your offering' }
  }
  if (offering.course?.courseType !== 'sessional') {
    throw { status: 400, message: 'This offering is not a sessional course' }
  }
  return offering
}

// ════════════════════════════════════════════════════════════════════════════
// CONFIG ROUTES
// ════════════════════════════════════════════════════════════════════════════

/**
 * GET /api/lab/:offeringId/config
 * Returns the lab assessment config for an offering (creates default if not exists)
 */
router.get('/lab/:offeringId/config', requireAuth, async (req, res) => {
  try {
    const { offeringId } = req.params
    await verifyOfferingAccess(offeringId, req.user._id)

    let config = await LabAssessmentConfig.findOne({ courseOffering: offeringId }).lean()

    if (!config) {
      // Return a sensible default (not saved yet)
      config = {
        courseOffering: offeringId,
        components: [
          { key: 'cpe',       name: 'CPE',         maxMarks: 20, isEnabled: true,  numEvaluations: 10, scoringMode: 'unified', rubricCriteria: [] },
          { key: 'labReport', name: 'Lab Report',   maxMarks: 10, isEnabled: true,  numEvaluations: 10, scoringMode: 'unified', rubricCriteria: [] },
          { key: 'labFinal',  name: 'Lab Final',    maxMarks: 30, isEnabled: true,  numEvaluations: 1,  scoringMode: 'unified', rubricCriteria: [] },
          { key: 'midQuiz',   name: 'Mid/Quiz',     maxMarks: 20, isEnabled: true,  numEvaluations: 1,  scoringMode: 'unified', rubricCriteria: [] },
          { key: 'viva',      name: 'Viva-Voce',    maxMarks: 10, isEnabled: true,  numEvaluations: 1,  scoringMode: 'unified', rubricCriteria: [] },
          { key: 'attendance',name: 'Attendance',   maxMarks: 10, isEnabled: true,  numEvaluations: 1,  scoringMode: 'unified', rubricCriteria: [] },
          { key: 'assignment',name: 'Assignment',   maxMarks: 0,  isEnabled: false, numEvaluations: 1,  scoringMode: 'unified', rubricCriteria: [] },
          { key: 'project',   name: 'Project',      maxMarks: 0,  isEnabled: false, numEvaluations: 1,  scoringMode: 'unified', rubricCriteria: [] },
        ],
        totalMarks: 100,
        isFinalized: false,
        _isDefault: true  // flag: not yet saved to DB
      }
    }

    res.json({ success: true, config })
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message })
  }
})

/**
 * POST /api/lab/:offeringId/config
 * Save / update the lab assessment config
 */
router.post('/lab/:offeringId/config', requireAuth, async (req, res) => {
  try {
    const { offeringId } = req.params
    await verifyOfferingAccess(offeringId, req.user._id)

    const { components, totalMarks } = req.body
    if (!components || !Array.isArray(components)) {
      return res.status(400).json({ success: false, message: 'components array required' })
    }

    // Validate: enabled components must sum to 100
    const enabledSum = components
      .filter(c => c.isEnabled)
      .reduce((s, c) => s + (Number(c.maxMarks) || 0), 0)

    if (Math.abs(enabledSum - 100) > 0.01) {
      return res.status(400).json({
        success: false,
        message: `Enabled components must sum to 100 marks. Current sum: ${enabledSum}`
      })
    }

    const config = await LabAssessmentConfig.findOneAndUpdate(
      { courseOffering: offeringId },
      { courseOffering: offeringId, components, totalMarks: totalMarks || 100 },
      { upsert: true, new: true, runValidators: true }
    )

    // Clean up removed evaluations from LabEvaluationCO & LabStudentMarks if numEvaluations was decreased
    let hadConfigRemovals = false
    for (const comp of components) {
      if (['cpe', 'labReport'].includes(comp.key) && comp.numEvaluations > 0) {
        const delRes = await LabEvaluationCO.deleteMany({
          courseOffering: offeringId,
          componentKey: comp.key,
          evaluationNumber: { $gt: comp.numEvaluations }
        })
        if (delRes.deletedCount > 0) {
          hadConfigRemovals = true
          await LabStudentMarks.updateMany(
            { courseOffering: offeringId, 'componentScores.componentKey': comp.key },
            {
              $pull: {
                'componentScores.$.evaluationScores': {
                  evaluationNumber: { $gt: comp.numEvaluations }
                }
              }
            }
          )
        }
      }
    }

    if (hadConfigRemovals) {
      const studentDocs = await LabStudentMarks.find({ courseOffering: offeringId })
      for (const doc of studentDocs) {
        const { componentScores, totalMark } = recomputeLabMarks(doc, config)
        doc.componentScores = componentScores
        doc.totalMark = totalMark
        await doc.save()
      }
      recalculateAttainments(offeringId).catch(err => console.error('[Lab Attainment Calc Error]:', err))
    }

    res.json({ success: true, config })
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message })
  }
})

// ════════════════════════════════════════════════════════════════════════════
// EVALUATION CO MAPPING ROUTES
// ════════════════════════════════════════════════════════════════════════════

/**
 * GET /api/lab/:offeringId/evaluation-co
 * Returns all evaluation CO mappings for this offering
 */
router.get('/lab/:offeringId/evaluation-co', requireAuth, async (req, res) => {
  try {
    const { offeringId } = req.params
    await verifyOfferingAccess(offeringId, req.user._id)

    const mappings = await LabEvaluationCO.find({ courseOffering: offeringId })
      .sort({ componentKey: 1, evaluationNumber: 1 })
      .lean()

    res.json({ success: true, mappings })
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message })
  }
})

/**
 * POST /api/lab/:offeringId/evaluation-co
 * Bulk upsert evaluation CO mappings
 * Body: { mappings: [{ componentKey, evaluationNumber, co, isActive, date }] }
 */
router.post('/lab/:offeringId/evaluation-co', requireAuth, async (req, res) => {
  try {
    const { offeringId } = req.params
    await verifyOfferingAccess(offeringId, req.user._id)

    const { mappings } = req.body
    if (!mappings || !Array.isArray(mappings)) {
      return res.status(400).json({ success: false, message: 'mappings array required' })
    }

    if (mappings.length > 0) {
      const ops = mappings.map(m => ({
        updateOne: {
          filter: {
            courseOffering: offeringId,
            componentKey: m.componentKey,
            evaluationNumber: m.evaluationNumber
          },
          update: {
            $set: {
              co: m.co || '',
              isActive: typeof m.isActive === 'boolean' ? m.isActive : m.isActive !== false,
              date: m.date || null,
              useCustomCriteria: m.useCustomCriteria || false,
              rubricCriteria: m.rubricCriteria || []
            }
          },
          upsert: true
        }
      }))
      await LabEvaluationCO.bulkWrite(ops)
    }

    // Handle removed evaluations (e.g. from "Remove Last"):
    // For each distinct componentKey in mappings, delete any evaluationNumber not present in mappings
    const distinctComponentKeys = [...new Set(mappings.map(m => m.componentKey))]
    let hadEvalRemovals = false

    for (const compKey of distinctComponentKeys) {
      const allowedNumbers = mappings
        .filter(m => m.componentKey === compKey)
        .map(m => Number(m.evaluationNumber))

      // 1. Permanently delete removed sessions from LabEvaluationCO
      const delResult = await LabEvaluationCO.deleteMany({
        courseOffering: offeringId,
        componentKey: compKey,
        evaluationNumber: { $nin: allowedNumbers }
      })

      if (delResult.deletedCount > 0) {
        hadEvalRemovals = true
        // 2. Permanently delete marks for removed evaluations from all students' LabStudentMarks
        // (Removed sessions are deleted along with marks; inactive sessions are merely hidden)
        await LabStudentMarks.updateMany(
          { courseOffering: offeringId, 'componentScores.componentKey': compKey },
          {
            $pull: {
              'componentScores.$.evaluationScores': {
                evaluationNumber: { $nin: allowedNumbers }
              }
            }
          }
        )
      }
    }

    // If evaluations were removed, recompute all students' scaled marks and attainments
    if (hadEvalRemovals) {
      const config = await LabAssessmentConfig.findOne({ courseOffering: offeringId }).lean()
      if (config) {
        const studentDocs = await LabStudentMarks.find({ courseOffering: offeringId })
        for (const doc of studentDocs) {
          const { componentScores, totalMark } = recomputeLabMarks(doc, config)
          doc.componentScores = componentScores
          doc.totalMark = totalMark
          await doc.save()
        }
        recalculateAttainments(offeringId).catch(err => console.error('[Lab Attainment Calc Error]:', err))
      }
    }

    const mappingsOut = await LabEvaluationCO.find({ courseOffering: offeringId })
      .sort({ componentKey: 1, evaluationNumber: 1 })
      .lean()

    res.json({ success: true, mappings: mappingsOut })
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message })
  }
})

// ════════════════════════════════════════════════════════════════════════════
// MARKS ROUTES
// ════════════════════════════════════════════════════════════════════════════

/**
 * GET /api/lab/:offeringId/marks
 * Returns all students' lab marks for this offering
 */
router.get('/lab/:offeringId/marks', requireAuth, async (req, res) => {
  try {
    const { offeringId } = req.params
    await verifyOfferingAccess(offeringId, req.user._id)

    const marks = await LabStudentMarks.find({ courseOffering: offeringId })
      .populate('student', 'studentId name')
      .lean()

    res.json({ success: true, marks })
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message })
  }
})

/**
 * POST /api/lab/:offeringId/marks/:componentKey
 * Bulk save marks for ONE component (CPE, Lab Report, or simple components)
 *
 * Body for CPE/Lab Report:
 * { marksData: [{ studentId, evaluationScores: [{ evaluationNumber, totalScore, criterionScores[], isAbsent }] }] }
 *
 * Body for simple components (labFinal, viva, etc.):
 * { marksData: [{ studentId, directScore }] }
 */
router.post('/lab/:offeringId/marks/:componentKey', requireAuth, async (req, res) => {
  try {
    const { offeringId, componentKey } = req.params
    await verifyOfferingAccess(offeringId, req.user._id)

    const config = await LabAssessmentConfig.findOne({ courseOffering: offeringId }).lean()
    if (!config) {
      return res.status(404).json({ success: false, message: 'Lab config not found. Please set up lab components first.' })
    }

    const componentConfig = config.components.find(c => c.key === componentKey)
    if (!componentConfig) {
      return res.status(400).json({ success: false, message: `Component '${componentKey}' not found in config` })
    }

    const { marksData } = req.body
    if (!marksData || !Array.isArray(marksData)) {
      return res.status(400).json({ success: false, message: 'marksData array required' })
    }

    const isMultiEval = ['cpe', 'labReport'].includes(componentKey)
    const ops = []

    for (const entry of marksData) {
      const studentId = entry.studentId
      if (!studentId) continue

      // Fetch existing doc to merge (upsert-safe)
      let existing = await LabStudentMarks.findOne({
        student: studentId,
        courseOffering: offeringId
      })

      if (!existing) {
        existing = new LabStudentMarks({
          student: studentId,
          courseOffering: offeringId,
          componentScores: []
        })
      }

      // Find or create the componentScore entry
      let csIdx = existing.componentScores.findIndex(cs => cs.componentKey === componentKey)
      if (csIdx < 0) {
        existing.componentScores.push({ componentKey, directScore: null, evaluationScores: [], scaledScore: 0 })
        csIdx = existing.componentScores.length - 1
      }

      if (isMultiEval) {
        // Merge evaluationScores (replace existing eval numbers, keep others)
        const incomingEvals = entry.evaluationScores || []
        incomingEvals.forEach(inEv => {
          const evIdx = existing.componentScores[csIdx].evaluationScores
            .findIndex(ev => ev.evaluationNumber === inEv.evaluationNumber)
          if (evIdx >= 0) {
            existing.componentScores[csIdx].evaluationScores[evIdx] = inEv
          } else {
            existing.componentScores[csIdx].evaluationScores.push(inEv)
          }
        })
        existing.componentScores[csIdx].directScore = null
      } else {
        // Simple component
        existing.componentScores[csIdx].directScore = entry.directScore ?? null
        existing.componentScores[csIdx].isAbsent = Boolean(entry.isAbsent)
        existing.componentScores[csIdx].evaluationScores = []
      }

      // Recompute scaled scores
      const { componentScores, totalMark } = recomputeLabMarks(existing, config)
      existing.componentScores = componentScores
      existing.totalMark = totalMark

      ops.push(existing.save())
    }

    await Promise.all(ops)
    // Recalculate CO/PO attainments automatically
    recalculateAttainments(offeringId).catch(err => console.error('[Lab Attainment Calc Error]:', err))
    res.json({ success: true, message: `Marks saved for component: ${componentKey}` })
  } catch (err) {
    console.error('[Lab Marks Save Error]:', err)
    res.status(err.status || 500).json({ success: false, message: err.message })
  }
})

/**
 * GET /api/lab/:offeringId/marksheet
 * Returns computed marksheet (all students, all components, totalMark)
 */
router.get('/lab/:offeringId/marksheet', requireAuth, async (req, res) => {
  try {
    const { offeringId } = req.params
    await verifyOfferingAccess(offeringId, req.user._id)

    const [config, marks, evalCOs] = await Promise.all([
      LabAssessmentConfig.findOne({ courseOffering: offeringId }).lean(),
      LabStudentMarks.find({ courseOffering: offeringId })
        .populate('student', 'studentId name')
        .lean(),
      LabEvaluationCO.find({ courseOffering: offeringId }).lean()
    ])

    if (!config) {
      return res.json({ success: true, config: null, marks: [], evalCOs: [] })
    }

    res.json({ success: true, config, marks, evalCOs })
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message })
  }
})

/**
 * POST /api/lab/:offeringId/recalculate
 * Re-run scaledScore computation for all students (call after config changes)
 */
router.post('/lab/:offeringId/recalculate', requireAuth, async (req, res) => {
  try {
    const { offeringId } = req.params
    await verifyOfferingAccess(offeringId, req.user._id)

    const config = await LabAssessmentConfig.findOne({ courseOffering: offeringId }).lean()
    if (!config) return res.json({ success: true, message: 'No config found, nothing to recalculate' })

    const allMarks = await LabStudentMarks.find({ courseOffering: offeringId })
    let updated = 0
    for (const doc of allMarks) {
      const { componentScores, totalMark } = recomputeLabMarks(doc, config)
      doc.componentScores = componentScores
      doc.totalMark = totalMark
      await doc.save()
      updated++
    }

    res.json({ success: true, message: `Recalculated ${updated} student marks` })
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message })
  }
})


// ═══════════════════════════════════════════════════════════════════════════
// LAB QUESTION PAPER ROUTES
// ═══════════════════════════════════════════════════════════════════════════

/**
 * GET /api/lab/:offeringId/question-paper/:componentKey
 * Query: ?evalNum=N (optional)
 * Returns the question paper for a component (or specific evaluation session)
 */
router.get('/lab/:offeringId/question-paper/:componentKey', requireAuth, async (req, res) => {
  try {
    const { offeringId, componentKey } = req.params
    const evalNum = req.query.evalNum ? Number(req.query.evalNum) : null
    await verifyOfferingAccess(offeringId, req.user._id)

    const qp = await LabQuestionPaper.findOne({
      courseOffering: offeringId,
      componentKey,
      evaluationNumber: evalNum
    }).lean()

    res.json({ success: true, qp: qp || null })
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message })
  }
})

/**
 * POST /api/lab/:offeringId/question-paper/:componentKey
 * Body: { meta, questions, evalNum? }
 * Saves/updates the question paper
 */
router.post('/lab/:offeringId/question-paper/:componentKey', requireAuth, async (req, res) => {
  try {
    const { offeringId, componentKey } = req.params
    const { meta, questions, evalNum, content, examDuration, deadline, numQuestions, level, term, co } = req.body
    const evaluationNumber = evalNum ? Number(evalNum) : null
    await verifyOfferingAccess(offeringId, req.user._id)

    // Support both { meta, questions } and flat { content, questions, examDuration, ... } formats
    const metaToSave = meta || { content, examDuration, deadline, numQuestions, level, term, co }

    const qp = await LabQuestionPaper.findOneAndUpdate(
      { courseOffering: offeringId, componentKey, evaluationNumber },
      { $set: { meta: metaToSave, questions: questions || [], content: content || '' } },
      { upsert: true, new: true }
    )

    res.json({ success: true, qp })
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message })
  }
})

export default router
