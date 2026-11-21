import express from 'express'
import mongoose from 'mongoose'
import { requireAuth } from '../middleware/auth.js'
import CourseOffering from '../models/CourseOffering.js'
import LabAssessmentConfig from '../models/LabAssessmentConfig.js'
import LabEvaluationCO from '../models/LabEvaluationCO.js'
import LabStudentMarks from '../models/LabStudentMarks.js'
import { recomputeLabMarks } from '../utils/labScoring.js'
import LabQuestionPaper from '../models/LabQuestionPaper.js'
import ProjectGroup from '../models/ProjectGroup.js'
import { recalculateAttainments } from './teacherRoutes.js'
import { logActivity } from '../utils/activityLogger.js'

const router = express.Router()

export const IDP_PROJECT_PROPOSAL_CRITERIA = [
  { name: 'Problem Identification & Understanding', weight: 20, maxScore: 20, co: 'CO1' },
  { name: 'Methodology/ Design Approach', weight: 25, maxScore: 25, co: 'CO2' },
  { name: 'Literature Review & Background Study', weight: 25, maxScore: 25, co: 'CO4' },
  { name: 'Ethical Considerations', weight: 10, maxScore: 10, co: 'CO8' },
  { name: 'Teamwork, Leadership & Coordination', weight: 10, maxScore: 10, co: 'CO9' },
  { name: 'Communication & Report Quality', weight: 10, maxScore: 10, co: 'CO10' }
]

export const IDP_TERM_FINAL_PRESENTATION_CRITERIA = [
  { name: 'Methodology / Design Approach', weight: 10, maxScore: 10, co: 'CO2' },
  { name: 'Prototype Design and Implementation', weight: 30, maxScore: 30, co: 'CO3' },
  { name: 'Use of Modern Tools & Technologies', weight: 10, maxScore: 10, co: 'CO5' },
  { name: 'Societal, Health, Safety, Legal & Cultural Aspects', weight: 5, maxScore: 5, co: 'CO6' },
  { name: 'Assessment of System Performance, Sustainability, and Societal Impact', weight: 10, maxScore: 10, co: 'CO7' },
  { name: 'Ethical Considerations', weight: 5, maxScore: 5, co: 'CO8' },
  { name: 'Teamwork, Leadership & Coordination', weight: 10, maxScore: 10, co: 'CO9' },
  { name: 'Communication & Report Quality', weight: 10, maxScore: 10, co: 'CO10' },
  { name: 'Project & Time Management', weight: 5, maxScore: 5, co: 'CO11' },
  { name: 'Lifelong Learning & Self-Development', weight: 5, maxScore: 5, co: 'CO12' }
]

export const isIDPOffering = (offering) => {
  const code = (offering?.course?.courseCode || '').replace(/\s+/g, '').toUpperCase()
  const name = (offering?.course?.courseName || offering?.course?.courseTitle || '').toLowerCase()
  return code === 'CSE301' || name.includes('integrated design project') || name.includes('integrated project design')
}

