import { useState, useEffect, useMemo } from 'react'
import { apiService } from '../../services/apiService'
import { exportLabStudentTableToExcel } from '../../utils/labStudentTableExcelExporter'
import { 
  Loader2, AlertCircle, FileDown, Maximize2, Minimize2, 
  Users, Table, Columns
} from 'lucide-react'
import { IDP_PROJECT_PROPOSAL_CRITERIA, IDP_TERM_FINAL_PRESENTATION_CRITERIA } from './LabAssessmentSetup'

/**
 * LabStudentTable — Comprehensive student marks overview for Sessional / Lab courses
 * 
 * Styled matching Theory's Student Table:
 * 1. Merged Total Mode (Default):
 *    - 2-tier header: Section header (CPE, Lab Report, Lab Final, etc., Overall Results)
 *    - Column headers: Name, Mapped CO, Max marks
 *    - Balanced, comfortable column widths (Lab Final & Mid Quiz have ample room)
 *    - Overall Results is capped and doesn't balloon out
 * 2. Detailed Rubric Mode:
 *    - Auto-merges students with unified totals, shows sub-criteria for students with rubric scores
 *    - Sub-columns strictly shrunk (w-[72px] min-w-[68px])
 * 3. Exact table classes, borders (border-green-300), cell paddings, and font weights
 * 4. Export to Excel (.xlsx) and Fullscreen view
 */
