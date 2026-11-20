import Course from '../models/Course.js'
import AcademicSession from '../models/AcademicSession.js'
import ArchivedQuestionBank from '../models/ArchivedQuestionBank.js'
import { isCourseMatch } from '../utils/courseMatcher.js'
import express from 'express'
import { requireAuth } from '../middleware/auth.js'
import CourseOffering from '../models/CourseOffering.js'
import Assessment from '../models/Assessment.js'
import QuestionPaper from '../models/QuestionPaper.js'
import QuestionMetadata from '../models/QuestionMetadata.js'
import StudentMarks from '../models/StudentMarks.js'
import COAttainment from '../models/COAttainment.js'
import POAttainment from '../models/POAttainment.js'
import LabAssessmentConfig from '../models/LabAssessmentConfig.js'
import LabEvaluationCO from '../models/LabEvaluationCO.js'
import LabStudentMarks from '../models/LabStudentMarks.js'
import LabQuestionPaper from '../models/LabQuestionPaper.js'
import Student from '../models/Student.js'
import Enrollment from '../models/Enrollment.js'
import Section from '../models/Section.js'
import mongoose from 'mongoose'
import RecentActivity from '../models/RecentActivity.js'
import { logActivity } from '../utils/activityLogger.js'
import { syncCourseOfferingStudentsLongitudinalPO } from './poRecommendationRoutes.js'

const router = express.Router()

// Helper to check if an enrollment belongs to the offering's section (or is an enrolled retake student)
export function isStudentInSection(enrollment, sectionId) {
  if (!enrollment || !enrollment.student) return false;
  if (enrollment.enrollmentType === 'retake') return true;
  if (!sectionId) return true;
  const studentSecId = (enrollment.student.sectionId?._id || enrollment.student.sectionId);
  return Boolean(studentSecId && studentSecId.toString() === sectionId.toString());
}

// Helper function to recalculate attainments
export async function recalculateAttainments(offeringId) {
  try {
    const offering = await CourseOffering.findById(offeringId).populate('course')
    if (!offering) return

    // Normalize CO-PO mapping keys (strip spaces and uppercase)
    const rawCoMapping = offering?.course?.coPoMapping || {}
    const coMapping = {}
    Object.keys(rawCoMapping).forEach(coK => {
      const normCo = coK.replace(/\s+/g, '').toUpperCase()
      coMapping[normCo] = {}
      if (rawCoMapping[coK] && typeof rawCoMapping[coK] === 'object') {
        Object.keys(rawCoMapping[coK]).forEach(poK => {
          const normPo = poK.replace(/\s+/g, '').toUpperCase()
          coMapping[normCo][normPo] = rawCoMapping[coK][poK]
        })
      }
    })

    const targetPassMarks = offering.targetPassMarks || 40
    const kpiCO = offering.kpiCO || 50
    const kpiPO = offering.kpiPO || 50
    const isSessional = offering.course?.courseType === 'sessional'

    const enrollments = await Enrollment.find({ courseOffering: offeringId }).populate({ path: 'student', populate: [{ path: 'batchId' }, { path: 'sectionId' }] })
    const sectionDoc = offering && offering.batch
      ? await Section.findOne({ batchId: offering.batch._id || offering.batch, sectionName: offering.section })
      : null
    const sectionId = sectionDoc ? sectionDoc._id : null

    let students = enrollments
      .filter(e => isStudentInSection(e, sectionId))
      .map(e => e.student)
      .filter(Boolean)
    if (students.length === 0 && enrollments.length > 0) {
      students = enrollments.map(e => e.student).filter(Boolean)
    }
    if (students.length === 0 && isSessional) {
      const markStudents = await LabStudentMarks.find({ courseOffering: offeringId }).populate('student')
      students = markStudents.map(m => m.student).filter(Boolean)
    }
    if (students.length === 0) return

    const coMaxMarks = {}
    for (let i = 1; i <= 12; i++) coMaxMarks[`CO${i}`] = 0

    const studentCOs = {}
    students.forEach(student => {
      const sId = student._id.toString()
      studentCOs[sId] = {}
      for (let i = 1; i <= 12; i++) studentCOs[sId][`CO${i}`] = 0
    })

    if (isSessional) {
      // ── Sessional / Lab Course Attainment Calculation ──
      const config = await LabAssessmentConfig.findOne({ courseOffering: offeringId }).lean()
      if (!config) return

      const evalCOList = await LabEvaluationCO.find({ courseOffering: offeringId }).lean()
      const allLabMarks = await LabStudentMarks.find({ courseOffering: offeringId }).lean()

      const labMarksMap = {}
      allLabMarks.forEach(m => {
        if (m.student) {
          labMarksMap[m.student.toString()] = m
          if (m.student._id) labMarksMap[m.student._id.toString()] = m
          if (m.student.studentId) labMarksMap[m.student.studentId.toString()] = m
        }
      })

      // 1. Calculate coMaxMarks for enabled lab components
      const enabledComponents = (config.components || []).filter(c => c.isEnabled)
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
            if (normCo.startsWith('CO')) {
              coMaxMarks[normCo] = (coMaxMarks[normCo] || 0) + compMarks
            }
          }
        }
      })

      // 2. Calculate obtained marks per student per CO
      students.forEach(student => {
        const sId = student._id.toString()
        const sRoll = student.studentId || student.id
        const sDoc = labMarksMap[sId] || (sRoll ? labMarksMap[sRoll] : null)
        const coObtainedMarks = {}
        for (let i = 1; i <= 12; i++) coObtainedMarks[`CO${i}`] = 0

        if (sDoc && sDoc.componentScores) {
          sDoc.componentScores.forEach(cs => {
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
                        coObtainedMarks[normCo] = (coObtainedMarks[normCo] || 0) + contribution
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
                  if (evCODoc && evCODoc.isActive !== false && evCODoc.co) {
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
                      coObtainedMarks[normCo] = (coObtainedMarks[normCo] || 0) + sessionContribution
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
                  coObtainedMarks[normCo] = (coObtainedMarks[normCo] || 0) + obtained
                }
              }
            }
          })
        }

        for (let i = 1; i <= 12; i++) {
          const coKey = `CO${i}`
          const max = coMaxMarks[coKey]
          studentCOs[sId][coKey] = max > 0 ? (coObtainedMarks[coKey] / max) * 100 : 0
        }
      })
    } else {
      // ── Theory Course Attainment Calculation ──
      const assessments = await Assessment.find({ courseOffering: offeringId })

      const metadataList = await QuestionMetadata.find({ courseOffering: offeringId })
      const metadataMap = {}
      metadataList.forEach(m => {
        metadataMap[m.assessment.toString()] = m.questions
      })

      const allMarks = await StudentMarks.find({ courseOffering: offeringId })
      const marksMap = {}
      allMarks.forEach(m => {
        const sId = m.student.toString()
        const aId = m.assessment.toString()
        if (!marksMap[sId]) marksMap[sId] = {}
        marksMap[sId][aId] = {
          questionMarks: m.questionMarks || [],
          totalMark: m.totalMark || 0
        }
      })

      // Separate standard assessments vs extra CTs
      const nonExtraAssessments = assessments.filter(a => !(a.type === 'cts' && a.isExtraCT))
      nonExtraAssessments.forEach(a => {
        const aId = a._id.toString()
        const questions = metadataMap[aId]
        if (questions && questions.length > 0) {
          questions.forEach(q => {
            const coKey = (q.co || a.co || '').replace(/\s+/g, '').toUpperCase()
            if (coKey && coKey !== 'NONE' && coKey !== '') {
              coMaxMarks[coKey] = (coMaxMarks[coKey] || 0) + (q.maxMarks || 0)
            }
          })
        } else {
          const coKey = (a.co || '').replace(/\s+/g, '').toUpperCase()
          if (coKey && coKey !== 'NONE' && coKey !== '') {
            coMaxMarks[coKey] = (coMaxMarks[coKey] || 0) + (a.maxMarks || 0)
          }
        }
      })

      students.forEach(student => {
        const sId = student._id.toString()
        const coObtainedMarks = {}
        for (let i = 1; i <= 12; i++) coObtainedMarks[`CO${i}`] = 0

        // 1. Calculate non-CT assessments
        const nonCtAsmts = assessments.filter(a => a.type !== 'cts')
        nonCtAsmts.forEach(a => {
          const aId = a._id.toString()
          const sMarks = marksMap[sId]?.[aId]
          if (!sMarks) return

          const questions = metadataMap[aId]
          if (questions && questions.length > 0) {
            questions.forEach(q => {
              const coKey = (q.co || a.co || '').replace(/\s+/g, '').toUpperCase()
              if (coKey && coKey !== 'NONE' && coKey !== '') {
                const qNum = String(q.questionNumber || '')
                const plainNum = qNum.replace(/^Q/i, '')
                const qMarkObj = sMarks.questionMarks?.find(qm => {
                  const qmNum = String(qm.questionNumber || '')
                  return qmNum === qNum || qmNum === plainNum || qmNum === `Q${plainNum}`
                })
                let obtainedMark = qMarkObj ? (qMarkObj.mark || 0) : 0
                if (obtainedMark === 0 && questions.length === 1) {
                  obtainedMark = sMarks.totalMark || 0
                }
                coObtainedMarks[coKey] += obtainedMark
              }
            })
          } else {
            const coKey = (a.co || '').replace(/\s+/g, '').toUpperCase()
            if (coKey && coKey !== 'NONE' && coKey !== '') {
              coObtainedMarks[coKey] += sMarks.totalMark || 0
            }
          }
        })

        // 2. Calculate CT assessments with Best CT pairing (Standard CT vs Extra CT)
        const ctAsmts = assessments.filter(a => a.type === 'cts')
        const stdCTs = ctAsmts.filter(a => !a.isExtraCT)
        stdCTs.forEach(stdCT => {
          const stdId = stdCT._id.toString()
          const extraList = ctAsmts.filter(a => a.isExtraCT && (a.parentCTId?.toString() === stdId || a.parentCTName === stdCT.name))
          const pairedGroup = [stdCT, ...extraList]

          const stdQuestions = metadataMap[stdId] || []
          if (stdQuestions.length > 0) {
            stdQuestions.forEach(q => {
              const coKey = (q.co || '').replace(/\s+/g, '').toUpperCase()
              if (coKey && coKey !== 'NONE' && coKey !== '') {
                const questionMarks = pairedGroup.map(asmt => {
                  const asmtId = asmt._id.toString()
                  const sMarks = marksMap[sId]?.[asmtId]
                  if (!sMarks) return 0
                  const qObj = sMarks.questionMarks?.find(qm => qm.questionNumber === q.questionNumber)
                  return qObj ? (qObj.mark || 0) : (sMarks.totalMark || 0)
                })
                const bestQMark = Math.max(0, ...questionMarks)
                coObtainedMarks[coKey] += bestQMark
              }
            })
          } else {
            const coKey = (stdCT.co || '').replace(/\s+/g, '').toUpperCase()
            if (coKey && coKey !== 'NONE' && coKey !== '') {
              const slotMarks = pairedGroup.map(asmt => {
                const asmtId = asmt._id.toString()
                const sMarks = marksMap[sId]?.[asmtId]
                return sMarks ? (sMarks.totalMark || 0) : 0
              })
              const bestSlotMark = Math.max(0, ...slotMarks)
              coObtainedMarks[coKey] += bestSlotMark
            }
          }
        })

        for (let i = 1; i <= 12; i++) {
          const coKey = `CO${i}`
          const max = coMaxMarks[coKey]
          studentCOs[sId][coKey] = max > 0 ? (coObtainedMarks[coKey] / max) * 100 : 0
        }
      })
    }

    const coAttainmentResults = {}
    for (let i = 1; i <= 12; i++) {
      const coKey = `CO${i}`
      let passCount = 0
      let kpiCount = 0

      students.forEach(student => {
        const sId = student._id.toString()
        const pct = studentCOs[sId][coKey] || 0
        if (pct >= targetPassMarks) passCount++
        if (pct >= kpiCO) kpiCount++
      })

      const totalStudents = students.length
      const passMarksPercentage = totalStudents > 0 ? (passCount / totalStudents) * 100 : 0
      const kpiPercentage = totalStudents > 0 ? (kpiCount / totalStudents) * 100 : 0
      const attained = kpiPercentage >= kpiCO

      coAttainmentResults[coKey] = { passMarksPercentage, kpiPercentage, attained }

      await COAttainment.findOneAndUpdate(
        { courseOffering: offeringId, co: coKey },
        { passMarksPercentage, kpiPercentage, attained, updatedAt: new Date() },
        { upsert: true, returnDocument: 'after' }
      )
    }

    const studentPOs = {}
    students.forEach(student => {
      const sId = student._id.toString()
      studentPOs[sId] = {}
      for (let p = 1; p <= 12; p++) {
        const poKey = `PO${p}`
        const relatedCOs = []
        for (let i = 1; i <= 12; i++) {
          const coKey = `CO${i}`
          if (coMapping[coKey] && (coMapping[coKey][poKey] === 1 || coMapping[coKey][poKey] === '1')) {
            relatedCOs.push(coKey)
          }
        }
        if (relatedCOs.length > 0) {
          const avg = relatedCOs.reduce((s, co) => s + (studentCOs[sId]?.[co] || 0), 0) / relatedCOs.length
          studentPOs[sId][poKey] = avg
        } else {
          studentPOs[sId][poKey] = 0
        }
      }
    })

    for (let j = 1; j <= 12; j++) {
      const poKey = `PO${j}`
      const isMapped = Object.keys(coMapping || {}).some(
        coKey => coMapping[coKey]?.[poKey] === 1 || coMapping[coKey]?.[poKey] === '1'
      )

      let passCount = 0
      let kpiCount = 0

      if (isMapped && students.length > 0) {
        students.forEach(student => {
          const sId = student._id.toString()
          const score = studentPOs[sId]?.[poKey] || 0
          if (score >= targetPassMarks) passCount++
          if (score >= kpiPO) kpiCount++
        })
      }

      const totalStudents = students.length
      const passMarksPercentage = totalStudents > 0 ? (passCount / totalStudents) * 100 : 0
      const kpiPercentage = totalStudents > 0 ? (kpiCount / totalStudents) * 100 : 0
      const attained = kpiPercentage >= kpiPO

      await POAttainment.findOneAndUpdate(
        { courseOffering: offeringId, po: poKey },
        { passMarksPercentage, kpiPercentage, attained, updatedAt: new Date() },
        { upsert: true, returnDocument: 'after' }
      )
    }
  } catch (err) {
    console.error('Error in recalculateAttainments:', err)
  }
}