// ─── Helper: verify offering belongs to the requesting teacher ──────────────
async function verifyOfferingAccess(offeringId, userId) {
  const offering = await CourseOffering.findById(offeringId)
    .populate('course', 'courseType courseCode courseName courseTitle')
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
    const offering = await verifyOfferingAccess(offeringId, req.user._id)

    let config = await LabAssessmentConfig.findOne({ courseOffering: offeringId }).lean()

    if (!config) {
      const isIDP = isIDPOffering(offering)
      if (isIDP) {
        config = {
          courseOffering: offeringId,
          components: [
            { key: 'cpe',           name: 'Project Proposal',        maxMarks: 50, isEnabled: true,  numEvaluations: 1, scoringMode: 'rubric', rubricCriteria: IDP_PROJECT_PROPOSAL_CRITERIA, createdAt: new Date() },
            { key: 'labReport',     name: 'Term Final Presentation', maxMarks: 50, isEnabled: true,  numEvaluations: 1, scoringMode: 'rubric', rubricCriteria: IDP_TERM_FINAL_PRESENTATION_CRITERIA, createdAt: new Date() },
            { key: 'labFinal',      name: 'Lab Final Exam',          maxMarks: 30, isEnabled: false, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [] },
            { key: 'midTerm',       name: 'Mid Term Exam',           maxMarks: 20, isEnabled: false, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [] },
            { key: 'quiz',          name: 'Quiz Test',               maxMarks: 20, isEnabled: false, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [] },
            { key: 'viva',          name: 'Viva-Voce',               maxMarks: 10, isEnabled: false, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [] },
            { key: 'presentation',  name: 'Presentation',            maxMarks: 10, isEnabled: false, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [] },
            { key: 'attendance',    name: 'Attendance',              maxMarks: 10, isEnabled: false, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [] },
            { key: 'assignment',    name: 'Assignment',              maxMarks: 10, isEnabled: false, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [] },
            { key: 'project',       name: 'Project / Thesis',        maxMarks: 10, isEnabled: false, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [] },
            { key: 'projectReport', name: 'Project / Thesis Report', maxMarks: 10, isEnabled: false, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [] },
          ],
          totalMarks: 100,
          isFinalized: false,
          _isDefault: true,
          _isIDP: true
        }
      } else {
        // Return a sensible default (not saved yet)
        config = {
          courseOffering: offeringId,
          components: [
            { key: 'cpe',           name: 'CPE',                     maxMarks: 20, isEnabled: true,  numEvaluations: 10, scoringMode: 'unified', rubricCriteria: [], createdAt: new Date() },
            { key: 'labReport',     name: 'Lab Report',              maxMarks: 10, isEnabled: true,  numEvaluations: 10, scoringMode: 'unified', rubricCriteria: [], createdAt: new Date() },
            { key: 'labFinal',      name: 'Lab Final Exam',          maxMarks: 30, isEnabled: true,  numEvaluations: 1,  scoringMode: 'unified', rubricCriteria: [], createdAt: new Date() },
            { key: 'midTerm',       name: 'Mid Term Exam',           maxMarks: 20, isEnabled: true,  numEvaluations: 1,  scoringMode: 'unified', rubricCriteria: [], createdAt: new Date() },
            { key: 'quiz',          name: 'Quiz Test',               maxMarks: 20, isEnabled: false, numEvaluations: 1,  scoringMode: 'unified', rubricCriteria: [] },
            { key: 'viva',          name: 'Viva-Voce',               maxMarks: 10, isEnabled: true,  numEvaluations: 1,  scoringMode: 'unified', rubricCriteria: [], createdAt: new Date() },
            { key: 'presentation',  name: 'Presentation',            maxMarks: 10, isEnabled: false, numEvaluations: 1,  scoringMode: 'unified', rubricCriteria: [] },
            { key: 'attendance',    name: 'Attendance',              maxMarks: 10, isEnabled: true,  numEvaluations: 1,  scoringMode: 'unified', rubricCriteria: [], createdAt: new Date() },
            { key: 'assignment',    name: 'Assignment',              maxMarks: 10, isEnabled: false, numEvaluations: 1,  scoringMode: 'unified', rubricCriteria: [] },
            { key: 'project',       name: 'Project / Thesis',        maxMarks: 10, isEnabled: false, numEvaluations: 1,  scoringMode: 'unified', rubricCriteria: [] },
            { key: 'projectReport', name: 'Project / Thesis Report', maxMarks: 10, isEnabled: false, numEvaluations: 1,  scoringMode: 'unified', rubricCriteria: [] },
          ],
          totalMarks: 100,
          isFinalized: false,
          _isDefault: true  // flag: not yet saved to DB
        }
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

    // Clean up any orphan sessions beyond numEvaluations
    for (const comp of components) {
      if (['cpe', 'labReport'].includes(comp.key) && comp.numEvaluations > 0) {
        await LabEvaluationCO.deleteMany({
          courseOffering: offeringId,
          componentKey: comp.key,
          evaluationNumber: { $gt: comp.numEvaluations }
        })
      }
    }

    const config = await LabAssessmentConfig.findOneAndUpdate(
      { courseOffering: offeringId },
      { courseOffering: offeringId, components, totalMarks: totalMarks || 100 },
      { upsert: true, returnDocument: 'after', runValidators: true }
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
    }

    // Always recalculate attainments after config changes (not just on removals)
    recalculateAttainments(offeringId).catch(err => console.error('[Lab Attainment Calc Error]:', err))
    logActivity(offeringId, req.user._id, 'Lab Assessment Configured', `Saved lab assessment configuration`).catch(() => {})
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
    const offering = await verifyOfferingAccess(offeringId, req.user._id)

    let mappings = await LabEvaluationCO.find({ courseOffering: offeringId })
      .sort({ componentKey: 1, evaluationNumber: 1 })
      .lean()

    if (mappings.length === 0 && isIDPOffering(offering)) {
      mappings = [
        {
          courseOffering: offeringId,
          componentKey: 'cpe',
          evaluationNumber: 1,
          name: 'Project Proposal',
          co: 'NONE',
          isActive: true,
          rubricCriteria: IDP_PROJECT_PROPOSAL_CRITERIA
        },
        {
          courseOffering: offeringId,
          componentKey: 'labReport',
          evaluationNumber: 1,
          name: 'Term Final Presentation',
          co: 'NONE',
          isActive: true,
          rubricCriteria: IDP_TERM_FINAL_PRESENTATION_CRITERIA
        }
      ]
    }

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
      }
    }

    // Always recalculate attainments after CO mapping changes (not just on removals)
    recalculateAttainments(offeringId).catch(err => console.error('[Lab Attainment Recalc Error]:', err))
    logActivity(offeringId, req.user._id, 'CO Mapping Updated', `Updated evaluation CO mappings`).catch(() => {})

    const mappingsOut = await LabEvaluationCO.find({ courseOffering: offeringId })
      .sort({ componentKey: 1, evaluationNumber: 1 })
      .lean()

    res.json({ success: true, mappings: mappingsOut })
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message })
  }
})

/**
 * DELETE /api/lab/:offeringId/session/:componentKey/:evalNum
 * Permanently deletes a specific evaluation session (e.g. Evaluation 2 or Lab Report 3),
 * removes its marks, CO mapping, and question paper,
 * renumbers subsequent sessions, updates config.numEvaluations, and recalculates attainments.
 */
