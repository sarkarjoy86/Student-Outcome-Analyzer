import { useState, useEffect, useMemo, useCallback, Fragment } from 'react'
import { apiService } from '../../services/apiService'
import { 
  Save, Loader2, AlertCircle, CheckCircle2, 
  Columns, Table, Info, AlertTriangle, ChevronsRight, ChevronsLeft,
  Maximize2, Minimize2, Copy
} from 'lucide-react'

/**
 * LabCPEEntry — Marks entry for CPE / Lab Report (multi-evaluation)
 * 
 * Key Features:
 * 1. Clean Minimal Theory-Style (Screenshot 4 & 7):
 *    - In Total Mark Mode: zero cell clutter (no absent or rubric buttons inside cells).
 *    - Type "A" or "a" on keyboard to mark Absent (saved as 0 marks, displays red A).
 *    - Type a number to enter marks or clear absence.
 * 2. Column-wise Expand / Collapse in Rubric Breakdown Mode:
 *    - By default, only the most recent active evaluation is expanded.
 *    - Earlier evaluations are collapsed into 1 single column showing the Sum.
 *    - Click chevron icon to expand/collapse any session.
 *    - Header title is centered properly.
 * 3. LocalStorage Draft System (matching Theory):
 *    - Automatically drafts marks to localStorage on every change.
 *    - Restores draft on reload with yellow banner & "Discard Draft" button.
 *    - Clears draft on successful Save.
 * 4. Fullscreen Mode & Bottom-aligned Save Marks button (Theory Style):
 *    - Fullscreen button at top right controls bar.
 *    - Save Marks button placed at bottom right below table.
 *    - Fullscreen overlay with Minimize button, mode switcher, and bottom Save button.
 *    - Esc key exits fullscreen.
 */