// Helper to sync MID & FINAL assessments across sister offerings of the same course & batch
async function syncSisterMidFinal(sourceOfferingId, type, action, payload = {}) {
  try {
    if (!['midTerm', 'final'].includes(type)) return;

    const sourceOffering = await CourseOffering.findById(sourceOfferingId);
    if (!sourceOffering) return;

    const filter = {
      course: sourceOffering.course,
      batch: sourceOffering.batch,
      _id: { $ne: sourceOffering._id }
    };
    if (sourceOffering.semester) {
      filter.semester = sourceOffering.semester;
    }

    const sisterOfferings = await CourseOffering.find(filter);
    if (sisterOfferings.length === 0) return;

    for (const sister of sisterOfferings) {
      if (action === 'CREATE' || action === 'UPDATE') {
        let sisterAsmt = await Assessment.findOne({ courseOffering: sister._id, type });
        if (!sisterAsmt) {
          sisterAsmt = await Assessment.create({
            courseOffering: sister._id,
            type,
            name: payload.name || (type === 'midTerm' ? 'Mid Term' : 'Final'),
            maxMarks: payload.maxMarks || 50,
            co: payload.co || '',
            numQuestions: payload.numQuestions || 0,
            examDuration: payload.examDuration || '',
            deadline: payload.deadline || null,
            status: payload.status || 'Draft'
          });
        } else {
          if (payload.maxMarks !== undefined) sisterAsmt.maxMarks = payload.maxMarks;
          if (payload.numQuestions !== undefined) sisterAsmt.numQuestions = payload.numQuestions;
          if (payload.examDuration !== undefined) sisterAsmt.examDuration = payload.examDuration;
          if (payload.status !== undefined) sisterAsmt.status = payload.status;
          if (payload.co !== undefined) sisterAsmt.co = payload.co;
          if (payload.name !== undefined) sisterAsmt.name = payload.name;
          if (payload.deadline !== undefined) sisterAsmt.deadline = payload.deadline;
          await sisterAsmt.save();
        }

        if (payload.questions && Array.isArray(payload.questions)) {
          await QuestionMetadata.findOneAndUpdate(
            { assessment: sisterAsmt._id },
            {
              courseOffering: sister._id,
              questions: payload.questions
            },
            { upsert: true, returnDocument: 'after' }
          );
        }

        if (payload.content !== undefined) {
          await QuestionPaper.findOneAndUpdate(
            { assessment: sisterAsmt._id },
            {
              courseOffering: sister._id,
              content: payload.content || '',
              createdBy: payload.createdBy || null
            },
            { upsert: true, returnDocument: 'after' }
          );
        }

        recalculateAttainments(sister._id);
      } else if (action === 'DELETE') {
        const sisterAsmt = await Assessment.findOne({ courseOffering: sister._id, type });
        if (sisterAsmt) {
          await Assessment.findByIdAndDelete(sisterAsmt._id);
          await QuestionPaper.deleteOne({ assessment: sisterAsmt._id });
          await QuestionMetadata.deleteOne({ assessment: sisterAsmt._id });
          recalculateAttainments(sister._id);
        }
      }
    }
  } catch (err) {
    console.error('Error syncing sister MID/FINAL assessments:', err);
  }
}