router.delete('/lab/:offeringId/session/:componentKey/:evalNum', requireAuth, async (req, res) => {
  try {
    const { offeringId, componentKey, evalNum } = req.params
    const targetNum = Number(evalNum)
    if (!targetNum || targetNum < 1) {
      return res.status(400).json({ success: false, message: 'Valid evalNum required' })
    }
    await verifyOfferingAccess(offeringId, req.user._id)

    const config = await LabAssessmentConfig.findOne({ courseOffering: offeringId })
    if (!config) {
      return res.status(404).json({ success: false, message: 'Lab configuration not found' })
    }

    const comp = config.components.find(c => c.key === componentKey)
    if (!comp) {
      return res.status(400).json({ success: false, message: `Component '${componentKey}' not found` })
    }

    if ((comp.numEvaluations || 1) <= 1) {
      return res.status(400).json({ success: false, message: 'Cannot delete the only evaluation session. At least 1 session is required.' })
    }

    // 1. Delete the specific session mapping
    await LabEvaluationCO.deleteOne({
      courseOffering: offeringId,
      componentKey,
      evaluationNumber: targetNum
    })

    // 2. Delete question paper for this session
    await LabQuestionPaper.deleteOne({
      courseOffering: offeringId,
      componentKey,
      evaluationNumber: targetNum
    })

    // 3. Remove marks for this evaluation from all students' LabStudentMarks
    await LabStudentMarks.updateMany(
      { courseOffering: offeringId, 'componentScores.componentKey': componentKey },
      {
        $pull: {
          'componentScores.$.evaluationScores': {
            evaluationNumber: targetNum
          }
        }
      }
    )

    // 4. Renumber subsequent evaluation sessions in LabEvaluationCO (targetNum + 1 ... N -> -1)
    const subsequentEvals = await LabEvaluationCO.find({
      courseOffering: offeringId,
      componentKey,
      evaluationNumber: { $gt: targetNum }
    }).sort({ evaluationNumber: 1 })

    for (const doc of subsequentEvals) {
      doc.evaluationNumber -= 1
      await doc.save()
    }

    // 5. Renumber subsequent question papers
    const subsequentQPs = await LabQuestionPaper.find({
      courseOffering: offeringId,
      componentKey,
      evaluationNumber: { $gt: targetNum }
    }).sort({ evaluationNumber: 1 })

    for (const qp of subsequentQPs) {
      qp.evaluationNumber -= 1
      await qp.save()
    }

    // 6. Renumber subsequent evaluation marks for all students and recompute
    comp.numEvaluations -= 1
    await config.save()

    const allStudentsMarks = await LabStudentMarks.find({ courseOffering: offeringId })
    for (const stuDoc of allStudentsMarks) {
      const cs = stuDoc.componentScores.find(c => c.componentKey === componentKey)
      if (cs && cs.evaluationScores) {
        cs.evaluationScores.forEach(ev => {
          if (ev.evaluationNumber > targetNum) {
            ev.evaluationNumber -= 1
          }
        })
      }
      const { componentScores, totalMark } = recomputeLabMarks(stuDoc, config)
      stuDoc.componentScores = componentScores
      stuDoc.totalMark = totalMark
      await stuDoc.save()
    }

    // 7. Recalculate attainments
    recalculateAttainments(offeringId).catch(err => console.error('[Lab Attainment Calc Error on Session Delete]:', err))

    // 8. Log activity
    const compLabel = componentKey === 'labReport' ? 'Lab Report' : 'Evaluation'
    logActivity(offeringId, req.user._id, 'Session Deleted', `Deleted ${compLabel} #${targetNum}`).catch(() => {})

    // 9. Fetch updated mappings
    const updatedMappings = await LabEvaluationCO.find({ courseOffering: offeringId })
      .sort({ componentKey: 1, evaluationNumber: 1 })
      .lean()

    res.json({ success: true, config, mappings: updatedMappings, message: `${compLabel} #${targetNum} deleted successfully` })
  } catch (err) {
    console.error('[Delete Lab Session Error]:', err)
    res.status(err.status || 500).json({ success: false, message: err.message })
  }
})

/**
 * DELETE /api/lab/:offeringId/component/:componentKey/marks
 * Permanently deletes all student marks and question papers for a component (e.g. assignment),
 * disables the component in LabAssessmentConfig, recomputes student totals, and recalculates attainments.
 */
router.delete('/lab/:offeringId/component/:componentKey/marks', requireAuth, async (req, res) => {
  try {
    const { offeringId, componentKey } = req.params
    await verifyOfferingAccess(offeringId, req.user._id)

    // 1. Update config to disable this component
    const config = await LabAssessmentConfig.findOne({ courseOffering: offeringId })
    if (config && config.components) {
      config.components = config.components.map(c => {
        if (c.key === componentKey) {
          return { ...c.toObject(), isEnabled: false }
        }
        return c
      })
      await config.save()
    }

    // 2. Permanently remove this component from all students' componentScores
    await LabStudentMarks.updateMany(
      { courseOffering: offeringId },
      {
        $pull: {
          componentScores: { componentKey }
        }
      }
    )

    // 3. Delete Question Paper for this component if any
    await LabQuestionPaper.deleteMany({
      courseOffering: offeringId,
      componentKey
    })

    // 4. If multi-eval (cpe / labReport), clean up LabEvaluationCO
    if (['cpe', 'labReport'].includes(componentKey)) {
      await LabEvaluationCO.deleteMany({
        courseOffering: offeringId,
        componentKey
      })
    }

    // 5. Recompute all students' remaining component scores and totalMark
    const studentDocs = await LabStudentMarks.find({ courseOffering: offeringId })
    for (const doc of studentDocs) {
      const { componentScores, totalMark } = recomputeLabMarks(doc, config)
      doc.componentScores = componentScores
      doc.totalMark = totalMark
      await doc.save()
    }

    // 6. Recalculate attainments
    recalculateAttainments(offeringId).catch(err => console.error('[Lab Attainment Recalc Error on Comp Marks Delete]:', err))

    logActivity(
      offeringId,
      req.user._id,
      'Lab Component Disabled & Marks Deleted',
      `Permanently deleted marks for '${componentKey}' and disabled it`
    ).catch(() => {})

    res.json({
      success: true,
      message: `All marks for '${componentKey}' have been permanently deleted and component disabled.`,
      config
    })
  } catch (err) {
    console.error('[Delete Lab Component Marks Error]:', err)
    res.status(err.status || 500).json({ success: false, message: err.message })
  }
})

/**
 * POST /api/lab/:offeringId/component/transfer-marks
 * Migrates student marks from one simple component to another, disables source, enables target.
 * Allowed keys: presentation, attendance, assignment, project, projectReport.
 */