export default function LabCPEEntry({ offering, students = [], componentKey = 'cpe', componentLabel = 'CPE', onMarksSaved }) {
  const isIDP = Boolean(
    (offering?.course?.courseCode || '').replace(/\s+/g, '').toUpperCase() === 'CSE301' ||
    (offering?.course?.courseName || '').toLowerCase().includes('integrated design project') ||
    (offering?.course?.courseTitle || '').toLowerCase().includes('integrated design project')
  )

  const [config, setConfig]                 = useState(null)
  const [evalCOs, setEvalCOs]               = useState([])
  const [marks, setMarks]                   = useState({})
  const [dbMarks, setDbMarks]               = useState({}) // To restore on discard
  const [groups, setGroups]                 = useState([])
  const [loading, setLoading]               = useState(true)
  const [saving, setSaving]                 = useState(false)
  const [error, setError]                   = useState('')
  const [success, setSuccess]               = useState('')
  const [localStudents, setLocalStudents]   = useState([])
  const [restoredDraftInfo, setRestoredDraftInfo] = useState(null)
  const [isTableFullscreen, setIsTableFullscreen] = useState(false)
  
  // View mode: 'total' (single col per session) vs 'rubric' (sub-cols for criteria)
  const [viewMode, setViewMode]             = useState(isIDP ? 'rubric' : 'total')
  
  // Column-wise expand/collapse state in Rubric Breakdown mode
  const [expandedEvals, setExpandedEvals]   = useState(isIDP ? [1] : [])

  // Close fullscreen on ESC key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isTableFullscreen) {
        setIsTableFullscreen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isTableFullscreen])

  const draftKey = useMemo(() => {
    if (!offering?._id || !componentKey) return null
    return `obe_lab_marks_draft_${offering._id}_${componentKey}`
  }, [offering?._id, componentKey])

  useEffect(() => {
    if (offering?._id) {
      loadData()
    }
  }, [offering?._id, componentKey])

  const loadData = async () => {
    setLoading(true)
    setError('')
    try {
      const [configData, evalCOData, marksData, groupsData] = await Promise.all([
        apiService.getLabConfig(offering._id),
        apiService.getLabEvaluationCO(offering._id),
        apiService.getLabMarks(offering._id),
        isIDP ? apiService.getLabGroups(offering._id).catch(() => ({ groups: [] })) : Promise.resolve({ groups: [] }),
      ])

      setConfig(configData.config)
      if (groupsData?.groups) setGroups(groupsData.groups)

      // Fetch students if not provided via prop
      if (!students || students.length === 0) {
        try {
          const stuData = await apiService.getTeacherStudents(offering._id)
          setLocalStudents(stuData.students || [])
        } catch (e) {
          console.warn('Could not fetch students for lab:', e.message)
        }
      } else {
        setLocalStudents([])
      }

      // Filter eval COs for this component
      setEvalCOs((evalCOData.mappings || []).filter(m => m.componentKey === componentKey))

      // Compute per-eval max limit for validation and clamping (each session is scored out of comp.maxMarks)
      const perEvalLimit = compCfg ? (compCfg.maxMarks || 20) : 100

      // Build DB marks lookup
      const marksLookup = {}
      ;(marksData.marks || []).forEach(m => {
        const sid = m.student?._id || m.student?.studentId || m.student
        const compScore = m.componentScores?.find(cs => cs.componentKey === componentKey)
        if (compScore) {
          marksLookup[sid] = {}
          ;(compScore.evaluationScores || []).forEach(ev => {
            const rawScore = Number(ev.totalScore) || 0
            const clampedTotal = Math.min(perEvalLimit, Math.max(0, rawScore))
            const clampedCriteria = (ev.criterionScores || []).map(c => {
              const critScore = Number(c.score) || 0
              return {
                ...c,
                score: Math.min(perEvalLimit, Math.max(0, critScore))
              }
            })
            marksLookup[sid][ev.evaluationNumber] = {
              totalScore:      clampedTotal,
              criterionScores: clampedCriteria,
              isAbsent:        ev.isAbsent || false,
              isCustomRubric:  ev.isCustomRubric || false,
              scaledScore:     ev.scaledScore || 0,
            }
          })
        }
      })
      setDbMarks(marksLookup)

      // Check LocalStorage Draft
      let effectiveMarks = marksLookup
      if (draftKey) {
        try {
          const rawDraft = localStorage.getItem(draftKey)
          if (rawDraft) {
            const savedDraft = JSON.parse(rawDraft)
            if (savedDraft?.marks && Object.keys(savedDraft.marks).length > 0) {
              effectiveMarks = savedDraft.marks
              setRestoredDraftInfo({
                timestamp: savedDraft.timestamp ? new Date(savedDraft.timestamp).toLocaleTimeString() : 'recently'
              })
            }
          }
        } catch (e) {
          console.warn('Could not restore lab draft:', e)
        }
      }

      // Sanitize effectiveMarks so no pre-existing numbers > perEvalLimit remain
      const sanitizedMarks = {}
      Object.keys(effectiveMarks || {}).forEach(sKey => {
        sanitizedMarks[sKey] = {}
        Object.keys(effectiveMarks[sKey] || {}).forEach(eNum => {
          const entry = effectiveMarks[sKey][eNum]
          if (entry) {
            const scoreNum = Number(entry.totalScore) || 0
            const clampedTotal = Math.min(perEvalLimit, Math.max(0, scoreNum))
            const clampedCrit = (entry.criterionScores || []).map(c => ({
              ...c,
              score: Math.min(perEvalLimit, Math.max(0, Number(c.score) || 0))
            }))
            sanitizedMarks[sKey][eNum] = {
              ...entry,
              totalScore: entry.totalScore === '' ? '' : clampedTotal,
              criterionScores: clampedCrit
            }
          }
        })
      })

      setMarks(sanitizedMarks)
    } catch (err) {
      setError(err.message || 'Failed to load data')
    } finally {
      setLoading(false)
    }
  }

  // Save current state to LocalStorage Draft
  const persistDraft = useCallback((newMarks) => {
    if (!draftKey) return
    try {
      localStorage.setItem(draftKey, JSON.stringify({
        marks: newMarks,
        timestamp: new Date().toISOString()
      }))
    } catch (e) {
      console.warn('Draft save error:', e)
    }
  }, [draftKey])

  // Discard local draft and restore DB marks
  const handleDiscardDraft = () => {
    if (draftKey) {
      try { localStorage.removeItem(draftKey) } catch (e) {}
    }
    setRestoredDraftInfo(null)
    setMarks(dbMarks)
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

  // IDP sorting: group number first (G1, G2...), then Roll ID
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

  // Copy marks to all group members (convenience helper for IDP project presentations)
  const handleCopyToGroup = (sourceSid, group) => {
    if (!group || !group.students || group.students.length <= 1) return
    const sourceMarks = marks[sourceSid]
    if (!sourceMarks) return

    setMarks(prev => {
      const updated = { ...prev }
      group.students.forEach(st => {
        const targetSid = String(st._id || st.id || st)
        if (targetSid !== String(sourceSid)) {
          updated[targetSid] = JSON.parse(JSON.stringify(sourceMarks))
        }
      })
      persistDraft(updated)
      return updated
    })

    setSuccess(`Marks copied to all members of ${group.groupName}!`)
    setTimeout(() => setSuccess(''), 3000)
  }

  const getCompConfig = () => config?.components?.find(c => c.key === componentKey)

  // Get effective criteria for a specific evaluation
  const getCriteriaForEval = (evalNum) => {
    const evalCO = evalCOs.find(e => e.evaluationNumber === evalNum)
    if (evalCO?.useCustomCriteria && evalCO.rubricCriteria?.length > 0) {
      return evalCO.rubricCriteria
    }
    return getCompConfig()?.rubricCriteria || []
  }

  // Get session label based on componentKey
  const getSessionLabel = (n) => {
    if (isIDP) {
      return componentKey === 'cpe' ? 'Project Proposal' : 'Term Final Presentation'
    }
    return componentKey === 'labReport' ? `Report ${n}` : `Evaluation ${n}`
  }

  // Shorten criterion name for compact headers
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
      'Pseudocode': 'Pseudocode',
      'Problem Identification & Understanding': 'Problem Ident.',
      'Methodology/ Design Approach': 'Methodology',
      'Methodology / Design Approach': 'Methodology',
      'Literature Review & Background Study': 'Lit Review',
      'Ethical Considerations': 'Ethics',
      'Teamwork, Leadership & Coordination': 'Teamwork',
      'Communication & Report Quality': 'Report Quality',
      'Prototype Design and Implementation': 'Prototype',
      'Use of Modern Tools & Technologies': 'Modern Tools',
      'Societal, Health, Safety, Legal & Cultural Aspects': 'Societal/Safety',
      'Assessment of System Performance, Sustainability, and Societal Impact': 'Performance & Impact',
      'Project & Time Management': 'Project Mgmt',
      'Lifelong Learning & Self-Development': 'Lifelong Learning'
    }
    if (map[clean]) return map[clean]
    if (clean.length > 15) return clean.substring(0, 13) + '..'
    return clean
  }

  // Active evaluations filter (ONLY evaluations where isActive === true)
  const compCfg = getCompConfig()
  const numEvals = compCfg?.numEvaluations || 1
  const isRubric = compCfg?.scoringMode === 'rubric'
  // Each evaluation is scored out of maxMarks (20 for CPE, 10 for Lab Report, 50 for IDP)
  const perEvalMax = compCfg ? (compCfg.maxMarks || 20) : 0

  const activeEvalNums = useMemo(() => {
    if (!compCfg) return []
    const allNums = Array.from({ length: numEvals }, (_, i) => i + 1)
    const filtered = allNums.filter(n => {
      const ec = evalCOs.find(e => e.evaluationNumber === n)
      return ec ? ec.isActive === true : (isIDP ? true : false)
    })
    return filtered.length > 0 ? filtered : (isIDP ? [1] : [])
  }, [compCfg, numEvals, evalCOs, isIDP])

  // By default: Expand only the MOST RECENT active evaluation in Rubric mode
  useEffect(() => {
    if (activeEvalNums.length > 0) {
      const latest = activeEvalNums[activeEvalNums.length - 1]
      setExpandedEvals([latest])
    }
  }, [activeEvalNums.length])

  // Toggle single evaluation expand / collapse
  const toggleEvalExpanded = (evalNum) => {
    setExpandedEvals(prev => {
      if (prev.includes(evalNum)) {
        return prev.filter(n => n !== evalNum)
      } else {
        return [...prev, evalNum]
      }
    })
  }

  const handleExpandAll = () => setExpandedEvals(activeEvalNums)
  const handleCollapseAll = () => setExpandedEvals([])

  // Direct Total Mark Update: auto-splits proportionally across rubric criteria
  const handleDirectTotalChange = (studentId, evalNum, value) => {
    const numericVal = value === '' ? 0 : Math.min(perEvalMax, Math.max(0, Number(value)))
    const criteria = getCriteriaForEval(evalNum)
    const criteriaTotalMax = criteria.reduce((s, c) => s + (c.maxScore || 0), 0)

    let updatedCriteriaScores = []
    if (criteria.length > 0 && criteriaTotalMax > 0) {
      updatedCriteriaScores = criteria.map(crit => {
        const ratio = crit.maxScore / criteriaTotalMax
        const allocated = Math.round(numericVal * ratio * 10) / 10
        return {
          criterionName: crit.name,
          score: Math.min(crit.maxScore, allocated)
        }
      })
    }

    setMarks(prev => {
      const updated = {
        ...prev,
        [studentId]: {
          ...(prev[studentId] || {}),
          [evalNum]: {
            ...(prev[studentId]?.[evalNum] || {}),
            totalScore: value === '' ? '' : (String(value).endsWith('.') ? value : numericVal),
            criterionScores: updatedCriteriaScores,
            isAbsent: false,
            isCustomRubric: false
          }
        }
      }
      persistDraft(updated)
      return updated
    })
  }

  // Keyboard input handler supporting "A" / "a" for Absent and STRICT max validation
  const handleTotalInput = (studentId, evalNum, rawVal) => {
    const val = rawVal.trim().toUpperCase()
    if (val === 'A' || val.endsWith('A')) {
      // Mark absent (stores 0)
      setMarks(prev => {
        const updated = {
          ...prev,
          [studentId]: {
            ...(prev[studentId] || {}),
            [evalNum]: {
              ...(prev[studentId]?.[evalNum] || {}),
              totalScore: 0,
              criterionScores: [],
              isAbsent: true
            }
          }
        }
        persistDraft(updated)
        return updated
      })
      return
    }

    if (rawVal === '') {
      handleDirectTotalChange(studentId, evalNum, '')
      return
    }

    // Only allow valid decimal digits (prevent letters, symbols)
    if (!/^\d*\.?\d*$/.test(rawVal)) return

    // Strip leading zeroes e.g. "015" -> "15" (keep "0" or "0.5")
    let cleanedVal = rawVal.trim()
    if (cleanedVal.length > 1 && cleanedVal.startsWith('0') && !cleanedVal.startsWith('0.')) {
      cleanedVal = cleanedVal.replace(/^0+/, '') || '0'
    }

    const numVal = Number(cleanedVal)
    if (!isNaN(numVal)) {
      if (numVal < 0) return
      if (numVal > perEvalMax) {
        // STRICT VALIDATION: do not allow entering or displaying greater than perEvalMax!
        return
      }
      handleDirectTotalChange(studentId, evalNum, cleanedVal)
    }
  }

  // Rubric Criterion Mark Update
  const handleCriterionChange = (studentId, evalNum, critName, value) => {
    const criteria = getCriteriaForEval(evalNum)
    const critObj = criteria.find(c => c.name === critName)
    const critMax = critObj ? (critObj.maxScore || critObj.pts || 100) : perEvalMax

    let cleanVal = String(value).trim()
    if (cleanVal.length > 1 && cleanVal.startsWith('0') && !cleanVal.startsWith('0.')) {
      cleanVal = cleanVal.replace(/^0+/, '') || '0'
    }
    const numericVal = cleanVal === '' ? '' : Math.min(critMax, Math.max(0, Number(cleanVal)))

    setMarks(prev => {
      const stuEvals = prev[studentId] || {}
      const ev = stuEvals[evalNum] || { criterionScores: [] }
      const oldScores = ev.criterionScores || []

      const existingIdx = oldScores.findIndex(c => c.criterionName === critName)
      let newScores = [...oldScores]
      const scoreToStore = cleanVal === '' ? '' : (String(cleanVal).endsWith('.') ? cleanVal : numericVal)
      if (existingIdx >= 0) {
        newScores[existingIdx] = { ...newScores[existingIdx], score: scoreToStore }
      } else {
        newScores.push({ criterionName: critName, score: scoreToStore })
      }

      const hasAny = newScores.some(c => c.score !== '' && c.score !== null && c.score !== undefined)
      const newTotal = newScores.reduce((s, c) => s + (Number(c.score) || 0), 0)
      const roundedTotal = hasAny ? Math.min(perEvalMax, Math.round(newTotal * 10) / 10) : ''

      const updated = {
        ...prev,
        [studentId]: {
          ...stuEvals,
          [evalNum]: {
            ...ev,
            criterionScores: newScores,
            totalScore: roundedTotal,
            isAbsent: false,
            isCustomRubric: true
          }
        }
      }
      persistDraft(updated)
      return updated
    })
  }

  // Rubric Criterion Keyboard handler supporting "A" / "a" and STRICT max validation
  const handleCriterionInput = (studentId, evalNum, critName, rawVal) => {
    const val = rawVal.trim().toUpperCase()
    if (val === 'A' || val.endsWith('A')) {
      // Mark entire session absent
      setMarks(prev => {
        const updated = {
          ...prev,
          [studentId]: {
            ...(prev[studentId] || {}),
            [evalNum]: {
              ...(prev[studentId]?.[evalNum] || {}),
              totalScore: 0,
              criterionScores: [],
              isAbsent: true
            }
          }
        }
        persistDraft(updated)
        return updated
      })
      return
    }

    if (rawVal === '') {
      handleCriterionChange(studentId, evalNum, critName, '')
      return
    }

    // Only allow valid decimal digits
    if (!/^\d*\.?\d*$/.test(rawVal)) return

    let cleanedVal = rawVal.trim()
    if (cleanedVal.length > 1 && cleanedVal.startsWith('0') && !cleanedVal.startsWith('0.')) {
      cleanedVal = cleanedVal.replace(/^0+/, '') || '0'
    }

    const criteria = getCriteriaForEval(evalNum)
    const critObj = criteria.find(c => c.name === critName)
    const critMax = critObj ? (critObj.maxScore || critObj.pts || 100) : perEvalMax

    const numVal = Number(cleanedVal)
    if (!isNaN(numVal)) {
      if (numVal < 0) return
      if (numVal > critMax) {
        // STRICT VALIDATION: do not allow entering greater than criterion max!
        return
      }
      handleCriterionChange(studentId, evalNum, critName, cleanedVal)
    }
  }

  // Calculate sum of criteria scores for a student's evaluation session
  const calculateEvalSum = (evalData) => {
    if (!evalData) return 0
    if (evalData.isAbsent) return 0
    if (evalData.totalScore !== undefined && evalData.totalScore !== null && !evalData.isCustomRubric) {
      return evalData.totalScore
    }
    const scores = evalData.criterionScores || []
    if (scores.length === 0) return evalData.totalScore || 0
    const sum = scores.reduce((acc, c) => acc + (c.score || 0), 0)
    return Math.round(sum * 10) / 10
  }

  // Calculate averaged total score across all active evaluations
  const calculateStudentScaledTotal = (studentId) => {
    const stuMarks = marks[studentId] || {}
    let sumTotal = 0
    activeEvalNums.forEach(n => {
      const ev = stuMarks[n]
      sumTotal += calculateEvalSum(ev)
    })
    const compTotalMax = compCfg?.maxMarks || 100
    if (activeEvalNums.length <= 0) return 0
    // Each session is out of compTotalMax; overall component score is the AVERAGE of active sessions
    const avg = sumTotal / activeEvalNums.length
    return Math.round(Math.min(compTotalMax, Math.max(0, avg)) * 10) / 10
  }

  // Save marks to database
  const handleSave = async () => {
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const payload = effectiveStudents.map(student => {
        const sid = student._id || student.studentId || student.id
        const stuMarks = marks[sid] || {}

        const evaluationScores = activeEvalNums.map(n => {
          const ev = stuMarks[n] || {}
          return {
            evaluationNumber: n,
            totalScore: ev.totalScore || 0,
            criterionScores: ev.criterionScores || [],
            isAbsent: ev.isAbsent || false,
            isCustomRubric: ev.isCustomRubric || false
          }
        })

        return {
          studentId: sid,
          evaluationScores
        }
      })

      await apiService.saveLabMarks(offering._id, componentKey, payload)
      setSuccess('Marks saved successfully!')
      setDbMarks(marks)

      // Clear draft upon successful save
      if (draftKey) {
        try { localStorage.removeItem(draftKey) } catch (e) {}
      }
      setRestoredDraftInfo(null)

      setTimeout(() => setSuccess(''), 4000)
      if (onMarksSaved) onMarksSaved()
    } catch (err) {
      setError(err.message || 'Failed to save marks')
    } finally {
      setSaving(false)
    }
  }

  // Sub-criteria Column Width Helper
  const getCriterionWidthClass = (ci, totalCriteria) => {
    if (totalCriteria === 3) {
      if (ci === 0) return 'w-[96px] min-w-[92px] max-w-[100px]'
      return 'w-[82px] min-w-[78px] max-w-[86px]'
    }
    return 'w-[88px] min-w-[82px] max-w-[92px]'
  }

  if (loading) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-emerald-100 p-12 flex flex-col items-center justify-center gap-3">
        <Loader2 size={36} className="animate-spin text-emerald-700" />
        <p className="text-gray-600 font-bold text-sm">Loading {componentLabel} marks...</p>
      </div>
    )
  }

  if (!compCfg) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-emerald-200 p-10 flex flex-col items-center justify-center gap-3">
        <AlertCircle size={40} className="text-emerald-700" />
        <p className="text-emerald-950 font-bold text-base">Lab Setup not configured yet.</p>
        <p className="text-gray-500 text-xs">Please configure lab assessments in the Lab Assessments tab first.</p>
      </div>
    )
  }

  // Render Table Markup (used in both normal and fullscreen modes)
  const renderTableMarkup = (isFullscreen = false) => {
    return (
      <div className={`border border-gray-200 rounded-xl bg-white shadow-inner overflow-auto ${isFullscreen ? 'h-full w-full max-h-full' : 'max-h-[650px]'}`}>
        <table className="w-full border-collapse text-left text-xs" style={{ tableLayout: 'auto' }}>
          <thead className="sticky top-0 z-30">
            {/* TIER 1 Header Row: Session Groups */}
            <tr className="bg-green-50/90 text-green-950 border-b-2 border-green-800 font-bold text-xs">
              {/* Group No (For IDP) */}
              {isIDP && (
                <th className="px-2 py-2.5 border border-green-300 sticky left-0 bg-green-50 z-40 w-[70px] min-w-[70px] text-center font-bold text-green-950">
                  Group No
                </th>
              )}

              {/* Roll ID (Compact w-[130px]) */}
              <th className={`px-3 py-2.5 border border-green-300 sticky ${isIDP ? 'left-[70px]' : 'left-0'} bg-green-50 z-40 w-[130px] min-w-[125px] max-w-[135px] font-bold text-green-950`}>
                Roll ID
              </th>

              {/* Student Name (Compact w-[180px]) */}
              <th className={`px-3 py-2.5 border border-green-300 sticky ${isIDP ? 'left-[200px]' : 'left-[130px]'} bg-green-50 z-40 w-[180px] min-w-[165px] max-w-[200px] truncate font-bold text-green-950 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.15)]`}>
                Student Name
              </th>

              {/* Evaluation Columns */}
              {activeEvalNums.map(n => {
                const label = getSessionLabel(n)
                const evalCO = evalCOs.find(e => e.evaluationNumber === n)
                const coText = evalCO?.co || compCfg.co || ''
                const criteria = getCriteriaForEval(n)
                const isExpanded = isRubric && viewMode === 'rubric' && expandedEvals.includes(n)

                if (isRubric && viewMode === 'rubric') {
                  if (isExpanded) {
                    // Expanded Session: spans across all sub-criteria columns + sum column
                    return (
                      <th
                        key={n}
                        colSpan={criteria.length + 1}
                        className="px-2 py-2 border border-green-300 text-center bg-green-100/90 text-green-950"
                      >
                        <div className="flex items-center justify-between px-1">
                          <div className="text-left">
                            <div className="font-bold text-xs">{label}</div>
                            {coText && <div className="text-[10px] text-green-700 font-semibold">({coText})</div>}
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleEvalExpanded(n)}
                            className="text-[10px] text-gray-500 hover:text-emerald-700 flex items-center gap-0.5 px-1 py-0.5 rounded hover:bg-white/80 transition-colors cursor-pointer"
                            title="Collapse this evaluation to 1 column"
                          >
                            <span>- Collapse</span>
                          </button>
                        </div>
                      </th>
                    )
                  } else {
                    // Collapsed Session: 1 single column showing Evaluation Title & expand chevron
                    return (
                      <th
                        key={n}
                        className="px-2 py-2 border border-green-300 text-center bg-green-50/90 text-green-950 w-[78px] min-w-[75px]"
                      >
                        <div className="text-[11px] font-bold text-green-950 leading-tight">
                          {label}
                        </div>
                        {coText && (
                          <div className="text-[10px] text-green-700 font-semibold leading-tight">
                            ({coText})
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleEvalExpanded(n)}
                          className="mt-1 p-0.5 rounded text-emerald-700 hover:bg-emerald-100 border border-emerald-200 inline-flex items-center justify-center transition-colors cursor-pointer"
                          title="Expand criteria breakdown"
                        >
                          <ChevronsRight size={11} />
                        </button>
                      </th>
                    )
                  }
                }

                // Total Mark Mode: 1 compact column per session
                return (
                  <th
                    key={n}
                    className="px-2 py-2.5 border border-green-300 text-center bg-green-50/90 text-green-950 w-[85px] min-w-[80px]"
                  >
                    <div className="text-xs font-bold text-green-950 tracking-tight whitespace-nowrap">
                      {label}
                    </div>
                    {coText && (
                      <div className="text-[10px] font-semibold text-green-700">
                        ({coText})
                      </div>
                    )}
                    <div className="text-[9px] font-normal text-gray-500 whitespace-nowrap">
                      Max: {perEvalMax.toFixed(1)}
                    </div>
                  </th>
                )
              })}

              {/* Scaled Component Total (Theory style) */}
              <th className="px-2.5 py-2.5 border border-green-300 text-center bg-emerald-100 text-emerald-950 font-bold text-xs w-[80px] min-w-[75px] whitespace-nowrap">
                Total
              </th>
            </tr>

            {/* TIER 2 Header Row: Rubric Sub-Criteria Row (Only rendered in Rubric Breakdown Mode) */}
            {isRubric && viewMode === 'rubric' && (
              <tr className="bg-emerald-50/70 text-emerald-950 border-b border-green-800 text-[10px] font-bold">
                {isIDP && (
                  <th className="border border-green-300 sticky left-0 bg-emerald-50 z-40 w-[70px] min-w-[70px]"></th>
                )}
                <th className={`border border-green-300 sticky ${isIDP ? 'left-[70px]' : 'left-0'} bg-emerald-50 z-40`}></th>
                <th className={`border border-green-300 sticky ${isIDP ? 'left-[200px]' : 'left-[130px]'} bg-emerald-50 z-40 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.15)]`}></th>

                {activeEvalNums.map(n => {
                  const criteria = getCriteriaForEval(n)
                  const isExpanded = expandedEvals.includes(n)

                  if (isExpanded) {
                    return (
                      <Fragment key={n}>
                        {criteria.map((c, ci) => {
                          const wClass = getCriterionWidthClass(ci, criteria.length)
                          return (
                            <th
                              key={ci}
                              className={`px-1 py-1.5 border border-green-300 ${wClass} text-center bg-white`}
                            >
                              <div className="font-bold text-gray-800 line-clamp-1 truncate" title={c.name}>
                                {getShortCritName(c.name)}
                              </div>
                              {c.co && (
                                <span className="inline-block mt-0.5 px-1.5 py-0.2 bg-emerald-100 text-emerald-800 border border-emerald-300 rounded font-extrabold text-[9px]">
                                  {c.co}
                                </span>
                              )}
                              <div className="text-[9px] font-semibold text-emerald-700">
                                ({c.weight || c.maxScore}%)
                              </div>
                              <div className="text-[8px] font-normal text-gray-400">
                                Max: {c.maxScore}
                              </div>
                            </th>
                          )
                        })}
                        <th className="px-1 py-1.5 border border-green-300 w-[55px] min-w-[50px] text-center bg-emerald-100/60 text-emerald-950 font-bold">
                          Sum
                        </th>
                      </Fragment>
                    )
                  } else {
                    return (
                      <th
                        key={n}
                        className="px-1 py-1.5 border border-green-300 text-center bg-emerald-50/40 text-[9px] text-gray-500 font-semibold"
                      >
                        Max: {perEvalMax.toFixed(1)}
                      </th>
                    )
                  }
                })}

                <th className="border border-green-300 bg-emerald-100/50"></th>
              </tr>
            )}
          </thead>

          <tbody>
            {effectiveStudents.map(student => {
              const sid = student._id || student.studentId || student.id
              const roll = student.id || student.studentId || student.rollNumber || student.roll || sid || '—'
              const name = student.name || 'Unnamed Student'
              const stuMarks = marks[sid] || {}
              const studentScaledTotal = calculateStudentScaledTotal(sid)

              return (
                <tr key={sid} className="hover:bg-emerald-50/40 transition-colors border-b border-gray-200 group">
                  {/* Group No (For IDP) */}
                  {isIDP && (
                    <td className="px-1.5 py-2 border border-gray-200 font-bold text-gray-900 sticky left-0 bg-white group-hover:bg-emerald-50/50 z-20 text-center text-xs w-[70px] min-w-[70px] whitespace-nowrap">
                      {(() => {
                        const grp = studentGroupMap[String(sid)]
                        if (!grp) return <span className="text-gray-400 font-normal text-[11px]">—</span>
                        const hasTeammates = (grp.students || []).length > 1

                        return (
                          <div className="flex items-center justify-center gap-1">
                            <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                              {grp.groupName}
                            </span>
                            {hasTeammates && (
                              <button
                                type="button"
                                onClick={() => handleCopyToGroup(sid, grp)}
                                title={`Copy this student's marks to all members of ${grp.groupName}`}
                                className="p-0.5 rounded text-gray-400 hover:text-emerald-700 hover:bg-emerald-100 transition-colors cursor-pointer"
                              >
                                <Copy size={11} />
                              </button>
                            )}
                          </div>
                        )
                      })()}
                    </td>
                  )}

                  {/* Roll ID */}
                  <td className={`px-3 py-2 border border-gray-200 font-bold text-gray-900 sticky ${isIDP ? 'left-[70px]' : 'left-0'} bg-white group-hover:bg-emerald-50/50 z-20 text-xs`}>
                    {roll}
                  </td>

                  {/* Student Name */}
                  <td className={`px-3 py-2 border border-gray-200 font-medium text-gray-800 sticky ${isIDP ? 'left-[200px]' : 'left-[130px]'} bg-white group-hover:bg-emerald-50/50 z-20 truncate text-xs shadow-[2px_0_5px_-2px_rgba(0,0,0,0.15)]`}>
                    {name}
                  </td>

                  {/* Evaluation Cells */}
                  {activeEvalNums.map(n => {
                    const evalData = stuMarks[n] || {}
                    const isAbsent = evalData.isAbsent || false
                    const criteria = getCriteriaForEval(n)
                    const isExpanded = isRubric && viewMode === 'rubric' && expandedEvals.includes(n)

                    if (isRubric && viewMode === 'rubric') {
                      if (isExpanded) {
                        const critScores = evalData.criterionScores || []
                        const evalSum = calculateEvalSum(evalData)

                        return (
                          <Fragment key={n}>
                            {criteria.map((c, ci) => {
                              const cs = critScores.find(s => s.criterionName === c.name)
                              const cellScore = (!isAbsent && cs && cs.score !== undefined && cs.score !== null) ? cs.score : ''
                              const displayVal = isAbsent ? 'A' : cellScore
                              const wClass = getCriterionWidthClass(ci, criteria.length)

                              return (
                                <td
                                  key={ci}
                                  className={`px-1 py-1.5 border border-gray-200 text-center ${wClass} align-middle`}
                                >
                                  <input
                                    type="text"
                                    value={displayVal}
                                    onChange={e => handleCriterionInput(sid, n, c.name, e.target.value)}
                                    placeholder="0"
                                    className={`w-full px-1 py-1 text-center text-xs font-semibold border rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-2xs ${
                                      isAbsent ? 'bg-red-50 text-red-600 border-red-300 font-bold' : 'bg-white text-gray-800 border-gray-300'
                                    }`}
                                  />
                                </td>
                              )
                            })}

                            {/* Session Sum Column */}
                            <td className="px-1 py-1.5 border border-gray-200 text-center font-bold text-gray-800 bg-gray-50/70 text-xs w-[55px] min-w-[50px] align-middle">
                              <span className={isAbsent ? 'text-red-600 font-bold' : ''}>
                                {isAbsent ? '0 (A)' : evalSum}
                              </span>
                            </td>
                          </Fragment>
                        )
                      } else {
                        // Collapsed Session Cell
                        const evalSum = calculateEvalSum(evalData)
                        return (
                          <td
                            key={n}
                            className="px-2 py-2 border border-gray-200 text-center text-xs font-semibold text-gray-700 bg-gray-50/40 align-middle"
                          >
                            <span className={isAbsent ? 'text-red-600 font-bold' : ''}>
                              {isAbsent ? '0 (A)' : evalSum}
                            </span>
                          </td>
                        )
                      }
                    }

                    // Total Mark Mode Cell
                    const totalVal = (!isAbsent && evalData.totalScore !== undefined && evalData.totalScore !== null) ? evalData.totalScore : ''
                    const displayVal = isAbsent ? 'A' : totalVal

                    return (
                      <td
                        key={n}
                        className="px-2 py-2 border border-gray-200 text-center text-xs align-middle"
                      >
                        <input
                          type="text"
                          value={displayVal}
                          onChange={e => handleTotalInput(sid, n, e.target.value)}
                          placeholder="0"
                          className={`w-16 px-1.5 py-1 text-center text-xs font-semibold border rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-2xs ${
                            isAbsent ? 'bg-red-50 text-red-600 border-red-300 font-bold' : 'bg-white text-gray-800 border-gray-300'
                          }`}
                        />
                      </td>
                    )
                  })}

                  {/* Student Scaled Total */}
                  <td className="px-2.5 py-2 border border-gray-200 text-center font-bold text-emerald-950 bg-emerald-50/60 group-hover:bg-emerald-100/80 text-xs w-[80px]">
                    {studentScaledTotal.toFixed(1)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Top Header Card (Theory-inspired minimal card) */}
      <div className="bg-white rounded-2xl shadow-sm border border-emerald-100 p-5 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-lg font-black text-emerald-950">{componentLabel} Marks Entry</h2>
              <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                {activeEvalNums.length} of {numEvals} Active
              </span>
              {isRubric && (
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200">
                  Rubric Mode
                </span>
              )}
            </div>
            <p className="text-xs text-gray-500 font-medium mt-1">
              Max {compCfg.maxMarks} marks total · {perEvalMax} max per session (Averaged to {compCfg.maxMarks}) · Type <span className="font-bold text-red-600">&quot;A&quot;</span> in any cell to mark absent.
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {/* Dual View Mode Switcher + Sub-Row for Expand/Collapse */}
            {isRubric && activeEvalNums.length > 0 && (
              <div className="flex flex-col items-end gap-1.5">
                <div className="flex items-center bg-gray-100 p-0.5 rounded-xl border border-gray-200 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setViewMode('total')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                      viewMode === 'total' 
                        ? 'bg-white text-emerald-900 shadow-xs font-black' 
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                    title="Single clean column per session (Theory spreadsheet style)"
                  >
                    <Table size={13} />
                    <span>Total Mark Mode</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('rubric')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                      viewMode === 'rubric' 
                        ? 'bg-white text-emerald-900 shadow-xs font-black' 
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                    title="Criteria breakdown with expandable columns"
                  >
                    <Columns size={13} />
                    <span>Rubric Breakdown Mode</span>
                  </button>
                </div>

                {/* Compact Expand/Collapse All buttons placed right below Rubric Breakdown Mode */}
                {viewMode === 'rubric' && (
                  <div className="flex items-center gap-1.5 animate-fadeIn pr-1">
                    <button
                      type="button"
                      onClick={handleExpandAll}
                      className="px-2 py-0.5 bg-white hover:bg-emerald-50 text-gray-600 hover:text-emerald-800 border border-gray-200 hover:border-emerald-300 rounded-md text-[11px] font-bold transition flex items-center gap-1 cursor-pointer shadow-2xs"
                      title="Expand all evaluations"
                    >
                      <ChevronsRight size={11} className="text-emerald-600" />
                      <span>Expand All</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCollapseAll}
                      className="px-2 py-0.5 bg-white hover:bg-gray-100 text-gray-600 hover:text-gray-900 border border-gray-200 rounded-md text-[11px] font-bold transition flex items-center gap-1 cursor-pointer shadow-2xs"
                      title="Collapse all evaluations"
                    >
                      <ChevronsLeft size={11} />
                      <span>Collapse All</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Full Screen Button (replacing top Save button) */}
            <button
              type="button"
              onClick={() => setIsTableFullscreen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-xl text-xs font-extrabold transition shadow-2xs hover:shadow-xs cursor-pointer group"
              title="View Marks Entry Full Screen"
            >
              <Maximize2 size={13} className="group-hover:scale-110 transition-transform text-emerald-700" />
              <span>Full Screen</span>
            </button>
          </div>
        </div>

        {/* LocalStorage Restored Draft Banner (Exact Theory Style) */}
        {restoredDraftInfo && (
          <div className="bg-amber-50/90 border border-amber-200 rounded-xl px-3.5 py-2 flex items-center justify-between gap-3 text-amber-900 text-xs font-medium shadow-xs max-w-md">
            <div className="flex items-center gap-1.5 truncate">
              <AlertTriangle size={14} className="text-amber-600 shrink-0" />
              <span className="truncate">Restored draft marks ({restoredDraftInfo.timestamp})</span>
            </div>
            <button
              type="button"
              onClick={handleDiscardDraft}
              className="text-[11px] bg-amber-200/80 hover:bg-amber-300 px-2.5 py-0.5 rounded text-amber-900 font-bold transition-colors shrink-0 cursor-pointer"
            >
              Discard Draft
            </button>
          </div>
        )}
      </div>

      {/* When no active sessions are enabled */}
      {activeEvalNums.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-sm border border-emerald-200/80 p-12 text-center space-y-3">
          <div className="w-14 h-14 bg-emerald-50 text-emerald-700 rounded-2xl flex items-center justify-center mx-auto border border-emerald-200">
            <Info size={28} />
          </div>
          <h3 className="text-base font-black text-gray-800">No Active Sessions for {componentLabel}</h3>
          <p className="text-xs text-gray-500 max-w-lg mx-auto">
            Please go to the <span className="font-bold text-gray-700">Lab Assessments</span> tab, click <span className="font-bold text-gray-700">CO Mapping</span> under {componentLabel}, check <span className="font-bold text-emerald-700">Activate All</span> or select sessions, and click <span className="font-bold text-emerald-700">Save &amp; Close</span>.
          </p>
        </div>
      ) : (
        /* Regular Table Markup + Bottom Action Row with Save Marks button */
        <div className="space-y-3">
          {renderTableMarkup(false)}

          {/* Bottom Action Row with Alerts & Save Marks Button (Exact Theory Style) */}
          <div className="flex items-center justify-between pt-2 flex-wrap gap-3">
            <div className="flex items-center gap-2">
              {error && (
                <span className="flex items-center gap-1 text-xs text-red-600 font-bold bg-red-50 border border-red-200 px-3 py-1.5 rounded-xl">
                  <AlertCircle size={14} />
                  {error}
                </span>
              )}
              {success && (
                <span className="flex items-center gap-1 text-xs text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl">
                  <CheckCircle2 size={14} />
                  {success}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-2 px-6 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-xl font-bold text-sm shadow-md hover:shadow-lg transition-all active:scale-95 cursor-pointer ml-auto"
            >
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
              <span>{saving ? 'Saving...' : 'Save Marks'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Fullscreen Table Modal */}
      {isTableFullscreen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md p-4 sm:p-6 flex flex-col items-center justify-center animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full h-full flex flex-col p-5 space-y-4 overflow-hidden">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3 shrink-0 flex-wrap gap-2">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-emerald-100 text-emerald-800 rounded-xl border border-emerald-200">
                  <Table size={22} />
                </div>
                <div>
                  <h3 className="text-lg font-black text-emerald-950 uppercase tracking-wide">
                    {componentLabel} Marks Entry — Full Screen View
                  </h3>
                  <p className="text-xs text-gray-500 font-medium">
                    {compCfg?.name || componentLabel} • Max {compCfg?.maxMarks} marks total • Type &quot;A&quot; in any cell to mark absent
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                {/* Mode switch inside fullscreen */}
                {isRubric && activeEvalNums.length > 0 && (
                  <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setViewMode('total')}
                      className={`flex items-center gap-1 px-3 py-1.5 rounded-md transition-all cursor-pointer ${
                        viewMode === 'total' ? 'bg-white text-emerald-800 font-bold shadow-xs' : 'text-gray-500 hover:text-gray-800'
                      }`}
                    >
                      <Table size={13} />
                      <span>Total Mark Mode</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('rubric')}
                      className={`flex items-center gap-1 px-3 py-1.5 rounded-md transition-all cursor-pointer ${
                        viewMode === 'rubric' ? 'bg-white text-emerald-800 font-bold shadow-xs' : 'text-gray-500 hover:text-gray-800'
                      }`}
                    >
                      <Columns size={13} />
                      <span>Rubric Breakdown Mode</span>
                    </button>
                  </div>
                )}
                {isRubric && viewMode === 'rubric' && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleExpandAll}
                      className="px-2.5 py-1 bg-white hover:bg-emerald-50 text-gray-700 hover:text-emerald-800 border border-gray-300 rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                    >
                      <ChevronsRight size={12} className="text-emerald-600" />
                      <span>Expand All</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCollapseAll}
                      className="px-2.5 py-1 bg-white hover:bg-gray-100 text-gray-700 border border-gray-300 rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                    >
                      <ChevronsLeft size={12} />
                      <span>Collapse All</span>
                    </button>
                  </div>
                )}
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

            {/* Footer with Save Marks button in Fullscreen */}
            <div className="flex items-center justify-between pt-2 border-t border-gray-200 shrink-0">
              <div className="flex items-center gap-2">
                {error && (
                  <span className="flex items-center gap-1 text-xs text-red-600 font-bold bg-red-50 border border-red-200 px-3 py-1 rounded-lg">
                    <AlertCircle size={13} /> {error}
                  </span>
                )}
                {success && (
                  <span className="flex items-center gap-1 text-xs text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-lg">
                    <CheckCircle2 size={13} /> {success}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="flex items-center gap-2 px-6 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-xl font-bold text-xs shadow-md transition-all cursor-pointer ml-auto"
              >
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                <span>{saving ? 'Saving...' : 'Save Marks'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