// 1. Get Teacher's Course Offerings with calculated student count
router.get('/teacher/course-offerings', requireAuth, async (req, res) => {
  try {
    const filter = req.user.role === 'admin' ? {} : { teacher: req.user._id }
    const offerings = await CourseOffering.find(filter)
      .populate('course')
      .populate('batch')
      .populate('semester')
      .populate('teacher', 'fullName email designation')
      .sort({ createdAt: -1 })

    const offeringsWithCounts = await Promise.all(offerings.map(async (offering) => {
      const sectionDoc = offering.batch && offering.section
        ? await Section.findOne({ batchId: offering.batch._id || offering.batch, sectionName: offering.section })
        : null
      const sectionId = sectionDoc ? sectionDoc._id : null

      const enrollments = await Enrollment.find({ courseOffering: offering._id }).populate({ path: 'student', populate: [{ path: 'batchId' }, { path: 'sectionId' }] })
      const validEnrollments = enrollments.filter(e => isStudentInSection(e, sectionId))

      let studentCount = validEnrollments.length
      if (studentCount === 0 && offering.batch) {
        const query = { batchId: offering.batch._id }
        if (sectionId) {
          query.sectionId = sectionId
        }
        studentCount = await Student.countDocuments(query)
      }
      return {
        ...offering.toObject(),
        studentCount
      }
    }))

    // Also fetch the globally active academic session so the dashboard always shows the correct active session
    // regardless of whether this teacher has any offerings in it
    const activeSemester = await AcademicSession.findOne({ status: 'active' }).lean()

    res.status(200).json({ offerings: offeringsWithCounts, activeSemester: activeSemester || null })
  } catch (error) {
    res.status(500).json({ message: 'Error fetching course offerings', error: error.message })
  }
})

// 2. Get enrolled students (with auto-enrollment from batch if empty)
router.get('/teacher/course-offerings/:id/students', requireAuth, async (req, res) => {
  try {
    const offeringId = req.params.id
    const offering = await CourseOffering.findById(offeringId)
    if (!offering) {
      return res.status(404).json({ message: 'Course offering not found' })
    }

    const sectionDoc = offering.batch && offering.section
      ? await Section.findOne({ batchId: offering.batch._id || offering.batch, sectionName: offering.section })
      : null
    const sectionId = sectionDoc ? sectionDoc._id : null

    let enrollments = []

    if (offering.batch) {
      const studentsInSection = await Student.find({
        batchId: offering.batch._id || offering.batch,
        ...(sectionId ? { sectionId: sectionId } : {})
      })
      for (const student of studentsInSection) {
        await Enrollment.findOneAndUpdate(
          { student: student._id, courseOffering: offeringId },
          {},
          { upsert: true, returnDocument: 'after' }
        )
      }

      if (sectionId) {
        const existingEnrollments = await Enrollment.find({ courseOffering: offeringId }).populate('student')
        for (const e of existingEnrollments) {
          if (e.enrollmentType === 'retake') continue // Never purge retake students
          const stSecId = (e.student?.sectionId?._id || e.student?.sectionId)?.toString()
          if (e.student && (!stSecId || stSecId !== sectionId.toString())) {
            await Enrollment.deleteOne({ _id: e._id })
          }
        }
      }

      enrollments = await Enrollment.find({ courseOffering: offeringId }).populate({ path: 'student', populate: [{ path: 'batchId' }, { path: 'sectionId' }] })
    } else {
      enrollments = await Enrollment.find({ courseOffering: offeringId }).populate({ path: 'student', populate: [{ path: 'batchId' }, { path: 'sectionId' }] })
    }

    const students = enrollments
      .filter((e) => isStudentInSection(e, sectionId))
      .map((e) => ({
        _id: e.student._id,
        id: e.student.studentId,
        name: e.student.name,
        enrollmentType: e.enrollmentType || 'regular',
        originalBatch: e.enrollmentType === 'retake' ? (e.student.batchId?.name || '') : '',
      }))
      .sort((a, b) => {
        return String(a.id || '').localeCompare(String(b.id || ''))
      })

    res.status(200).json({ students })
  } catch (error) {
    res.status(500).json({ message: 'Error fetching offering students', error: error.message })
  }
})
// 3. Create single assessment with auto-generated name
router.post('/teacher/course-offerings/:id/assessments', requireAuth, async (req, res) => {
  try {
    const offeringId = req.params.id
    const { type, maxMarks, numQuestions, examDuration, co, deadline, isExtraCT, parentCTName, parentCTId } = req.body

    if (!type || maxMarks === undefined) {
      return res.status(400).json({ message: 'Type and Max Marks are required.' })
    }

    const existing = await Assessment.find({ courseOffering: offeringId, type })

    let baseName = ''
    if (type === 'cts') baseName = 'CT'
    else if (type === 'assignments') baseName = 'Assignment'
    else if (type === 'midTerm') baseName = 'Mid Term'
    else if (type === 'final') baseName = 'Final'
    else if (type === 'attendance') baseName = 'Attendance'
    else if (type === 'presentation') baseName = 'Presentation'
    else if (type === 'performance') baseName = 'Performance'
    else if (type === 'participation') baseName = 'Class Participation'
    else if (type === 'projectReport') baseName = 'Project Report'
    else baseName = 'Assessment'

    // Enforce single instance per course offering for non-multiple assessment types
    const singleInstanceTypes = ['midTerm', 'final', 'attendance', 'performance', 'presentation', 'participation', 'projectReport']
    if (singleInstanceTypes.includes(type) && existing.length > 0) {
      return res.status(400).json({ message: `${baseName} has already been created for this course offering. Only one ${baseName} is allowed.` })
    }

    let name = req.body.name || ''
    let parentId = parentCTId || null
    let targetParentName = parentCTName || ''
    let inheritedCO = co || ''

    if (type === 'cts' && isExtraCT) {
      let parentAsmt = null
      if (parentId) {
        parentAsmt = await Assessment.findById(parentId)
      } else if (targetParentName) {
        parentAsmt = await Assessment.findOne({ courseOffering: offeringId, type: 'cts', name: targetParentName })
      }

      if (parentAsmt) {
        parentId = parentAsmt._id
        targetParentName = parentAsmt.name
        inheritedCO = parentAsmt.co || inheritedCO
      }

      const offeringDoc = await CourseOffering.findById(offeringId).populate('course')
      const credits = offeringDoc?.course?.creditHours || 3
      const standardCTCount = Math.max(1, Math.floor(credits))
      name = `Extra CT (CT-${standardCTCount + 1})`
    } else if (!name) {
      if (type === 'cts' || type === 'assignments' || existing.length > 0) {
        name = `${baseName}-${existing.length + 1}`
      } else {
        name = baseName
      }
    }

    const assessment = await Assessment.create({
      courseOffering: offeringId,
      type,
      name,
      maxMarks,
      co: inheritedCO,
      numQuestions: numQuestions || 0,
      examDuration: examDuration || '',
      deadline: deadline || null,
      isExtraCT: Boolean(isExtraCT),
      parentCTName: targetParentName,
      parentCTId: parentId,
      status: 'Draft'
    })

    // If parent assessment has metadata questions, copy metadata questions for extra CT
    if (type === 'cts' && isExtraCT && parentId) {
      const parentMeta = await QuestionMetadata.findOne({ assessment: parentId })
      if (parentMeta && parentMeta.questions && parentMeta.questions.length > 0) {
        await QuestionMetadata.create({
          assessment: assessment._id,
          courseOffering: offeringId,
          questions: parentMeta.questions.map(q => ({
            questionNumber: q.questionNumber,
            maxMarks: q.maxMarks,
            co: q.co,
            bloom: q.bloom || ''
          }))
        })
      }
    } else if (numQuestions > 0) {
      const questions = []
      for (let i = 1; i <= numQuestions; i++) {
        questions.push({
          questionNumber: `Q${i}`,
          maxMarks: Math.floor(maxMarks / numQuestions),
          co: inheritedCO || 'NONE'
        })
      }
      const allocatedTotal = questions.reduce((sum, q) => sum + q.maxMarks, 0)
      if (allocatedTotal !== maxMarks && questions.length > 0) {
        questions[questions.length - 1].maxMarks += (maxMarks - allocatedTotal)
      }

      await QuestionMetadata.create({
        assessment: assessment._id,
        courseOffering: offeringId,
        questions
      })
    }

    if (['midTerm', 'final'].includes(type)) {
      const meta = await QuestionMetadata.findOne({ assessment: assessment._id })
      await syncSisterMidFinal(offeringId, type, 'CREATE', {
        name: assessment.name,
        maxMarks: assessment.maxMarks,
        co: assessment.co,
        numQuestions: assessment.numQuestions,
        examDuration: assessment.examDuration,
        deadline: assessment.deadline,
        status: assessment.status,
        questions: meta ? meta.questions : []
      })
    }

    await logActivity(offeringId, req.user._id, 'Assessment Created', `Created ${name} (${type})`)
    res.status(201).json({ message: 'Assessment created successfully.', assessment })
  } catch (error) {
    res.status(500).json({ message: 'Error creating assessment', error: error.message })
  }
})