router.post('/lab/:offeringId/component/transfer-marks', requireAuth, async (req, res) => {
  try {
    const { offeringId } = req.params
    const { sourceKey, targetKey, targetMaxMarks, targetCO, scalingMode } = req.body
    await verifyOfferingAccess(offeringId, req.user._id)

    const ALLOWED_KEYS = ['presentation', 'attendance', 'assignment', 'project', 'projectReport']
    if (!ALLOWED_KEYS.includes(sourceKey) || !ALLOWED_KEYS.includes(targetKey)) {
      return res.status(400).json({ success: false, message: 'Invalid source or target component for transfer.' })
    }
    if (sourceKey === targetKey) {
      return res.status(400).json({ success: false, message: 'Source and target components cannot be the same.' })
    }

    const config = await LabAssessmentConfig.findOne({ courseOffering: offeringId })
    if (!config || !config.components) {
      return res.status(404).json({ success: false, message: 'Lab assessment configuration not found.' })
    }

    const sourceComp = config.components.find(c => c.key === sourceKey)
    const targetComp = config.components.find(c => c.key === targetKey)

    if (!sourceComp) {
      return res.status(404).json({ success: false, message: `Source component '${sourceKey}' not found in configuration.` })
    }
    if (!targetComp) {
      return res.status(404).json({ success: false, message: `Target component '${targetKey}' not found in configuration.` })
    }

    const sourceMax = Number(sourceComp.maxMarks) || 10
    const finalTargetMax = Number(targetMaxMarks) > 0 ? Number(targetMaxMarks) : (Number(targetComp.maxMarks) || sourceMax)
    const finalTargetCO = targetKey === 'attendance' ? '' : (targetCO || sourceComp.co || '')

    // 1. Update config: disable source, enable target
    config.components = config.components.map(c => {
      const obj = c.toObject ? c.toObject() : { ...c }
      if (obj.key === sourceKey) {
        return { ...obj, isEnabled: false }
      }
      if (obj.key === targetKey) {
        return {
          ...obj,
          isEnabled: true,
          maxMarks: finalTargetMax,
          co: finalTargetCO
        }
      }
      return obj
    })
    await config.save()

    // 2. Migrate student marks
    const studentDocs = await LabStudentMarks.find({ courseOffering: offeringId })
    let transferredCount = 0

    for (const doc of studentDocs) {
      const existingScores = doc.componentScores || []
      const sourceScoreObj = existingScores.find(cs => cs.componentKey === sourceKey)

      if (sourceScoreObj) {
        transferredCount++
        const rawScore = Number(sourceScoreObj.directScore ?? sourceScoreObj.scaledScore ?? 0)
        let newScore = rawScore

        // Proportional percentage scaling (e.g. 8/10 = 80% -> in 20 it becomes 16)
        if (sourceMax > 0) {
          newScore = Math.round(((rawScore / sourceMax) * finalTargetMax) * 10) / 10
        }
        newScore = Math.min(newScore, finalTargetMax)

        const isAbsent = Boolean(sourceScoreObj.isAbsent)

        // Filter out any existing sourceKey or targetKey entry
        const otherScores = existingScores.filter(cs => cs.componentKey !== sourceKey && cs.componentKey !== targetKey)

        // Add target component score
        otherScores.push({
          componentKey: targetKey,
          directScore: isAbsent ? null : newScore,
          scaledScore: isAbsent ? 0 : newScore,
          isAbsent: isAbsent,
          maxMarks: finalTargetMax,
          evaluationScores: []
        })

        doc.componentScores = otherScores
      } else {
        // Ensure neither sourceKey nor duplicate targetKey exists
        doc.componentScores = existingScores.filter(cs => cs.componentKey !== sourceKey && cs.componentKey !== targetKey)
      }

      const { componentScores, totalMark } = recomputeLabMarks(doc, config)
      doc.componentScores = componentScores
      doc.totalMark = totalMark
      await doc.save()
    }

    // 3. Question paper migration / cleanup
    if (sourceKey !== 'attendance') {
      if (targetKey === 'attendance') {
        // Attendance doesn't have QP, delete source QP
        await LabQuestionPaper.deleteMany({
          courseOffering: offeringId,
          componentKey: sourceKey
        })
      } else {
        // Move QP from sourceKey to targetKey if target didn't have one
        const existingTargetQP = await LabQuestionPaper.findOne({ courseOffering: offeringId, componentKey: targetKey })
        if (!existingTargetQP) {
          await LabQuestionPaper.updateMany(
            { courseOffering: offeringId, componentKey: sourceKey },
            { $set: { componentKey: targetKey, 'meta.co': finalTargetCO } }
          )
        } else {
          // Target already has QP, delete old source QP
          await LabQuestionPaper.deleteMany({
            courseOffering: offeringId,
            componentKey: sourceKey
          })
        }
      }
    }

    // 4. Recalculate attainments (await so database is fully synchronized)
    try {
      await recalculateAttainments(offeringId)
    } catch (attErr) {
      console.error('[Lab Attainment Recalc Error on Comp Marks Transfer]:', attErr)
    }

    logActivity(
      offeringId,
      req.user._id,
      'Lab Component Marks Transferred',
      `Transferred marks from '${sourceKey}' to '${targetKey}' for ${transferredCount} student(s)`
    ).catch(() => {})

    res.json({
      success: true,
      message: `Successfully transferred marks from ${sourceComp.name || sourceKey} to ${targetComp.name || targetKey} for ${transferredCount} student(s).`,
      config,
      transferredCount
    })
  } catch (err) {
    console.error('[Transfer Lab Component Marks Error]:', err)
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

    const config = await LabAssessmentConfig.findOne({ courseOffering: offeringId }).lean()
    const marks = await LabStudentMarks.find({ courseOffering: offeringId })
      .populate('student', 'studentId name')
      .lean()

    // Sanitize and clamp existing marks so invalid historical data never renders or propagates
    if (config && config.components) {
      marks.forEach(m => {
        ;(m.componentScores || []).forEach(cs => {
          const cCfg = config.components.find(c => c.key === cs.componentKey)
          if (cCfg) {
            const isMulti = ['cpe', 'labReport'].includes(cs.componentKey)
            if (isMulti) {
              const perLimit = cCfg.maxMarks || 20
              ;(cs.evaluationScores || []).forEach(ev => {
                if (ev.totalScore !== undefined && ev.totalScore !== null && ev.totalScore !== '') {
                  ev.totalScore = Math.min(perLimit, Math.max(0, Number(ev.totalScore) || 0))
                }
                if (Array.isArray(ev.criterionScores)) {
                  ev.criterionScores.forEach(c => {
                    if (c.score !== undefined && c.score !== null && c.score !== '') {
                      c.score = Math.min(perLimit, Math.max(0, Number(c.score) || 0))
                    }
                  })
                }
              })
            } else {
              const compLimit = cCfg.maxMarks !== undefined ? cCfg.maxMarks : 100
              if (cs.directScore !== null && cs.directScore !== undefined && cs.directScore !== '') {
                cs.directScore = Math.min(compLimit, Math.max(0, Number(cs.directScore) || 0))
              }
            }
          }
        })
      })
    }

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
    const perEvalLimit = componentConfig.maxMarks || 20
    const compLimit = componentConfig.maxMarks !== undefined ? componentConfig.maxMarks : 100
    const ops = []

    for (const entry of marksData) {
      let studentId = entry.studentId
      if (!studentId) continue

      if (!mongoose.Types.ObjectId.isValid(studentId)) {
        const studentDoc = await Student.findOne({ studentId }).lean()
        if (studentDoc) studentId = studentDoc._id
      }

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
        // Merge evaluationScores (replace existing eval numbers, keep others) with strict limit enforcement
        const incomingEvals = entry.evaluationScores || []
        incomingEvals.forEach(inEv => {
          const clampedEv = { ...inEv }
          if (clampedEv.totalScore !== undefined && clampedEv.totalScore !== null && clampedEv.totalScore !== '') {
            clampedEv.totalScore = Math.min(perEvalLimit, Math.max(0, Number(clampedEv.totalScore) || 0))
          }
          if (Array.isArray(clampedEv.criterionScores)) {
            clampedEv.criterionScores = clampedEv.criterionScores.map(c => ({
              ...c,
              score: c.score !== undefined && c.score !== null && c.score !== ''
                ? Math.min(perEvalLimit, Math.max(0, Number(c.score) || 0))
                : c.score
            }))
          }

          const evIdx = existing.componentScores[csIdx].evaluationScores
            .findIndex(ev => ev.evaluationNumber === clampedEv.evaluationNumber)
          if (evIdx >= 0) {
            existing.componentScores[csIdx].evaluationScores[evIdx] = clampedEv
          } else {
            existing.componentScores[csIdx].evaluationScores.push(clampedEv)
          }
        })
        existing.componentScores[csIdx].directScore = null
      } else {
        // Simple component with strict limit enforcement
        let directScore = entry.directScore ?? null
        if (directScore !== null && directScore !== undefined && directScore !== '') {
          directScore = Math.min(compLimit, Math.max(0, Number(directScore) || 0))
        }
        existing.componentScores[csIdx].directScore = directScore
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
    // Log activity
    const isIDP = isIDPOffering(offering)
    const compDisplayNames = {
      cpe: isIDP ? 'Project Proposal' : 'CPE',
      labReport: isIDP ? 'Term Final Presentation' : 'Lab Report',
      labFinal: 'Lab Final',
      midTerm: 'Mid Term',
      quiz: 'Quiz',
      midQuiz: 'Mid/Quiz',
      viva: 'Viva-Voce',
      presentation: 'Presentation',
      attendance: 'Attendance',
      assignment: 'Assignment',
      project: 'Project / Thesis',
      projectReport: 'Project / Thesis Report'
    }
    logActivity(offeringId, req.user._id, 'Marks Saved', `Entered/Updated student marks for: ${compDisplayNames[componentKey] || componentKey} (${marksData.length} students)`).catch(() => {})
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
    const offering = await verifyOfferingAccess(offeringId, req.user._id)

    let [config, marks, evalCOs] = await Promise.all([
      LabAssessmentConfig.findOne({ courseOffering: offeringId }).lean(),
      LabStudentMarks.find({ courseOffering: offeringId })
        .populate('student', 'studentId name')
        .lean(),
      LabEvaluationCO.find({ courseOffering: offeringId }).lean()
    ])

    if (!config) {
      const isIDP = isIDPOffering(offering)
      if (isIDP) {
        config = {
          courseOffering: offeringId,
          components: [
            { key: 'cpe',           name: 'Project Proposal',        maxMarks: 50, isEnabled: true,  numEvaluations: 1, scoringMode: 'rubric', rubricCriteria: IDP_PROJECT_PROPOSAL_CRITERIA },
            { key: 'labReport',     name: 'Term Final Presentation', maxMarks: 50, isEnabled: true,  numEvaluations: 1, scoringMode: 'rubric', rubricCriteria: IDP_TERM_FINAL_PRESENTATION_CRITERIA },
            { key: 'labFinal',      name: 'Lab Final Exam',          maxMarks: 30, isEnabled: false, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [] },
            { key: 'midTerm',       name: 'Mid Term Exam',           maxMarks: 20, isEnabled: false, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [] },
            { key: 'quiz',          name: 'Quiz Test',               maxMarks: 20, isEnabled: false, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [] },
            { key: 'viva',          name: 'Viva-Voce',               maxMarks: 10, isEnabled: false, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [] },
            { key: 'presentation',  name: 'Presentation',            maxMarks: 10, isEnabled: false, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [] },
            { key: 'attendance',    name: 'Attendance',              maxMarks: 10, isEnabled: false, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [] },
            { key: 'assignment',    name: 'Assignment',              maxMarks: 10, isEnabled: false, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [] },
            { key: 'project',       name: 'Project / Thesis',        maxMarks: 10, isEnabled: false, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [] },
            { key: 'projectReport', name: 'Project / Thesis Report', maxMarks: 10, isEnabled: false, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [] },
          ],
          totalMarks: 100,
          isFinalized: false,
          _isDefault: true,
          _isIDP: true
        }
      } else {
        config = {
          courseOffering: offeringId,
          components: DEFAULT_LAB_COMPONENTS,
          totalMarks: 100,
          isFinalized: false,
          _isDefault: true
        }
      }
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
      { upsert: true, returnDocument: 'after' }
    )

    const compDisplayNames = {
      cpe: 'CPE',
      labReport: 'Lab Report',
      labFinal: 'Lab Final',
      midTerm: 'Mid Term',
      quiz: 'Quiz',
      midQuiz: 'Mid/Quiz',
      viva: 'Viva-Voce',
      presentation: 'Presentation',
      attendance: 'Attendance',
      assignment: 'Assignment',
      project: 'Project / Thesis',
      projectReport: 'Project / Thesis Report'
    }
    const compLabel = compDisplayNames[componentKey] || componentKey
    const targetLabel = evaluationNumber ? `${compLabel} (Session ${evaluationNumber})` : compLabel
    logActivity(offeringId, req.user._id, 'Question Paper Updated', `Saved/Updated question paper for: ${targetLabel}`).catch(() => {})

    res.json({ success: true, qp })
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message })
  }
})