export default function LabStudentTable({ offering, students = [], dbCourseOutcomes = [] }) {
  const isIDP = Boolean(
    (offering?.course?.courseCode || '').replace(/\s+/g, '').toUpperCase() === 'CSE301' ||
    (offering?.course?.courseName || '').toLowerCase().includes('integrated design project') ||
    (offering?.course?.courseTitle || '').toLowerCase().includes('integrated design project')
  )

  const [config, setConfig]                 = useState(null)
  const [evalCOs, setEvalCOs]               = useState([])
  const [marksData, setMarksData]           = useState([])
  const [groups, setGroups]                 = useState([])
  const [localStudents, setLocalStudents]   = useState([])
  const [loading, setLoading]               = useState(true)
  const [error, setError]                   = useState('')
  const [isTableFullscreen, setIsTableFullscreen] = useState(false)
  const [viewMode, setViewMode]             = useState('merged') // 'merged' | 'rubric'

  useEffect(() => {
    if (offering?._id) loadAll()
  }, [offering?._id])

  const loadAll = async () => {
    setLoading(true)
    setError('')
    try {
      const [configRes, evalCORes, marksRes, groupsRes] = await Promise.all([
        apiService.getLabConfig(offering._id),
        apiService.getLabEvaluationCO(offering._id),
        apiService.getLabMarks(offering._id),
        isIDP ? apiService.getLabGroups(offering._id).catch(() => ({ groups: [] })) : Promise.resolve({ groups: [] }),
      ])

      setConfig(configRes.config)
      setEvalCOs(evalCORes.mappings || [])
      setMarksData(marksRes.marks || [])
      if (groupsRes?.groups) setGroups(groupsRes.groups)

      if (!students || students.length === 0) {
        try {
          const stuRes = await apiService.getTeacherStudents(offering._id)
          setLocalStudents(stuRes.students || [])
        } catch (e) {
          console.warn('Could not fetch lab students:', e.message)
        }
      } else {
        setLocalStudents([])
      }
    } catch (err) {
      setError(err.message || 'Failed to load lab student table data')
    } finally {
      setLoading(false)
    }
  }

  // Lookup map: studentId -> assigned group
  const studentGroupMap = useMemo(() => {
    const map = {}
    groups.forEach(g => {
      ;(g.students || []).forEach(st => {
        const id = String(st._id || st.id || st)
        map[id] = g
      })
    })
    return map
  }, [groups])

  const rawEffectiveStudents = (students && students.length > 0) ? students : localStudents

  // For IDP courses: sort students by Group (G1, G2...), then by Roll ID
  const effectiveStudents = useMemo(() => {
    if (!rawEffectiveStudents || rawEffectiveStudents.length === 0) return []
    if (!isIDP || groups.length === 0) {
      return [...rawEffectiveStudents].sort((a, b) =>
        String(a.id || a.studentId || '').localeCompare(String(b.id || b.studentId || ''))
      )
    }

    return [...rawEffectiveStudents].sort((a, b) => {
      const gA = studentGroupMap[String(a._id || a.id || a.studentId)]
      const gB = studentGroupMap[String(b._id || b.id || b.studentId)]

      const numA = gA ? gA.groupNumber : 9999
      const numB = gB ? gB.groupNumber : 9999

      if (numA !== numB) return numA - numB
      return String(a.id || a.studentId || '').localeCompare(String(b.id || b.studentId || ''))
    })
  }, [rawEffectiveStudents, isIDP, groups, studentGroupMap])

  // Standard OBE Grade & GP Helper
  const getGradeAndGP = (percentage) => {
    if (percentage >= 80) return { grade: 'A+', gp: 4.00 }
    if (percentage >= 75) return { grade: 'A',  gp: 3.75 }
    if (percentage >= 70) return { grade: 'A-', gp: 3.50 }
    if (percentage >= 65) return { grade: 'B+', gp: 3.25 }
    if (percentage >= 60) return { grade: 'B',  gp: 3.00 }
    if (percentage >= 55) return { grade: 'B-', gp: 2.75 }
    if (percentage >= 50) return { grade: 'C+', gp: 2.50 }
    if (percentage >= 45) return { grade: 'C',  gp: 2.25 }
    return { grade: 'F', gp: 0.00 }
  }

  // Shorten long criterion names so columns stay compact
  const getShortCritName = (name) => {
    if (!name) return ''
    const clean = name.trim()
    const map = {
      'Problem Understanding & Formulation': 'Problem Underst.',
      'Problem Understanding': 'Problem Underst.',
      'Problem Analysis': 'Analysis',
      'Implementation': 'Implementation',
      'Solution / Results & Code Readability': 'Results & Code',
      'Solution / Results': 'Solution/Res',
      'Writing Skill': 'Writing',
      'Organization': 'Organization',
      'Content': 'Content',
      'Pseudocode': 'Pseudocode'
    }
    if (map[clean]) return map[clean]
    if (clean.length > 15) return clean.substring(0, 13) + '..'
    return clean
  }

  // Column width class helper to prevent awkward squishing
  const getColWidthClass = (compKey, isRubricCriterion = false) => {
    if (isRubricCriterion) {
      return 'w-[72px] min-w-[68px] max-w-[80px]'
    }
    switch (compKey) {
      case 'labFinal':
        return 'w-[125px] min-w-[110px]'
      case 'midTerm':
        return 'w-[115px] min-w-[105px]'
      case 'quiz':
        return 'w-[105px] min-w-[95px]'
      case 'midQuiz':
        return 'w-[115px] min-w-[105px]'
      case 'viva':
        return 'w-[105px] min-w-[95px]'
      case 'presentation':
        return 'w-[115px] min-w-[105px]'
      case 'attendance':
        return 'w-[105px] min-w-[95px]'
      case 'assignment':
        return 'w-[115px] min-w-[105px]'
      case 'project':
        return 'w-[125px] min-w-[115px]'
      case 'projectReport':
        return 'w-[130px] min-w-[115px]'
      case 'cpe':
        return 'w-[110px] min-w-[95px]'
      case 'labReport':
        return 'w-[105px] min-w-[90px]'
      default:
        return 'w-[100px] min-w-[90px]'
    }
  }

  // Build Table Structure based on Config + EvalCOs + ViewMode
  const tableStructure = useMemo(() => {
    if (!config?.components) return []

    const struct = []

    config.components.forEach(comp => {
      if (!comp.isEnabled) return

      if (isIDP && ['cpe', 'labReport'].includes(comp.key)) {
        // IDP Mode: Direct Criterion Columns + Total (as requested by user)
        const defaultCrit = comp.key === 'cpe' ? IDP_PROJECT_PROPOSAL_CRITERIA : IDP_TERM_FINAL_PRESENTATION_CRITERIA
        const criteria = (comp.rubricCriteria && comp.rubricCriteria.length > 0)
          ? comp.rubricCriteria
          : defaultCrit

        const cols = criteria.map((crit, ci) => ({
          id: `${comp.key}_1_crit_${ci}`,
          critName: crit.name,
          shortName: crit.name,
          label: `${crit.name} (${crit.maxScore || crit.weight})`,
          maxScore: crit.maxScore || crit.weight,
          co: crit.co || '',
          weight: crit.weight,
          isCriterion: true,
          evalNum: 1,
          compKey: comp.key
        }))

        // Component Total Column
        cols.push({
          id: `${comp.key}_component_total`,
          label: comp.key === 'cpe' ? 'Proposal Total' : 'Presentation Total',
          maxScore: comp.maxMarks || 50,
          isCriterion: false,
          isComponentTotal: true,
          evalNum: 1,
          compKey: comp.key
        })

        struct.push({
          key: comp.key,
          name: comp.key === 'cpe' ? 'Project Proposal' : 'Term Final Presentation',
          maxMarks: comp.maxMarks || 50,
          isMultiEval: true,
          isIDPDirect: true,
          sessions: [{
            evalNum: 1,
            title: comp.key === 'cpe' ? 'Project Proposal' : 'Term Final Presentation',
            co: '',
            perEvalMax: comp.maxMarks || 50,
            isRubricView: true,
            criteria,
            cols
          }]
        })
        return
      }

      const isMultiEval = ['cpe', 'labReport'].includes(comp.key)

      if (isMultiEval) {
        const numEvals = comp.numEvaluations || 1
        const perEvalMax = comp.maxMarks || 20
        const compEvalCOs = evalCOs.filter(e => e.componentKey === comp.key)

        // Only active evaluations
        const activeEvalNums = Array.from({ length: numEvals }, (_, i) => i + 1).filter(n => {
          const ec = compEvalCOs.find(e => e.evaluationNumber === n)
          return ec ? ec.isActive === true : false
        })

        if (activeEvalNums.length === 0) return

        const sessions = []
        activeEvalNums.forEach(n => {
          const ec = compEvalCOs.find(e => e.evaluationNumber === n)
          const sessTitle = comp.key === 'labReport' ? `Report ${n}` : `Evaluation ${n}`
          const sessCO = ec?.co || comp.co || ''

          const criteria = (ec?.useCustomCriteria && ec.rubricCriteria?.length > 0)
            ? ec.rubricCriteria
            : (comp.rubricCriteria || [])

          // In Detailed Rubric mode, expand criteria sub-columns
          const showRubricCols = (viewMode === 'rubric') && criteria.length > 0

          if (showRubricCols) {
            // Detailed Rubric Mode (Multiple sub-columns)
            const cols = criteria.map((crit, ci) => ({
              id: `${comp.key}_${n}_crit_${ci}`,
              critName: crit.name,
              shortName: getShortCritName(crit.name),
              label: `${getShortCritName(crit.name)} (${crit.weight || crit.maxScore}%)`,
              maxScore: crit.maxScore,
              weight: crit.weight,
              isCriterion: true,
              evalNum: n,
              compKey: comp.key
            }))

            sessions.push({
              evalNum: n,
              title: sessTitle,
              co: sessCO,
              perEvalMax,
              isRubricView: true,
              criteria,
              cols
            })
          } else {
            // Merged Total Mode (1 compact column per session matching theory)
            sessions.push({
              evalNum: n,
              title: sessTitle,
              co: sessCO,
              perEvalMax,
              isRubricView: false,
              criteria,
              cols: [{
                id: `${comp.key}_${n}_total`,
                label: sessTitle,
                maxScore: Number(perEvalMax.toFixed(1)),
                isCriterion: false,
                evalNum: n,
                compKey: comp.key
              }]
            })
          }
        })

        // Add Total (Average) Column for multi-eval component
        sessions.push({
          evalNum: 'total',
          isTotalCol: true,
          title: 'Total',
          co: '',
          perEvalMax: comp.maxMarks,
          isRubricView: false,
          criteria: [],
          cols: [{
            id: `${comp.key}_component_total`,
            label: 'Total',
            maxScore: comp.maxMarks,
            isCriterion: false,
            isComponentTotal: true,
            evalNum: 'total',
            compKey: comp.key
          }]
        })

        struct.push({
          key: comp.key,
          name: comp.name,
          maxMarks: comp.maxMarks,
          isMultiEval: true,
          sessions
        })
      } else {
        // Simple component (Lab Final, Mid Quiz, Viva, Attendance, Assignment, Project)
        struct.push({
          key: comp.key,
          name: comp.name,
          maxMarks: comp.maxMarks,
          isMultiEval: false,
          sessions: [{
            evalNum: 1,
            title: comp.name,
            co: comp.co || '',
            perEvalMax: comp.maxMarks,
            isRubricView: false,
            cols: [{
              id: `${comp.key}_direct`,
              label: comp.name,
              maxScore: comp.maxMarks,
              isCriterion: false,
              evalNum: 1,
              compKey: comp.key
            }]
          }]
        })
      }
    })

    return struct
  }, [config, evalCOs, marksData, viewMode])

  // Build flattened student rows with marks
  const { studentRows, summaryStats } = useMemo(() => {
    if (!effectiveStudents || effectiveStudents.length === 0) {
      return { studentRows: [], summaryStats: {} }
    }

    const marksMap = {}
    marksData.forEach(m => {
      const sid = m.student?._id || m.student?.studentId || m.student
      if (sid) marksMap[sid.toString()] = m
    })

    const rows = []
    const colTotals = {}
    const colCounts = {}

    effectiveStudents.forEach(student => {
      const sid = (student._id || student.studentId || student.id || '').toString()
      const roll = student.studentId || student.id || sid
      const name = student.name || student.fullName || 'Unknown Student'

      const stuDoc = marksMap[sid] || {}
      const compScores = stuDoc.componentScores || []

      const colMarks = {}
      const scores = {}
      let totalCalculatedMark = 0

      tableStructure.forEach(comp => {
        const cs = compScores.find(c => c.componentKey === comp.key)
        scores[comp.key] = {}

        if (comp.isMultiEval) {
          if (comp.isIDPDirect) {
            // IDP Direct processing: Proposal or Presentation
            const ev = cs?.evaluationScores?.[0]
            const isAbsent = ev?.isAbsent || false
            const evTotal = (!isAbsent && ev) ? (ev.totalScore || 0) : 0
            const compTotal = (cs?.scaledScore !== undefined && cs?.scaledScore !== null) ? cs.scaledScore : evTotal

            comp.sessions[0].cols.forEach(col => {
              if (col.isComponentTotal) {
                colMarks[col.id] = compTotal
                colTotals[col.id] = (colTotals[col.id] || 0) + compTotal
                colCounts[col.id] = (colCounts[col.id] || 0) + 1
                return
              }

              const csEntry = ev?.criterionScores?.find(c => c.criterionName === col.critName)
              const scoreVal = (!isAbsent && csEntry) ? (Number(csEntry.score) || 0) : 0
              colMarks[col.id] = scoreVal
              colTotals[col.id] = (colTotals[col.id] || 0) + scoreVal
              colCounts[col.id] = (colCounts[col.id] || 0) + 1
            })

            scores[comp.key][1] = {
              isMerged: false,
              totalScore: compTotal,
              scaledScore: compTotal
            }

            totalCalculatedMark += compTotal
            return
          }

          // Calculate student's average across active evaluations
          let compAvg = cs?.scaledScore
          if (compAvg === undefined || compAvg === null) {
            const evals = cs?.evaluationScores || []
            const activeEvals = comp.sessions.filter(s => !s.isTotalCol)
            let sum = 0
            let count = 0
            activeEvals.forEach(s => {
              const ev = evals.find(e => e.evaluationNumber === s.evalNum)
              if (ev && !ev.isAbsent) {
                sum += (ev.totalScore || 0)
              }
              count++
            })
            compAvg = count > 0 ? (sum / count) : 0
          }
          const finalCompScore = Math.min(comp.maxMarks, Math.round(Number(compAvg) * 10) / 10)

          comp.sessions.forEach(sess => {
            if (sess.isTotalCol) {
              const cid = sess.cols[0].id
              colMarks[cid] = finalCompScore
              colTotals[cid] = (colTotals[cid] || 0) + finalCompScore
              colCounts[cid] = (colCounts[cid] || 0) + 1
              return
            }

            const ev = cs?.evaluationScores?.find(e => e.evaluationNumber === sess.evalNum)
            const isAbsent = ev?.isAbsent || false

            if (sess.isRubricView) {
              // Detailed Rubric Mode: check if this student had custom rubric or direct total
              const isDirectTotal = ev?.isCustomRubric === false && (ev?.totalScore > 0 || (ev?.criterionScores?.length === 0))

              sess.cols.forEach(col => {
                const csEntry = ev?.criterionScores?.find(c => c.criterionName === col.critName)
                const scoreVal = (!isAbsent && csEntry) ? csEntry.score : 0
                colMarks[col.id] = scoreVal
                colTotals[col.id] = (colTotals[col.id] || 0) + scoreVal
                colCounts[col.id] = (colCounts[col.id] || 0) + 1
              })

              scores[comp.key][sess.evalNum] = {
                isMerged: isDirectTotal,
                totalScore: ev?.totalScore || 0,
                scaledScore: ev?.scaledScore || 0
              }
            } else {
              // Merged total column
              const totalVal = (!isAbsent && ev) ? (ev.totalScore || 0) : 0
              colMarks[sess.cols[0].id] = totalVal
              colTotals[sess.cols[0].id] = (colTotals[sess.cols[0].id] || 0) + totalVal
              colCounts[sess.cols[0].id] = (colCounts[sess.cols[0].id] || 0) + 1

              scores[comp.key][sess.evalNum] = {
                isMerged: true,
                totalScore: totalVal,
                scaledScore: ev?.scaledScore || 0
              }
            }
          })

          totalCalculatedMark += (cs?.scaledScore !== undefined && cs?.scaledScore !== null ? cs.scaledScore : finalCompScore)
        } else {
          // Simple component
          const sess = comp.sessions?.[0]
          const scoreVal = cs?.directScore !== null && cs?.directScore !== undefined ? cs.directScore : 0
          const cid = sess?.cols?.[0]?.id || `${comp.key}_direct`
          colMarks[cid] = scoreVal
          colTotals[cid] = (colTotals[cid] || 0) + scoreVal
          colCounts[cid] = (colCounts[cid] || 0) + 1

          totalCalculatedMark += scoreVal
        }
      })

      // Clamp total to 100
      const finalTotal = Math.min(100, Math.round(totalCalculatedMark * 10) / 10)
      const pct = Math.min(100, Math.round(finalTotal))
      const { grade, gp } = getGradeAndGP(pct)

      const studentIdKey = String(student._id || student.id || student.studentId || '')
      const grp = studentGroupMap[studentIdKey]

      rows.push({
        sid,
        roll,
        name,
        groupName: grp?.groupName || (isIDP ? '—' : ''),
        groupNumber: grp?.groupNumber || 9999,
        colMarks,
        scores,
        totalMark: finalTotal,
        percentage: pct,
        grade,
        gp
      })
    })

    // Summary averages
    const colAverages = {}
    Object.keys(colTotals).forEach(cid => {
      const count = colCounts[cid] || 1
      colAverages[cid] = Math.round((colTotals[cid] / count) * 10) / 10
    })

    const studentCount = rows.length || 1
    const totalSum = rows.reduce((s, r) => s + r.totalMark, 0)
    const gpSum = rows.reduce((s, r) => s + r.gp, 0)
    const passCount = rows.filter(r => r.grade !== 'F').length

    const avgTotal = Math.round((totalSum / studentCount) * 10) / 10
    const avgPct = Math.round((avgTotal / 100) * 100)
    const avgGPA = Math.round((gpSum / studentCount) * 100) / 100
    const passRate = Math.round((passCount / studentCount) * 100)
    const avgGrade = getGradeAndGP(avgPct).grade

    return {
      studentRows: rows,
      summaryStats: {
        colAverages,
        avgTotal,
        avgPct,
        avgGPA,
        passRate,
        avgGrade
      }
    }
  }, [effectiveStudents, marksData, tableStructure])

  // Export to Excel Trigger
  const handleExportExcel = () => {
    const semName = offering?.semester?.semesterName || offering?.semester?.name || offering?.semester || ''
    const acadYear = offering?.academicYear || offering?.semester?.academicYear || ''
    const fullSemester = (semName && acadYear && !semName.includes(acadYear)) ? `${semName} (${acadYear})` : (semName || acadYear)

    exportLabStudentTableToExcel({
      courseInfo: {
        courseCode: offering?.course?.courseCode,
        courseName: offering?.course?.courseName || offering?.course?.courseTitle,
        batchName: offering?.batch?.name || offering?.batch?.batchName || offering?.batch,
        semesterName: fullSemester,
        sectionName: offering?.section?.name || offering?.section?.sectionName || offering?.section
      },
      students: effectiveStudents,
      tableStructure,
      studentRows,
      summaryStats,
      getGradeAndGP
    })
  }

  // Check if Detailed Rubric mode is active with criteria sub-columns (disabled for IDP since IDP directly shows criteria)
  const hasRubricSubCols = !isIDP && tableStructure.some(c => c.sessions.some(s => s.isRubricView))

  if (loading) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-emerald-100 p-16 flex flex-col items-center justify-center gap-4">
        <Loader2 size={40} className="animate-spin text-emerald-700" />
        <p className="text-gray-600 font-bold text-sm">Loading Lab Student Table...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-red-200 p-8 flex items-center gap-3 text-red-700">
        <AlertCircle size={24} />
        <p className="text-sm font-bold">{error}</p>
      </div>
    )
  }

  // Render Table Markup — Balanced column widths & theory-matching layout
  const renderTableMarkup = (isFullscreen = false) => {
    return (
      <div className={`border border-gray-200 rounded-xl bg-white shadow-inner overflow-auto ${isFullscreen ? 'h-full w-full max-h-full' : 'max-h-[600px]'}`}>
        <table className="w-full border-collapse text-left text-xs" style={{ tableLayout: 'auto' }}>
          <thead className="sticky top-0 z-30">
            {/* TIER 1: Parent Components Header */}
            <tr className="bg-gradient-to-r from-emerald-900 via-green-800 to-emerald-900 text-white text-xs uppercase font-bold tracking-wider shadow-sm">
              <th
                colSpan={isIDP ? 3 : 2}
                className={`px-3.5 py-3 border border-emerald-950 sticky left-0 bg-emerald-950 z-40 text-left font-bold ${isIDP ? 'w-[375px] min-w-[375px]' : 'w-[305px] min-w-[305px]'}`}
              >
                {isIDP ? 'Group & Student Info' : 'Student Info'}
              </th>

              {tableStructure.map(comp => {
                let compCols = 0
                comp.sessions.forEach(s => { compCols += s.cols.length })
                if (compCols === 0) return null

                const bgTint = comp.key === 'cpe' ? 'bg-emerald-800'
                  : comp.key === 'labReport' ? 'bg-green-700'
                  : comp.key === 'labFinal' ? 'bg-emerald-800'
                  : 'bg-green-700'

                // Strip any existing "(xx marks)" from comp.name so it stays cleanly on line 1, marks on line 2
                const cleanCompName = (comp.name || '').replace(/\s*\(\d+\s*marks?\)/i, '').trim()

                return (
                  <th
                    key={comp.key}
                    colSpan={compCols}
                    className={`px-2 py-2 border border-emerald-950 ${bgTint} text-center font-bold`}
                  >
                    <div className="font-bold text-xs uppercase tracking-tight leading-tight whitespace-nowrap">
                      {cleanCompName}
                    </div>
                    <div className="text-[10px] font-semibold text-emerald-200 leading-tight mt-0.5 whitespace-nowrap">
                      ({comp.maxMarks} Marks)
                    </div>
                  </th>
                )
              })}

              {/* Overall Results header with constrained width so it doesn't balloon out */}
              <th
                colSpan={4}
                className="px-3.5 py-3 border border-emerald-950 bg-emerald-950 text-center font-bold w-[300px] max-w-[320px] whitespace-nowrap"
              >
                Overall Results
              </th>
            </tr>

            {/* In Detailed Rubric View: Intermediate Session Header Row */}
            {hasRubricSubCols && (
              <tr className="bg-emerald-100/90 text-emerald-950 border-b border-green-800 font-bold text-xs">
                <th colSpan={isIDP ? 3 : 2} className="border border-green-300 sticky left-0 bg-emerald-100 z-40"></th>
                {tableStructure.map(comp =>
                  (comp.sessions || []).map(sess => (
                    <th
                      key={`${comp.key}_${sess.evalNum}_sess`}
                      colSpan={sess.cols?.length || 1}
                      className="px-2 py-1.5 border border-green-300 text-center bg-emerald-100/90 text-emerald-950 font-bold whitespace-nowrap"
                    >
                      <div className="flex items-center justify-center gap-1">
                        <span>{sess.title}</span>
                        {sess.co && <span className="text-[10px] text-green-700">({sess.co})</span>}
                      </div>
                    </th>
                  ))
                )}
                <th colSpan={4} className="border border-green-300 bg-emerald-100 w-[300px] max-w-[320px]"></th>
              </tr>
            )}

            {/* TIER 2: Column Headers Row (Theory Layout: Title, CO, Max Marks) */}
            <tr className="bg-green-50/90 text-green-950 border-b-2 border-green-800 font-bold text-xs">
              {isIDP && (
                <th className="px-2 py-2.5 border border-green-300 sticky left-0 bg-green-50 z-40 w-[70px] min-w-[70px] text-center font-bold text-green-950">
                  Group No
                </th>
              )}
              <th className={`px-3 py-2.5 border border-green-300 sticky ${isIDP ? 'left-[70px]' : 'left-0'} bg-green-50 z-40 w-[135px] min-w-[135px] font-bold text-green-950`}>
                Roll ID
              </th>
              <th className={`px-3 py-2.5 border border-green-300 sticky ${isIDP ? 'left-[205px]' : 'left-[135px]'} bg-green-50 z-40 w-[170px] min-w-[170px] truncate font-bold text-green-950 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.15)]`}>
                Student Name
              </th>

              {tableStructure.map(comp =>
                (comp.sessions || []).map(sess =>
                  (sess.cols || []).map(col => {
                    const widthClass = getColWidthClass(comp.key, sess.isRubricView && col.isCriterion)

                    if (isIDP && col.isCriterion) {
                      return (
                        <th
                          key={col.id}
                          className="px-2 py-2 border border-green-300 w-[115px] min-w-[105px] max-w-[130px] text-center bg-green-50/90"
                        >
                          <div 
                            className="text-[10px] font-bold text-green-950 tracking-tight leading-snug line-clamp-2 max-h-[30px]" 
                            title={col.critName}
                          >
                            {col.critName}
                          </div>
                          {col.co && (
                            <span className="inline-block mt-0.5 px-1.5 py-0.2 bg-emerald-100 text-emerald-800 border border-emerald-300 rounded font-black text-[9px]">
                              {col.co}
                            </span>
                          )}
                          <div className="text-[9px] font-semibold text-gray-500 mt-0.5">
                            Max: {col.maxScore}
                          </div>
                        </th>
                      )
                    }

                    if (isIDP && col.isComponentTotal) {
                      return (
                        <th
                          key={col.id}
                          className="px-2 py-2.5 border border-green-300 w-[80px] min-w-[75px] text-center bg-emerald-100/90 text-emerald-950 font-black"
                        >
                          <div className="text-xs font-black tracking-tight whitespace-nowrap text-emerald-950">
                            Total
                          </div>
                          <div className="text-[9px] font-semibold text-emerald-800 mt-0.5">
                            Max: {col.maxScore}
                          </div>
                        </th>
                      )
                    }

                    if (sess.isRubricView && col.isCriterion) {
                      // Compact Rubric Sub-Column (shrunk to ~72px)
                      return (
                        <th
                          key={col.id}
                          className={`px-1 py-2 border border-green-300 ${widthClass} text-center bg-green-50/90`}
                        >
                          <div 
                            className="text-[10px] font-bold text-green-950 tracking-tight leading-tight line-clamp-2 max-h-[26px]" 
                            title={col.critName}
                          >
                            {col.shortName}
                          </div>
                          <div className="text-[10px] font-semibold text-green-700">
                            ({col.weight || col.maxScore}%)
                          </div>
                          <div className="text-[9px] font-normal text-gray-500">
                            Max: {col.maxScore}
                          </div>
                        </th>
                      )
                    }

                    // Merged / Normal Assessment Column (comfortable widths)
                    return (
                      <th
                        key={col.id}
                        className={`px-2 py-2.5 border border-green-300 ${widthClass} text-center ${
                          col.isComponentTotal ? 'bg-emerald-100/90 text-emerald-950 font-black' : 'bg-green-50/90'
                        }`}
                      >
                        <div className={`text-xs font-bold tracking-tight whitespace-nowrap ${col.isComponentTotal ? 'text-emerald-950 font-black' : 'text-green-950'}`}>
                          {col.isComponentTotal ? 'Total' : sess.title}
                        </div>
                        {col.isComponentTotal ? (
                          <div className="text-[10px] font-semibold text-emerald-800">
                            (Avg)
                          </div>
                        ) : (
                          sess.co && (
                            <div className="text-[10px] font-semibold text-green-700">
                              ({sess.co})
                            </div>
                          )
                        )}
                        <div className={`text-[9px] font-normal whitespace-nowrap ${col.isComponentTotal ? 'text-emerald-800 font-semibold' : 'text-gray-500'}`}>
                          Max: {col.maxScore}
                        </div>
                      </th>
                    )
                  })
                )
              )}

              {/* Overall Results Headers (Explicitly sized so they don't stretch overly wide) */}
              <th className="px-2.5 py-2.5 border border-green-300 w-[85px] min-w-[80px] max-w-[90px] bg-emerald-100/90 text-emerald-950 text-center font-bold whitespace-nowrap">
                Total (100)
              </th>
              <th className="px-2 py-2.5 border border-green-300 w-[65px] min-w-[60px] max-w-[70px] bg-green-100/90 text-green-950 text-center font-bold whitespace-nowrap">
                Grade
              </th>
              <th className="px-2 py-2.5 border border-green-300 w-[65px] min-w-[60px] max-w-[70px] bg-green-100/90 text-green-950 text-center font-bold whitespace-nowrap">
                CGPA
              </th>
              <th className="px-2 py-2.5 border border-green-300 w-[85px] min-w-[80px] max-w-[90px] bg-green-100/90 text-green-950 text-center font-bold whitespace-nowrap">
                Pass/Fail
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-gray-200">
            {studentRows.map(sr => {
              const isPass = sr.grade !== 'F'

              return (
                <tr
                  key={sr.sid}
                  className="group transition-colors duration-150 hover:bg-emerald-50/40"
                >
                  {/* Sticky Group No (For IDP courses like CSE 301) */}
                  {isIDP && (
                    <td className="px-2 py-2 border border-gray-200 font-bold sticky left-0 bg-white group-hover:bg-[#ecfdf5] transition-colors duration-150 z-20 text-center text-xs w-[70px] min-w-[70px] whitespace-nowrap">
                      {sr.groupName && sr.groupName !== '—' ? (
                        <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[11px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                          {sr.groupName}
                        </span>
                      ) : (
                        <span className="text-gray-400 font-normal text-[11px]">—</span>
                      )}
                    </td>
                  )}

                  {/* Sticky Roll ID */}
                  <td className={`px-3 py-2 border border-gray-200 font-bold sticky ${isIDP ? 'left-[70px]' : 'left-0'} bg-white group-hover:bg-[#ecfdf5] transition-colors duration-150 z-20 text-gray-900 text-xs w-[135px] min-w-[135px] whitespace-nowrap`}>
                    {sr.roll}
                  </td>

                  {/* Sticky Student Name */}
                  <td
                    className={`px-3 py-2 border border-gray-200 font-semibold text-gray-800 sticky ${isIDP ? 'left-[205px]' : 'left-[135px]'} bg-white group-hover:bg-[#ecfdf5] transition-colors duration-150 z-20 w-[170px] min-w-[170px] truncate shadow-[3px_0_6px_-2px_rgba(0,0,0,0.08)] text-xs`}
                    title={sr.name}
                  >
                    {sr.name}
                  </td>

                  {/* Marks Cells */}
                  {tableStructure.map(comp =>
                    (comp.sessions || []).map(sess => {
                      const sessScoreData = sr.scores?.[comp.key]?.[sess.evalNum]

                      // Merged cell if direct total was entered
                      if (sessScoreData?.isMerged && (sess.cols?.length || 0) > 1) {
                        return (
                          <td
                            key={`${comp.key}_${sess.evalNum}_merged`}
                            colSpan={sess.cols.length}
                            className="px-2 py-2 border border-gray-200 text-center text-xs font-normal text-gray-700 group-hover:bg-emerald-50/30 transition-colors duration-150"
                          >
                            {sessScoreData.totalScore}
                          </td>
                        )
                      }

                      // Normal / Rubric columns
                      return (sess.cols || []).map(col => {
                        const markVal = sr.colMarks?.[col.id]
                        const isCompTotal = col.isComponentTotal

                        return (
                          <td
                            key={col.id}
                            className={`px-2 py-2 border border-gray-200 text-center text-xs transition-colors duration-150 ${
                              isCompTotal
                                ? 'font-bold text-emerald-950 bg-emerald-50/60 group-hover:bg-emerald-100/70'
                                : 'font-normal text-gray-700 group-hover:bg-emerald-50/30'
                            }`}
                          >
                            {markVal !== undefined 
                              ? (isCompTotal ? (Number(markVal) % 1 === 0 ? Number(markVal) : Number(markVal).toFixed(1)) : markVal) 
                              : 0}
                          </td>
                        )
                      })
                    })
                  )}

                  {/* Overall Performance Cells */}
                  <td className="px-2 py-2 border border-gray-200 text-center font-bold text-emerald-950 bg-emerald-50/60 group-hover:bg-emerald-100/80 transition-colors duration-150 text-xs w-[85px] max-w-[90px]">
                    {sr.totalMark}
                  </td>
                  <td className="px-2 py-2 border border-gray-200 text-center font-bold text-gray-800 group-hover:bg-emerald-50/30 transition-colors duration-150 text-xs w-[65px] max-w-[70px]">
                    {sr.grade}
                  </td>
                  <td className="px-2 py-2 border border-gray-200 text-center font-semibold text-gray-700 group-hover:bg-emerald-50/30 transition-colors duration-150 text-xs w-[65px] max-w-[70px]">
                    {sr.gp.toFixed(2)}
                  </td>
                  <td className="px-2 py-2 border border-gray-200 text-center group-hover:bg-emerald-50/30 transition-colors duration-150 text-xs w-[85px] max-w-[90px]">
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                        isPass ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {isPass ? 'Pass' : 'Fail'}
                    </span>
                  </td>
                </tr>
              )
            })}

            {/* CLASS AVERAGE ROW */}
            <tr className="bg-green-100/90 font-bold text-green-950 border-t-2 border-green-800">
              <td
                colSpan={isIDP ? 3 : 2}
                className={`px-3 py-2.5 border border-green-300 font-bold sticky left-0 bg-green-100 text-green-950 z-20 text-xs ${isIDP ? 'w-[375px] min-w-[375px]' : 'w-[305px] min-w-[305px]'}`}
              >
                Class Average
              </td>

              {tableStructure.map(comp =>
                (comp.sessions || []).map(sess =>
                  (sess.cols || []).map(col => {
                    const avg = summaryStats.colAverages?.[col.id]
                    const isCompTotal = col.isComponentTotal

                    return (
                      <td
                        key={col.id}
                        className={`px-2 py-2 border border-green-300 text-center text-xs font-bold ${
                          isCompTotal
                            ? 'text-emerald-950 bg-emerald-100/90 font-black'
                            : 'text-green-950 bg-green-50'
                        }`}
                      >
                        {avg !== undefined ? avg.toFixed(1) : '-'}
                      </td>
                    )
                  })
                )
              )}

              <td className="px-2 py-2 border border-green-300 text-center font-bold text-emerald-950 bg-emerald-100 text-xs w-[85px]">
                {(summaryStats.avgTotal || 0).toFixed(1)}
              </td>
              <td className="px-2 py-2 border border-green-300 text-center font-bold text-gray-500 text-xs w-[65px]">
                -
              </td>
              <td className="px-2 py-2 border border-green-300 text-center font-bold text-green-950 bg-green-100 text-xs w-[65px]">
                {(summaryStats.avgGPA || 0).toFixed(2)}
              </td>
              <td className="px-2 py-2 border border-green-300 text-center font-bold text-green-950 bg-green-100 text-xs w-[85px]">
                Pass: {(summaryStats.passRate || 0).toFixed(0)}%
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Top Banner Card */}
      <div className="bg-white rounded-2xl shadow-lg p-6 border border-green-100 space-y-4">
        <div className="flex items-center justify-between border-b-2 border-green-800 pb-2 flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-black text-green-950 uppercase tracking-wide">
              Student Table
            </h3>
            <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-green-100 text-green-800 border border-green-300">
              {effectiveStudents.length} Students
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* View Mode Switcher: Hidden for IDP since IDP directly shows full criteria columns */}
            {!isIDP && (
              <div className="flex items-center bg-gray-100 p-0.5 rounded-xl border border-gray-200 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setViewMode('merged')}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                    viewMode === 'merged' 
                      ? 'bg-white text-emerald-900 shadow-xs font-black' 
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                  title="Merged view: Shows one clean column per session (matching Theory)"
                >
                  <Table size={13} />
                  <span>Merged Total</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('rubric')}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                    viewMode === 'rubric' 
                      ? 'bg-white text-emerald-900 shadow-xs font-black' 
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                  title="Detailed Rubric view: Shows compact sub-criteria columns (auto-merges if unified)"
                >
                  <Columns size={13} />
                  <span>Detailed Rubric</span>
                </button>
              </div>
            )}

            {/* Export to Excel Button */}
            <button
              type="button"
              onClick={handleExportExcel}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-extrabold transition shadow-xs hover:shadow cursor-pointer group"
              title="Export complete student table to styled Excel (.xlsx)"
            >
              <FileDown size={14} className="group-hover:scale-110 transition-transform text-emerald-200" />
              <span>Export to Excel</span>
            </button>

            {/* Full Screen Button */}
            <button
              type="button"
              onClick={() => setIsTableFullscreen(true)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-green-50 hover:bg-green-100 text-green-800 border border-green-300 rounded-xl text-xs font-extrabold transition shadow-xs cursor-pointer group"
              title="View Student Table Fullscreen"
            >
              <Maximize2 size={14} className="group-hover:scale-110 transition-transform text-green-700" />
              <span>Full Screen</span>
            </button>
          </div>
        </div>

        {/* Regular Table Markup */}
        {renderTableMarkup(false)}
      </div>

      {/* Fullscreen Table Modal */}
      {isTableFullscreen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md p-4 sm:p-6 flex flex-col items-center justify-center animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full h-full flex flex-col p-5 space-y-4 overflow-hidden">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3 shrink-0 flex-wrap gap-2">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-green-100 text-green-800 rounded-xl border border-green-200">
                  <Users size={22} />
                </div>
                <div>
                  <h3 className="text-lg font-black text-green-950 uppercase tracking-wide">
                    Student Table — Full Screen View
                  </h3>
                  <p className="text-xs text-gray-500 font-medium">
                    Comprehensive marks overview for <span className="font-bold text-gray-800">{offering?.course?.courseCode} — {offering?.course?.courseName}</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="flex items-center gap-2 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-extrabold transition shadow-sm hover:shadow cursor-pointer border border-emerald-800 group"
                  title="Export complete student table to styled Excel (.xlsx)"
                >
                  <FileDown size={16} className="group-hover:scale-110 transition-transform text-emerald-200" />
                  <span>Export to Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsTableFullscreen(false)}
                  className="flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-extrabold transition shadow-xs cursor-pointer border border-slate-300"
                  title="Exit Full Screen (Esc)"
                >
                  <Minimize2 size={16} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-hidden">
              {renderTableMarkup(true)}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