// 4. Edit assessment details
router.put('/teacher/assessments/:id', requireAuth, async (req, res) => {
  try {
    const { maxMarks, numQuestions, examDuration, status, co, name, level, term, deadline } = req.body
    const assessment = await Assessment.findById(req.params.id)
    if (!assessment) {
      return res.status(404).json({ message: 'Assessment not found.' })
    }

    if (maxMarks !== undefined) assessment.maxMarks = maxMarks
    if (numQuestions !== undefined) {
      const prevNum = assessment.numQuestions
      assessment.numQuestions = numQuestions

      // Sync QuestionMetadata questions length
      if (numQuestions > 0) {
        let meta = await QuestionMetadata.findOne({ assessment: assessment._id })
        if (!meta) {
          const questions = []
          for (let i = 1; i <= numQuestions; i++) {
            questions.push({ questionNumber: `Q${i}`, maxMarks: Math.floor((maxMarks || assessment.maxMarks) / numQuestions), co: co || 'NONE' })
          }
          await QuestionMetadata.create({
            assessment: assessment._id,
            courseOffering: assessment.courseOffering,
            questions
          })
        } else {
          // Adjust array length
          const currentQuestions = meta.questions || []
          if (currentQuestions.length < numQuestions) {
            for (let i = currentQuestions.length + 1; i <= numQuestions; i++) {
              currentQuestions.push({ questionNumber: `Q${i}`, maxMarks: 0, co: 'NONE' })
            }
          } else if (currentQuestions.length > numQuestions) {
            currentQuestions.splice(numQuestions)
          }
          meta.questions = currentQuestions
          await meta.save()
        }
      }
    }
    if (examDuration !== undefined) assessment.examDuration = examDuration
    if (status !== undefined) assessment.status = status
    if (co !== undefined) {
      assessment.co = co
      const meta = await QuestionMetadata.findOne({ assessment: assessment._id })
      if (meta && meta.questions && meta.questions.length > 0) {
        meta.questions.forEach(q => {
          if (['attendance', 'performance', 'participation', 'assignments', 'presentation', 'projectReport'].includes(assessment.type) || meta.questions.length === 1) {
            q.co = co
          }
        })
        await meta.save()
      }
    }
    if (name !== undefined) assessment.name = name
    if (level !== undefined) assessment.level = level
    if (term !== undefined) assessment.term = term
    if (deadline !== undefined) assessment.deadline = deadline

    await assessment.save()

    if (['midTerm', 'final'].includes(assessment.type)) {
      const meta = await QuestionMetadata.findOne({ assessment: assessment._id })
      await syncSisterMidFinal(assessment.courseOffering, assessment.type, 'UPDATE', {
        name: assessment.name,
        maxMarks: assessment.maxMarks,
        co: assessment.co,
        numQuestions: assessment.numQuestions,
        examDuration: assessment.examDuration,
        deadline: assessment.deadline,
        status: assessment.status,
        questions: meta ? meta.questions : []
      })
    }

    // Recalculate attainments in background
    recalculateAttainments(assessment.courseOffering)

    await logActivity(assessment.courseOffering, req.user._id, 'Assessment Updated', `Updated details for assessment: ${assessment.name}`)
    res.status(200).json({ message: 'Assessment updated successfully.', assessment })
  } catch (error) {
    res.status(500).json({ message: 'Error updating assessment', error: error.message })
  }
})

// 5. Delete assessment
router.delete('/teacher/assessments/:id', requireAuth, async (req, res) => {
  try {
    const assessment = await Assessment.findById(req.params.id)
    if (!assessment) {
      return res.status(404).json({ message: 'Assessment not found.' })
    }

    const offeringId = assessment.courseOffering

    if (['midTerm', 'final'].includes(assessment.type)) {
      await syncSisterMidFinal(offeringId, assessment.type, 'DELETE')
    }

    await Assessment.findByIdAndDelete(req.params.id)
    await QuestionPaper.deleteOne({ assessment: req.params.id })
    await QuestionMetadata.deleteOne({ assessment: req.params.id })
    await StudentMarks.deleteMany({ assessment: req.params.id })

    // Recalculate attainments
    recalculateAttainments(offeringId)

    await logActivity(offeringId, req.user._id, 'Assessment Deleted', `Deleted assessment: ${assessment.name}`)
    res.status(200).json({ message: 'Assessment and all associated data deleted successfully.' })
  } catch (error) {
    res.status(500).json({ message: 'Error deleting assessment', error: error.message })
  }
})

/**
 * POST /api/teacher/assessments/transfer-marks
 * Migrates student marks from one theory assessment to another (or converts to a new assessment type),
 * deletes the old assessment and associated metadata/question papers, and updates attainment calculations.
 */