// ════════════════════════════════════════════════════════════════════════════
// PER-STUDENT CO DATA (for Heatmap in Reports)
// ════════════════════════════════════════════════════════════════════════════

/**
 * GET /api/lab/:offeringId/student-co-data
 * Returns per-student CO% and PO% (keyed by student roll/studentId)
 * Used by ComprehensiveReports heatmap for sessional courses
 */
router.get('/lab/:offeringId/student-co-data', requireAuth, async (req, res) => {
  try {
    const { offeringId } = req.params
    const offering = await verifyOfferingAccess(offeringId, req.user._id)

    const offeringFull = await CourseOffering.findById(offeringId).populate('course').lean()
    const config = await LabAssessmentConfig.findOne({ courseOffering: offeringId }).lean()
    if (!config) return res.json({ success: true, studentCOs: {}, studentPOs: {} })

    const evalCOList = await LabEvaluationCO.find({ courseOffering: offeringId }).lean()
    const allLabMarks = await LabStudentMarks.find({ courseOffering: offeringId })
      .populate('student', 'studentId name')
      .lean()

    const rawCoMapping = offeringFull?.course?.coPoMapping || {}
    const coMapping = {}
    Object.keys(rawCoMapping).forEach(coK => {
      const normCo = coK.replace(/\s+/g, '').toUpperCase()
      coMapping[normCo] = {}
      Object.keys(rawCoMapping[coK] || {}).forEach(poK => {
        coMapping[normCo][poK.replace(/\s+/g, '').toUpperCase()] = rawCoMapping[coK][poK]
      })
    })

    const enabledComponents = (config.components || []).filter(c => c.isEnabled)

    // Build coMaxMarks per CO
    const coMaxMarks = {}
    for (let i = 1; i <= 12; i++) coMaxMarks[`CO${i}`] = 0

    enabledComponents.forEach(comp => {
      const compMarks = parseFloat(comp.maxMarks) || 0
      if (compMarks <= 0) return

      const isMulti = ['cpe', 'labReport'].includes(comp.key)
      if (isMulti) {
        const critList = (comp.rubricCriteria && comp.rubricCriteria.length > 0)
          ? comp.rubricCriteria
          : (evalCOList.find(e => e.componentKey === comp.key && e.rubricCriteria?.length > 0)?.rubricCriteria || [])
        const hasCriterionCOs = critList.some(rc => rc.co && rc.co.trim().length > 0)

        if (hasCriterionCOs) {
          const totalCritMax = critList.reduce((sum, rc) => sum + (parseFloat(rc.maxScore) || parseFloat(rc.weight) || 0), 0) || 1
          critList.forEach(rc => {
            if (rc.co) {
              const normCo = rc.co.replace(/\s+/g, '').toUpperCase()
              if (normCo.startsWith('CO')) {
                const critWeight = ((parseFloat(rc.maxScore) || parseFloat(rc.weight) || 0) / totalCritMax) * compMarks
                coMaxMarks[normCo] = (coMaxMarks[normCo] || 0) + critWeight
              }
            }
          })
        } else {
          const activeSessions = evalCOList.filter(e => e.componentKey === comp.key && e.isActive !== false && e.co)
          if (activeSessions.length > 0) {
            const marksPerSession = compMarks / activeSessions.length
            activeSessions.forEach(s => {
              const normCo = s.co.replace(/\s+/g, '').toUpperCase()
              if (normCo.startsWith('CO')) {
                coMaxMarks[normCo] = (coMaxMarks[normCo] || 0) + marksPerSession
              }
            })
          } else {
            const fallbackCo = comp.co || evalCOList.find(e => e.componentKey === comp.key && e.co)?.co
            if (fallbackCo) {
              const normCo = fallbackCo.replace(/\s+/g, '').toUpperCase()
              if (normCo.startsWith('CO')) {
                coMaxMarks[normCo] = (coMaxMarks[normCo] || 0) + compMarks
              }
            }
          }
        }
      } else {
        if (comp.co) {
          const normCo = comp.co.replace(/\s+/g, '').toUpperCase()
          if (normCo.startsWith('CO')) coMaxMarks[normCo] = (coMaxMarks[normCo] || 0) + compMarks
        }
      }
    })

    const studentCOs = {}
    const studentPOs = {}

    allLabMarks.forEach(labDoc => {
      const studentRollId = labDoc.student?.studentId || labDoc.student?._id?.toString()
      if (!studentRollId) return
      const sMongoId = labDoc.student?._id?.toString()

      const coObtained = {}
      for (let i = 1; i <= 12; i++) coObtained[`CO${i}`] = 0

      ;(labDoc.componentScores || []).forEach(cs => {
        const comp = enabledComponents.find(c => c.key === cs.componentKey)
        if (!comp) return
        const compMarks = parseFloat(comp.maxMarks) || 0
        if (compMarks <= 0) return

        const isMulti = ['cpe', 'labReport'].includes(comp.key)
        if (isMulti) {
          const critList = (comp.rubricCriteria && comp.rubricCriteria.length > 0)
            ? comp.rubricCriteria
            : (evalCOList.find(e => e.componentKey === comp.key && e.rubricCriteria?.length > 0)?.rubricCriteria || [])
          const hasCriterionCOs = critList.some(rc => rc.co && rc.co.trim().length > 0)

          if (hasCriterionCOs) {
            const totalCritMax = critList.reduce((sum, rc) => sum + (parseFloat(rc.maxScore) || parseFloat(rc.weight) || 0), 0) || 1
            ;(cs.evaluationScores || []).forEach(evScore => {
              ;(evScore.criterionScores || []).forEach((csCrit, cIdx) => {
                const critDef = critList.find(rc => rc.name === csCrit.criterionName) || critList[cIdx]
                const critCO = critDef?.co || csCrit?.co
                if (critCO) {
                  const normCo = critCO.replace(/\s+/g, '').toUpperCase()
                  if (normCo.startsWith('CO')) {
                    const critScore = Number(csCrit.score) || 0
                    const contribution = (critScore / totalCritMax) * compMarks
                    coObtained[normCo] = (coObtained[normCo] || 0) + contribution
                  }
                }
              })
            })
          } else {
            const activeSessions = evalCOList.filter(e => e.componentKey === comp.key && e.isActive !== false && e.co)
            const activeCount = activeSessions.length > 0 ? activeSessions.length : (comp.numEvaluations || 1)
            const perEvalWeight = compMarks / activeCount

            ;(cs.evaluationScores || []).forEach(evScore => {
              const evCODoc = evalCOList.find(e => e.componentKey === comp.key && e.evaluationNumber === evScore.evaluationNumber)
              if (evCODoc?.isActive !== false && evCODoc?.co) {
                const normCo = evCODoc.co.replace(/\s+/g, '').toUpperCase()
                if (normCo.startsWith('CO')) {
                  let rawObtained = 0
                  if (evScore.totalScore !== undefined && evScore.totalScore !== null && Number(evScore.totalScore) > 0) {
                    rawObtained = Number(evScore.totalScore)
                  } else if (evScore.scaledScore !== undefined && evScore.scaledScore !== null && Number(evScore.scaledScore) > 0) {
                    rawObtained = Number(evScore.scaledScore)
                  } else if (evScore.criterionScores && evScore.criterionScores.length > 0) {
                    rawObtained = evScore.criterionScores.reduce((acc, c) => acc + (Number(c.score) || 0), 0)
                  }
                  const sessionContribution = (Math.min(rawObtained, compMarks) / (compMarks || 1)) * perEvalWeight
                  coObtained[normCo] = (coObtained[normCo] || 0) + sessionContribution
                }
              }
            })
          }
        } else {
          if (comp.co) {
            const normCo = comp.co.replace(/\s+/g, '').toUpperCase()
            if (normCo.startsWith('CO')) {
              let obtained = 0
              if (cs.directScore !== null && cs.directScore !== undefined) {
                obtained = Math.min(Number(cs.directScore) || 0, compMarks)
              } else if (cs.scaledScore !== null && cs.scaledScore !== undefined && Number(cs.scaledScore) > 0) {
                obtained = Math.min(Number(cs.scaledScore) || 0, compMarks)
              }
              coObtained[normCo] = (coObtained[normCo] || 0) + obtained
            }
          }
        }
      })

      const coPctMap = {}
      for (let i = 1; i <= 12; i++) {
        const coKey = `CO${i}`
        const max = coMaxMarks[coKey]
        coPctMap[coKey] = max > 0 ? Math.round(((coObtained[coKey] / max) * 100) * 10) / 10 : 0
      }

      studentCOs[studentRollId] = coPctMap
      if (sMongoId && sMongoId !== studentRollId) {
        studentCOs[sMongoId] = coPctMap
      }

      // Build PO attainment per student from CO
      const poPctMap = {}
      for (let p = 1; p <= 12; p++) {
        const poKey = `PO${p}`
        const relatedCOs = []
        for (let i = 1; i <= 12; i++) {
          const coKey = `CO${i}`
          if (coMapping[coKey]?.[poKey] === 1 || coMapping[coKey]?.[poKey] === '1') relatedCOs.push(coKey)
        }
        if (relatedCOs.length > 0) {
          const avg = relatedCOs.reduce((s, co) => s + (coPctMap[co] || 0), 0) / relatedCOs.length
          poPctMap[poKey] = Math.round(avg * 10) / 10
        } else {
          poPctMap[poKey] = 0
        }
      }

      studentPOs[studentRollId] = poPctMap
      if (sMongoId && sMongoId !== studentRollId) {
        studentPOs[sMongoId] = poPctMap
      }
    })

    res.json({ success: true, studentCOs, studentPOs })
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message })
  }
})

