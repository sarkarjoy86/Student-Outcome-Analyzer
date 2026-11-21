import { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react'
import { createPortal } from 'react-dom'
import { apiService } from '../../services/apiService'
import {
  FlaskConical, Save, Loader2, AlertCircle, CheckCircle2,
  Plus, Trash2, ChevronDown, ChevronUp, Calendar,
  FileText, BookOpen, GraduationCap, ClipboardList, Award,
  CheckSquare, Users, Target, X, RotateCcw, Minus,
  HelpCircle, Presentation, FileSpreadsheet, ArrowRightLeft
} from 'lucide-react'

const LabQuestionPaperEditor = lazy(() => import('./LabQuestionPaperEditor'))

// Pre-load on module init for instant open
import('./LabQuestionPaperEditor').catch(() => {})

// ─── Component metadata ───────────────────────────────────────────────────────
const COMPONENT_META = {
  cpe:           { label: 'CPE',                     fullLabel: 'Continuous Performance Evaluation', multiEval: true,  hasQP: true,  icon: ClipboardList,   color: 'indigo',  desc: 'Multi-session rubric-based lab evaluation' },
  labReport:     { label: 'Lab Report',              fullLabel: 'Lab Report',                         multiEval: true,  hasQP: true,  icon: FileText,        color: 'teal',    desc: 'Weekly lab report submission and assessment' },
  labFinal:      { label: 'Lab Final',               fullLabel: 'Lab Final Exam',                     multiEval: false, hasQP: true,  icon: GraduationCap,   color: 'rose',    desc: 'End-of-semester lab practical examination' },
  midTerm:       { label: 'Lab Mid',                 fullLabel: 'Lab Mid Exam',                       multiEval: false, hasQP: true,  icon: BookOpen,        color: 'orange',  desc: 'Mid-term practical or written examination' },
  quiz:          { label: 'Quiz Test',               fullLabel: 'Quiz Test',                          multiEval: false, hasQP: true,  icon: HelpCircle,      color: 'amber',   desc: 'Lab quiz or class test evaluation' },
  viva:          { label: 'Viva-Voce',               fullLabel: 'Viva-Voce',                          multiEval: false, hasQP: false, icon: Users,           color: 'purple',  desc: 'Oral examination — teacher evaluation' },
  presentation:  { label: 'Presentation',            fullLabel: 'Presentation',                       multiEval: false, hasQP: true,  icon: Presentation,    color: 'cyan',    desc: 'Lab presentation or oral project defense' },
  attendance:    { label: 'Attendance',              fullLabel: 'Attendance',                         multiEval: false, hasQP: false, icon: CheckSquare,     color: 'green',   desc: 'Lab attendance marks' },
  assignment:    { label: 'Assignment',              fullLabel: 'Assignment',                         multiEval: false, hasQP: true,  icon: Award,           color: 'yellow',  desc: 'Lab assignment / practical tasks' },
  project:       { label: 'Project / Thesis',        fullLabel: 'Project / Thesis',                   multiEval: false, hasQP: true,  icon: Target,          color: 'blue',    desc: 'Mini/major project or thesis work' },
  projectReport: { label: 'Project / Thesis Report', fullLabel: 'Project / Thesis Report',            multiEval: false, hasQP: true,  icon: FileSpreadsheet, color: 'emerald', desc: 'Project or thesis report submission' },
}

export const TRANSFER_ELIGIBLE_KEYS = ['presentation', 'attendance', 'assignment', 'project', 'projectReport']

const ORDERED_KEYS = ['cpe', 'labReport', 'labFinal', 'midTerm', 'quiz', 'viva', 'presentation', 'attendance', 'assignment', 'project', 'projectReport']

export const ASSESSMENT_SECTIONS = [
  {
    id: 'primary',
    title: 'Primary Multi-Evaluation Components',
    dotColor: 'bg-indigo-500',
    keys: ['cpe', 'labReport'],
    gridCls: 'grid-cols-1 lg:grid-cols-2'
  },
  {
    id: 'exams',
    title: 'Exams & Tests',
    dotColor: 'bg-rose-500',
    keys: ['labFinal', 'midTerm', 'quiz'],
    gridCls: 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
  },
  {
    id: 'oral',
    title: 'Oral & Practical Assessments',
    dotColor: 'bg-purple-500',
    keys: ['viva', 'presentation', 'attendance'],
    gridCls: 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
  },
  {
    id: 'assignments',
    title: 'Assignments, Project & Thesis',
    dotColor: 'bg-blue-500',
    keys: ['assignment', 'project', 'projectReport'],
    gridCls: 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
  }
]

export const getSectionForComp = (compKey) => {
  for (const sec of ASSESSMENT_SECTIONS) {
    if (sec.keys.includes(compKey)) return sec.id
  }
  return null
}

const COLOR = {
  indigo:  { bg:'bg-indigo-50',  border:'border-indigo-200',  text:'text-indigo-700',  badgeBg:'bg-indigo-100',  headerBg:'bg-indigo-600',  ring:'focus:ring-indigo-300',  togBg:'bg-indigo-600'  },
  teal:    { bg:'bg-teal-50',    border:'border-teal-200',    text:'text-teal-700',    badgeBg:'bg-teal-100',    headerBg:'bg-teal-600',    ring:'focus:ring-teal-300',    togBg:'bg-teal-600'    },
  rose:    { bg:'bg-rose-50',    border:'border-rose-200',    text:'text-rose-700',    badgeBg:'bg-rose-100',    headerBg:'bg-rose-600',    ring:'focus:ring-rose-300',    togBg:'bg-rose-600'    },
  orange:  { bg:'bg-orange-50',  border:'border-orange-200',  text:'text-orange-700',  badgeBg:'bg-orange-100',  headerBg:'bg-orange-500',  ring:'focus:ring-orange-300',  togBg:'bg-orange-500'  },
  amber:   { bg:'bg-amber-50',   border:'border-amber-200',   text:'text-amber-700',   badgeBg:'bg-amber-100',   headerBg:'bg-amber-500',   ring:'focus:ring-amber-300',   togBg:'bg-amber-500'   },
  purple:  { bg:'bg-purple-50',  border:'border-purple-200',  text:'text-purple-700',  badgeBg:'bg-purple-100',  headerBg:'bg-purple-600',  ring:'focus:ring-purple-300',  togBg:'bg-purple-600'  },
  cyan:    { bg:'bg-cyan-50',    border:'border-cyan-200',    text:'text-cyan-700',    badgeBg:'bg-cyan-100',    headerBg:'bg-cyan-600',    ring:'focus:ring-cyan-300',    togBg:'bg-cyan-600'    },
  green:   { bg:'bg-green-50',   border:'border-green-200',   text:'text-green-700',   badgeBg:'bg-green-100',   headerBg:'bg-green-600',   ring:'focus:ring-green-300',   togBg:'bg-green-600'   },
  yellow:  { bg:'bg-yellow-50',  border:'border-yellow-200',  text:'text-yellow-700',  badgeBg:'bg-yellow-100',  headerBg:'bg-yellow-600',  ring:'focus:ring-yellow-300',  togBg:'bg-yellow-600'  },
  blue:    { bg:'bg-blue-50',    border:'border-blue-200',    text:'text-blue-700',    badgeBg:'bg-blue-100',    headerBg:'bg-blue-600',    ring:'focus:ring-blue-300',    togBg:'bg-blue-600'    },
  emerald: { bg:'bg-emerald-50', border:'border-emerald-200', text:'text-emerald-700', badgeBg:'bg-emerald-100', headerBg:'bg-emerald-600', ring:'focus:ring-emerald-300', togBg:'bg-emerald-600' },
}

// Default Criteria Templates (matched to Teacher Default Rubrics)
export const DEFAULT_CPE_CRITERIA = [
  { name: 'Problem Understanding & Formulation', weight: 40, maxScore: 8 },
  { name: 'Implementation',                      weight: 30, maxScore: 6 },
  { name: 'Solution / Results & Code Readability', weight: 30, maxScore: 6 },
]

export const DEFAULT_LAB_REPORT_CRITERIA = [
  { name: 'Content',        weight: 40, maxScore: 4 },
  { name: 'Organization',   weight: 30, maxScore: 3 },
  { name: 'Writting Skill', weight: 30, maxScore: 3 },
]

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

// Dynamically gets default criteria for a component: uses teacher's saved comp.rubricCriteria if present, else fallback
export const getDefaultCriteriaForComponent = (compKey, comp, isIDP = false) => {
  if (comp?.rubricCriteria && comp.rubricCriteria.length > 0) {
    return comp.rubricCriteria.map(cr => ({
      name: cr.name,
      weight: Number(cr.weight) || 0,
      maxScore: Number(cr.maxScore) || 0,
      co: cr.co || ''
    }))
  }
  if (isIDP) {
    if (compKey === 'cpe') return IDP_PROJECT_PROPOSAL_CRITERIA.map(c => ({ ...c }))
    if (compKey === 'labReport') return IDP_TERM_FINAL_PRESENTATION_CRITERIA.map(c => ({ ...c }))
  }
  if (compKey === 'labReport') {
    return DEFAULT_LAB_REPORT_CRITERIA.map(c => ({ ...c }))
  }
  return DEFAULT_CPE_CRITERIA.map(c => ({ ...c }))
}

/**
 * Rebalances criteria weights so they strictly sum to 100%, and updates maxScore based on totalMarks.
 */
export const balanceCriteriaWeights = (criteria, totalMarks = 100) => {
  if (!criteria || criteria.length === 0) return []
  const n = criteria.length
  if (n === 1) {
    const pts = Math.round(totalMarks * 10) / 10
    return [{ ...criteria[0], weight: 100, maxScore: pts }]
  }

  const currentSum = criteria.reduce((sum, c) => sum + (Number(c.weight) || 0), 0)
  let newWeights
  if (currentSum <= 0) {
    const base = Math.floor(100 / n)
    newWeights = Array(n).fill(base)
    let rem = 100 - base * n
    for (let i = 0; i < rem; i++) newWeights[i] += 1
  } else {
    newWeights = criteria.map(c => Math.round(((Number(c.weight) || 0) / currentSum) * 100))
    let sum = newWeights.reduce((a, b) => a + b, 0)
    let diff = 100 - sum
    if (diff !== 0) {
      let maxIdx = 0
      let maxVal = -1
      newWeights.forEach((w, idx) => {
        if (w > maxVal) {
          maxVal = w
          maxIdx = idx
        }
      })
      newWeights[maxIdx] += diff
      if (newWeights[maxIdx] < 0) newWeights[maxIdx] = 0
    }
  }

  return criteria.map((c, i) => {
    const w = newWeights[i]
    const rawPts = (w / 100) * totalMarks
    const maxScore = Math.round(rawPts * 10) / 10
    return {
      ...c,
      weight: w,
      maxScore: Number.isInteger(maxScore) ? maxScore : maxScore
    }
  })
}

/**
 * Intelligently adds a new criterion and redistributes weights so total stays strictly 100%.
 */
export const smartAddCriterion = (currentList = [], totalMarks = 100) => {
  const current = currentList || []
  const n = current.length + 1
  if (current.length === 0) {
    const pts = Math.round(totalMarks * 10) / 10
    return [{ name: 'New Criterion', weight: 100, maxScore: pts }]
  }

  // Fair share for new criterion: 100 / n rounded, clamped between 5% and 50%
  const newShare = Math.max(5, Math.min(50, Math.round(100 / n)))
  const remainingWeight = 100 - newShare

  const currentSum = current.reduce((sum, c) => sum + (Number(c.weight) || 0), 0)
  let scaledWeights = []
  if (currentSum <= 0) {
    const base = Math.floor(remainingWeight / current.length)
    scaledWeights = Array(current.length).fill(base)
    let rem = remainingWeight - base * current.length
    for (let i = 0; i < rem; i++) scaledWeights[i] += 1
  } else {
    scaledWeights = current.map(c => Math.round(((Number(c.weight) || 0) / currentSum) * remainingWeight))
    const sumScaled = scaledWeights.reduce((a, b) => a + b, 0)
    let diff = remainingWeight - sumScaled
    if (diff !== 0) {
      let maxIdx = 0
      let maxVal = -1
      scaledWeights.forEach((w, idx) => {
        if (w > maxVal) {
          maxVal = w
          maxIdx = idx
        }
      })
      scaledWeights[maxIdx] += diff
    }
  }

  const result = current.map((c, i) => {
    const w = scaledWeights[i]
    const rawPts = (w / 100) * totalMarks
    const maxScore = Math.round(rawPts * 10) / 10
    return {
      ...c,
      weight: w,
      maxScore: Number.isInteger(maxScore) ? maxScore : maxScore
    }
  })

  const newPts = Math.round(((newShare / 100) * totalMarks) * 10) / 10
  result.push({
    name: 'New Criterion',
    weight: newShare,
    maxScore: Number.isInteger(newPts) ? newPts : newPts
  })

  // Final check to make sure total weight is strictly 100
  const finalSum = result.reduce((s, c) => s + c.weight, 0)
  if (finalSum !== 100) {
    result[0].weight += (100 - finalSum)
    const rawPts = (result[0].weight / 100) * totalMarks
    result[0].maxScore = Math.round(rawPts * 10) / 10
  }

  return result
}

/**
 * Removes criterion at idx and scales remaining criteria up so total weight is strictly 100%.
 */
export const smartRemoveCriterion = (currentList = [], idx, totalMarks = 100) => {
  const filtered = (currentList || []).filter((_, i) => i !== idx)
  if (filtered.length === 0) return []
  return balanceCriteriaWeights(filtered, totalMarks)
}

/**
 * Updates criterion field. When weight changes, maxScore is recalculated; when maxScore changes, weight is recalculated.
 */
export const smartUpdateCriterion = (currentList = [], idx, field, value, totalMarks = 100) => {
  const updated = [...(currentList || [])]
  if (!updated[idx]) return updated

  if (field === 'weight') {
    let cleanVal = value
    if (typeof cleanVal === 'string') {
      cleanVal = cleanVal.trim()
      if (cleanVal.length > 1 && cleanVal.startsWith('0') && !cleanVal.startsWith('0.')) {
        cleanVal = cleanVal.replace(/^0+/, '') || '0'
      }
    }
    if (cleanVal === '') {
      updated[idx] = { ...updated[idx], weight: '', maxScore: '' }
      return updated
    }
    const numWeight = Math.max(0, Math.min(100, Number(cleanVal) || 0))
    const rawPts = (numWeight / 100) * totalMarks
    const maxScore = Math.round(rawPts * 10) / 10
    updated[idx] = {
      ...updated[idx],
      weight: numWeight,
      maxScore: Number.isInteger(maxScore) ? maxScore : maxScore
    }
  } else if (field === 'maxScore') {
    let cleanVal = value
    if (typeof cleanVal === 'string') {
      cleanVal = cleanVal.trim()
      if (cleanVal.length > 1 && cleanVal.startsWith('0') && !cleanVal.startsWith('0.')) {
        cleanVal = cleanVal.replace(/^0+/, '') || '0'
      }
    }
    if (cleanVal === '') {
      updated[idx] = { ...updated[idx], maxScore: '', weight: '' }
      return updated
    }
    const numScore = Math.max(0, Number(cleanVal) || 0)
    const weight = totalMarks > 0 ? Math.round((numScore / totalMarks) * 100) : updated[idx].weight
    updated[idx] = {
      ...updated[idx],
      maxScore: numScore,
      weight: Math.min(100, weight)
    }
  } else {
    updated[idx] = {
      ...updated[idx],
      [field]: value
    }
  }
  return updated
}

function Toggle({ checked, onChange, togBg = 'bg-indigo-600' }) {
  return (
    <label className="relative inline-flex items-center cursor-pointer">
      <input type="checkbox" className="sr-only peer" checked={checked} onChange={e => onChange(e.target.checked)} />
      <div className={'w-10 h-5 rounded-full relative transition-colors after:content-[\'\'] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-5 ' + (checked ? togBg : 'bg-gray-300')} />
    </label>
  )
}

export default function LabAssessmentSetup({ offering, students = [], dbCourseOutcomes = [], onOpenQuestionPaper, onConfigSaved }) {
  const [config, setConfig]           = useState(null)
  const [evalCOs, setEvalCOs]         = useState([])
  const [loading, setLoading]         = useState(true)
  const [saving, setSaving]           = useState(false)
  const [error, setError]             = useState('')
  const [errorCompKey, setErrorCompKey] = useState(null)
  const [errorSection, setErrorSection] = useState(null)
  const errorTimeoutRef               = useRef(null)
  const [success, setSuccess]         = useState('')
  const [openQP, setOpenQP]           = useState(null)
  const [modalEvalKey, setModalEvalKey] = useState(null)
  const [modalInitialSnapshot, setModalInitialSnapshot] = useState(null)
  const [showUnsavedConfirm, setShowUnsavedConfirm]     = useState(false)
  const [sessionToDelete, setSessionToDelete]           = useState(null)
  const [deletingSession, setDeletingSession]           = useState(false)
  const [midQuizConflictModal, setMidQuizConflictModal] = useState(null)
  const [allLabMarks, setAllLabMarks]                   = useState([])
  const [disableCompModal, setDisableCompModal]         = useState(null)
  const [deletingCompMarks, setDeletingCompMarks]       = useState(false)
  const [transferModal, setTransferModal]               = useState(null)
  const [transferringMarks, setTransferringMarks]       = useState(false)

  const clearError = () => {
    if (errorTimeoutRef.current) clearTimeout(errorTimeoutRef.current)
    setError('')
    setErrorCompKey(null)
    setErrorSection(null)
  }

  const triggerError = (msg, compKey = null, autoDismissMs = 8000) => {
    if (errorTimeoutRef.current) clearTimeout(errorTimeoutRef.current)
    setError(msg)
    if (compKey) {
      setErrorCompKey(compKey)
      const secId = getSectionForComp(compKey)
      setErrorSection(secId)
      setTimeout(() => {
        const el = document.getElementById(`comp-card-${compKey}`) || (secId ? document.getElementById(`section-${secId}`) : null)
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
        }
      }, 50)
    } else {
      setErrorCompKey(null)
      setErrorSection(null)
    }
    if (autoDismissMs) {
      errorTimeoutRef.current = setTimeout(() => {
        clearError()
      }, autoDismissMs)
    }
  }

  // Background Scroll Lock when CO Mapping modal is open
  useEffect(() => {
    if (modalEvalKey) {
      const prevOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = prevOverflow
      }
    }
  }, [modalEvalKey])

  const isIDP = Boolean(
    (offering?.course?.courseCode || '').replace(/\s+/g, '').toUpperCase() === 'CSE301' ||
    (offering?.course?.courseName || '').toLowerCase().includes('integrated design project') ||
    (offering?.course?.courseTitle || '').toLowerCase().includes('integrated design project')
  )

  const availableCOs = useMemo(() => {
    if (isIDP) {
      return Array.from({ length: 12 }, (_, i) => `CO${i + 1}`)
    }
    const cos = (dbCourseOutcomes || []).map(c => c.coNumber || c.code || c.name).filter(Boolean)
    return cos.length > 0 ? cos : ['CO1','CO2','CO3','CO4','CO5','CO6']
  }, [dbCourseOutcomes, isIDP])

  useEffect(() => { if (offering?._id) loadAll() }, [offering?._id])

  const loadAll = async () => {
    setLoading(true); clearError()
    try {
      const [configData, evalCOData, marksRes] = await Promise.all([
        apiService.getLabConfig(offering._id),
        apiService.getLabEvaluationCO(offering._id),
        apiService.getLabMarks(offering._id),
      ])
      if (marksRes?.marks) {
        setAllLabMarks(marksRes.marks)
      }
      const rawComps = configData?.config?.components || []
      
      // Check if legacy midQuiz exists and was enabled
      const legacyMidQuiz = rawComps.find(c => c.key === 'midQuiz')
      const midQuizWasActive = legacyMidQuiz ? Boolean(legacyMidQuiz.isEnabled) : false

      const allDefaultComps = isIDP ? [
        { key: 'cpe',           name: 'Project Proposal',        maxMarks: 50, isEnabled: true,  numEvaluations: 1, scoringMode: 'rubric', rubricCriteria: IDP_PROJECT_PROPOSAL_CRITERIA },
        { key: 'labReport',     name: 'Term Final Presentation', maxMarks: 50, isEnabled: true,  numEvaluations: 1, scoringMode: 'rubric', rubricCriteria: IDP_TERM_FINAL_PRESENTATION_CRITERIA },
        { key: 'labFinal',      name: 'Lab Final Exam',          maxMarks: 30, isEnabled: false, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [] },
        { key: 'midTerm',       name: 'Lab Mid Exam',           maxMarks: 20, isEnabled: false, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [] },
        { key: 'quiz',          name: 'Quiz Test',               maxMarks: 20, isEnabled: false, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [] },
        { key: 'viva',          name: 'Viva-Voce',               maxMarks: 10, isEnabled: false, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [] },
        { key: 'presentation',  name: 'Presentation',            maxMarks: 10, isEnabled: false, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [] },
        { key: 'attendance',    name: 'Attendance',              maxMarks: 10, isEnabled: false, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [] },
        { key: 'assignment',    name: 'Assignment',              maxMarks: 10, isEnabled: false, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [] },
        { key: 'project',       name: 'Project / Thesis',        maxMarks: 10, isEnabled: false, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [] },
        { key: 'projectReport', name: 'Project / Thesis Report', maxMarks: 10, isEnabled: false, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [] },
      ] : [
        { key: 'cpe',           name: 'CPE',                     maxMarks: 20, isEnabled: true,  numEvaluations: 10, scoringMode: 'unified', rubricCriteria: [] },
        { key: 'labReport',     name: 'Lab Report',              maxMarks: 10, isEnabled: true,  numEvaluations: 10, scoringMode: 'unified', rubricCriteria: [] },
        { key: 'labFinal',      name: 'Lab Final Exam',          maxMarks: 30, isEnabled: true,  numEvaluations: 1,  scoringMode: 'unified', rubricCriteria: [] },
        { key: 'midTerm',       name: 'Lab Mid Exam',           maxMarks: 20, isEnabled: midQuizWasActive, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [] },
        { key: 'quiz',          name: 'Quiz Test',               maxMarks: 20, isEnabled: false, numEvaluations: 1,  scoringMode: 'unified', rubricCriteria: [] },
        { key: 'viva',          name: 'Viva-Voce',               maxMarks: 10, isEnabled: true,  numEvaluations: 1,  scoringMode: 'unified', rubricCriteria: [] },
        { key: 'presentation',  name: 'Presentation',            maxMarks: 10, isEnabled: false, numEvaluations: 1,  scoringMode: 'unified', rubricCriteria: [] },
        { key: 'attendance',    name: 'Attendance',              maxMarks: 10, isEnabled: true,  numEvaluations: 1,  scoringMode: 'unified', rubricCriteria: [] },
        { key: 'assignment',    name: 'Assignment',              maxMarks: 10, isEnabled: false, numEvaluations: 1,  scoringMode: 'unified', rubricCriteria: [] },
        { key: 'project',       name: 'Project / Thesis',        maxMarks: 10, isEnabled: false, numEvaluations: 1,  scoringMode: 'unified', rubricCriteria: [] },
        { key: 'projectReport', name: 'Project / Thesis Report', maxMarks: 10, isEnabled: false, numEvaluations: 1,  scoringMode: 'unified', rubricCriteria: [] },
      ]

      // Filter out midQuiz so it is completely removed from the active configuration
      let mergedComps = rawComps.filter(c => c.key !== 'midQuiz').map(c => {
        if (isIDP) {
          if (c.key === 'cpe') {
            return {
              ...c,
              name: 'Project Proposal',
              maxMarks: 50,
              isEnabled: true,
              numEvaluations: 1,
              scoringMode: 'rubric',
              rubricCriteria: (c.rubricCriteria && c.rubricCriteria.length > 0) ? c.rubricCriteria : IDP_PROJECT_PROPOSAL_CRITERIA
            }
          }
          if (c.key === 'labReport') {
            return {
              ...c,
              name: 'Term Final Presentation',
              maxMarks: 50,
              isEnabled: true,
              numEvaluations: 1,
              scoringMode: 'rubric',
              rubricCriteria: (c.rubricCriteria && c.rubricCriteria.length > 0) ? c.rubricCriteria : IDP_TERM_FINAL_PRESENTATION_CRITERIA
            }
          }
          return { ...c, isEnabled: false }
        }
        if (c.key === 'project') {
          return { ...c, name: 'Project / Thesis', maxMarks: (c.maxMarks === 0 || c.maxMarks === 20) ? 10 : (c.maxMarks || 10) }
        }
        if (c.key === 'quiz') {
          return { ...c, name: 'Quiz Test', maxMarks: c.maxMarks || 20 }
        }
        if (c.key === 'midTerm') {
          return { ...c, name: 'Lab Mid Exam', maxMarks: c.maxMarks || 20 }
        }
        if (['viva', 'presentation', 'attendance', 'assignment', 'projectReport'].includes(c.key)) {
          if (!c.maxMarks || c.maxMarks === 0) {
            return { ...c, maxMarks: 10 }
          }
        }
        return c
      })

      // If midQuiz was active, transfer its active status, maxMarks, and CO to midTerm
      if (midQuizWasActive) {
        const midTermIdx = mergedComps.findIndex(c => c.key === 'midTerm')
        if (midTermIdx >= 0) {
          mergedComps[midTermIdx] = {
            ...mergedComps[midTermIdx],
            isEnabled: true,
            maxMarks: legacyMidQuiz.maxMarks || 20,
            co: legacyMidQuiz.co || mergedComps[midTermIdx].co || ''
          }
        }
      }

      // Merge any missing components from allDefaultComps
      const existingKeys = mergedComps.map(c => c.key)
      allDefaultComps.forEach(dc => {
        if (!existingKeys.includes(dc.key)) {
          mergedComps.push(dc)
        }
      })

      const rawMappings = evalCOData?.mappings || []
      // Sanitize: prune orphan sessions beyond numEvaluations and replace any stale legacy criteria
      const cleanedMappings = rawMappings.filter(m => {
        const comp = mergedComps.find(c => c.key === m.componentKey)
        if (comp && ['cpe', 'labReport'].includes(comp.key)) {
          return m.evaluationNumber <= (Number(comp.numEvaluations) || 1)
        }
        return true
      }).map(m => {
        const crList = m.rubricCriteria || []
        const hasLegacy = crList.some(c => c.name === 'Problem Analysis' || c.name === 'Pseudo-code')
        if (hasLegacy) {
          const comp = mergedComps.find(c => c.key === m.componentKey)
          return {
            ...m,
            rubricCriteria: getDefaultCriteriaForComponent(m.componentKey, comp)
          }
        }
        return m
      })

      setConfig({
        ...(configData.config || {}),
        components: mergedComps
      })
      setEvalCOs(cleanedMappings)
    } catch (err) { triggerError(err.message || 'Failed to load') }
    finally { setLoading(false) }
  }

  const getComp = key => config?.components?.find(c => c.key === key)

  const getSessionLabel = (key, n, pad = true) => {
    const numStr = pad ? String(n).padStart(2, '0') : String(n)
    if (key === 'labReport') return `Lab Report ${numStr}`
    if (key === 'cpe') return `Evaluation ${numStr}`
    return `Session ${numStr}`
  }

  const handleOpenQP = (key, evalNum = null) => {
    const compMeta = COMPONENT_META[key] || {}
    const compCfg  = getComp ? getComp(key) : null
    let displayName = compMeta.fullLabel
    if (evalNum) {
      displayName = getSessionLabel(key, evalNum, true)
    }
    const fakeAssessment = {
      _id:       key + (evalNum ? '_eval' + evalNum : '') + '_' + (offering?._id || 'lab'),
      name:      displayName,
      type:      key === 'cpe' ? 'cpe' : key === 'labReport' ? 'labReport' : key === 'viva' ? 'viva' : key === 'labFinal' ? 'labFinal' : key === 'midQuiz' ? 'midQuiz' : key === 'midTerm' ? 'midTerm' : key === 'quiz' ? 'quiz' : key === 'presentation' ? 'presentation' : key === 'project' ? 'project' : key === 'projectReport' ? 'projectReport' : 'labReport',
      totalMarks: compCfg?.maxMarks || 0,
      maxMarks:   compCfg?.maxMarks || 0,
      // Extra context for LabQuestionPaperEditor
      _labContext: {
        componentKey: key,
        evalNum:      evalNum,
        isVivaBank:   key === 'viva',
      }
    }
    if (onOpenQuestionPaper) {
      onOpenQuestionPaper(fakeAssessment)
    } else {
      setOpenQP({ key, evalNum })
    }
  }
  const updateComp = (key, field, value) =>
    setConfig(prev => ({ ...prev, components: prev.components.map(c => c.key === key ? { ...c, [field]: value } : c) }))

  const getStudentMarksCountForComp = compKey => {
    if (!allLabMarks || allLabMarks.length === 0) return 0
    let count = 0
    allLabMarks.forEach(doc => {
      const cs = (doc.componentScores || []).find(c => c.componentKey === compKey)
      if (!cs) return
      if (['cpe', 'labReport'].includes(compKey)) {
        const hasScore = (cs.evaluationScores || []).some(
          ev => ev.isAbsent || (ev.totalScore !== undefined && ev.totalScore !== null && Number(ev.totalScore) > 0)
        )
        if (hasScore) count++
      } else {
        if (cs.isAbsent || (cs.directScore !== null && cs.directScore !== undefined && cs.directScore !== '')) {
          count++
        }
      }
    })
    return count
  }

  const handleToggleComp = (key, willEnable) => {
    if (!willEnable) {
      const marksCount = getStudentMarksCountForComp(key)
      if (marksCount > 0) {
        setDisableCompModal({
          key,
          meta: COMPONENT_META[key] || { fullLabel: key, label: key },
          count: marksCount
        })
        return
      }

      updateComp(key, 'isEnabled', false)
      clearError()
      return
    }

    // 1. Conflict check: Mid Term vs Quiz Test
    if (key === 'quiz' && getComp('midTerm')?.isEnabled) {
      setMidQuizConflictModal({ incomingKey: 'quiz', activeKey: 'midTerm' })
      return
    }
    if (key === 'midTerm' && getComp('quiz')?.isEnabled) {
      setMidQuizConflictModal({ incomingKey: 'midTerm', activeKey: 'quiz' })
      return
    }

    // 2. 100 Marks Cap check
    const comp = getComp(key)
    const compMarks = Number(comp?.maxMarks) || (['midTerm', 'quiz'].includes(key) ? 20 : 10)
    const currentEnabledSum = (config?.components || [])
      .filter(c => c.isEnabled && c.key !== key)
      .reduce((s, c) => s + (Number(c.maxMarks) || 0), 0)

    if (currentEnabledSum >= 100 || currentEnabledSum + compMarks > 100) {
      const compTitle = COMPONENT_META[key]?.fullLabel || key
      triggerError(`Cannot enable "${compTitle}" (${compMarks} Marks): Total allocation is already at ${currentEnabledSum}/100. To enable this, please disable an existing ${compMarks}-mark component first.`, key, 8000)
      return
    }

    clearError()
    setConfig(prev => ({
      ...prev,
      components: (prev.components || []).map(c => {
        if (c.key === key) {
          return {
            ...c,
            isEnabled: true,
            createdAt: c.createdAt || new Date().toISOString()
          }
        }
        return c
      })
    }))
  }

  const handleConfirmDisableComp = async () => {
    if (!disableCompModal) return
    try {
      setDeletingCompMarks(true)
      clearError()
      const { key, meta } = disableCompModal
      const res = await apiService.deleteLabComponentMarks(offering._id, key)
      if (res?.config) {
        setConfig(res.config)
      } else {
        updateComp(key, 'isEnabled', false)
      }

      setAllLabMarks(prev => prev.map(doc => ({
        ...doc,
        componentScores: (doc.componentScores || []).filter(c => c.componentKey !== key)
      })))

      setSuccess(`"${meta.fullLabel}" disabled and all student marks permanently deleted!`)
      setTimeout(() => setSuccess(''), 3500)
      setDisableCompModal(null)
      if (onConfigSaved) onConfigSaved()
      await loadAll()
    } catch (err) {
      triggerError(err.message || 'Failed to disable component and delete marks', disableCompModal?.key)
    } finally {
      setDeletingCompMarks(false)
    }
  }

  const handleOpenTransferModal = (key) => {
    const disabledTargets = TRANSFER_ELIGIBLE_KEYS.filter(k => k !== key && !getComp(k)?.isEnabled)
    const defaultTarget = disabledTargets[0] || ''
    const sourceComp = getComp(key)
    setTransferModal({
      sourceKey: key,
      targetKey: defaultTarget,
      targetMaxMarks: sourceComp?.maxMarks || 10,
      targetCO: defaultTarget === 'attendance' ? '' : (sourceComp?.co || availableCOs[0] || 'CO1'),
      scalingMode: 'proportional'
    })
  }

  const handleConfirmTransferMarks = async () => {
    if (!transferModal || !transferModal.targetKey) return
    try {
      setTransferringMarks(true)
      clearError()
      const { sourceKey, targetKey, targetMaxMarks, targetCO, scalingMode } = transferModal
      const res = await apiService.transferLabComponentMarks(offering._id, {
        sourceKey,
        targetKey,
        targetMaxMarks,
        targetCO,
        scalingMode
      })

      if (res?.config) {
        setConfig(res.config)
      }

      const sourceMeta = COMPONENT_META[sourceKey] || { fullLabel: sourceKey }
      const targetMeta = COMPONENT_META[targetKey] || { fullLabel: targetKey }

      setSuccess(`Successfully transferred marks from "${sourceMeta.fullLabel}" to "${targetMeta.fullLabel}"!`)
      setTimeout(() => setSuccess(''), 4000)
      setTransferModal(null)
      if (onConfigSaved) onConfigSaved()
      await loadAll()
    } catch (err) {
      triggerError(err.message || 'Failed to transfer component marks', transferModal?.sourceKey)
    } finally {
      setTransferringMarks(false)
    }
  }

  const handleResolveMidQuizConflict = (choice) => {
    if (!midQuizConflictModal) return
    const { incomingKey, activeKey } = midQuizConflictModal

    if (choice === 'switch') {
      // Turn off activeKey, turn on incomingKey
      setConfig(prev => ({
        ...prev,
        components: prev.components.map(c => {
          if (c.key === activeKey) return { ...c, isEnabled: false }
          if (c.key === incomingKey) return { ...c, isEnabled: true }
          return c
        })
      }))
      clearError()
    } else if (choice === 'both') {
      const incomingComp = getComp(incomingKey)
      const incomingMarks = Number(incomingComp?.maxMarks) || 20
      const currentEnabledSum = (config?.components || [])
        .filter(c => c.isEnabled && c.key !== incomingKey)
        .reduce((s, c) => s + (Number(c.maxMarks) || 0), 0)

      if (currentEnabledSum + incomingMarks > 100) {
        triggerError(`Cannot enable both: Total allocation would reach ${currentEnabledSum + incomingMarks}/100. Please reduce or disable other component(s) first.`, incomingKey, 8000)
      } else {
        updateComp(incomingKey, 'isEnabled', true)
        clearError()
      }
    }
    setMidQuizConflictModal(null)
  }

  const updateCompMaxMarks = (key, newMax) => {
    let cleanVal = newMax
    if (typeof cleanVal === 'string') {
      cleanVal = cleanVal.trim()
      if (cleanVal.length > 1 && cleanVal.startsWith('0') && !cleanVal.startsWith('0.')) {
        cleanVal = cleanVal.replace(/^0+/, '') || '0'
      }
    }
    const numMax = cleanVal === '' ? '' : Math.max(0, Math.min(100, Number(cleanVal) || 0))
    const calcMax = Number(numMax) || 0

    setConfig(prev => ({
      ...prev,
      components: prev.components.map(c => {
        if (c.key !== key) return c
        const updatedCriteria = (c.rubricCriteria || []).map(cr => {
          const rawPts = ((Number(cr.weight) || 0) / 100) * calcMax
          const maxScore = Math.round(rawPts * 10) / 10
          return {
            ...cr,
            maxScore: Number.isInteger(maxScore) ? maxScore : maxScore
          }
        })
        return { ...c, maxMarks: numMax, rubricCriteria: updatedCriteria }
      })
    }))
  }

  const updateRubricCrit = (compKey, idx, field, value) => {
    const comp = getComp(compKey)
    const totalMarks = comp?.maxMarks || 100
    setConfig(prev => ({
      ...prev,
      components: prev.components.map(c => {
        if (c.key !== compKey) return c
        return {
          ...c,
          rubricCriteria: smartUpdateCriterion(c.rubricCriteria, idx, field, value, totalMarks)
        }
      })
    }))
  }

  const addRubricCrit = compKey => {
    const comp = getComp(compKey)
    const totalMarks = comp?.maxMarks || 100
    setConfig(prev => ({
      ...prev,
      components: prev.components.map(c => {
        if (c.key !== compKey) return c
        return {
          ...c,
          rubricCriteria: smartAddCriterion(c.rubricCriteria, totalMarks)
        }
      })
    }))
  }

  const removeRubricCrit = (compKey, idx) => {
    const comp = getComp(compKey)
    const totalMarks = comp?.maxMarks || 100
    setConfig(prev => ({
      ...prev,
      components: prev.components.map(c => {
        if (c.key !== compKey) return c
        return {
          ...c,
          rubricCriteria: smartRemoveCriterion(c.rubricCriteria, idx, totalMarks)
        }
      })
    }))
  }

  const autoBalanceRubricCrit = compKey => {
    const comp = getComp(compKey)
    const totalMarks = comp?.maxMarks || 100
    setConfig(prev => ({
      ...prev,
      components: prev.components.map(c => {
        if (c.key !== compKey) return c
        return {
          ...c,
          rubricCriteria: balanceCriteriaWeights(c.rubricCriteria, totalMarks)
        }
      })
    }))
  }

  const getEvalCO = (compKey, n) => evalCOs.find(e => e.componentKey === compKey && e.evaluationNumber === n) || {}
  
  const updateEvalCO = (compKey, n, field, value) => {
    setEvalCOs(prev => {
      let updated = [...prev]
      const idx = updated.findIndex(e => e.componentKey === compKey && e.evaluationNumber === n)
      if (idx >= 0) {
        updated[idx] = { ...updated[idx], [field]: value }
      } else {
        updated.push({
          componentKey: compKey,
          evaluationNumber: n,
          co: field === 'co' ? value : '',
          isActive: field === 'isActive' ? value : false,
          date: field === 'date' ? value : null,
          useCustomCriteria: false,
          rubricCriteria: [],
          [field]: value
        })
      }

      // Auto-propagate CO: when updating session 1, cascade to subsequent sessions that are currently unset
      if (field === 'co' && value && n === 1) {
        updateComp(compKey, 'co', value)
        const comp = getComp(compKey)
        const totalEvals = comp?.numEvaluations || 1
        for (let s = 2; s <= totalEvals; s++) {
          const sIdx = updated.findIndex(e => e.componentKey === compKey && e.evaluationNumber === s)
          if (sIdx >= 0) {
            if (!updated[sIdx].co) {
              updated[sIdx] = { ...updated[sIdx], co: value }
            }
          } else {
            updated.push({
              componentKey: compKey,
              evaluationNumber: s,
              co: value,
              isActive: false,
              date: null,
              useCustomCriteria: false,
              rubricCriteria: []
            })
          }
        }
      }

      return updated
    })
  }

  const handleSetAllActive = async (compKey, activeBool) => {
    const comp = getComp(compKey)
    const totalEvals = comp?.numEvaluations || 1
    let nextEvalCOs = []
    setEvalCOs(prev => {
      const updated = [...prev]
      for (let s = 1; s <= totalEvals; s++) {
        const idx = updated.findIndex(e => e.componentKey === compKey && e.evaluationNumber === s)
        if (idx >= 0) {
          updated[idx] = { ...updated[idx], isActive: activeBool }
        } else {
          updated.push({
            componentKey: compKey,
            evaluationNumber: s,
            co: '',
            isActive: activeBool,
            date: null,
            useCustomCriteria: false,
            rubricCriteria: []
          })
        }
      }
      nextEvalCOs = updated
      return updated
    })
    try {
      if (config?.components) {
        const componentsToSave = (config.components || []).map(c => {
        if (c.isEnabled && !c.createdAt) {
          return { ...c, createdAt: new Date().toISOString() }
        }
        return c
      })

      await apiService.saveLabConfig(offering._id, { components: componentsToSave, totalMarks: 100 })
      }
      const res = await apiService.saveLabEvaluationCO(offering._id, nextEvalCOs)
      if (res?.mappings) setEvalCOs(res.mappings)
      setSuccess(`All sessions marked ${activeBool ? 'Active' : 'Inactive'}!`)
      setTimeout(() => setSuccess(''), 2500)
    } catch (e) {
      console.warn('Auto-save evalCOs failed:', e)
    }
  }

  const handleApplyCoToAll = async (compKey, coVal) => {
    if (!coVal) return
    const comp = getComp(compKey)
    const totalEvals = comp?.numEvaluations || 1
    let nextEvalCOs = []
    setEvalCOs(prev => {
      const updated = [...prev]
      for (let s = 1; s <= totalEvals; s++) {
        const idx = updated.findIndex(e => e.componentKey === compKey && e.evaluationNumber === s)
        if (idx >= 0) {
          updated[idx] = { ...updated[idx], co: coVal }
        } else {
          updated.push({
            componentKey: compKey,
            evaluationNumber: s,
            co: coVal,
            isActive: false,
            date: null,
            useCustomCriteria: false,
            rubricCriteria: []
          })
        }
      }
      nextEvalCOs = updated
      return updated
    })
    try {
      if (config?.components) {
        const componentsToSave = (config.components || []).map(c => {
        if (c.isEnabled && !c.createdAt) {
          return { ...c, createdAt: new Date().toISOString() }
        }
        return c
      })

      await apiService.saveLabConfig(offering._id, { components: componentsToSave, totalMarks: 100 })
      }
      const res = await apiService.saveLabEvaluationCO(offering._id, nextEvalCOs)
      if (res?.mappings) setEvalCOs(res.mappings)
      setSuccess(`CO ${coVal} applied to all sessions!`)
      setTimeout(() => setSuccess(''), 2500)
    } catch (e) {
      console.warn('Auto-save evalCOs failed:', e)
    }
  }

  const handleSaveAndCloseModal = async () => {
    try {
      setSaving(true)
      clearError()

      if (modalEvalKey) {
        const currentComp = getComp(modalEvalKey)
        const numEvals = Number(currentComp?.numEvaluations) || 0
        const activeCount = Array.from({ length: numEvals }, (_, i) => i + 1)
          .filter(n => getEvalCO(modalEvalKey, n).isActive === true).length

        // Rule for Mark as Completed: all sessions must be active
        if (currentComp?.isCompleted) {
          if (activeCount < numEvals || activeCount === 0) {
            const itemType = modalEvalKey === 'labReport' ? 'reports' : 'sessions'
            triggerError(`Cannot mark as completed: All ${numEvals} ${itemType} must be active. Currently ${activeCount} of ${numEvals} are active. Click "Activate All" first.`, modalEvalKey, 8000)
            setSaving(false)
            return
          }
        }
      }

      // 1. Save full lab configuration
      if (config?.components) {
        const cfgRes = await apiService.saveLabConfig(offering._id, { components: config.components, totalMarks: 100 })
        if (cfgRes?.config) setConfig(cfgRes.config)
      }
      // 2. Prune any evaluations beyond numEvaluations and save
      const validEvalCOs = evalCOs.filter(e => {
        const comp = (config?.components || []).find(c => c.key === e.componentKey)
        if (comp && ['cpe', 'labReport'].includes(comp.key)) {
          return e.evaluationNumber <= (Number(comp.numEvaluations) || 1)
        }
        return true
      })
      const res = await apiService.saveLabEvaluationCO(offering._id, validEvalCOs)
      if (res?.mappings) {
        setEvalCOs(res.mappings)
      }
      setSuccess('Sessions and configuration saved successfully!')
      setTimeout(() => setSuccess(''), 3000)
      if (onConfigSaved) onConfigSaved()
      setModalEvalKey(null)
      setModalInitialSnapshot(null)
      setShowUnsavedConfirm(false)
      await loadAll()
    } catch (e) {
      triggerError(e.message || 'Failed to save configuration', modalEvalKey)
    } finally {
      setSaving(false)
    }
  }

  const handleOpenModal = (key) => {
    const currentComp = getComp(key)
    const updated = evalCOs.map(m => {
      if (m.componentKey === key) {
        const hasLegacy = (m.rubricCriteria || []).some(c => c.name === 'Problem Analysis' || c.name === 'Pseudo-code')
        if (hasLegacy) {
          return {
            ...m,
            rubricCriteria: getDefaultCriteriaForComponent(key, currentComp)
          }
        }
      }
      return m
    })
    setEvalCOs(updated)
    setModalInitialSnapshot(JSON.stringify({
      numEvaluations: currentComp?.numEvaluations,
      evalCOs: updated.filter(e => e.componentKey === key)
    }))
    setModalEvalKey(key)
  }

  const hasUnsavedChanges = useMemo(() => {
    if (!modalEvalKey || !modalInitialSnapshot) return false
    const currentComp = getComp(modalEvalKey)
    const currentSnapshot = JSON.stringify({
      numEvaluations: currentComp?.numEvaluations,
      evalCOs: evalCOs.filter(e => e.componentKey === modalEvalKey)
    })
    return currentSnapshot !== modalInitialSnapshot
  }, [modalEvalKey, modalInitialSnapshot, config, evalCOs])

  const handleRequestCloseModal = () => {
    if (hasUnsavedChanges) {
      setShowUnsavedConfirm(true)
    } else {
      setModalEvalKey(null)
      setModalInitialSnapshot(null)
    }
  }

  const handleDiscardAndClose = async () => {
    setShowUnsavedConfirm(false)
    setModalEvalKey(null)
    setModalInitialSnapshot(null)
    await loadAll()
  }

  const handleConfirmDeleteSession = async () => {
    if (!sessionToDelete) return
    try {
      setDeletingSession(true)
      clearError()
      const res = await apiService.deleteLabSession(offering._id, sessionToDelete.key, sessionToDelete.n)
      if (res?.config) setConfig(res.config)
      if (res?.mappings) {
        setEvalCOs(res.mappings)
        const updatedComp = (res.config?.components || []).find(c => c.key === sessionToDelete.key)
        setModalInitialSnapshot(JSON.stringify({
          numEvaluations: updatedComp?.numEvaluations,
          evalCOs: res.mappings.filter(e => e.componentKey === sessionToDelete.key)
        }))
      }
      setSuccess(res.message || `${sessionToDelete.label} deleted permanently!`)
      setTimeout(() => setSuccess(''), 3000)
      setSessionToDelete(null)
      await loadAll()
    } catch (err) {
      triggerError(err.message || 'Failed to delete session', sessionToDelete?.key)
    } finally {
      setDeletingSession(false)
    }
  }

  const getTodayDateStr = () => {
    const d = new Date()
    const year = d.getFullYear()
    const month = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }

  // Returns effective default CO for a component: card's comp.co -> session 1's CO -> any session's CO -> CO1
  const getEffectiveDefaultCO = compKey => {
    const comp = getComp(compKey)
    if (comp?.co) return comp.co
    const first = getEvalCO(compKey, 1)
    if (first?.co) return first.co
    const anyWithCO = evalCOs.find(e => e.componentKey === compKey && e.co)
    if (anyWithCO?.co) return anyWithCO.co
    return availableCOs[0] || 'CO1'
  }

  // When adding probable sessions from the main card, they are created INACTIVE
  const addProbableSession = compKey => {
    const comp = getComp(compKey)
    if (!comp) return
    const newNum = (comp.numEvaluations || 0) + 1
    const defaultCO = getEffectiveDefaultCO(compKey)
    updateComp(compKey, 'numEvaluations', newNum)
    setEvalCOs(prev => [
      ...prev,
      {
        componentKey: compKey,
        evaluationNumber: newNum,
        co: defaultCO,
        isActive: false, // Inactive: awaiting teacher activation in class
        date: null,
        useCustomCriteria: false,
        rubricCriteria: []
      }
    ])
  }

  const removeProbableSession = compKey => {
    const comp = getComp(compKey)
    if (!comp || comp.numEvaluations <= 1) return
    const removing = comp.numEvaluations
    const activeCount = Array.from({ length: removing }, (_, i) => i + 1)
      .filter(n => getEvalCO(compKey, n).isActive === true).length

    const ec = getEvalCO(compKey, removing)
    const isRemovingActive = ec?.isActive === true

    if (isRemovingActive || removing <= activeCount) {
      const compTitle = compKey === 'labReport' ? 'Lab Report' : 'Continuous Performance Evaluation (CPE)'
      const detailsBtn = compKey === 'labReport' ? 'Report Details' : 'Evaluation Details'
      const sessLabel = getSessionLabel(compKey, removing, true)
      triggerError(`Cannot reduce sessions: ${sessLabel} is currently active in ${compTitle}. You already have ${activeCount} active session(s). To reduce below this, please open "${detailsBtn}" and delete or deactivate sessions first.`, compKey, 7000)
      return
    }

    updateComp(compKey, 'numEvaluations', removing - 1)
    setEvalCOs(prev => prev.filter(e => !(e.componentKey === compKey && e.evaluationNumber === removing)))
  }

  // When clicking Next Session / Next Report in the modal:
  // If an inactive session exists, activate it & set today's date & default CO!
  // Otherwise, create a new active session with today's date & default CO!
  const handleNextSession = compKey => {
    const comp = getComp(compKey)
    if (!comp) return
    const numEvals = comp.numEvaluations || 1
    const todayStr = getTodayDateStr()
    const defaultCO = getEffectiveDefaultCO(compKey)

    let foundInactiveNum = null
    for (let s = 1; s <= numEvals; s++) {
      const ec = getEvalCO(compKey, s)
      if (ec.isActive !== true) {
        foundInactiveNum = s
        break
      }
    }

    if (foundInactiveNum !== null) {
      // Activate this inactive session and auto-assign today's date and default CO if empty
      setEvalCOs(prev => {
        const updated = [...prev]
        const idx = updated.findIndex(e => e.componentKey === compKey && e.evaluationNumber === foundInactiveNum)
        if (idx >= 0) {
          updated[idx] = {
            ...updated[idx],
            isActive: true,
            date: updated[idx].date || todayStr,
            co: updated[idx].co || defaultCO
          }
        } else {
          updated.push({
            componentKey: compKey,
            evaluationNumber: foundInactiveNum,
            co: defaultCO,
            isActive: true,
            date: todayStr,
            useCustomCriteria: false,
            rubricCriteria: []
          })
        }
        return updated
      })
      const label = getSessionLabel(compKey, foundInactiveNum, true)
      setSuccess(`${label} activated with ${defaultCO} and date ${todayStr}!`)
      setTimeout(() => setSuccess(''), 2500)
    } else {
      // All current sessions are already active: create a brand new active session with today's date and default CO
      const newNum = numEvals + 1
      updateComp(compKey, 'numEvaluations', newNum)
      setEvalCOs(prev => [
        ...prev,
        {
          componentKey: compKey,
          evaluationNumber: newNum,
          co: defaultCO,
          isActive: true,
          date: todayStr,
          useCustomCriteria: false,
          rubricCriteria: []
        }
      ])
      const label = getSessionLabel(compKey, newNum, true)
      setSuccess(`${label} created & activated with ${defaultCO} and date ${todayStr}!`)
      setTimeout(() => setSuccess(''), 2500)
    }
  }

  const handleSave = async () => {
    clearError(); setSuccess(''); setSaving(true)
    try {
      // Check for blank or 0 maxMarks on enabled components
      for (const comp of (config.components || [])) {
        if (comp.isEnabled && (comp.maxMarks === '' || comp.maxMarks === null || comp.maxMarks === undefined || Number(comp.maxMarks) <= 0)) {
          const compTitle = COMPONENT_META[comp.key]?.fullLabel || comp.name || comp.key
          triggerError(`Please enter valid Max Marks for "${compTitle}". Max Marks cannot be blank or 0.`, comp.key, 8000)
          setSaving(false)
          return
        }
      }

      const enabledSum = (config.components || []).filter(c => c.isEnabled).reduce((s, c) => s + (Number(c.maxMarks) || 0), 0)
      if (Math.abs(enabledSum - 100) > 0.01) {
        triggerError('Enabled components must sum to 100. Current: ' + enabledSum, null)
        setSaving(false); return
      }

      // Verification for multi-eval components (CPE and Lab Report)
      for (const comp of (config.components || [])) {
        if (!isIDP && comp.isEnabled && ['cpe', 'labReport'].includes(comp.key)) {
          const numEvals = Number(comp.numEvaluations) || 0
          const activeCount = Array.from({ length: numEvals }, (_, i) => i + 1)
            .filter(n => getEvalCO(comp.key, n).isActive === true).length

          // Mark as Completed condition: all probable sessions must be active
          if (comp.isCompleted) {
            if (activeCount < numEvals || activeCount === 0) {
              const itemType = comp.key === 'labReport' ? 'reports' : 'sessions'
              const detailsBtn = comp.key === 'labReport' ? 'Report Details' : 'Evaluation Details'
              triggerError(`Cannot mark as completed: All ${numEvals} ${itemType} must be active. Currently ${activeCount} of ${numEvals} are active. Open "${detailsBtn}" to activate all ${itemType} first.`, comp.key, 8000)
              setSaving(false)
              return
            }
          }
        }
      }

      const validEvalCOs = evalCOs.filter(e => {
        const comp = (config.components || []).find(c => c.key === e.componentKey)
        if (comp && ['cpe', 'labReport'].includes(comp.key)) {
          return e.evaluationNumber <= (Number(comp.numEvaluations) || 1)
        }
        return true
      })

      const componentsToSave = (config.components || []).map(c => {
        if (c.isEnabled && !c.createdAt) {
          return { ...c, createdAt: new Date().toISOString() }
        }
        return c
      })

      await apiService.saveLabConfig(offering._id, { components: componentsToSave, totalMarks: 100 })
      await apiService.saveLabEvaluationCO(offering._id, validEvalCOs)
      setSuccess('Lab assessment config saved!'); setTimeout(() => setSuccess(''), 3000)
      if (onConfigSaved) onConfigSaved()
    } catch (err) { triggerError(err.message || 'Failed to save') }
    finally { setSaving(false) }
  }

  // ── Full-page Question Paper Editor (like theory assessments) ──────────────
  if (openQP) {
    // Build a fake assessment object compatible with QuestionPaperEditor
    const compMeta = COMPONENT_META[openQP.key] || {}
    const compCfg  = getComp ? getComp(openQP.key) : null
    const defaultExamDur = openQP.key === 'quiz' ? '20 Minutes' : openQP.key === 'labFinal' ? '3 Hours' : (openQP.key === 'midTerm' || openQP.key === 'midQuiz') ? '1 Hour 30 Minutes' : undefined
    const fakeAssessment = {
      _id:       openQP.key + (openQP.evalNum ? '_eval' + openQP.evalNum : '') + '_' + (offering?._id || 'lab'),
      name:      openQP.evalNum ? getSessionLabel(openQP.key, openQP.evalNum, true) : compMeta.fullLabel,
      type:      openQP.key === 'cpe' ? 'cpe' : openQP.key === 'labReport' ? 'labReport' : openQP.key === 'viva' ? 'viva' : openQP.key === 'labFinal' ? 'labFinal' : openQP.key === 'midQuiz' ? 'midQuiz' : openQP.key === 'midTerm' ? 'midTerm' : openQP.key === 'quiz' ? 'quiz' : openQP.key === 'presentation' ? 'presentation' : openQP.key === 'project' ? 'project' : openQP.key === 'projectReport' ? 'projectReport' : 'labReport',
      totalMarks: compCfg?.maxMarks || 0,
      maxMarks:   compCfg?.maxMarks || 0,
      examDuration: defaultExamDur,
      // Extra context for LabQuestionPaperEditor
      _labContext: {
        componentKey: openQP.key,
        evalNum:      openQP.evalNum,
        isVivaBank:   openQP.key === 'viva',
      }
    }
    return (
      <Suspense fallback={
        <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-gradient-to-br from-slate-50 to-indigo-50">
          <Loader2 size={40} className="animate-spin text-indigo-500" />
          <p className="text-gray-600 font-semibold">Loading Question Paper Editor...</p>
          <p className="text-sm text-gray-400">Preparing editor tools, math engines &amp; formatting canvas</p>
          <p className="text-xs text-gray-400 mt-1">Loading editor assets from cloud. Opening shortly...</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-semibold transition-all flex items-center gap-2 shadow cursor-pointer"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></svg>
            Reload
          </button>
        </div>
      }>
        <LabQuestionPaperEditor
          assessment={fakeAssessment}
          offering={offering}
          onBack={() => setOpenQP(null)}
        />
      </Suspense>
    )
  }

  if (loading) return (
    <div className="bg-white rounded-2xl shadow-md border p-16 flex flex-col items-center gap-4">
      <Loader2 size={40} className="animate-spin text-indigo-500" />
      <p className="text-gray-500 font-semibold">Loading Lab Assessments...</p>
    </div>
  )

  if (!config) return (
    <div className="bg-white rounded-2xl shadow-md border p-12 flex flex-col items-center gap-3">
      <AlertCircle size={36} className="text-red-500" />
      <p className="text-red-600 font-semibold">{error || 'Could not load config'}</p>
    </div>
  )

  const enabledSum = (config.components || []).filter(c => c.isEnabled).reduce((s, c) => s + (Number(c.maxMarks) || 0), 0)
  const sumOk = Math.abs(enabledSum - 100) < 0.01

  return (
    <div className="space-y-6">
      {/* ── Page Header */}
      <div className="bg-white rounded-2xl shadow-md border border-gray-100 p-5 flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-100 rounded-xl">
            <FlaskConical size={22} className="text-emerald-700" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-gray-900">Lab Assessments</h2>
            <p className="text-xs text-gray-500 mt-0.5">Configure components, marks allocation, rubric criteria, and CO mappings</p>
          </div>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <span className={'px-3 py-1.5 rounded-xl text-sm font-extrabold border ' + (sumOk ? 'bg-green-50 text-green-700 border-green-200' : 'bg-red-50 text-red-600 border-red-200')}>
            {sumOk ? '✓' : '⚠'} Total: {enabledSum} / 100
          </span>
          {success && <span className="flex items-center gap-1 text-xs text-green-600 font-medium"><CheckCircle2 size={13}/>{success}</span>}
          <button onClick={handleSave} disabled={saving || !sumOk}
            className="flex items-center gap-2 px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-xl font-bold text-sm shadow-md transition-all active:scale-95 cursor-pointer">
            {saving ? <Loader2 size={15} className="animate-spin"/> : <Save size={15}/>}
            {saving ? 'Saving...' : 'Save Config'}
          </button>
        </div>
      </div>

      {/* Prominent Alert Banner for General/Page-Level Errors */}
      {error && !errorSection && (
        <div className="bg-red-50 border-2 border-red-200 text-red-800 p-4 rounded-2xl flex items-center justify-between gap-3 shadow-xs animate-shake">
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertCircle size={18} className="text-red-600 shrink-0" />
            <span className="text-xs font-bold leading-relaxed">{error}</span>
          </div>
          <button
            type="button"
            onClick={clearError}
            className="text-red-500 hover:text-red-800 p-1 rounded-lg hover:bg-red-100 transition-colors cursor-pointer shrink-0"
            title="Dismiss"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* ── Assessment Cards Grid ── */}
      {(() => {
        const renderCard = (key) => {
          const meta   = COMPONENT_META[key]
          const comp   = getComp(key) || { key, isEnabled: false, maxMarks: 0, numEvaluations: 1, scoringMode: 'unified', rubricCriteria: [], co: '' }
          const cls    = COLOR[meta.color] || COLOR.indigo
          const Icon   = meta.icon
          const isRubric  = comp.scoringMode === 'rubric'
          const numEvals  = comp.numEvaluations || 1
          const perEvalMax = meta.multiEval && numEvals > 0 ? (comp.maxMarks / numEvals).toFixed(1) : null
          const isErrorTarget = errorCompKey === key

          return (
            <div
              key={key}
              id={`comp-card-${key}`}
              className={'bg-white rounded-2xl shadow-md border flex flex-col overflow-hidden transition-all duration-300 ' +
                (isErrorTarget
                  ? 'ring-2 ring-red-400 border-red-400 shadow-md shadow-red-100 '
                  : comp.isEnabled ? cls.border : 'border-gray-200') +
                ' hover:shadow-lg'}
            >

              {/* Card Header */}
              <div className={'p-4 flex items-center justify-between gap-2 ' + (comp.isEnabled ? cls.bg : 'bg-gray-50/60')}>
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div className={'p-2 rounded-xl flex-shrink-0 ' + (comp.isEnabled ? cls.badgeBg : 'bg-gray-200')}>
                    <Icon size={18} className={comp.isEnabled ? cls.text : 'text-gray-400'} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={'font-extrabold text-sm ' + (comp.isEnabled ? cls.text : 'text-gray-400')}>
                        {isIDP ? (key === 'cpe' ? 'Project Proposal' : key === 'labReport' ? 'Term Final Presentation' : meta.fullLabel) : meta.fullLabel}
                      </span>
                      {meta.multiEval && comp.isEnabled && !isIDP && (
                        <span className={'text-[10px] font-bold px-1.5 py-0.5 rounded-full ' + cls.badgeBg + ' ' + cls.text}>Multi-Eval</span>
                      )}
                      {isIDP && comp.isEnabled && (
                        <span className={'text-[10px] font-bold px-1.5 py-0.5 rounded-full ' + cls.badgeBg + ' ' + cls.text}>Project Module</span>
                      )}
                    </div>
                    <p className="text-[11px] text-gray-500 mt-0.5 truncate">
                      {isIDP
                        ? (key === 'cpe' ? 'Project proposal, methodology, literature review & preliminary assessment' : key === 'labReport' ? 'Project prototype, implementation, evaluation & final presentation' : meta.desc)
                        : meta.desc}
                    </p>
                  </div>
                </div>
                <div className="flex items-center">
                  {TRANSFER_ELIGIBLE_KEYS.includes(key) && comp.isEnabled && getStudentMarksCountForComp(key) > 0 && (
                    <button
                      type="button"
                      onClick={() => handleOpenTransferModal(key)}
                      className="mr-2 sm:mr-3 p-1.5 rounded-lg bg-white/90 hover:bg-white text-gray-500 hover:text-indigo-600 border border-gray-200/80 hover:border-indigo-200 transition-all duration-200 shadow-2xs hover:shadow-xs group cursor-pointer"
                      title={`Transfer / convert ${meta.fullLabel} marks to another assessment`}
                    >
                      <ArrowRightLeft size={15} className="group-hover:rotate-180 transition-transform duration-300" />
                    </button>
                  )}
                  <Toggle checked={comp.isEnabled} onChange={v => handleToggleComp(key, v)} togBg={cls.togBg} />
                </div>
              </div>

              {/* Card Body */}
              {comp.isEnabled && (
                <div className="p-4 flex flex-col gap-3 flex-1">

                  {/* Marks + sessions + CO row: strictly ONE LINE */}
                  <div className="flex items-center gap-2 sm:gap-2.5 flex-nowrap pb-0.5">
                    <div className="flex items-center gap-1.5 shrink-0">
                      <label className="text-xs text-gray-500 font-semibold whitespace-nowrap">Max Marks</label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={comp.maxMarks ?? ''}
                        placeholder="0"
                        onChange={e => updateCompMaxMarks(key, e.target.value)}
                        className={'w-14 px-1.5 py-1 text-sm font-extrabold border rounded-lg text-center focus:outline-none focus:ring-2 ' +
                          (comp.isEnabled && (comp.maxMarks === '' || comp.maxMarks === null || comp.maxMarks === undefined || Number(comp.maxMarks) <= 0)
                            ? 'border-amber-400 bg-amber-50 ring-2 ring-amber-300 text-amber-900'
                            : cls.border + ' ' + cls.ring)}
                        title={comp.isEnabled && (comp.maxMarks === '' || Number(comp.maxMarks) <= 0) ? 'Max marks required. Please enter marks.' : ''}
                      />
                    </div>

                    {meta.multiEval && !isIDP && (
                      (() => {
                        const activeCount = Array.from({ length: numEvals }, (_, i) => i + 1)
                          .filter(n => getEvalCO(key, n).isActive === true).length
                        const isAtOrBelowActive = numEvals <= activeCount

                        return (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <label className="text-xs text-gray-500 font-semibold whitespace-nowrap" title={key === 'labReport' ? 'Estimated number of lab reports' : 'Estimated number of lab sessions'}>
                              {key === 'labReport' ? 'Probable Reports' : 'Probable Sessions'}
                            </label>
                            <div className="flex items-center border border-gray-200 rounded-lg overflow-hidden bg-white shadow-2xs">
                              <button
                                type="button"
                                onClick={() => removeProbableSession(key)}
                                disabled={numEvals <= 1}
                                className={`px-1.5 py-1 transition-colors ${
                                  isAtOrBelowActive || numEvals <= 1
                                    ? 'text-gray-300 hover:text-amber-600 hover:bg-amber-50 cursor-pointer'
                                    : 'hover:bg-gray-100 text-gray-500 cursor-pointer'
                                }`}
                                title={
                                  isAtOrBelowActive
                                    ? `Cannot decrease below active sessions (${activeCount} active). Open ${key === 'labReport' ? 'Report' : 'Evaluation'} Details to deactivate or delete.`
                                    : 'Decrease probable sessions'
                                }
                              >
                                <Minus size={11}/>
                              </button>
                              <span className="px-2 py-1 text-xs font-extrabold text-gray-800 border-x border-gray-200 min-w-[24px] text-center">{numEvals}</span>
                              <button
                                type="button"
                                onClick={() => addProbableSession(key)}
                                className={'px-1.5 py-1 hover:bg-gray-100 transition-colors cursor-pointer ' + cls.text}
                                title="Increase probable sessions (staged as inactive)"
                              >
                                <Plus size={11}/>
                              </button>
                            </div>
                          </div>
                        )
                      })()
                    )}

                    {meta.multiEval && !isIDP && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <label className="text-xs text-gray-500 font-semibold whitespace-nowrap" title="Default Course Outcome for sessions">Probable CO</label>
                        <select
                          value={comp.co || getEvalCO(key, 1).co || ''}
                          onChange={e => {
                            const selectedCo = e.target.value
                            updateComp(key, 'co', selectedCo)
                            // Auto-propagate this Probable CO to all sessions of this component
                            setEvalCOs(prev => prev.map(m => {
                              if (m.componentKey === key) {
                                return { ...m, co: selectedCo }
                              }
                              return m
                            }))
                          }}
                          className={'text-xs font-bold border rounded-lg px-2 py-1 focus:outline-none focus:ring-2 bg-white ' + cls.border + ' ' + cls.ring + (comp.co || getEvalCO(key, 1).co ? ' text-gray-800' : ' text-gray-400')}
                        >
                          <option value="">— Select CO —</option>
                          {availableCOs.map(co => <option key={co} value={co}>{co}</option>)}
                        </select>
                      </div>
                    )}

                    {!meta.multiEval && key !== 'attendance' && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <label className="text-xs text-gray-500 font-semibold whitespace-nowrap">CO</label>
                        <select value={comp.co || ''} onChange={e => updateComp(key, 'co', e.target.value)}
                          className={'text-xs font-bold border rounded-lg px-2 py-1 focus:outline-none focus:ring-2 ' + cls.border + ' ' + cls.ring}>
                          <option value="">— None —</option>
                          {availableCOs.map(co => <option key={co} value={co}>{co}</option>)}
                        </select>
                      </div>
                    )}
                  </div>

                  {/* Scoring mode (multi-eval only) */}
                  {meta.multiEval && (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-gray-500 font-semibold">Scoring:</span>
                      <div className="flex rounded-lg border border-gray-200 overflow-hidden text-xs">
                        {['unified','rubric'].map(mode => (
                          <button key={mode} onClick={() => updateComp(key, 'scoringMode', mode)}
                            className={'px-3 py-1 font-bold transition-colors capitalize cursor-pointer ' + (comp.scoringMode === mode ? cls.headerBg + ' text-white' : 'bg-white text-gray-500 hover:bg-gray-50')}>
                            {mode}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Rubric criteria editor (rubric + multiEval) */}
                  {meta.multiEval && isRubric && (
                    <div className="border border-dashed border-gray-200 rounded-xl p-3 space-y-2 bg-gray-50/60">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-gray-700">Default Rubric Criteria</span>
                          {(() => {
                            const crList = comp.rubricCriteria || []
                            if (crList.length === 0) return null
                            const totalW = crList.reduce((s, c) => s + (Number(c.weight) || 0), 0)
                            const isBalanced = totalW === 100
                            return (
                              <div className="flex items-center gap-1.5">
                                <span className={'text-[10px] font-extrabold px-1.5 py-0.5 rounded-md border ' + (isBalanced ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200')}>
                                  {isBalanced ? '✓ 100%' : `${totalW}%`}
                                </span>
                                {!isBalanced && (
                                  <button
                                    type="button"
                                    onClick={() => autoBalanceRubricCrit(key)}
                                    className="text-[10px] text-indigo-600 hover:text-indigo-800 font-bold underline cursor-pointer"
                                    title="Auto-balance weights to strictly 100%"
                                  >
                                    Balance
                                  </button>
                                )}
                              </div>
                            )
                          })()}
                        </div>
                        <button onClick={() => addRubricCrit(key)}
                          className={'text-[10px] font-bold px-2 py-1 rounded-lg flex items-center gap-1 cursor-pointer ' + cls.badgeBg + ' ' + cls.text}>
                          <Plus size={10}/> Add
                        </button>
                      </div>
                      {(comp.rubricCriteria || []).length === 0 && (
                        <button onClick={() => updateComp(key, 'rubricCriteria', getDefaultCriteriaForComponent(key, comp))}
                          className="w-full text-xs text-gray-400 hover:text-indigo-600 py-1.5 border border-dashed border-gray-200 rounded-lg transition-colors cursor-pointer">
                          + Load default criteria (40/30/30)
                        </button>
                      )}
                      {(comp.rubricCriteria || []).map((cr, ci) => (
                        <div key={ci} className="flex items-center gap-2 bg-white rounded-lg p-2 border border-gray-100 shadow-2xs">
                          {isIDP ? (
                            <select
                              value={cr.co || ''}
                              onChange={e => updateRubricCrit(key, ci, 'co', e.target.value)}
                              className="px-2 py-1 bg-emerald-50 text-emerald-800 border border-emerald-300 rounded font-black text-xs focus:outline-none focus:ring-1 focus:ring-emerald-400 shrink-0 cursor-pointer"
                              title="Select Course Outcome (CO1 - CO12)"
                            >
                              <option value="">CO?</option>
                              {availableCOs.map(co => (
                                <option key={co} value={co}>{co}</option>
                              ))}
                            </select>
                          ) : (
                            cr.co && (
                              <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 border border-emerald-300 rounded font-extrabold text-[11px] shrink-0">
                                {cr.co}
                              </span>
                            )
                          )}
                          <input type="text" value={cr.name} placeholder="Criterion"
                            onChange={e => updateRubricCrit(key, ci, 'name', e.target.value)}
                            className="flex-1 px-2 py-1 text-xs font-semibold border border-gray-200 rounded focus:outline-none focus:ring-1 focus:ring-indigo-200"/>
                          <input type="number" min="0" max="100" value={cr.weight}
                            onChange={e => updateRubricCrit(key, ci, 'weight', e.target.value)}
                            className="w-12 px-1 py-1 text-xs font-bold border border-gray-200 rounded text-center focus:outline-none"/>
                          <span className="text-[10px] text-gray-400 font-bold">%</span>
                          <input type="number" min="0" max="100" value={cr.maxScore}
                            onChange={e => updateRubricCrit(key, ci, 'maxScore', e.target.value)}
                            className="w-12 px-1 py-1 text-xs font-bold border border-gray-200 rounded text-center focus:outline-none"/>
                          <span className="text-[10px] text-gray-400 font-bold">pts</span>
                          <button onClick={() => removeRubricCrit(key, ci)} className="text-gray-400 hover:text-red-600 p-1 rounded cursor-pointer transition-colors" title="Delete criterion">
                            <Trash2 size={12}/>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Action buttons */}
                  <div className="flex items-center justify-between gap-2 mt-auto pt-2.5 flex-wrap border-t border-gray-100">
                    {meta.hasQP && !meta.multiEval && (
                      <button onClick={() => handleOpenQP(key, null)}
                        className={'flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors hover:opacity-80 cursor-pointer ' + cls.border + ' ' + cls.text + ' ' + cls.bg}>
                        <FileText size={13}/>
                        {key === 'viva' ? 'Question Bank' : 'Open Q.Paper'}
                      </button>
                    )}
                    {meta.multiEval && (
                      <>
                        {!isIDP && (
                          <button onClick={() => handleOpenModal(key)}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border border-gray-200 text-gray-700 bg-gray-50 hover:bg-gray-100 transition-colors cursor-pointer">
                            <Calendar size={13}/>
                            {key === 'cpe' ? 'Evaluation Details' : 'Report Details'}
                          </button>
                        )}

                        <label className={'flex items-center gap-1.5 px-2.5 py-1 rounded-lg border transition-all cursor-pointer text-xs font-bold select-none ' + (comp.isCompleted ? 'bg-emerald-50 text-emerald-800 border-emerald-300 shadow-2xs' : 'bg-gray-50 text-gray-500 border-gray-200 hover:bg-gray-100')}>
                          <input
                            type="checkbox"
                            checked={Boolean(comp.isCompleted)}
                            onChange={e => {
                              const willCheck = e.target.checked
                              if (willCheck && !isIDP) {
                                const activeCount = Array.from({ length: numEvals }, (_, i) => i + 1)
                                  .filter(n => getEvalCO(key, n).isActive === true).length
                                if (activeCount < numEvals || activeCount === 0) {
                                  const itemType = key === 'labReport' ? 'reports' : 'sessions'
                                  const detailsBtn = key === 'labReport' ? 'Report Details' : 'Evaluation Details'
                                  triggerError(`Cannot mark as completed: All ${numEvals} ${itemType} must be active. Currently ${activeCount} of ${numEvals} are active. Open "${detailsBtn}" to activate all ${itemType} first.`, key, 8000)
                                  return
                                }
                              }
                              clearError()
                              updateComp(key, 'isCompleted', willCheck)
                            }}
                            className="rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                          />
                          <span>{comp.isCompleted ? (key === 'labReport' ? '✓ Reports Completed' : '✓ Completed') : 'Mark as Completed'}</span>
                        </label>
                      </>
                    )}
                  </div>
                </div>
              )}

              {!comp.isEnabled && (
                <div className="px-4 pb-4">
                  <p className="text-xs text-gray-400 italic">Disabled — toggle to enable this component</p>
                </div>
              )}
            </div>
          )
        }

        const visibleSections = isIDP ? [
          {
            id: 'primary',
            title: 'Project Evaluation Modules (CSE 301)',
            dotColor: 'bg-emerald-600',
            keys: ['cpe', 'labReport'],
            gridCls: 'grid-cols-1 lg:grid-cols-2'
          }
        ] : ASSESSMENT_SECTIONS

        return (
          <div className="space-y-6">
            {isIDP && (
              <div className="p-4 bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 border-2 border-emerald-300 rounded-2xl shadow-xs space-y-2">
                <div className="flex items-center gap-2">
                  <Award size={18} className="text-emerald-700" />
                  <span className="font-extrabold text-sm text-emerald-950">
                    Integrated Design Project (CSE 301) — Project Showcasing Framework
                  </span>
                  <span className="text-xs bg-emerald-200/70 text-emerald-900 font-bold px-2 py-0.5 rounded-full">
                    2.0 Credits • 12 Course Outcomes (CO1 - CO12)
                  </span>
                </div>
                <p className="text-xs text-emerald-800 leading-relaxed">
                  This course is uniquely evaluated via two specialized rubric modules: <strong>Project Proposal (50%)</strong> and <strong>Term Final Presentation (50%)</strong>. Standard continuous weekly lab evaluations, lab mids/finals, and other component marks are not applicable and are automatically disabled.
                </p>
              </div>
            )}
            {visibleSections.map(sec => {
              const isTargetSection = error && errorSection === sec.id

              return (
                <div key={sec.id} id={`section-${sec.id}`} className="transition-all scroll-mt-24">
                  <div className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${sec.dotColor}`}></span> {sec.title}
                  </div>

                  {/* Contextual section error alert */}
                  {isTargetSection && (
                    <div className="mb-3.5 flex items-center justify-between gap-3 p-3.5 bg-red-50 border-2 border-red-200 rounded-2xl text-red-800 shadow-xs animate-fadeIn">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <AlertCircle size={18} className="text-red-600 shrink-0" />
                        <span className="text-xs sm:text-sm font-bold leading-relaxed">{error}</span>
                      </div>
                      <button
                        type="button"
                        onClick={clearError}
                        className="text-red-500 hover:text-red-800 p-1 rounded-lg hover:bg-red-100 transition-colors cursor-pointer shrink-0"
                        title="Dismiss"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  )}

                  <div className={`grid ${sec.gridCls} gap-5`}>
                    {sec.keys.map(renderCard)}
                  </div>
                </div>
              )
            })}
          </div>
        )
      })()}

      {/* ── Per-Evaluation CO Mapping Modal (Rendered to body via createPortal for true fullscreen backdrop) ── */}
      {modalEvalKey && typeof document !== 'undefined' && createPortal(
        (() => {
          const key = modalEvalKey
          const meta = COMPONENT_META[key]
          const comp = getComp(key) || {}
          const cls = COLOR[meta.color] || COLOR.indigo
          const numEvals = comp.numEvaluations || 1
          const isRubric = comp.scoringMode === 'rubric'
          const firstCO = getEvalCO(key, 1).co || ''

          return (
            <div
              className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-6 bg-black/65 backdrop-blur-xs animate-fadeIn"
              onClick={handleRequestCloseModal}
            >
              <div
                className="bg-white rounded-2xl shadow-2xl border border-gray-200 max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden animate-scaleUp"
                onClick={e => e.stopPropagation()}
              >
                {/* Modal Header */}
                <div className={'px-6 py-4 flex items-center justify-between border-b ' + cls.bg + ' ' + cls.border}>
                  <div className="flex items-center gap-3">
                    <div className={'p-2.5 rounded-xl ' + cls.badgeBg + ' ' + cls.text}>
                      <Calendar size={20} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className={'text-lg font-extrabold ' + cls.text}>
                          {meta.fullLabel}
                        </h3>
                        <span className={'text-xs font-bold px-2 py-0.5 rounded-full ' + cls.badgeBg + ' ' + cls.text}>
                          {numEvals} {key === 'labReport' ? 'Reports Total' : 'Sessions Total'}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {key === 'labReport'
                          ? 'Configure date, mapped CO, active status, rubrics, and question papers for each report'
                          : 'Configure date, mapped CO, active status, rubrics, and question papers for each session'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Active All / Deactivate All Toolbar */}
                    <button
                      type="button"
                      onClick={() => handleSetAllActive(key, true)}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg text-xs font-bold transition-all shadow-2xs cursor-pointer"
                      title="Activate all sessions"
                    >
                      <CheckSquare size={13} />
                      Activate All
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetAllActive(key, false)}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-gray-100 text-gray-600 border border-gray-200 rounded-lg text-xs font-medium transition-all shadow-2xs cursor-pointer"
                      title="Deactivate all sessions"
                    >
                      Deactivate All
                    </button>
                    {firstCO && (
                      <button
                        type="button"
                        onClick={() => handleApplyCoToAll(key, firstCO)}
                        className={'flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-bold transition-all shadow-2xs cursor-pointer ' + cls.badgeBg + ' ' + cls.text + ' ' + cls.border}
                        title={'Apply ' + firstCO + ' to all sessions'}
                      >
                        Apply {firstCO} to All
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleRequestCloseModal}
                      className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-white rounded-xl transition-all cursor-pointer ml-1"
                      title="Close"
                    >
                      <X size={20} />
                    </button>
                  </div>
                </div>

                {/* Modal Body (Spacious, Table-like Row Cards) */}
                <div className="p-6 overflow-y-auto space-y-3 flex-1 bg-slate-50/50">
                  {Array.from({ length: numEvals }, (_, i) => i + 1).map(n => {
                    const ec = getEvalCO(key, n)
                    const label = getSessionLabel(key, n, true)
                    const hasCustom = ec.useCustomCriteria && (ec.rubricCriteria || []).length > 0
                    const isActive = ec.isActive === true

                    return (
                      <div
                        key={n}
                        className={'bg-white rounded-xl border p-3.5 transition-all shadow-xs hover:shadow-md ' + (isActive ? 'border-gray-200' : 'border-gray-200/60 opacity-80 bg-gray-50/30')}
                      >
                        <div className="flex items-center justify-between gap-3 flex-wrap">
                          {/* Label Badge */}
                          <div className="flex items-center gap-2.5 min-w-[150px]">
                            <span className={'text-xs font-extrabold px-3 py-1.5 rounded-lg flex items-center gap-1.5 ' + (isActive ? (cls.badgeBg + ' ' + cls.text) : 'bg-gray-100 text-gray-500')}>
                              <span className={'w-2 h-2 rounded-full ' + (isActive ? cls.headerBg : 'bg-gray-400')}></span>
                              {label}
                            </span>
                          </div>

                          {/* Date Field */}
                          <div className="flex items-center gap-1.5 bg-gray-50 px-3 py-1.5 rounded-lg border border-gray-200">
                            <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Date:</span>
                            <input
                              type="date"
                              value={ec.date ? ec.date.substring(0, 10) : ''}
                              onChange={e => updateEvalCO(key, n, 'date', e.target.value)}
                              className="text-xs bg-transparent focus:outline-none cursor-pointer font-medium text-gray-700"
                            />
                          </div>

                          {/* CO Dropdown */}
                          <div className="flex items-center gap-1.5 bg-gray-50 px-3 py-1.5 rounded-lg border border-gray-200">
                            <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">CO:</span>
                            <select
                              value={ec.co || ''}
                              onChange={e => updateEvalCO(key, n, 'co', e.target.value)}
                              className={'text-xs font-extrabold bg-transparent focus:outline-none cursor-pointer ' + (ec.co ? cls.text : 'text-gray-400')}
                            >
                              <option value="">— Select CO —</option>
                              {availableCOs.map(co => <option key={co} value={co}>{co}</option>)}
                            </select>
                          </div>

                          {/* Distinct Slate Question Paper Button */}
                          <button
                            type="button"
                            onClick={() => {
                              setModalEvalKey(null)
                              handleOpenQP(key, n)
                            }}
                            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-lg text-xs font-bold transition-all shadow-xs active:scale-95 cursor-pointer"
                            title={'Open Question Paper for ' + label}
                          >
                            <FileText size={13} className="text-slate-600" />
                            <span>Q.Paper</span>
                          </button>

                          {/* Rubric Mode Button */}
                          {isRubric && (
                            <button
                              type="button"
                              onClick={() => {
                                const willEnable = !ec.useCustomCriteria
                                if (willEnable) {
                                  const currentCr = ec.rubricCriteria || []
                                  const hasLegacy = currentCr.some(c => c.name === 'Problem Analysis' || c.name === 'Pseudo-code')
                                  if (currentCr.length === 0 || hasLegacy) {
                                    const fresh = getDefaultCriteriaForComponent(key, comp)
                                    updateEvalCO(key, n, 'rubricCriteria', fresh)
                                  }
                                }
                                updateEvalCO(key, n, 'useCustomCriteria', willEnable)
                              }}
                              className={'text-xs font-bold px-3 py-1.5 rounded-lg border transition-colors cursor-pointer ' + (hasCustom ? 'bg-teal-50 text-teal-700 border-teal-200 hover:bg-teal-100' : 'bg-gray-100 text-gray-600 border-gray-200 hover:bg-gray-200')}
                            >
                              {hasCustom ? '✎ Custom Rubric' : 'Use Default Rubric'}
                            </button>
                          )}

                          {/* Active Toggle Checkbox */}
                          <label className={'flex items-center gap-2 px-3 py-1.5 rounded-lg border cursor-pointer transition-colors ' + (isActive ? 'bg-emerald-50 border-emerald-300 text-emerald-800' : 'bg-gray-50 border-gray-200 text-gray-500 hover:bg-gray-100')}>
                            <input
                              type="checkbox"
                              checked={isActive}
                              onChange={e => {
                                const willBeActive = e.target.checked
                                updateEvalCO(key, n, 'isActive', willBeActive)
                                if (willBeActive) {
                                  if (!ec.date) {
                                    updateEvalCO(key, n, 'date', getTodayDateStr())
                                  }
                                  if (!ec.co) {
                                    updateEvalCO(key, n, 'co', getEffectiveDefaultCO(key))
                                  }
                                }
                              }}
                              className="rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                            />
                            <span className="text-xs font-bold">{isActive ? 'Active' : 'Inactive'}</span>
                          </label>

                          {/* Individual Session Delete Button */}
                          {numEvals > 1 && (
                            <button
                              type="button"
                              onClick={() => setSessionToDelete({ key, n, label })}
                              className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg border border-transparent hover:border-red-200 transition-all cursor-pointer"
                              title={`Delete ${label}`}
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>

                        {/* Custom Rubrics Section */}
                        {isRubric && ec.useCustomCriteria && (
                          <div className="mt-3 pt-3 border-t border-gray-100 space-y-2 bg-gray-50/70 p-3 rounded-xl border border-gray-200/60">
                            <div className="flex items-center justify-between mb-1">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-gray-700">Custom Criteria for {label}</span>
                                {(() => {
                                  const crList = ec.rubricCriteria || []
                                  if (crList.length === 0) return null
                                  const totalW = crList.reduce((s, c) => s + (Number(c.weight) || 0), 0)
                                  const isBalanced = totalW === 100
                                  return (
                                    <div className="flex items-center gap-1.5">
                                      <span className={'text-[10px] font-extrabold px-1.5 py-0.5 rounded-md border ' + (isBalanced ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200')}>
                                        {isBalanced ? '✓ 100%' : `${totalW}%`}
                                      </span>
                                      {!isBalanced && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const balanced = balanceCriteriaWeights(ec.rubricCriteria, comp?.maxMarks || 100)
                                            updateEvalCO(key, n, 'rubricCriteria', balanced)
                                          }}
                                          className="text-[10px] text-teal-700 hover:text-teal-900 font-bold underline cursor-pointer"
                                          title="Auto-balance weights to strictly 100%"
                                        >
                                          Balance
                                        </button>
                                      )}
                                    </div>
                                  )
                                })()}
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  const fresh = getDefaultCriteriaForComponent(key, comp)
                                  updateEvalCO(key, n, 'rubricCriteria', fresh)
                                }}
                                className="text-xs text-teal-700 hover:text-teal-900 font-semibold border border-dashed border-teal-300 rounded-lg px-2.5 py-1 bg-white hover:bg-teal-50 transition-colors cursor-pointer flex items-center gap-1 shadow-xs"
                                title="Reset this session's criteria to match current Default Rubric"
                              >
                                <RotateCcw size={11} />
                                <span>Reset to Default Rubric</span>
                              </button>
                            </div>
                            {(ec.rubricCriteria || []).map((cr, ci) => (
                              <div key={ci} className="flex items-center gap-2 bg-white border border-gray-200 rounded-lg p-2 shadow-xs">
                                <input
                                  type="text"
                                  value={cr.name}
                                  placeholder="Criterion name"
                                  onChange={e => {
                                    const u = smartUpdateCriterion(ec.rubricCriteria, ci, 'name', e.target.value, comp?.maxMarks || 100)
                                    updateEvalCO(key, n, 'rubricCriteria', u)
                                  }}
                                  className="flex-1 px-2 py-1 text-xs font-semibold border border-gray-200 rounded focus:outline-none"
                                />
                                <input
                                  type="number"
                                  min="0"
                                  max="100"
                                  value={cr.weight}
                                  onChange={e => {
                                    const u = smartUpdateCriterion(ec.rubricCriteria, ci, 'weight', e.target.value, comp?.maxMarks || 100)
                                    updateEvalCO(key, n, 'rubricCriteria', u)
                                  }}
                                  className="w-14 px-1 py-1 text-xs font-bold border border-gray-200 rounded text-center focus:outline-none"
                                />
                                <span className="text-xs text-gray-400 font-semibold">%</span>
                                <input
                                  type="number"
                                  min="0"
                                  max="100"
                                  value={cr.maxScore}
                                  onChange={e => {
                                    const u = smartUpdateCriterion(ec.rubricCriteria, ci, 'maxScore', e.target.value, comp?.maxMarks || 100)
                                    updateEvalCO(key, n, 'rubricCriteria', u)
                                  }}
                                  className="w-14 px-1 py-1 text-xs font-bold border border-gray-200 rounded text-center focus:outline-none"
                                />
                                <span className="text-xs text-gray-400 font-semibold">pts</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const u = smartRemoveCriterion(ec.rubricCriteria, ci, comp?.maxMarks || 100)
                                    updateEvalCO(key, n, 'rubricCriteria', u)
                                  }}
                                  className="text-red-400 hover:text-red-600 p-1 rounded cursor-pointer transition-colors"
                                  title="Delete criterion"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            ))}
                            <button
                              type="button"
                              onClick={() => {
                                const u = smartAddCriterion(ec.rubricCriteria, comp?.maxMarks || 100)
                                updateEvalCO(key, n, 'rubricCriteria', u)
                              }}
                              className="text-xs font-semibold text-gray-500 hover:text-gray-800 flex items-center gap-1 pt-1 cursor-pointer"
                            >
                              <Plus size={12} /> Add Criterion
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>

                {/* Modal Footer */}
                <div className="px-6 py-3.5 bg-gray-50 border-t border-gray-200 flex items-center justify-between flex-wrap gap-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleNextSession(key)}
                      className={'text-xs font-bold flex items-center gap-1.5 px-4 py-2 rounded-xl border transition-colors cursor-pointer shadow-2xs hover:opacity-90 ' + cls.border + ' ' + cls.text + ' ' + cls.bg}
                      title={key === 'labReport' ? 'Activate or create next report with today\'s date' : 'Activate or create next session with today\'s date'}
                    >
                      <Plus size={13}/>
                      <span>{key === 'labReport' ? 'Next Report' : 'Next Session'}</span>
                    </button>

                    <label className={'flex items-center gap-1.5 px-3 py-1.5 rounded-xl border transition-all cursor-pointer text-xs font-bold select-none ' + (comp.isCompleted ? 'bg-emerald-50 text-emerald-800 border-emerald-300 shadow-2xs' : 'bg-white text-gray-500 border-gray-300 hover:bg-gray-100')}>
                      <input
                        type="checkbox"
                        checked={Boolean(comp.isCompleted)}
                        onChange={e => {
                          const willCheck = e.target.checked
                          if (willCheck) {
                            const activeCount = Array.from({ length: numEvals }, (_, i) => i + 1)
                              .filter(n => getEvalCO(key, n).isActive === true).length
                            if (activeCount < numEvals || activeCount === 0) {
                              const itemType = key === 'labReport' ? 'reports' : 'sessions'
                              triggerError(`Cannot mark as completed: All ${numEvals} ${itemType} must be active. Currently ${activeCount} of ${numEvals} are active. Click "Activate All" first.`, key, 8000)
                              return
                            }
                          }
                          clearError()
                          updateComp(key, 'isCompleted', willCheck)
                        }}
                        className="rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                      />
                      <span>{comp.isCompleted ? (key === 'labReport' ? '✓ Reports Completed' : '✓ Evaluation Completed') : 'Mark as Completed'}</span>
                    </label>
                  </div>
                  <div className="flex items-center gap-3">
                    {error && (
                      <span className="text-xs text-red-600 font-bold flex items-center gap-1 max-w-md">
                        <AlertCircle size={14} className="shrink-0" />
                        {error}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={handleSaveAndCloseModal}
                      disabled={saving}
                      className="flex items-center gap-1.5 px-6 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow transition-all cursor-pointer"
                    >
                      {saving ? <Loader2 size={13} className="animate-spin" /> : null}
                      <span>Save & Close</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Delete Session Confirmation Dialog */}
              {sessionToDelete && (
                <div
                  className="fixed inset-0 z-[100000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-2xs animate-fadeIn"
                  onClick={() => !deletingSession && setSessionToDelete(null)}
                >
                  <div
                    className="bg-white rounded-2xl shadow-2xl border border-gray-200 max-w-md w-full p-6 space-y-4 animate-scaleUp"
                    onClick={e => e.stopPropagation()}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                        <Trash2 size={22} />
                      </div>
                      <div>
                        <h4 className="text-base font-extrabold text-gray-900">
                          Delete {sessionToDelete.label}?
                        </h4>
                        <p className="text-xs text-gray-500 mt-0.5">Permanent Deletion Confirmation</p>
                      </div>
                    </div>

                    <p className="text-xs text-gray-600 leading-relaxed bg-red-50/60 p-3 rounded-xl border border-red-100">
                      Are you sure you want to permanently delete <span className="font-bold text-red-700">{sessionToDelete.label}</span>? 
                      All student marks, configurations, rubrics, and question papers for this session will be <span className="font-bold text-red-700">permanently deleted from the database</span>.
                    </p>

                    <div className="flex items-center justify-end gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={() => setSessionToDelete(null)}
                        disabled={deletingSession}
                        className="px-4 py-2 text-xs font-bold text-gray-700 hover:bg-gray-100 rounded-xl transition-colors cursor-pointer border border-gray-200"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmDeleteSession}
                        disabled={deletingSession}
                        className="flex items-center gap-1.5 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold shadow transition-all cursor-pointer disabled:opacity-50"
                      >
                        {deletingSession ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                        <span>{deletingSession ? 'Deleting...' : 'Yes, Delete'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Unsaved Changes Confirmation Dialog */}
              {showUnsavedConfirm && (
                <div
                  className="fixed inset-0 z-[100000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-2xs animate-fadeIn"
                  onClick={() => setShowUnsavedConfirm(false)}
                >
                  <div
                    className="bg-white rounded-2xl shadow-2xl border border-gray-200 max-w-md w-full p-6 space-y-4 animate-scaleUp"
                    onClick={e => e.stopPropagation()}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                        <AlertCircle size={22} />
                      </div>
                      <div>
                        <h4 className="text-base font-extrabold text-gray-900">
                          Unsaved Changes
                        </h4>
                        <p className="text-xs text-gray-500 mt-0.5">Session settings have been modified</p>
                      </div>
                    </div>

                    <p className="text-xs text-gray-600 leading-relaxed bg-amber-50/60 p-3 rounded-xl border border-amber-100">
                      You have unsaved changes in this session configuration. Do you want to save them before closing, or discard your modifications?
                    </p>

                    <div className="flex items-center justify-end gap-2 pt-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setShowUnsavedConfirm(false)}
                        className="px-3.5 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors cursor-pointer border border-gray-200"
                      >
                        Keep Editing
                      </button>
                      <button
                        type="button"
                        onClick={handleDiscardAndClose}
                        className="px-3.5 py-2 text-xs font-bold text-red-600 hover:bg-red-50 rounded-xl transition-colors cursor-pointer border border-red-200"
                      >
                        Discard Changes
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveAndCloseModal}
                        disabled={saving}
                        className="flex items-center gap-1.5 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold shadow transition-all cursor-pointer"
                      >
                        {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                        <span>Save & Close</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )
        })(),
        document.body
      )}

      {/* ── Mid Term vs Quiz Conflict Modal ── */}
      {midQuizConflictModal && typeof document !== 'undefined' && createPortal(
        (() => {
          const incomingMeta = COMPONENT_META[midQuizConflictModal.incomingKey] || {}
          const activeMeta = COMPONENT_META[midQuizConflictModal.activeKey] || {}

          return (
            <div
              className="fixed inset-0 z-[100000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-2xs animate-fadeIn"
              onClick={() => setMidQuizConflictModal(null)}
            >
              <div
                className="bg-white rounded-2xl shadow-2xl border border-gray-200 max-w-lg w-full p-6 space-y-4 animate-scaleUp"
                onClick={e => e.stopPropagation()}
              >
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                    <BookOpen size={24} />
                  </div>
                  <div>
                    <h4 className="text-base font-extrabold text-gray-900">
                      Mid Term Exam &amp; Quiz Test Selection
                    </h4>
                    <p className="text-xs text-gray-500 mt-0.5">Assessment Evaluation Strategy</p>
                  </div>
                </div>

                <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-4 text-xs text-amber-900 space-y-2 leading-relaxed">
                  <p className="font-bold">
                    Normally, sessional and lab courses take either a Mid Term Exam (20 Marks) or a Quiz Test (20 Marks), but not both.
                  </p>
                  <p className="text-amber-800">
                    You already have <span className="font-extrabold text-amber-950 underline">{activeMeta.fullLabel}</span> active. Would you like to switch to <span className="font-extrabold text-amber-950 underline">{incomingMeta.fullLabel}</span>, or do you specifically want to take both?
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setMidQuizConflictModal(null)}
                    className="px-4 py-2.5 text-xs font-bold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors cursor-pointer border border-gray-200 text-center"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleResolveMidQuizConflict('both')}
                    className="px-4 py-2.5 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-xl transition-colors cursor-pointer border border-indigo-200 text-center"
                  >
                    Take Both
                  </button>
                  <button
                    type="button"
                    onClick={() => handleResolveMidQuizConflict('switch')}
                    className="px-5 py-2.5 text-xs font-extrabold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl shadow transition-all cursor-pointer text-center"
                  >
                    Switch to {incomingMeta.label}
                  </button>
                </div>
              </div>
            </div>
          )
        })(),
        document.body
      )}

      {/* ── Component Disabling with Student Marks Confirmation Dialog ── */}
      {disableCompModal && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[100000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-2xs animate-fadeIn"
          onClick={() => !deletingCompMarks && setDisableCompModal(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-gray-200 max-w-md w-full p-6 space-y-4 animate-scaleUp"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <Trash2 size={24} />
              </div>
              <div>
                <h4 className="text-base font-extrabold text-gray-900">
                  Disable {disableCompModal.meta.fullLabel}?
                </h4>
                <p className="text-xs font-semibold text-red-600 mt-0.5">Warning: Student Marks Found</p>
              </div>
            </div>

            <div className="p-4 bg-red-50/80 border border-red-200 rounded-xl space-y-2 text-xs text-red-800 leading-relaxed">
              <p className="font-bold text-red-900">
                ⚠️ {disableCompModal.count} student(s) currently have marks entered for {disableCompModal.meta.fullLabel}.
              </p>
              <p>
                If you disable this component, <strong>all student marks for this assessment will be permanently deleted from the database</strong> and this column will be completely removed from the Marksheet and Student Table.
              </p>
            </div>

            <p className="text-xs text-gray-500">
              Are you sure you want to disable this component and erase its marks? This action cannot be undone.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setDisableCompModal(null)}
                disabled={deletingCompMarks}
                className="px-4 py-2 border border-gray-300 hover:bg-gray-100 text-gray-700 text-xs font-bold rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDisableComp}
                disabled={deletingCompMarks}
                className="flex items-center gap-1.5 px-5 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl shadow transition-colors cursor-pointer disabled:opacity-50"
              >
                {deletingCompMarks ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                <span>{deletingCompMarks ? 'Deleting Marks...' : 'Yes, Disable & Delete Marks'}</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── Transfer / Convert Marks Modal ── */}
      {transferModal && typeof document !== 'undefined' && createPortal(
        (() => {
          const sourceKey = transferModal.sourceKey
          const targetKey = transferModal.targetKey
          const sourceMeta = COMPONENT_META[sourceKey] || { fullLabel: sourceKey, label: sourceKey, icon: Award }
          const targetMeta = COMPONENT_META[targetKey] || { fullLabel: targetKey, label: targetKey, icon: CheckSquare }
          const sourceComp = getComp(sourceKey) || {}
          const marksCount = getStudentMarksCountForComp(sourceKey)
          const disabledTargets = TRANSFER_ELIGIBLE_KEYS.filter(k => k !== sourceKey && !getComp(k)?.isEnabled)
          const SourceIcon = sourceMeta.icon || Award
          const TargetIcon = targetMeta.icon || CheckSquare

          return (
            <div
              className="fixed inset-0 z-[100000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-2xs animate-fadeIn"
              onClick={() => !transferringMarks && setTransferModal(null)}
            >
              <div
                className="bg-white rounded-3xl shadow-2xl border border-gray-200 max-w-lg w-full p-6 space-y-5 animate-scaleUp overflow-hidden"
                onClick={e => e.stopPropagation()}
              >
                {/* Header */}
                <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center shrink-0 shadow-2xs">
                      <ArrowRightLeft size={20} />
                    </div>
                    <div>
                      <h4 className="text-base font-extrabold text-gray-900 tracking-tight">
                        Transfer / Convert Assessment Marks
                      </h4>
                      <p className="text-xs text-gray-500 font-medium mt-0.5">
                        Seamlessly migrate marks between continuous assessments
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => !transferringMarks && setTransferModal(null)}
                    className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-xl transition-colors cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>

                {/* Source & Destination Visualizer Card */}
                <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center relative">
                    {/* Source Box */}
                    <div className="bg-white border border-indigo-200 rounded-xl p-3 shadow-2xs space-y-1">
                      <span className="text-[10px] uppercase font-bold tracking-wider text-indigo-600">Source (Current)</span>
                      <div className="flex items-center gap-2">
                        <SourceIcon size={16} className="text-indigo-600 shrink-0" />
                        <span className="font-extrabold text-xs text-gray-900 truncate">{sourceMeta.fullLabel}</span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-gray-600 pt-0.5 font-medium">
                        <span>Max: <strong className="text-gray-900">{sourceComp.maxMarks || 10}</strong></span>
                        {sourceKey !== 'attendance' && (
                          <span className="px-1.5 py-0.2 bg-indigo-50 text-indigo-700 rounded font-bold text-[10px]">
                            {sourceComp.co || 'No CO'}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Target Box */}
                    <div className="bg-white border border-emerald-200 rounded-xl p-3 shadow-2xs space-y-1">
                      <span className="text-[10px] uppercase font-bold tracking-wider text-emerald-600">Target (New)</span>
                      <div className="flex items-center gap-2">
                        <TargetIcon size={16} className="text-emerald-600 shrink-0" />
                        <span className="font-extrabold text-xs text-gray-900 truncate">
                          {targetKey ? targetMeta.fullLabel : 'Select Target'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-gray-600 pt-0.5 font-medium">
                        <span>Max: <strong className="text-gray-900">{transferModal.targetMaxMarks || 10}</strong></span>
                        <span className="px-1.5 py-0.2 bg-emerald-50 text-emerald-700 rounded font-bold text-[10px]">
                          {targetKey === 'attendance' ? 'No CO' : (transferModal.targetCO || 'CO1')}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Marks info note */}
                  <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-50 border border-amber-200/80 rounded-xl text-amber-900 text-xs">
                    <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                    <span><strong>{marksCount} student(s)</strong> have marks that will be automatically transferred.</span>
                  </div>
                </div>

                {/* Form Controls */}
                <div className="space-y-4 text-xs">
                  {/* Target Component Dropdown */}
                  <div className="space-y-1.5">
                    <label className="font-bold text-gray-700">Select Target Assessment Component:</label>
                    {disabledTargets.length > 0 ? (
                      <select
                        value={targetKey}
                        onChange={e => {
                          const newTarget = e.target.value
                          setTransferModal(prev => ({
                            ...prev,
                            targetKey: newTarget,
                            targetCO: newTarget === 'attendance' ? '' : (prev.targetCO || sourceComp.co || availableCOs[0] || 'CO1')
                          }))
                        }}
                        className="w-full px-3 py-2 bg-white border border-gray-300 rounded-xl font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
                      >
                        {disabledTargets.map(k => {
                          const m = COMPONENT_META[k] || { fullLabel: k }
                          return (
                            <option key={k} value={k}>
                              {m.fullLabel} (Currently Disabled)
                            </option>
                          )
                        })}
                      </select>
                    ) : (
                      <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 font-semibold">
                        All other eligible components are currently enabled. Please disable an assessment first to transfer marks into it.
                      </div>
                    )}
                  </div>

                  {/* CO Selection & Max Marks */}
                  {targetKey && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      {/* Target CO */}
                      <div className="space-y-1.5">
                        <label className="font-bold text-gray-700">Target Course Outcome (CO):</label>
                        {targetKey === 'attendance' ? (
                          <div className="px-3 py-2 bg-gray-100 border border-gray-200 rounded-xl text-gray-500 font-semibold text-xs">
                            Attendance has no CO
                          </div>
                        ) : (
                          <select
                            value={transferModal.targetCO || ''}
                            onChange={e => setTransferModal(prev => ({ ...prev, targetCO: e.target.value }))}
                            className="w-full px-3 py-2 bg-white border border-gray-300 rounded-xl font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
                          >
                            {availableCOs.map(co => (
                              <option key={co} value={co}>{co}</option>
                            ))}
                          </select>
                        )}
                      </div>

                      {/* Target Max Marks */}
                      <div className="space-y-1.5">
                        <label className="font-bold text-gray-700">Target Max Marks:</label>
                        <input
                          type="number"
                          min="1"
                          max="100"
                          value={transferModal.targetMaxMarks ?? 10}
                          onChange={e => {
                            const val = e.target.value === '' ? '' : Math.max(1, Number(e.target.value) || 10)
                            setTransferModal(prev => ({ ...prev, targetMaxMarks: val }))
                          }}
                          className="w-full px-3 py-2 bg-white border border-gray-300 rounded-xl font-extrabold text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
                        />
                      </div>
                    </div>
                  )}

                  {/* Scaling Mode / Percentage scaling note */}
                  {targetKey && (() => {
                    const sMax = Number(sourceComp.maxMarks) || 10
                    const tMax = Number(transferModal.targetMaxMarks) || sMax
                    const sampleScore = Math.min(8, sMax)
                    const samplePct = sMax > 0 ? Math.round((sampleScore / sMax) * 100) : 0
                    const scaledSample = sMax > 0 ? Math.round(((sampleScore / sMax) * tMax) * 10) / 10 : 0
                    const currentEnabledSum = (config?.components || []).filter(c => c.isEnabled).reduce((s, c) => s + (Number(c.maxMarks) || 0), 0)
                    const newTotalAllocation = currentEnabledSum - sMax + tMax

                    return (
                      <div className="space-y-2">
                        {tMax === sMax ? (
                          <div className="flex items-center gap-2 px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 text-xs">
                            <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                            <span><strong>Direct 1:1 Transfer:</strong> Both components are {tMax} Marks. Student marks will transfer directly without scaling.</span>
                          </div>
                        ) : (
                          <div className="p-3 bg-indigo-50/80 border border-indigo-200 rounded-xl space-y-1.5 text-xs text-indigo-950">
                            <div className="flex items-center gap-2 font-bold text-indigo-900">
                              <span className="w-2 h-2 rounded-full bg-indigo-600 shrink-0" />
                              <span>Automatic Proportional Percentage Scaling</span>
                            </div>
                            <p className="text-[11px] text-indigo-800 leading-relaxed">
                              Student marks are automatically scaled to strictly preserve their original percentage.
                              <br />
                              <span className="inline-block mt-1 font-semibold text-indigo-900 bg-white/90 px-2 py-0.5 rounded border border-indigo-200 shadow-2xs">
                                Example: A student with {sampleScore}/{sMax} ({samplePct}%) will automatically receive <strong>{scaledSample}/{tMax}</strong> ({samplePct}%).
                              </span>
                            </p>
                          </div>
                        )}

                        {newTotalAllocation !== 100 && (
                          <div className="flex items-center gap-2 px-3 py-2 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-xs">
                            <AlertCircle size={15} className="text-amber-600 shrink-0" />
                            <span>
                              <strong>Total Course Allocation:</strong> Will become <strong>{newTotalAllocation}/100</strong>. (Standard course total is 100 Marks. You can adjust other component marks afterwards if needed).
                            </span>
                          </div>
                        )}
                      </div>
                    )
                  })()}

                  {/* Outcome summary */}
                  <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 text-[11px] text-gray-600 space-y-1 leading-relaxed">
                    <p className="font-bold text-gray-800">What happens after confirmation?</p>
                    <ul className="list-disc pl-4 space-y-0.5">
                      <li><strong>{sourceMeta.fullLabel}</strong> will be disabled (0 Marks).</li>
                      <li><strong>{targetMeta.fullLabel}</strong> will be activated ({transferModal.targetMaxMarks || 10} Marks).</li>
                      <li>Student marks are migrated instantly; Marksheet &amp; Attainments update automatically.</li>
                    </ul>
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="flex items-center justify-end gap-3 pt-2 border-t border-gray-100">
                  <button
                    type="button"
                    onClick={() => setTransferModal(null)}
                    disabled={transferringMarks}
                    className="px-4 py-2 border border-gray-300 hover:bg-gray-100 text-gray-700 text-xs font-bold rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmTransferMarks}
                    disabled={transferringMarks || !targetKey || disabledTargets.length === 0}
                    className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {transferringMarks ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <ArrowRightLeft size={14} />
                    )}
                    <span>{transferringMarks ? 'Transferring Marks...' : 'Confirm & Transfer Marks'}</span>
                  </button>
                </div>
              </div>
            </div>
          )
        })(),
        document.body
      )}
    </div>
  )
}