router.post('/teacher/assessments/transfer-marks', requireAuth, async (req, res) => {
  try {
    const {
      offeringId,
      sourceAssessmentId,
      targetMode, // 'new' | 'existing'
      targetType, // e.g. 'presentation', 'attendance', 'assignments', 'performance', 'participation', 'projectReport', 'cts'
      targetName, // e.g. 'Presentation'
      targetAssessmentId, // for existing target
      targetMaxMarks,
      targetCO
    } = req.body

    const offering = await CourseOffering.findById(offeringId)
    if (!offering) {
      return res.status(404).json({ message: 'Course offering not found.' })
    }
    if (offering.teacher?.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Access denied: not your offering.' })
    }

    const sourceAssessment = await Assessment.findById(sourceAssessmentId)
    if (!sourceAssessment || sourceAssessment.courseOffering.toString() !== offeringId.toString()) {
      return res.status(404).json({ message: 'Source assessment not found in this offering.' })
    }

    if (['midTerm', 'final'].includes(sourceAssessment.type)) {
      return res.status(400).json({ message: 'Mid Term and Final examinations cannot be transferred or converted.' })
    }

    const sourceMax = Number(sourceAssessment.maxMarks) || 10
    const finalTargetMax = Number(targetMaxMarks) > 0 ? Number(targetMaxMarks) : sourceMax

    let targetAssessment = null

    if (targetMode === 'existing') {
      targetAssessment = await Assessment.findById(targetAssessmentId)
      if (!targetAssessment || targetAssessment.courseOffering.toString() !== offeringId.toString()) {
        return res.status(404).json({ message: 'Target assessment not found in this offering.' })
      }
      if (['midTerm', 'final'].includes(targetAssessment.type)) {
        return res.status(400).json({ message: 'Cannot transfer marks into Mid Term or Final examinations.' })
      }
      if (targetAssessment._id.toString() === sourceAssessment._id.toString()) {
        return res.status(400).json({ message: 'Source and target assessment cannot be the same.' })
      }
    } else {
      // targetMode === 'new'
      if (!targetType) {
        return res.status(400).json({ message: 'Target assessment type is required.' })
      }
      if (['midTerm', 'final'].includes(targetType)) {
        return res.status(400).json({ message: 'Cannot convert into Mid Term or Final examinations.' })
      }

      const singleTypes = ['attendance', 'performance', 'participation', 'presentation', 'projectReport']
      if (singleTypes.includes(targetType)) {
        const existingSingle = await Assessment.findOne({ courseOffering: offeringId, type: targetType })
        if (existingSingle && existingSingle._id.toString() !== sourceAssessment._id.toString()) {
          return res.status(400).json({ message: `An assessment of type "${targetType}" already exists in this course offering.` })
        }
      }

      const isDirectMarks = ['attendance', 'performance', 'participation'].includes(targetType)
      const finalTargetCO = targetType === 'attendance' ? 'NONE' : (targetCO || sourceAssessment.co || 'NONE')

      const typeDisplayNames = {
        assignments: 'Assignment',
        cts: 'Class Test',
        presentation: 'Presentation',
        attendance: 'Attendance',
        performance: 'Class Performance',
        participation: 'Class Participation',
        projectReport: 'Project Report'
      }

      let generatedName = targetName?.trim()
      if (!generatedName) {
        if (targetType === 'assignments') {
          const count = await Assessment.countDocuments({ courseOffering: offeringId, type: 'assignments' })
          generatedName = `Assignment-${count + 1}`
        } else if (targetType === 'cts') {
          const count = await Assessment.countDocuments({ courseOffering: offeringId, type: 'cts' })
          generatedName = `CT-${count + 1}`
        } else {
          generatedName = typeDisplayNames[targetType] || targetType
        }
      }

      targetAssessment = await Assessment.create({
        courseOffering: offeringId,
        type: targetType,
        name: generatedName,
        maxMarks: finalTargetMax,
        numQuestions: isDirectMarks ? 0 : 1,
        examDuration: isDirectMarks ? '' : (sourceAssessment.examDuration || '30'),
        deadline: ['assignments', 'presentation', 'projectReport'].includes(targetType) ? sourceAssessment.deadline : null,
        co: finalTargetCO,
        status: sourceAssessment.status || 'Evaluated',
        level: sourceAssessment.level || '',
        term: sourceAssessment.term || ''
      })

      // If not direct marks, create QuestionMetadata
      if (!isDirectMarks) {
        await QuestionMetadata.create({
          assessment: targetAssessment._id,
          courseOffering: offeringId,
          questions: [{
            questionNumber: 'Q1',
            maxMarks: finalTargetMax,
            co: finalTargetCO || 'NONE'
          }]
        })

        // Copy source QuestionPaper content if existed
        const oldQP = await QuestionPaper.findOne({ assessment: sourceAssessment._id })
        if (oldQP) {
          await QuestionPaper.create({
            assessment: targetAssessment._id,
            courseOffering: offeringId,
            content: oldQP.content || '',
            createdBy: req.user._id
          })
        }
      }
    }

    // Now migrate StudentMarks from sourceAssessment to targetAssessment
    const oldMarks = await StudentMarks.find({ assessment: sourceAssessment._id })
    const isTargetDirectMarks = isDirectMarksAssessment(targetAssessment)
    let migratedCount = 0

    for (const om of oldMarks) {
      migratedCount++
      const rawScore = Number(om.totalMark || 0)
      let newScore = rawScore

      // Proportional percentage scaling: (rawScore / sourceMax) * targetAssessment.maxMarks
      if (sourceMax > 0) {
        newScore = Math.round(((rawScore / sourceMax) * targetAssessment.maxMarks) * 10) / 10
      }
      newScore = Math.min(newScore, targetAssessment.maxMarks)

      const isAbsent = Boolean(om.isAbsent)
      const qMarksArray = isTargetDirectMarks ? [] : [{
        questionNumber: 'Q1',
        mark: isAbsent ? 0 : newScore,
        isAbsent
      }]

      await StudentMarks.findOneAndUpdate(
        { student: om.student, assessment: targetAssessment._id, courseOffering: offeringId },
        {
          questionMarks: qMarksArray,
          totalMark: isAbsent ? 0 : newScore,
          isAbsent
        },
        { upsert: true, returnDocument: 'after' }
      )
    }

    // Completely delete the old source assessment and its remnants from database
    await StudentMarks.deleteMany({ assessment: sourceAssessment._id })
    await QuestionPaper.deleteMany({ assessment: sourceAssessment._id })
    await QuestionMetadata.deleteMany({ assessment: sourceAssessment._id })
    await Assessment.findByIdAndDelete(sourceAssessment._id)

    // Synchronously recalculate attainments across the course
    try {
      await recalculateAttainments(offeringId)
    } catch (attErr) {
      console.error('[Theory Attainment Recalc Error on Marks Transfer]:', attErr)
    }

    await logActivity(
      offeringId,
      req.user._id,
      'Assessment Marks Transferred',
      `Transferred marks from "${sourceAssessment.name}" to "${targetAssessment.name}" for ${migratedCount} student(s)`
    )

    res.status(200).json({
      success: true,
      message: `Successfully transferred marks from "${sourceAssessment.name}" to "${targetAssessment.name}" for ${migratedCount} student(s).`,
      targetAssessment,
      migratedCount
    })
  } catch (error) {
    console.error('[Theory Transfer Marks Error]:', error)
    res.status(500).json({ message: 'Error transferring assessment marks', error: error.message })
  }
})

// Helper to detect direct marks entry assessments (no question papers)
const isDirectMarksAssessment = (a) => {
  if (!a) return false
  const type = (a.type || '').toLowerCase().trim()
  const name = (a.name || '').toLowerCase().trim()
  const directTypes = ['attendance', 'performance', 'participation']
  return directTypes.includes(type) || directTypes.some(t => type.includes(t) || name.includes(t))
}

// 6. Get question paper and metadata for an assessment
router.get('/teacher/assessments/:id/question-paper', requireAuth, async (req, res) => {
  try {
    const assessmentId = req.params.id
    const assessment = await Assessment.findById(assessmentId)
    if (!assessment) {
      return res.status(404).json({ message: 'Assessment not found.' })
    }

    if (isDirectMarksAssessment(assessment)) {
      return res.status(400).json({ message: 'Direct marks assessments do not have question papers.' })
    }

    const paper = await QuestionPaper.findOne({ assessment: assessmentId })
    const meta = await QuestionMetadata.findOne({ assessment: assessmentId })

    const questions = []
    if (meta && meta.questions && meta.questions.length > 0) {
      questions.push(...meta.questions)
    } else {
      for (let i = 1; i <= (assessment.numQuestions || 0); i++) {
        questions.push({
          questionNumber: `Q${i}`,
          maxMarks: 0,
          co: 'NONE'
        })
      }
    }

    res.status(200).json({
      content: paper ? paper.content : '',
      questions,
      assessment
    })
  } catch (error) {
    res.status(500).json({ message: 'Error fetching question paper data', error: error.message })
  }
})