// ════════════════════════════════════════════════════════════════════════════
// PROJECT GROUP ROUTES (FOR INTEGRATED DESIGN PROJECT / CSE 301)
// ════════════════════════════════════════════════════════════════════════════

/**
 * GET /api/lab/:offeringId/groups
 * Fetch all project groups for an offering
 */
router.get('/lab/:offeringId/groups', requireAuth, async (req, res) => {
  try {
    const { offeringId } = req.params
    await verifyOfferingAccess(offeringId, req.user._id)

    const groups = await ProjectGroup.find({ courseOffering: offeringId })
      .populate('students', 'studentId studentName name email')
      .sort({ groupNumber: 1 })
      .lean()

    res.json({ success: true, groups })
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message })
  }
})

/**
 * POST /api/lab/:offeringId/groups
 * Create a new project group
 */
router.post('/lab/:offeringId/groups', requireAuth, async (req, res) => {
  try {
    const { offeringId } = req.params
    await verifyOfferingAccess(offeringId, req.user._id)

    const { groupName, groupNumber: reqNum, projectTitle, studentIds = [] } = req.body

    // Determine group number
    let groupNumber = reqNum
    if (!groupNumber) {
      const highestGroup = await ProjectGroup.findOne({ courseOffering: offeringId })
        .sort({ groupNumber: -1 })
        .lean()
      groupNumber = (highestGroup?.groupNumber || 0) + 1
    }

    const finalGroupName = groupName?.trim() || `G${groupNumber}`

    // Remove studentIds from any other existing groups in this offering to maintain strict consistency
    if (studentIds.length > 0) {
      await ProjectGroup.updateMany(
        { courseOffering: offeringId },
        { $pull: { students: { $in: studentIds } } }
      )
    }

    const newGroup = await ProjectGroup.create({
      courseOffering: offeringId,
      groupNumber,
      groupName: finalGroupName,
      projectTitle: projectTitle?.trim() || '',
      students: studentIds
    })

    const populatedGroup = await ProjectGroup.findById(newGroup._id)
      .populate('students', 'studentId studentName name email')
      .lean()

    logActivity(offeringId, req.user._id, 'Project Group Created', `Created group ${finalGroupName} with ${studentIds.length} student(s)`).catch(() => {})

    const allGroups = await ProjectGroup.find({ courseOffering: offeringId })
      .populate('students', 'studentId studentName name email')
      .sort({ groupNumber: 1 })
      .lean()

    res.status(201).json({ success: true, group: populatedGroup, groups: allGroups })
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message })
  }
})