// 7. Save question paper and metadata
router.post('/teacher/assessments/:id/question-paper', requireAuth, async (req, res) => {
  try {
    const assessmentId = req.params.id
    const { content, questions } = req.body

    const assessment = await Assessment.findById(assessmentId)
    if (!assessment) {
      return res.status(404).json({ message: 'Assessment not found.' })
    }

    if (isDirectMarksAssessment(assessment)) {
      return res.status(400).json({ message: 'Direct marks assessments do not support question papers.' })
    }

    // Save/update QuestionPaper
    await QuestionPaper.findOneAndUpdate(
      { assessment: assessmentId },
      {
        courseOffering: assessment.courseOffering,
        content: content || '',
        createdBy: req.user._id
      },
      { upsert: true, returnDocument: 'after' }
    )

    // Save/update QuestionMetadata
    if (Array.isArray(questions)) {
      await QuestionMetadata.findOneAndUpdate(
        { assessment: assessmentId },
        {
          courseOffering: assessment.courseOffering,
          questions
        },
        { upsert: true, returnDocument: 'after' }
      )

      // Sync aggregated COs and status back to Assessment model
      const validCOs = Array.from(new Set(
        questions
          .map(q => q.co)
          .filter(c => c && c !== 'NONE' && c !== '')
      ))

      if (validCOs.length > 0) {
        assessment.co = validCOs.join(', ')
        assessment.status = 'Published'
      }
      if (questions.length > 0) {
        assessment.numQuestions = questions.length
      }

      await assessment.save()
      recalculateAttainments(assessment.courseOffering)
    }

    if (['midTerm', 'final'].includes(assessment.type)) {
      await syncSisterMidFinal(assessment.courseOffering, assessment.type, 'UPDATE', {
        name: assessment.name,
        maxMarks: assessment.maxMarks,
        co: assessment.co,
        numQuestions: assessment.numQuestions,
        examDuration: assessment.examDuration,
        deadline: assessment.deadline,
        status: assessment.status,
        content: content || '',
        questions: Array.isArray(questions) ? questions : [],
        createdBy: req.user._id
      })
    }

    await logActivity(assessment.courseOffering, req.user._id, 'Question Paper Updated', `Saved/Updated question paper and metadata for: ${assessment.name}`)
    res.status(200).json({ message: 'Question paper and metadata saved successfully.', assessment })
  } catch (error) {
    res.status(500).json({ message: 'Error saving question paper data', error: error.message })
  }
})

// 8. Get all question papers in Question Bank (with optional courseId filtering)
router.get('/teacher/question-bank', requireAuth, async (req, res) => {
  try {
    let targetCourse = null
    const filter = {}
    if (req.query.courseId) {
      targetCourse = await Course.findById(req.query.courseId)
      const offerings = await CourseOffering.find({ course: req.query.courseId })
      const offeringIds = offerings.map(o => o._id)
      filter.courseOffering = { $in: offeringIds }
    }

    const isSessionalCourse = Boolean(targetCourse && targetCourse.courseType === 'sessional')

    let activePapers = []
    if (!isSessionalCourse) {
      const papers = await QuestionPaper.find(filter)
        .populate({
          path: 'assessment',
          model: 'Assessment'
        })
        .populate({
          path: 'courseOffering',
          model: 'CourseOffering',
          populate: [
            { path: 'course' },
            { path: 'batch' },
            { path: 'semester' },
            { path: 'teacher', select: 'fullName email' }
          ]
        })
        .populate('createdBy', 'fullName email')

      // Proactively clean up any rogue QuestionPaper documents linked to direct marks assessments
      const roguePaperIds = papers
        .filter(p => p.assessment && isDirectMarksAssessment(p.assessment))
        .map(p => p._id)
      if (roguePaperIds.length > 0) {
        try {
          await QuestionPaper.deleteMany({ _id: { $in: roguePaperIds } })
        } catch (cleanupErr) {
          console.warn('Failed to clean up rogue question papers:', cleanupErr.message)
        }
      }

      // Filter out deleted assessments and direct marks assessments (Class Participation, Attendance, Performance)
      activePapers = papers.filter(p => p.assessment && p.courseOffering && !isDirectMarksAssessment(p.assessment))
    }

    // Query historical ArchivedQuestionBank papers matching this course (ONLY for theory courses)
    let archivedPapers = []
    if (!isSessionalCourse) {
      try {
        const allArchives = await ArchivedQuestionBank.find({}).lean()
        const matchingArchives = targetCourse
          ? allArchives.filter(arch => isCourseMatch(
              { code: targetCourse.courseCode, name: targetCourse.courseName },
              { code: arch.courseCode, name: arch.courseName }
            ))
          : allArchives

        archivedPapers = matchingArchives.map(arch => ({
          _id: String(arch._id),
          isArchivedPaper: true,
          assessment: {
            _id: String(arch._id),
            name: arch.assessmentName,
            type: arch.assessmentType,
            maxMarks: arch.assessmentType === 'midTerm' ? 20 : (arch.assessmentType === 'final' ? 50 : 15),
            numQuestions: arch.numQuestions || arch.questions?.length || 0
          },
          courseOffering: {
            _id: `arch_offering_${arch._id}`,
            course: {
              _id: targetCourse ? targetCourse._id : `arch_course_${arch.courseCodeKey}`,
              courseCode: arch.courseCode,
              courseName: arch.courseName
            },
            semester: {
              _id: `sem_${arch.semester.replace(/\s+/g, '_')}`,
              semesterName: arch.semester,
              academicYear: arch.academicYear
            },
            section: null, // Sectionless for historical archives
            academicYear: arch.academicYear,
            teacher: { fullName: 'Department Archive' }
          },
          content: arch.content,
          rawText: arch.rawText,
          createdBy: { fullName: 'Central Exam Archive', email: 'archive@baiust.edu.bd' },
          createdAt: arch.createdAt
        }))
      } catch (archErr) {
        console.warn('Failed to query ArchivedQuestionBank:', archErr.message)
      }
    }

    // Query Sessional / Lab Question Papers (LabQuestionPaper collection)
    let labPapers = []
    if (isSessionalCourse || !targetCourse) {
      try {
        const rawLabPapers = await LabQuestionPaper.find(filter)
          .populate({
            path: 'courseOffering',
            model: 'CourseOffering',
            populate: [
              { path: 'course' },
              { path: 'batch' },
              { path: 'semester' },
              { path: 'teacher', select: 'fullName email' }
            ]
          })
          .lean()

        const LAB_META = {
          cpe:           { fullLabel: 'Continuous Performance Evaluation' },
          labReport:     { fullLabel: 'Lab Report' },
          labFinal:      { fullLabel: 'Lab Final Exam' },
          midTerm:       { fullLabel: 'Lab Mid Exam' },
          quiz:          { fullLabel: 'Quiz Test' },
          midQuiz:       { fullLabel: 'Lab Mid Exam' },
          presentation:  { fullLabel: 'Presentation' },
          assignment:    { fullLabel: 'Assignment' },
          project:       { fullLabel: 'Project / Thesis' },
          projectReport: { fullLabel: 'Project / Thesis Report' },
        }

        labPapers = rawLabPapers
          .filter(lp => lp.componentKey !== 'viva' && lp.componentKey !== 'attendance' && lp.content && lp.content.trim())
          .map(lp => {
            const meta = LAB_META[lp.componentKey] || { fullLabel: lp.componentKey }
            let displayName = meta.fullLabel
            if (lp.evaluationNumber) {
              const padStr = String(lp.evaluationNumber).padStart(2, '0')
              if (lp.componentKey === 'labReport') displayName = `Lab Report ${padStr}`
              else if (lp.componentKey === 'cpe') displayName = `Evaluation ${padStr}`
              else displayName = `${meta.fullLabel} ${padStr}`
            }

            return {
              _id: String(lp._id),
              isLabPaper: true,
              componentKey: lp.componentKey,
              evaluationNumber: lp.evaluationNumber,
              assessment: {
                _id: String(lp._id),
                name: displayName,
                type: lp.componentKey,
                maxMarks: Number(lp.meta?.totalMarks) || (lp.questions?.reduce((acc, q) => acc + (Number(q.marks) || 0), 0)) || 0,
                numQuestions: lp.questions?.length || 0,
                _labContext: {
                  componentKey: lp.componentKey,
                  evalNum: lp.evaluationNumber
                }
              },
              courseOffering: lp.courseOffering,
              content: lp.content,
              questions: lp.questions || [],
              createdBy: lp.courseOffering?.teacher || { fullName: 'Course Teacher' },
              createdAt: lp.createdAt
            }
          })
      } catch (labErr) {
        console.warn('Failed to query LabQuestionPaper for question bank:', labErr.message)
      }
    }

    const combinedPapers = isSessionalCourse ? labPapers : (!targetCourse ? [...activePapers, ...labPapers, ...archivedPapers] : [...activePapers, ...archivedPapers])
    res.status(200).json({ papers: combinedPapers })
  } catch (error) {
    res.status(500).json({ message: 'Error fetching question bank', error: error.message })
  }
})