/**
 * PUT /api/lab/:offeringId/groups/:groupId
 * Update an existing group
 */
router.put('/lab/:offeringId/groups/:groupId', requireAuth, async (req, res) => {
  try {
    const { offeringId, groupId } = req.params
    await verifyOfferingAccess(offeringId, req.user._id)

    const { groupName, groupNumber, projectTitle, studentIds } = req.body

    const group = await ProjectGroup.findOne({ _id: groupId, courseOffering: offeringId })
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found' })
    }

    if (groupName !== undefined) group.groupName = groupName.trim() || group.groupName
    if (groupNumber !== undefined) group.groupNumber = Number(groupNumber) || group.groupNumber
    if (projectTitle !== undefined) group.projectTitle = projectTitle.trim()

    if (studentIds !== undefined && Array.isArray(studentIds)) {
      // Remove these studentIds from other groups in this offering
      await ProjectGroup.updateMany(
        { courseOffering: offeringId, _id: { $ne: groupId } },
        { $pull: { students: { $in: studentIds } } }
      )
      group.students = studentIds
    }

    await group.save()

    const updatedGroup = await ProjectGroup.findById(groupId)
      .populate('students', 'studentId studentName name email')
      .lean()

    const allGroups = await ProjectGroup.find({ courseOffering: offeringId })
      .populate('students', 'studentId studentName name email')
      .sort({ groupNumber: 1 })
      .lean()

    res.json({ success: true, group: updatedGroup, groups: allGroups })
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message })
  }
})