// 9. Duplicate an existing question paper to target course offering
router.post('/teacher/question-bank/:id/duplicate', requireAuth, async (req, res) => {
  try {
    const sourcePaper = await QuestionPaper.findById(req.params.id).populate('assessment')
    if (!sourcePaper || !sourcePaper.assessment) {
      return res.status(404).json({ message: 'Source question paper not found.' })
    }

    if (isDirectMarksAssessment(sourcePaper.assessment)) {
      return res.status(400).json({ message: 'Cannot duplicate direct marks assessment question paper.' })
    }

    const { targetCourseOfferingId } = req.body
    if (!targetCourseOfferingId) {
      return res.status(400).json({ message: 'Target Course Offering ID is required.' })
    }

    const targetOffering = await CourseOffering.findById(targetCourseOfferingId)
    if (!targetOffering) {
      return res.status(404).json({ message: 'Target course offering not found.' })
    }

    const sourceAssessment = sourcePaper.assessment
    const existing = await Assessment.find({ courseOffering: targetCourseOfferingId, type: sourceAssessment.type })

    let name = `${sourceAssessment.name} (Copy)`
    if (existing.length > 0) {
      name = `${sourceAssessment.name} (Copy - ${existing.length + 1})`
    }

    // 1. Create duplicated assessment
    const duplicatedAssessment = await Assessment.create({
      courseOffering: targetCourseOfferingId,
      type: sourceAssessment.type,
      name,
      maxMarks: sourceAssessment.maxMarks,
      co: sourceAssessment.co || '',
      numQuestions: sourceAssessment.numQuestions || 0,
      examDuration: sourceAssessment.examDuration || '',
      status: 'Draft'
    })

    // 2. Create duplicated question paper
    await QuestionPaper.create({
      assessment: duplicatedAssessment._id,
      courseOffering: targetCourseOfferingId,
      content: sourcePaper.content || '',
      createdBy: req.user._id
    })

    // 3. Duplicate QuestionMetadata if exists
    const sourceMeta = await QuestionMetadata.findOne({ assessment: sourceAssessment._id })
    if (sourceMeta && sourceMeta.questions) {
      const duplicatedQuestions = sourceMeta.questions.map(q => ({
        questionNumber: q.questionNumber,
        maxMarks: q.maxMarks,
        co: q.co
      }))
      await QuestionMetadata.create({
        assessment: duplicatedAssessment._id,
        courseOffering: targetCourseOfferingId,
        questions: duplicatedQuestions
      })
    }

    await logActivity(targetCourseOfferingId, req.user._id, 'Question Paper Duplicated', `Duplicated assessment and paper to create: ${name}`)
    res.status(201).json({ message: 'Question paper duplicated successfully.', assessment: duplicatedAssessment })
  } catch (error) {
    res.status(500).json({ message: 'Error duplicating question paper', error: error.message })
  }
})

// 10. Get question-wise student marks for spreadsheet
router.get('/teacher/course-offerings/:id/marks-spreadsheet', requireAuth, async (req, res) => {
  try {
    const offeringId = req.params.id
    const offering = await CourseOffering.findById(offeringId)
    if (!offering) {
      return res.status(404).json({ message: 'Course offering not found' })
    }

    const sectionDoc = offering.batch && offering.section
      ? await Section.findOne({ batchId: offering.batch._id || offering.batch, sectionName: offering.section })
      : null
    const sectionId = sectionDoc ? sectionDoc._id : null

    // Fetch assessments
    const assessments = await Assessment.find({ courseOffering: offeringId })

    // Fetch question metadata
    const metadataList = await QuestionMetadata.find({ courseOffering: offeringId })
    const metadataMap = {}
    metadataList.forEach(m => {
      metadataMap[m.assessment.toString()] = m.questions
    })

    // Fetch enrolled students
    const enrollments = await Enrollment.find({ courseOffering: offeringId }).populate({ path: 'student', populate: [{ path: 'batchId' }, { path: 'sectionId' }] })
    const students = enrollments
      .filter((e) => isStudentInSection(e, sectionId))
      .map((e) => ({
        _id: e.student._id,
        id: e.student.studentId,
        name: e.student.name,
        enrollmentType: e.enrollmentType || 'regular',
        originalBatch: e.enrollmentType === 'retake' ? (e.student.batchId?.name || '') : '',
      }))
      .sort((a, b) => {
        return String(a.id || '').localeCompare(String(b.id || ''))
      })

    // Fetch student marks
    const allMarks = await StudentMarks.find({ courseOffering: offeringId })
    const marksMap = {}
    allMarks.forEach(m => {
      const sId = m.student.toString()
      const aId = m.assessment.toString()
      if (!marksMap[sId]) marksMap[sId] = {}

      const qMarksObj = {}
      if (m.questionMarks) {
        m.questionMarks.forEach(qm => {
          qMarksObj[qm.questionNumber] = qm.isAbsent ? 'A' : qm.mark
        })
      }

      const allQuestionsAbsent = m.questionMarks && m.questionMarks.length > 0 && m.questionMarks.every(qm => qm.isAbsent)

      marksMap[sId][aId] = {
        questionMarks: qMarksObj,
        totalMark: (m.isAbsent || allQuestionsAbsent) && (!m.questionMarks || m.questionMarks.length === 0 || allQuestionsAbsent) ? 'A' : (m.totalMark || 0),
        isAbsent: !!m.isAbsent || !!allQuestionsAbsent
      }
    })

    const formattedAssessments = assessments.map(a => {
      const docObj = a.toObject ? a.toObject() : { ...a }
      if (!docObj.createdAt && a._id && typeof a._id.getTimestamp === 'function') {
        docObj.createdAt = a._id.getTimestamp()
      }
      return docObj
    })

    const sisterFilter = {
      course: offering.course._id || offering.course,
      batch: offering.batch._id || offering.batch
    }
    if (offering.semester) {
      sisterFilter.semester = offering.semester._id || offering.semester
    }
    const sisterOfferings = await CourseOffering.find(sisterFilter).sort({ section: 1 })
    const sectionNames = sisterOfferings.map(s => s.section).filter(Boolean)

    res.status(200).json({
      students,
      assessments: formattedAssessments,
      metadata: metadataMap,
      marks: marksMap,
      sections: sectionNames,
      offeringCount: sisterOfferings.length
    })
  } catch (error) {
    res.status(500).json({ message: 'Error fetching marks spreadsheet data', error: error.message })
  }
})

// 10b. Get combined batch marks spreadsheet data for all sections of the same course & batch
router.get('/teacher/course-offerings/:id/combined-batch-spreadsheet', requireAuth, async (req, res) => {
  try {
    const primaryOfferingId = req.params.id
    const primaryOffering = await CourseOffering.findById(primaryOfferingId)
      .populate('course')
      .populate('batch')
      .populate('semester')
      .populate('teacher', 'fullName email designation')

    if (!primaryOffering) {
      return res.status(404).json({ message: 'Course offering not found' })
    }

    const filter = {
      course: primaryOffering.course._id || primaryOffering.course,
      batch: primaryOffering.batch._id || primaryOffering.batch
    }
    if (primaryOffering.semester) {
      filter.semester = primaryOffering.semester._id || primaryOffering.semester
    }

    const sisterOfferings = await CourseOffering.find(filter)
      .populate('teacher', 'fullName email designation')
      .sort({ section: 1 })

    const sisterOfferingIds = sisterOfferings.map(s => s._id)
    const sectionNames = sisterOfferings.map(s => s.section).filter(Boolean)

    const primaryAssessments = await Assessment.find({ courseOffering: primaryOfferingId })
    const primaryMetadataList = await QuestionMetadata.find({ courseOffering: primaryOfferingId })
    
    const metadataMap = {}
    primaryMetadataList.forEach(m => {
      metadataMap[m.assessment.toString()] = m.questions
    })

    const allOfferingsAssessments = await Assessment.find({ courseOffering: { $in: sisterOfferingIds } })
    
    const asmtIdMap = {}
    allOfferingsAssessments.forEach(a => {
      const aId = a._id.toString()
      if (a.courseOffering.toString() === primaryOfferingId.toString()) {
        asmtIdMap[aId] = aId
      } else {
        const match = primaryAssessments.find(p => p.type === a.type && (p.name === a.name || p.type === 'midTerm' || p.type === 'final'))
        if (match) {
          asmtIdMap[aId] = match._id.toString()
        } else {
          const typeMatch = primaryAssessments.find(p => p.type === a.type)
          if (typeMatch) {
            asmtIdMap[aId] = typeMatch._id.toString()
          } else {
            asmtIdMap[aId] = aId
          }
        }
      }
    })

    const allStudentsMap = new Map()

    for (const sister of sisterOfferings) {
      const sectionDoc = sister.batch && sister.section
        ? await Section.findOne({ batchId: sister.batch._id || sister.batch, sectionName: sister.section })
        : null
      const sectionId = sectionDoc ? sectionDoc._id : null

      const enrollments = await Enrollment.find({ courseOffering: sister._id }).populate({ path: 'student', populate: [{ path: 'batchId' }, { path: 'sectionId' }] })
      let sisterStudents = enrollments
        .filter((e) => isStudentInSection(e, sectionId))
        .map((e) => ({
          _id: e.student._id,
          id: e.student.studentId,
          name: e.student.name,
          section: sister.section || 'A',
          enrollmentType: e.enrollmentType || 'regular',
          originalBatch: e.enrollmentType === 'retake' ? (e.student.batchId?.name || '') : '',
        }))

      if (sisterStudents.length === 0 && sister.batch) {
        const query = { batchId: sister.batch._id || sister.batch }
        if (sectionId) query.sectionId = sectionId
        const dbStudents = await Student.find(query)
        sisterStudents = dbStudents.map(s => ({
          _id: s._id,
          id: s.studentId,
          name: s.name,
          section: sister.section || 'A'
        }))
      }

      sisterStudents.forEach(st => {
        const sKey = st._id.toString()
        if (!allStudentsMap.has(sKey)) {
          allStudentsMap.set(sKey, st)
        }
      })
    }

    const studentsList = Array.from(allStudentsMap.values()).sort((a, b) => {
      return String(a.id || '').localeCompare(String(b.id || ''))
    })

    const allMarks = await StudentMarks.find({ courseOffering: { $in: sisterOfferingIds } })
    const marksMap = {}

    allMarks.forEach(m => {
      const sId = m.student.toString()
      const origAId = m.assessment.toString()
      const targetAId = asmtIdMap[origAId] || origAId

      if (!marksMap[sId]) marksMap[sId] = {}

      const qMarksObj = {}
      if (m.questionMarks) {
        m.questionMarks.forEach(qm => {
          qMarksObj[qm.questionNumber] = qm.isAbsent ? 'A' : qm.mark
        })
      }

      const allQuestionsAbsent = m.questionMarks && m.questionMarks.length > 0 && m.questionMarks.every(qm => qm.isAbsent)

      marksMap[sId][targetAId] = {
        questionMarks: qMarksObj,
        totalMark: (m.isAbsent || allQuestionsAbsent) && (!m.questionMarks || m.questionMarks.length === 0 || allQuestionsAbsent) ? 'A' : (m.totalMark || 0),
        isAbsent: !!m.isAbsent || !!allQuestionsAbsent
      }
    })

    const formattedAssessments = primaryAssessments.map(a => {
      const docObj = a.toObject ? a.toObject() : { ...a }
      if (!docObj.createdAt && a._id && typeof a._id.getTimestamp === 'function') {
        docObj.createdAt = a._id.getTimestamp()
      }
      return docObj
    })

    res.status(200).json({
      students: studentsList,
      assessments: formattedAssessments,
      metadata: metadataMap,
      marks: marksMap,
      sections: sectionNames,
      offeringCount: sisterOfferings.length
    })
  } catch (error) {
    res.status(500).json({ message: 'Error fetching combined batch spreadsheet data', error: error.message })
  }
})

// 11. Save question-wise marks for an assessment and trigger attainment calculation
router.post('/teacher/course-offerings/:id/marks-spreadsheet', requireAuth, async (req, res) => {
  try {
    const offeringId = req.params.id
    const { assessmentId, marks } = req.body // marks is array of { studentId, questionMarks: { Q1: X, Q2: Y }, totalMark }

    if (!assessmentId || !Array.isArray(marks)) {
      return res.status(400).json({ message: 'Assessment ID and marks list are required.' })
    }

    const assessment = await Assessment.findById(assessmentId)
    if (!assessment) {
      return res.status(404).json({ message: 'Assessment not found.' })
    }

    // Save marks
    for (const item of marks) {
      const { studentId, questionMarks = {}, totalMark = 0, isEmpty = false, isAbsent = false } = item

      if (isEmpty) {
        // Delete the student marks document if it exists to keep it unentered / blank
        await StudentMarks.deleteOne({ student: studentId, assessment: assessmentId, courseOffering: offeringId })
        continue
      }

      const qMarksArray = []
      let studentAnyAbsent = isAbsent || totalMark === 'A' || totalMark === 'a' || (typeof totalMark === 'string' && totalMark.trim().toUpperCase() === 'A')
      Object.keys(questionMarks).forEach(qNum => {
        const val = questionMarks[qNum]
        if (val !== null && val !== undefined && val !== '') {
          const isQAbsent = val === 'A' || val === 'a' || (typeof val === 'string' && val.trim().toUpperCase() === 'A')
          if (isQAbsent) studentAnyAbsent = true
          qMarksArray.push({
            questionNumber: qNum,
            mark: isQAbsent ? 0 : (Number(val) || 0),
            isAbsent: !!isQAbsent
          })
        }
      })

      const finalTotal = (totalMark === 'A' || totalMark === 'a' || (typeof totalMark === 'string' && totalMark.trim().toUpperCase() === 'A'))
        ? 0
        : (Number(totalMark) || 0)

      await StudentMarks.findOneAndUpdate(
        { student: studentId, assessment: assessmentId, courseOffering: offeringId },
        {
          questionMarks: qMarksArray,
          totalMark: finalTotal,
          isAbsent: !!studentAnyAbsent
        },
        { upsert: true, returnDocument: 'after' }
      )
    }

    // Update assessment status to Evaluated if not already
    if (assessment.status !== 'Evaluated') {
      assessment.status = 'Evaluated'
      await assessment.save()
    }

    // Trigger attainment calculation
    await recalculateAttainments(offeringId)

    // Trigger longitudinal PO database update for allocated course students only
    syncCourseOfferingStudentsLongitudinalPO(offeringId, 60).catch(err => console.error("PO sync error after marks save:", err));

    await logActivity(offeringId, req.user._id, 'Marks Saved', `Entered/Updated student marks for assessment: ${assessment.name}`)
    res.status(200).json({ message: 'Marks saved and attainments calculated successfully.' })
  } catch (error) {
    res.status(500).json({ message: 'Error saving marks', error: error.message })
  }
})

// 12. Fetch calculated CO & PO Attainments for display
router.get('/teacher/course-offerings/:id/attainment-data', requireAuth, async (req, res) => {
  try {
    const offeringId = req.params.id
    // Recalculate attainments to guarantee fresh synchronized data
    await recalculateAttainments(offeringId)

    const coAttainmentsRaw = await COAttainment.find({ courseOffering: offeringId })
    const poAttainmentsRaw = await POAttainment.find({ courseOffering: offeringId })
    const offering = await CourseOffering.findById(offeringId)

    const coAttainments = coAttainmentsRaw.sort((a, b) => {
      const numA = parseInt((a.co || '').replace(/^\D+/g, ''), 10) || 0
      const numB = parseInt((b.co || '').replace(/^\D+/g, ''), 10) || 0
      return numA - numB
    })

    const poAttainments = poAttainmentsRaw.sort((a, b) => {
      const numA = parseInt((a.po || '').replace(/^\D+/g, ''), 10) || 0
      const numB = parseInt((b.po || '').replace(/^\D+/g, ''), 10) || 0
      return numA - numB
    })

    res.status(200).json({
      coAttainments,
      poAttainments,
      kpiConfig: {
        targetPassMarks: offering?.targetPassMarks || 40,
        kpiCO: offering?.kpiCO || 50,
        kpiPO: offering?.kpiPO || 50
      }
    })
  } catch (error) {
    res.status(500).json({ message: 'Error fetching attainment results', error: error.message })
  }
})

// 13. Get recent activities for a course offering
router.get('/teacher/course-offerings/:id/activities', requireAuth, async (req, res) => {
  try {
    const activities = await RecentActivity.find({ courseOfferingId: req.params.id })
      .sort({ createdAt: -1 })
      .limit(100)
    res.status(200).json({ activities })
  } catch (error) {
    res.status(500).json({ message: 'Error fetching recent activities', error: error.message })
  }
})

// 14. Clear all recent activities for a course offering
router.delete('/teacher/course-offerings/:id/activities', requireAuth, async (req, res) => {
  try {
    await RecentActivity.deleteMany({ courseOfferingId: req.params.id })
    res.status(200).json({ message: 'Recent activities cleared successfully' })
  } catch (error) {
    res.status(500).json({ message: 'Error clearing recent activities', error: error.message })
  }
})

export default router