/**
 * DELETE /api/lab/:offeringId/groups/:groupId
 * Delete a group
 */
router.delete('/lab/:offeringId/groups/:groupId', requireAuth, async (req, res) => {
  try {
    const { offeringId, groupId } = req.params
    await verifyOfferingAccess(offeringId, req.user._id)

    const group = await ProjectGroup.findOneAndDelete({ _id: groupId, courseOffering: offeringId })
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found' })
    }

    logActivity(offeringId, req.user._id, 'Project Group Deleted', `Deleted group ${group.groupName}`).catch(() => {})

    const allGroups = await ProjectGroup.find({ courseOffering: offeringId })
      .populate('students', 'studentId studentName name email')
      .sort({ groupNumber: 1 })
      .lean()

    res.json({ success: true, message: 'Group deleted successfully', groups: allGroups })
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message })
  }
})

/**
 * POST /api/lab/:offeringId/groups/auto-partition
 * Helper to auto-partition students into groups of size N
 */
router.post('/lab/:offeringId/groups/auto-partition', requireAuth, async (req, res) => {
  try {
    const { offeringId } = req.params
    await verifyOfferingAccess(offeringId, req.user._id)

    const { groupSize = 3, studentIds = [] } = req.body
    const parsedSize = Math.max(1, Math.min(10, parseInt(groupSize, 10) || 3))

    // Clear existing groups for this offering if regenerating
    await ProjectGroup.deleteMany({ courseOffering: offeringId })

    const totalStudents = studentIds.length
    const createdGroups = []
    let currentGroupNumber = 1

    for (let i = 0; i < totalStudents; i += parsedSize) {
      const slice = studentIds.slice(i, i + parsedSize)
      const group = await ProjectGroup.create({
        courseOffering: offeringId,
        groupNumber: currentGroupNumber,
        groupName: `G${currentGroupNumber}`,
        projectTitle: '',
        students: slice
      })
      createdGroups.push(group)
      currentGroupNumber++
    }

    const allGroups = await ProjectGroup.find({ courseOffering: offeringId })
      .populate('students', 'studentId studentName name email')
      .sort({ groupNumber: 1 })
      .lean()

    logActivity(offeringId, req.user._id, 'Project Groups Auto-Partitioned', `Partitioned ${totalStudents} students into ${allGroups.length} groups of size ~${parsedSize}`).catch(() => {})

    res.json({ success: true, groups: allGroups })
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message })
  }
})

export default router
