import { useState, useEffect, useMemo, useCallback, useRef, lazy, Suspense } from 'react'
import { createPortal } from 'react-dom'
import { apiService } from '../../services/apiService'
import { useAuth } from '../../context/AuthContext'
import {
  BookOpen,
  Users,
  ClipboardList,
  FolderOpen,
  CheckSquare,
  Network,
  Award,
  BarChart3,
  ArrowLeft,
  Plus,
  Trash2,
  Edit,
  ExternalLink,
  ChevronRight,
  Save,
  Loader2,
  Copy,
  Eye,
  FileDown,
  Printer,
  Download,
  AlertCircle,
  AlertTriangle,
  MessageSquare,
  Calendar,
  Bell,
  CheckCircle2,
  Maximize2,
  Minimize2,
  User,
  GraduationCap,
  Layers,
  History,
  Clock,
  CheckCircle,
  XCircle,
  X,
  ChevronUp,
  ChevronDown,
  Target,
  FlaskConical,
  FileText,
  ClipboardCheck,
  PenLine,
  LayoutList,
  ArrowRightLeft,
  Presentation,
  HelpCircle,
  FileSpreadsheet,
  FolderGit2
} from 'lucide-react'
import ErrorBoundary from '../ErrorBoundary'
export const preloadQuestionPaperEditor = () => {
  import('../marks/QuestionPaperEditor').catch(() => {})
  import('../lab/LabQuestionPaperEditor').catch(() => {})
}

// Eagerly preload ALL lazy tab chunks in the background after a short idle delay.
// This eliminates "Loading..." on first tab click for every tab.
export const preloadAllTabChunks = () => {
  const idleOrTimeout = typeof requestIdleCallback !== 'undefined'
    ? (cb) => requestIdleCallback(cb, { timeout: 3000 })
    : (cb) => setTimeout(cb, 1500)
  idleOrTimeout(() => {
    import('../reports/ComprehensiveReports').catch(() => {})
    import('../survey/CourseSurvey').catch(() => {})
    import('../reports/PORecommendationMatrix').catch(() => {})
    import('../lab/LabAssessmentSetup').catch(() => {})
    import('../lab/LabCPEEntry').catch(() => {})
    import('../lab/LabReportEntry').catch(() => {})
    import('../lab/LabOtherMarksEntry').catch(() => {})
    import('../lab/LabMarksheet').catch(() => {})
    import('../lab/LabStudentTable').catch(() => {})
    import('../lab/ProjectGroupManagement').catch(() => {})
    import('../marks/QuestionPaperEditor').catch(() => {})
    import('../lab/LabQuestionPaperEditor').catch(() => {})
  })
}
const QuestionPaperEditor = lazy(async () => {
  try {
    return await import('../marks/QuestionPaperEditor')
  } catch (err) {
    console.warn('Initial QuestionPaperEditor chunk load failed, retrying in 800ms...', err)
    await new Promise(r => setTimeout(r, 800))
    return await import('../marks/QuestionPaperEditor')
  }
})
const LabQuestionPaperEditor = lazy(async () => {
  try {
    return await import('../lab/LabQuestionPaperEditor')
  } catch (err) {
    console.warn('Initial LabQuestionPaperEditor chunk load failed, retrying in 800ms...', err)
    await new Promise(r => setTimeout(r, 800))
    return await import('../lab/LabQuestionPaperEditor')
  }
})
const ComprehensiveReports = lazy(() => import('../reports/ComprehensiveReports'))
const CourseSurvey = lazy(() => import('../survey/CourseSurvey'))
const PORecommendationMatrix = lazy(() => import('../reports/PORecommendationMatrix'))
const LabAssessmentSetup = lazy(() => import('../lab/LabAssessmentSetup'))
const LabCPEEntry = lazy(() => import('../lab/LabCPEEntry'))
const LabReportEntry = lazy(() => import('../lab/LabReportEntry'))
const LabOtherMarksEntry = lazy(() => import('../lab/LabOtherMarksEntry'))
const LabMarksheet = lazy(() => import('../lab/LabMarksheet'))
const LabStudentTable = lazy(() => import('../lab/LabStudentTable'))
const ProjectGroupManagement = lazy(() => import('../lab/ProjectGroupManagement'))
import { calculateAllAttainments } from '../../utils/comprehensiveCalculations'
import ReferenceNotesModal from './ReferenceNotesModal'
import { getNotesStatus, getNormalizedCourseKey, getCachedNotesStatus } from '../../services/notesApi'
import { useMLServiceWakeup } from '../../hooks/useMLServiceWakeup'
import { exportStudentTableToExcel } from '../../utils/studentTableExcelExporter'

const PO_NAMES = {
  PO1: 'Engineering knowledge',
  PO2: 'Problem analysis',
  PO3: 'Design/development of solutions',
  PO4: 'Investigation',
  PO5: 'Modern tool usage',
  PO6: 'The engineer and society',
  PO7: 'Environment & sustainability',
  PO8: 'Ethics',
  PO9: 'Individual work and teamwork',
  PO10: 'Communication',
  PO11: 'Project management and finance',
  PO12: 'Life-long learning',
}

const PO_COLORS = {
  PO1: 'bg-orange-200',
  PO2: 'bg-purple-200',
  PO3: 'bg-green-700',
  PO4: 'bg-orange-300',
  PO5: 'bg-purple-700',
  PO6: 'bg-blue-700',
  PO7: 'bg-green-300',
  PO8: 'bg-red-200',
  PO9: 'bg-teal-200',
  PO10: 'bg-orange-500',
  PO11: 'bg-blue-200',
  PO12: 'bg-purple-800',
}

const PO_TEXT_COLORS = {
  PO1: 'text-gray-800',
  PO2: 'text-gray-800',
  PO3: 'text-white',
  PO4: 'text-gray-800',
  PO5: 'text-white',
  PO6: 'text-white',
  PO7: 'text-gray-800',
  PO8: 'text-gray-800',
  PO9: 'text-gray-800',
  PO10: 'text-white',
  PO11: 'text-gray-800',
  PO12: 'text-white',
}

export const isDirectMarksAssessment = (a) => {
  if (!a) return false
  if (a._labContext) return false // Lab assessments manage their own QP eligibility
  const type = (a.type || '').toLowerCase().trim()
  const name = (a.name || '').toLowerCase().trim()
  const directTypes = ['attendance', 'performance', 'participation']
  return directTypes.includes(type) ||
    directTypes.some(t => type.includes(t) || name.includes(t))
}

export const parseLabPaperId = (paperId) => {
  if (!paperId) return null
  const LAB_META = {
    cpe:           { fullLabel: 'Continuous Performance Evaluation' },
    labReport:     { fullLabel: 'Lab Report' },
    labFinal:      { fullLabel: 'Lab Final Exam' },
    midTerm:       { fullLabel: 'Mid Term Exam' },
    quiz:          { fullLabel: 'Quiz Test' },
    viva:          { fullLabel: 'Viva-Voce' },
    presentation:  { fullLabel: 'Presentation' },
    attendance:    { fullLabel: 'Attendance' },
    assignment:    { fullLabel: 'Assignment' },
    project:       { fullLabel: 'Project / Thesis' },
    projectReport: { fullLabel: 'Project / Thesis Report' },
  }
  for (const k of ['labReport', 'labFinal', 'midTerm', 'quiz', 'midQuiz', 'cpe', 'viva', 'presentation', 'assignment', 'project', 'projectReport', 'attendance']) {
    if (paperId.startsWith(k + '_')) {
      const rest = paperId.slice(k.length + 1)
      const evalMatch = rest.match(/^eval(\d+)_(.*)$/)
      const evalNum = evalMatch ? parseInt(evalMatch[1], 10) : null
      const meta = LAB_META[k] || { fullLabel: k }
      let displayName = meta.fullLabel
      if (evalNum) {
        const padStr = String(evalNum).padStart(2, '0')
        if (k === 'labReport') displayName = `Lab Report ${padStr}`
        else if (k === 'cpe') displayName = `Evaluation ${padStr}`
        else displayName = `${meta.fullLabel} ${padStr}`
      }
      return {
        _id: paperId,
        name: displayName,
        type: k === 'viva' ? 'viva' : k === 'labFinal' ? 'labFinal' : k === 'midQuiz' ? 'midQuiz' : 'labReport',
        totalMarks: 0,
        maxMarks: 0,
        _labContext: {
          componentKey: k,
          evalNum: evalNum,
          isVivaBank: k === 'viva',
        }
      }
    }
  }
  return null
}

const getQBankGroupName = (paper, isSessional = false) => {
  if (!paper || isDirectMarksAssessment(paper?.assessment)) return null
  const isLab = isSessional || Boolean(paper?.isLabPaper) || Boolean(paper?.componentKey) || Boolean(paper?.assessment?._labContext)
  const name = paper?.assessment?.name || ''
  const type = (paper?.componentKey || paper?.assessment?.type || '').toLowerCase().trim()

  // Sessional / Lab components
  if (type === 'cpe' || /^evaluation\s*\d+/i.test(name) || name.toLowerCase().includes('continuous performance') || name.toLowerCase() === 'cpe') {
    return 'Continuous Performance Evaluation'
  }
  if (type === 'labreport' || /^lab\s*report\s*\d+/i.test(name) || name.toLowerCase().includes('lab report')) {
    return 'Lab Report'
  }
  if (type === 'labfinal' || name.toLowerCase().includes('lab final')) {
    return 'Lab Final Exam'
  }
  if (isLab && (type === 'midquiz' || type === 'midterm' || name.toLowerCase().includes('mid'))) {
    return 'Lab Mid Exam'
  }
  if (type === 'midquiz' || type === 'midterm' || name.toLowerCase().includes('mid term') || name.toLowerCase().includes('midterm')) {
    return isLab ? 'Lab Mid Exam' : 'Mid Term Exam'
  }
  if (type === 'quiz' || name.toLowerCase().includes('quiz')) {
    return 'Quiz Test'
  }
  if (type === 'presentation' || name.toLowerCase().includes('presentation')) {
    return 'Presentation'
  }
  if (type === 'assignment' || /^assignment[- ]?\d+/i.test(name)) {
    return 'Assignment'
  }
  if (type === 'projectreport' || name.toLowerCase().includes('project report')) {
    return 'Project / Thesis Report'
  }
  if (type === 'project' || name.toLowerCase().includes('project')) {
    return 'Project / Thesis'
  }

  // Theory Final
  if (name.toLowerCase() === 'final' || type === 'final' || type === 'termfinal') {
    return isLab ? 'Lab Final Exam' : 'Final'
  }

  // Theory CTs
  if (/^ct[- ]?\d+/i.test(name) || name.toLowerCase() === 'cts' || type === 'cts') {
    return 'CTs'
  }
  return name
}

const getQBankSessionName = (paper) => {
  const sem = paper?.courseOffering?.semester
  if (!sem) return ''
  const name = sem.semesterName || ''
  const year = sem.academicYear || paper.courseOffering?.academicYear || ''
  if (year && !name.includes(String(year))) {
    return `${name} ${year}`
  }
  return name
}

const isExtraCT = (a) => Boolean(a && (a.isExtraCT || (a.name && a.name.toLowerCase().startsWith('extra ct'))))

const isMatchingExtraCT = (extra, stdCT) => {
  if (!isExtraCT(extra)) return false
  const stdId = stdCT._id ? stdCT._id.toString() : (stdCT.id ? stdCT.id.toString() : '')
  if (extra.parentCTId && stdId && extra.parentCTId.toString() === stdId) return true
  if (extra.parentCTName && stdCT.name && extra.parentCTName.trim().toLowerCase() === stdCT.name.trim().toLowerCase()) return true
  if (!extra.parentCTId && !extra.parentCTName && extra.co && stdCT.co && extra.co !== 'NONE' && extra.co === stdCT.co) return true
  return false
}

// Helper to resolve the target CT name that an Extra CT was created to improve/replace
const getTargetCTName = (extraAsmt, standardCTs = []) => {
  if (!extraAsmt) return 'CT-2'
  if (extraAsmt.parentCTName) {
    return extraAsmt.parentCTName.replace(/^\(|\)$/g, '').trim()
  }
  if (extraAsmt.parentCTId) {
    const parent = standardCTs.find(s => 
      (s._id && s._id.toString() === extraAsmt.parentCTId.toString()) ||
      (s.id && s.id.toString() === extraAsmt.parentCTId.toString())
    )
    if (parent?.name) return parent.name.replace(/^\(|\)$/g, '').trim()
  }
  if (extraAsmt.name) {
    const match = extraAsmt.name.match(/\((?:for\s+)?(CT-?\s*\d+)\)/i) || extraAsmt.name.match(/\(([^)]+)\)/)
    if (match && match[1]) {
      const candidate = match[1].replace(/^for\s+/i, '').trim()
      const found = standardCTs.find(s => s.name && s.name.trim().toLowerCase() === candidate.toLowerCase())
      if (found?.name) return found.name.replace(/^\(|\)$/g, '').trim()
      if (/^CT-?\s*\d+/i.test(candidate)) return candidate
    }
  }
  const matched = standardCTs.find(s => isMatchingExtraCT(extraAsmt, s))
  if (matched?.name) return matched.name.replace(/^\(|\)$/g, '').trim()

  if (extraAsmt.co && extraAsmt.co !== 'NONE') {
    const byCO = standardCTs.find(s => s.co === extraAsmt.co)
    if (byCO?.name) return byCO.name.replace(/^\(|\)$/g, '').trim()
  }

  return 'CT-2'
}

const sanitizeActivityMsg = (msg, isIDPCheck) => {
  if (!msg || typeof msg !== 'string') return msg || 'Activity recorded'
  if (!isIDPCheck) return msg
  return msg
    .replace(/\bCPE\s*\([^\)]*Evaluation[^\)]*\)/gi, 'Project Proposal')
    .replace(/\bLab\s*Report\s*\([^\)]*Report[^\)]*\)/gi, 'Term Final Presentation')
    .replace(/\bCPE\b/gi, 'Project Proposal')
    .replace(/\bLab\s*Report\b/gi, 'Term Final Presentation')
    .replace(/\s*\(Evaluation\s*\d+\)/gi, '')
    .replace(/\s*\(Report\s*\d+\)/gi, '')
    .replace(/\bEvaluation\s*\d+\b/gi, 'Project Proposal')
    .replace(/\bReport\s*\d+\b/gi, 'Term Final Presentation')
    .trim()
}

export default function TeacherDashboard({ offering: propOffering, onBackToDashboard, user }) {
  const { setIsEditingActive } = useAuth()
  const [offering, setOffering] = useState(propOffering)

  // Preload all lazy tab chunks in the background right after mount
  useEffect(() => {
    preloadAllTabChunks()
  }, [])

  useEffect(() => {
    setOffering(propOffering)
  }, [propOffering])

  const isSessional = offering?.course?.courseType === 'sessional'
  const isIDP = Boolean(
    (offering?.course?.courseCode || '').replace(/\s+/g, '').toUpperCase() === 'CSE301' ||
    (offering?.course?.courseName || '').toLowerCase().includes('integrated design project') ||
    (offering?.course?.courseTitle || '').toLowerCase().includes('integrated design project')
  )

  const [activeTab, setActiveTab] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const urlTab = params.get('tab');
    if (urlTab) return urlTab;
    return localStorage.getItem("teacherActiveTab") || "overview";
  });

  useEffect(() => {
    if (activeTab) {
      localStorage.setItem("teacherActiveTab", activeTab);
    }
  }, [activeTab]);

  const [students, setStudents] = useState([])
  const [assessments, setAssessments] = useState([])
  const [labAssessmentConfig, setLabAssessmentConfig] = useState(null) // For sessional courses
  const [labEvalCOs, setLabEvalCOs] = useState([]) // For sessional evaluation sessions & CO mappings
  const [labStudentMarks, setLabStudentMarks] = useState([]) // For sessional student marks
  const [sessionalStudentCOs, setSessionalStudentCOs] = useState({}) // Per-student CO% for heatmap
  const [sessionalStudentPOs, setSessionalStudentPOs] = useState({}) // Per-student PO% for heatmap
  const [reportsDataVersion, setReportsDataVersion] = useState(0) // Increments to force ComprehensiveReports remount after marks save
  const [qBankPapers, setQBankPapers] = useState([])
  const [activeAssessmentForPaper, setActiveAssessmentForPaper] = useState(null)
  const [updatingCOAssessmentId, setUpdatingCOAssessmentId] = useState(null)
  const [selectedLabOtherCompKey, setSelectedLabOtherCompKey] = useState('')

  const refreshDashboardData = useCallback(async () => {
    const offId = offering?._id || propOffering?._id
    if (!offId) return
    try {
      const actRes = await apiService.getRecentActivities(offId)
      if (actRes?.activities) {
        const formattedActs = actRes.activities.map(act => {
          const actId = act._id || act.id || Math.random().toString(36).substr(2, 9)
          const dateVal = act.createdAt ? new Date(act.createdAt) : new Date()
          const diffMs = Date.now() - dateVal.getTime()
          const diffMins = Math.floor(diffMs / 60000)
          const diffHours = Math.floor(diffMins / 60)
          const diffDays = Math.floor(diffHours / 24)

          let relativeTime = 'Just now'
          if (diffDays > 0) relativeTime = `${diffDays} day${diffDays > 1 ? 's' : ''} ago`
          else if (diffHours > 0) relativeTime = `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`
          else if (diffMins > 0) relativeTime = `${diffMins} min${diffMins > 1 ? 's' : ''} ago`

          const message = sanitizeActivityMsg(act.description || act.msg || act.action || 'Activity recorded', isIDP)
          return {
            ...act,
            _id: actId,
            id: actId,
            msg: message,
            description: message,
            time: relativeTime,
            relativeTime,
            createdAt: act.createdAt || new Date().toISOString(),
            action: act.action || 'Activity'
          }
        })
        setActivities(formattedActs)
      }

      const isSessionalCourse = offering?.course?.courseType === 'sessional'
      if (isSessionalCourse) {
        const [marksRes, cfgRes, evalRes, coRes] = await Promise.allSettled([
          apiService.getLabMarks(offId),
          apiService.getLabConfig(offId),
          apiService.getLabEvaluationCO(offId),
          apiService.getLabStudentCOData(offId)
        ])
        if (marksRes.status === 'fulfilled' && marksRes.value?.marks) {
          setLabStudentMarks(marksRes.value.marks)
        }
        if (cfgRes.status === 'fulfilled' && cfgRes.value?.config) {
          setLabAssessmentConfig(cfgRes.value.config)
        }
        if (evalRes.status === 'fulfilled' && evalRes.value?.mappings) {
          setLabEvalCOs(evalRes.value.mappings)
        }
        if (coRes.status === 'fulfilled') {
          if (coRes.value?.studentCOs) setSessionalStudentCOs(coRes.value.studentCOs)
          if (coRes.value?.studentPOs) setSessionalStudentPOs(coRes.value.studentPOs)
        }
      }
      setReportsDataVersion(prev => prev + 1)
    } catch (err) {
      console.warn('Could not refresh dashboard data:', err)
    }
  }, [offering, propOffering])

  useEffect(() => {
    if (activeTab === 'overview' && (offering?._id || propOffering?._id)) {
      refreshDashboardData()
    }
  }, [activeTab, offering?._id, propOffering?._id, refreshDashboardData])

  useEffect(() => {
    if ((activeTab === 'attainment' || activeTab === 'reports') && offering?._id) {
      const isSessionalCourse = offering?.course?.courseType === 'sessional'
      if (isSessionalCourse) {
        Promise.allSettled([
          apiService.getLabStudentCOData(offering._id),
          apiService.getAttainmentData(offering._id),
          apiService.getLabConfig(offering._id),
          apiService.getLabEvaluationCO(offering._id),
          apiService.getLabMarks(offering._id),
        ]).then(([coRes, attRes, cfgRes, evalRes, marksRes]) => {
          if (coRes.status === 'fulfilled') {
            if (coRes.value?.studentCOs) setSessionalStudentCOs(coRes.value.studentCOs)
            if (coRes.value?.studentPOs) setSessionalStudentPOs(coRes.value.studentPOs)
          }
          if (attRes.status === 'fulfilled' && attRes.value) {
            if (attRes.value?.coAttainments || attRes.value?.poAttainments) setAttainmentData(attRes.value)
            if (attRes.value?.kpiConfig) setKpiInput(attRes.value.kpiConfig)
          }
          if (cfgRes.status === 'fulfilled' && cfgRes.value?.config) setLabAssessmentConfig(cfgRes.value.config)
          if (evalRes.status === 'fulfilled' && evalRes.value?.mappings) setLabEvalCOs(evalRes.value.mappings)
          if (marksRes.status === 'fulfilled' && marksRes.value?.marks) setLabStudentMarks(marksRes.value.marks)
        }).catch(err => console.warn('Could not refresh data for reports/attainment tab:', err))
      } else {
        apiService.getAttainmentData(offering._id).then(res => {
          if (res?.coAttainments || res?.poAttainments) setAttainmentData(res)
          if (res?.kpiConfig) setKpiInput(res.kpiConfig)
        }).catch(err => console.warn('Could not refresh attainment data:', err))
      }
    }
  }, [activeTab, offering?._id])

  // Reference Notes States (Persistent per normalized course key)
  const activeCourseId = getNormalizedCourseKey(offering)
  const [showNotesModal, setShowNotesModal] = useState(false)
  const [notesStatus, setNotesStatus] = useState(() => getCachedNotesStatus(activeCourseId))

  // JIT Silent Background Pre-Warming Engine for ML Microservice
  const { wakeUp: wakeUpMLService } = useMLServiceWakeup({ autoWarm: false })

  useEffect(() => {
    if (activeTab === 'assessments') {
      wakeUpMLService({ silent: true })
      preloadQuestionPaperEditor()
    }
  }, [activeTab, wakeUpMLService])

  // Background Pre-fetching: Immediately start downloading QuestionPaperEditor bundle
  // so when teacher clicks "Open Q.Paper", it opens in 0ms without any loading delay
  useEffect(() => {
    preloadQuestionPaperEditor()
  }, [])

  const fetchNotesStatus = useCallback(async () => {
    if (!activeCourseId) return
    try {
      const data = await getNotesStatus(activeCourseId)
      if (data && typeof data === 'object') {
        setNotesStatus(data)
      }
    } catch (err) {
      console.warn('Failed to load notes status:', err)
    }
  }, [activeCourseId])

  useEffect(() => {
    const cached = getCachedNotesStatus(activeCourseId)
    if (cached && cached.hasNotes) {
      setNotesStatus(cached)
    }
    fetchNotesStatus()
  }, [activeCourseId, fetchNotesStatus, activeTab, offering])

  // Auto-retry fetching notes if not yet loaded (handles ML service still booting up)
  useEffect(() => {
    if (notesStatus?.hasNotes || !activeCourseId) return

    const timer1 = setTimeout(() => {
      fetchNotesStatus()
    }, 2000)

    const timer2 = setTimeout(() => {
      fetchNotesStatus()
    }, 5000)

    return () => {
      clearTimeout(timer1)
      clearTimeout(timer2)
    }
  }, [activeCourseId, notesStatus?.hasNotes, fetchNotesStatus])

  useEffect(() => {
    const handleNotesUpdated = (e) => {
      if (!e.detail?.courseId || e.detail.courseId === activeCourseId) {
        fetchNotesStatus()
      }
    }
    const handleFocus = () => {
      fetchNotesStatus()
    }
    window.addEventListener('teacher_notes_updated', handleNotesUpdated)
    window.addEventListener('focus', handleFocus)
    return () => {
      window.removeEventListener('teacher_notes_updated', handleNotesUpdated)
      window.removeEventListener('focus', handleFocus)
    }
  }, [activeCourseId, fetchNotesStatus])

  // Prevent idle auto-logout while actively entering marks or working on a question paper
  useEffect(() => {
    if (setIsEditingActive) {
      if (activeTab === 'marksEntry' || activeAssessmentForPaper !== null) {
        setIsEditingActive(true)
      } else {
        setIsEditingActive(false)
      }
    }
    return () => {
      if (setIsEditingActive) setIsEditingActive(false)
    }
  }, [activeTab, activeAssessmentForPaper, setIsEditingActive])

  // Marks Entry Spreadsheet States
  const [marksSpreadsheetData, setMarksSpreadsheetData] = useState({
    students: [],
    assessments: [],
    metadata: {},
    marks: {}
  })
  const [selectedAssessmentId, setSelectedAssessmentId] = useState('')
  const [tempMarks, setTempMarks] = useState({}) // studentId -> questionNumber -> mark

  // Combined Batch Report States
  const [reportScope, setReportScope] = useState('section') // 'section' or 'combined'
  const [combinedBatchSpreadsheetData, setCombinedBatchSpreadsheetData] = useState(null)
  const [loadingCombinedBatch, setLoadingCombinedBatch] = useState(false)

  // Prefetch combined batch data when reports tab is visited so section count is instantly known
  useEffect(() => {
    if (activeTab === 'reports' && offering?._id && !combinedBatchSpreadsheetData && !loadingCombinedBatch) {
      apiService.getCombinedBatchSpreadsheet(offering._id)
        .then(res => {
          if (res) {
            setCombinedBatchSpreadsheetData(res)
          }
        })
        .catch(err => {
          console.warn('Silent prefetch of combined batch data failed:', err)
        })
    }
  }, [activeTab, offering?._id, combinedBatchSpreadsheetData, loadingCombinedBatch])

  // CO-PO Mapping States
  const [coMapping, setCoMapping] = useState({})
  const [dbCourseOutcomes, setDbCourseOutcomes] = useState([])
  const [dbProgramOutcomes, setDbProgramOutcomes] = useState([])
  const [isEditingCoMapping, setIsEditingCoMapping] = useState(false)
  const [editableCoMapping, setEditableCoMapping] = useState({})
  const [proposedCOs, setProposedCOs] = useState([])
  const [editedCOs, setEditedCOs] = useState([])
  const [deletedCOs, setDeletedCOs] = useState([])
  const [editingCoCode, setEditingCoCode] = useState(null)
  const [editingCoDesc, setEditingCoDesc] = useState('')
  const [newCoForm, setNewCoForm] = useState({ code: '', description: '' })
  const [teacherRequests, setTeacherRequests] = useState([])
  const [selectedTeacherRequestId, setSelectedTeacherRequestId] = useState(null)
  const [submittingRequest, setSubmittingRequest] = useState(false)

  // Compute available CO codes (CO1 to CO12) excluding already created or proposed COs
  const availableCoCodes = useMemo(() => {
    const allPossible = Array.from({ length: 12 }, (_, i) => `CO${i + 1}`)
    const existingSet = new Set([
      ...dbCourseOutcomes.map(c => c.code.replace(/\s+/g, '').toUpperCase()),
      ...proposedCOs.map(c => c.code.replace(/\s+/g, '').toUpperCase())
    ])
    // Remove items marked for deletion from existing set so they could potentially be re-added if needed
    deletedCOs.forEach(dCode => existingSet.delete(dCode))

    return allPossible.filter(code => !existingSet.has(code))
  }, [dbCourseOutcomes, proposedCOs, deletedCOs])

  // Available CO codes for assessment mapping (e.g. CO1, CO2, CO3, CO4, ...)
  const availableCourseCOs = useMemo(() => {
    let list = []
    if (dbCourseOutcomes && dbCourseOutcomes.length > 0) {
      list = dbCourseOutcomes.map(o => (o.code || '').replace(/\s+/g, '').toUpperCase())
    } else if (coMapping && Object.keys(coMapping).length > 0) {
      list = Object.keys(coMapping).map(c => c.replace(/\s+/g, '').toUpperCase())
    } else {
      const num = offering?.course?.numCOs || 4
      list = Array.from({ length: num }, (_, i) => `CO${i + 1}`)
    }
    return Array.from(new Set(list.filter(Boolean))).sort((a, b) => {
      const numA = parseInt(a.replace(/\D/g, ''), 10) || 0
      const numB = parseInt(b.replace(/\D/g, ''), 10) || 0
      return numA - numB
    })
  }, [dbCourseOutcomes, coMapping, offering])

  // Automatically select first available CO code when available list changes
  useEffect(() => {
    if (availableCoCodes.length > 0 && (!newCoForm.code || !availableCoCodes.includes(newCoForm.code))) {
      setNewCoForm(prev => ({ ...prev, code: availableCoCodes[0] }))
    }
  }, [availableCoCodes])

  const fetchTeacherRequests = async () => {
    if (!offering?.course?._id) return
    try {
      const data = await apiService.getMyCOPORequests(offering.course._id)
      const reqs = data.requests || []
      setTeacherRequests(reqs)
      if (reqs.length > 0) {
        setSelectedTeacherRequestId(prev => {
          if (prev && reqs.some(r => r._id === prev)) return prev
          return reqs[0]._id
        })
      }
    } catch (err) {
      console.error('Failed to fetch teacher CO-PO requests:', err)
    }
  }

  const handleToggleEditMapping = () => {
    if (!isEditingCoMapping) {
      const cloned = JSON.parse(JSON.stringify(coMapping || {}))
      setEditableCoMapping(cloned)
      setProposedCOs([])
      setEditedCOs([])
      setDeletedCOs([])
      setEditingCoCode(null)
    }
    setIsEditingCoMapping(!isEditingCoMapping)
  }

  const handleCellClickInEditMode = (coKey, poKey) => {
    if (deletedCOs.includes(coKey)) return // Cannot map deleted COs

    const isDbCo = dbCourseOutcomes.some(c => c.code.replace(/\s+/g, '').toUpperCase() === coKey)
    const isProposedNew = proposedCOs.some(p => p.code === coKey)
    const hasExistingMapping = Object.values(coMapping[coKey] || {}).some(v => v === 1)
    const isCoActive = isDbCo || isProposedNew || hasExistingMapping

    if (!isCoActive) {
      alert(`Course Outcome ${coKey} has not been created for this course yet. Please use "Propose New Course Outcome (CO)" below to create ${coKey} before mapping it to POs.`)
      return
    }

    setEditableCoMapping(prev => {
      const currentVal = prev[coKey]?.[poKey] === 1 ? 1 : 0
      const newVal = currentVal === 1 ? 0 : 1
      return {
        ...prev,
        [coKey]: {
          ...(prev[coKey] || {}),
          [poKey]: newVal
        }
      }
    })
  }

  const handleAddProposedCO = (e) => {
    e.preventDefault()
    if (!newCoForm.description.trim()) {
      alert('Please enter a description for the new Course Outcome (CO).')
      return
    }
    const code = newCoForm.code || (availableCoCodes.length > 0 ? availableCoCodes[0] : `CO${dbCourseOutcomes.length + proposedCOs.length + 1}`)

    setProposedCOs(prev => [...prev, { code, description: newCoForm.description.trim() }])
    setNewCoForm({ code: availableCoCodes[1] || '', description: '' })
  }

  const handleRemoveProposedCO = (codeToRemove) => {
    setProposedCOs(prev => prev.filter(c => c.code !== codeToRemove))
    setEditableCoMapping(prev => {
      const next = { ...prev }
      delete next[codeToRemove]
      return next
    })
  }

  const handleMarkCoForDeletion = (coCode) => {
    if (!deletedCOs.includes(coCode)) {
      setDeletedCOs(prev => [...prev, coCode])
      setEditedCOs(prev => prev.filter(c => c.code !== coCode))
      setEditableCoMapping(prev => {
        const next = { ...prev }
        delete next[coCode]
        return next
      })
    }
  }

  const handleUnmarkCoForDeletion = (coCode) => {
    setDeletedCOs(prev => prev.filter(c => c !== coCode))
  }

  const handleSaveEditedCoDescription = (coCode) => {
    if (!editingCoDesc.trim()) return
    setEditedCOs(prev => {
      const filtered = prev.filter(c => c.code !== coCode)
      return [...filtered, { code: coCode, description: editingCoDesc.trim() }]
    })
    setEditingCoCode(null)
    setEditingCoDesc('')
  }

  const handleSubmitRequestToAdmin = async () => {
    if (!offering?.course?._id) return

    const activeReq = teacherRequests.find(r => r.status === 'pending' || r.status === 'in_review')
    if (activeReq) {
      alert(`You already have a request currently in progress (${activeReq.status.replace('_', ' ')}). Please wait for admin approval before submitting a new one.`)
      return
    }

    let hasMappingChanges = false
    const changes = []
    const coKeys = Array.from(new Set([...Object.keys(coMapping), ...Object.keys(editableCoMapping)]))
    coKeys.forEach(co => {
      if (deletedCOs.includes(co)) return
      Array.from({ length: 12 }, (_, i) => `PO${i + 1}`).forEach(po => {
        const oldV = coMapping[co]?.[po] === 1
        const newV = editableCoMapping[co]?.[po] === 1
        if (oldV !== newV) {
          hasMappingChanges = true
          changes.push(`${co}-${po}`)
        }
      })
    })

    const hasNewCOs = proposedCOs.length > 0
    const hasEditedCOs = editedCOs.length > 0
    const hasDeletedCOs = deletedCOs.length > 0

    if (!hasMappingChanges && !hasNewCOs && !hasEditedCOs && !hasDeletedCOs) {
      alert('No changes detected in mapping, CO descriptions, or new/deleted COs. Please make modifications before submitting.')
      return
    }

    let requestType = 'edit_mapping'
    if (hasNewCOs || hasEditedCOs || hasDeletedCOs) {
      requestType = 'add_co_with_mapping'
    }

    const summaryParts = []
    if (hasNewCOs) summaryParts.push(`Added ${proposedCOs.length} new CO(s)`)
    if (hasEditedCOs) summaryParts.push(`Updated ${editedCOs.length} CO description(s)`)
    if (hasDeletedCOs) summaryParts.push(`Deleted ${deletedCOs.length} CO(s)`)
    if (hasMappingChanges) summaryParts.push(`Modified ${changes.length} CO-PO mapping cell(s)`)

    const summaryText = summaryParts.join(' • ')

    setSubmittingRequest(true)
    try {
      await apiService.submitCOPORequest({
        courseId: offering.course._id,
        courseOfferingId: offering._id,
        courseCode: offering.course.courseCode,
        courseName: offering.course.courseName,
        requestType,
        proposedMapping: editableCoMapping,
        originalMapping: coMapping,
        proposedCOs,
        editedCOs,
        deletedCOs,
        changesSummary: summaryText,
      })
      alert('Your request has been submitted to the Admin & HOD for review!')
      setIsEditingCoMapping(false)
      setProposedCOs([])
      setEditedCOs([])
      setDeletedCOs([])
      fetchTeacherRequests()
      loadAllData()
    } catch (err) {
      alert(err.message || 'Failed to submit request to admin.')
    } finally {
      setSubmittingRequest(false)
    }
  }
 
  // Survey States for course reminders
  const [survey, setSurvey] = useState(null)
  const [surveyResponsesCount, setSurveyResponsesCount] = useState(0)

  // Helper to load all dismissed reminder IDs from localStorage
  const loadDismissedReminderIds = useCallback(() => {
    try {
      const globalSaved = localStorage.getItem('obe_dismissed_reminder_ids')
      const globalList = globalSaved ? JSON.parse(globalSaved) : []
      const courseKey = offering?._id ? `dismissed_reminders_${offering._id}` : null
      const courseSaved = courseKey ? localStorage.getItem(courseKey) : null
      const courseList = courseSaved ? JSON.parse(courseSaved) : []
      return Array.from(new Set([...globalList, ...courseList]))
    } catch (e) {
      return []
    }
  }, [offering?._id])

  // Dismissed Reminders State (Persisted permanently in localStorage)
  const [dismissedReminderIds, setDismissedReminderIds] = useState(() => loadDismissedReminderIds())
  const [animatingDismissIds, setAnimatingDismissIds] = useState([])

  // Re-sync dismissed reminders whenever course offering changes or loads
  useEffect(() => {
    setDismissedReminderIds(loadDismissedReminderIds())
  }, [offering?._id, loadDismissedReminderIds])

  const isReminderMandatory = useCallback((reminder) => {
    if (!reminder) return false
    const title = (reminder.title || '').toLowerCase()
    const type = reminder.type || ''

    // Non-deletable mandatory action items:
    // Pending Marks, Presentation Scheduled, Assignment Deadline, Course Survey is Open, Overdue items, Setup Assessments
    if (type === 'marks' || title.includes('pending marks')) return true
    if (title.includes('presentation scheduled')) return true
    if (title.includes('assignment deadline')) return true
    if (type === 'deadline_upcoming' || type === 'deadline_overdue' || title.includes('overdue')) return true
    if (title.includes('course survey is open') || (type === 'survey' && title.includes('open'))) return true
    if (type === 'assessment_missing') return true

    return false
  }, [])

  const handleDismissReminder = async (reminderId) => {
    setAnimatingDismissIds(prev => [...prev, reminderId])

    // If it's a CO-PO request notification, dismiss it dynamically in MongoDB database!
    if (reminderId.startsWith('copo_req_')) {
      const dbId = reminderId.replace('copo_req_', '')
      try {
        await apiService.dismissCOPORequest(dbId)
        fetchTeacherRequests()
      } catch (err) {
        console.error('Failed to dismiss request in database:', err)
      }
    }

    setTimeout(() => {
      setDismissedReminderIds(prev => {
        const updated = Array.from(new Set([...prev, reminderId]))
        try {
          localStorage.setItem('obe_dismissed_reminder_ids', JSON.stringify(updated))
          if (offering?._id) {
            localStorage.setItem(`dismissed_reminders_${offering._id}`, JSON.stringify(updated))
          }
        } catch (e) {}
        return updated
      })
      setAnimatingDismissIds(prev => prev.filter(id => id !== reminderId))
    }, 300)
  }

  // Attainment States
  const [attainmentData, setAttainmentData] = useState({
    coAttainments: [],
    poAttainments: [],
    kpiConfig: { targetPassMarks: 40, kpiCO: 50, kpiPO: 50 }
  })
  const [kpiInput, setKpiInput] = useState({ targetPassMarks: 40, kpiCO: 50, kpiPO: 50 })

  // Live computed attainment data as threshold sliders change
  const liveAttainmentData = useMemo(() => {
    const isSessionalCourse = offering?.course?.courseType === 'sessional'

    if (isSessionalCourse) {
      const studentsList = marksSpreadsheetData?.students?.length > 0 ? marksSpreadsheetData.students : (students || [])
      if (!studentsList || studentsList.length === 0) return null

      const hasCOData = Object.keys(sessionalStudentCOs || {}).length > 0
      if (!hasCOData) return null

      const coAttainment = {}
      for (let c = 1; c <= 12; c++) {
        const coKey = `CO${c}`
        let passCount = 0
        let kpiCount = 0
        studentsList.forEach(st => {
          const roll = st.id || st.studentId || st._id?.toString()
          const mongoId = st._id?.toString()
          const scores = sessionalStudentCOs?.[roll] || (mongoId ? sessionalStudentCOs?.[mongoId] : null) || {}
          const pct = scores[coKey] || 0
          if (pct >= kpiInput.targetPassMarks) passCount++
          if (pct >= kpiInput.kpiCO) kpiCount++
        })
        const total = studentsList.length
        const passMarksPercentage = total > 0 ? Math.round((passCount / total) * 1000) / 10 : 0
        const kpiPercentage = total > 0 ? Math.round((kpiCount / total) * 1000) / 10 : 0
        coAttainment[coKey] = {
          passMarksPercentage,
          kpiPercentage,
          attained: kpiPercentage >= kpiInput.kpiCO
        }
      }

      const poAttainment = {}
      for (let p = 1; p <= 12; p++) {
        const poKey = `PO${p}`
        let passCount = 0
        let kpiCount = 0
        studentsList.forEach(st => {
          const roll = st.id || st.studentId || st._id?.toString()
          const mongoId = st._id?.toString()
          const scores = sessionalStudentPOs?.[roll] || (mongoId ? sessionalStudentPOs?.[mongoId] : null) || {}
          const pct = scores[poKey] || 0
          if (pct >= kpiInput.targetPassMarks) passCount++
          if (pct >= kpiInput.kpiPO) kpiCount++
        })
        const total = studentsList.length
        const passMarksPercentage = total > 0 ? Math.round((passCount / total) * 1000) / 10 : 0
        const kpiPercentage = total > 0 ? Math.round((kpiCount / total) * 1000) / 10 : 0
        poAttainment[poKey] = {
          passMarksPercentage,
          kpiPercentage,
          attained: kpiPercentage >= kpiInput.kpiPO
        }
      }

      return { coAttainment, poAttainment }
    }

    if (
      marksSpreadsheetData &&
      marksSpreadsheetData.students &&
      marksSpreadsheetData.students.length > 0 &&
      marksSpreadsheetData.marks
    ) {
      const activeAssessmentsList = marksSpreadsheetData.assessments || assessments || []
      const cts = activeAssessmentsList.filter(a => a.type === 'cts')
      const midTerm = activeAssessmentsList.filter(a => a.type === 'midTerm')
      const final = activeAssessmentsList.filter(a => a.type === 'final')
      const assignments = activeAssessmentsList.filter(a => a.type === 'assignments')
      const attendance = activeAssessmentsList.find(a => a.type === 'attendance')
      const performance = activeAssessmentsList.find(a => a.type === 'performance')
      const presentation = activeAssessmentsList.find(a => a.type === 'presentation')
      const participation = activeAssessmentsList.find(a => a.type === 'participation')
      const projectReport = activeAssessmentsList.find(a => a.type === 'projectReport')

      const structured = { cts, midTerm, final, assignments, attendance, performance, presentation, participation, projectReport }
      const activeStudents = (marksSpreadsheetData.students || []).map(s => ({ id: s.id, name: s.name, _id: s._id }))

      return calculateAllAttainments(
        activeStudents,
        marksSpreadsheetData.marks,
        structured,
        coMapping,
        kpiInput.targetPassMarks,
        kpiInput.kpiCO,
        kpiInput.kpiPO,
        marksSpreadsheetData.metadata || {}
      )
    }
    return null
  }, [marksSpreadsheetData, assessments, coMapping, kpiInput, offering, students, sessionalStudentCOs, sessionalStudentPOs])
 
  // Question Bank Drill-down Path State
  const [qBankPath, setQBankPath] = useState({ type: null, session: null, section: null })

  // Modals & UI States
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [showCreateDialog, setShowCreateDialog] = useState(false)
  const [showPreviewPaper, setShowPreviewPaper] = useState(null) // holds paper doc
  const [isTableFullscreen, setIsTableFullscreen] = useState(false)
  const [marksEntryMode, setMarksEntryMode] = useState('total') // 'total' or 'perQuestion'
  const [theoryTransferModal, setTheoryTransferModal] = useState(null)
  const [transferringTheoryMarks, setTransferringTheoryMarks] = useState(false)
  const [deleteAssessmentModal, setDeleteAssessmentModal] = useState(null)
  const [deletingAssessment, setDeletingAssessment] = useState(false)

  // Background Scroll Lock when Create Assessment Modal, Theory Transfer Modal, Delete Assessment Modal, or Paper Preview Modal is open
  useEffect(() => {
    if (showCreateDialog || theoryTransferModal || deleteAssessmentModal || showPreviewPaper) {
      const prevOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = prevOverflow
      }
    }
  }, [showCreateDialog, theoryTransferModal, deleteAssessmentModal, showPreviewPaper])

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isTableFullscreen) {
        setIsTableFullscreen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isTableFullscreen])
  const [newAssessment, setNewAssessment] = useState({
    type: 'cts',
    maxMarks: 10,
    durationValue: 30,
    durationUnit: 'Minutes',
    co: 'NONE',
    deadline: ''
  })

  // Recent activity logs
  const [activities, setActivities] = useState([])
  const [activityFilter, setActivityFilter] = useState('today')
  const [expandedActivities, setExpandedActivities] = useState({})

  const filteredActivities = useMemo(() => {
    const todayStart = new Date()
    todayStart.setHours(0, 0, 0, 0)

    return activities.filter(act => {
      if (activityFilter === 'all') return true
      if (!act.createdAt) return true
      const actDate = new Date(act.createdAt)
      const actDateStart = new Date(actDate)
      actDateStart.setHours(0, 0, 0, 0)

      const diffTime = todayStart - actDateStart
      const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24))

      if (activityFilter === 'today') {
        return diffDays <= 0
      }
      if (activityFilter === 'yesterday') {
        return diffDays === 1 || diffDays === 2
      }
      if (activityFilter === '1week') {
        return diffDays >= 3 && diffDays <= 9
      }
      if (activityFilter === '15days') {
        return diffDays >= 10 && diffDays <= 24
      }
      if (activityFilter === '1month') {
        return diffDays >= 25 && diffDays <= 54
      }
      if (activityFilter === 'older') {
        return diffDays >= 55
      }
      return true
    })
  }, [activities, activityFilter])

  const groupedActivities = useMemo(() => {
    const groups = {}
    filteredActivities.forEach(act => {
      const action = (act.action || '').trim().toLowerCase()
      let label = 'Activity'
      if (action.includes('survey')) label = 'Survey'
      else if (action.includes('marks')) label = 'Marks'
      else if (action.includes('assessment') || action.includes('session') || action.includes('cpe') || action.includes('report') || action.includes('lab')) label = 'Assessment'
      else if (action.includes('paper') || action.includes('question')) label = 'Paper'
      else if (action.includes('mapping') || action.includes('kpi') || action.includes('config') || action.includes('transfer') || action.includes('enroll')) label = 'Config'

      if (!groups[label]) {
        groups[label] = {
          category: label,
          items: []
        }
      }
      groups[label].items.push(act)
    })
    return Object.values(groups)
  }, [filteredActivities])

  const getAssessmentStatus = useCallback((a) => {
    const activeAssessments = marksSpreadsheetData.assessments || []
    const studentsList = marksSpreadsheetData.students || []
    const metadataMap = marksSpreadsheetData.metadata || {}
    const marksMap = marksSpreadsheetData.marks || {}

    const questions = metadataMap[a._id] || []
    const hasQuestions = questions.length > 0

    let enteredCount = 0
    studentsList.forEach(s => {
      const sId = s._id
      const examMark = marksMap[sId]?.[a._id]
      if (examMark) {
        if (hasQuestions) {
          const allEntered = questions.every(q => {
            const m = examMark.questionMarks?.[q.questionNumber]
            return m !== undefined && m !== null && m !== ''
          })
          if (allEntered) enteredCount++
        } else {
          const m = examMark.totalMark
          if (m !== undefined && m !== null && m !== '') {
            enteredCount++
          }
        }
      }
    })

    const isFullyEntered = studentsList.length > 0 && enteredCount === studentsList.length
    if (isFullyEntered) {
      return 'Evaluated'
    }

    // Check if configuration matches maxMarks and all mapped to COs
    if (questions.length > 0) {
      const totalAllocated = questions.reduce((sum, q) => sum + (parseFloat(q.maxMarks) || 0), 0)
      const allQuestionsHaveCO = questions.every(q => q.co && q.co !== 'NONE' && q.co !== '')
      const hasAnyValidCO = questions.some(q => q.co && q.co !== 'NONE' && q.co !== '')
      if ((Math.abs(totalAllocated - a.maxMarks) < 0.01 && allQuestionsHaveCO) || hasAnyValidCO) {
        return 'Assigned'
      }
    }

    if (a.co && a.co !== 'NONE' && a.co !== '') {
      return 'Assigned'
    }

    if (a.status === 'Published') {
      return 'Assigned'
    }

    if (['attendance', 'presentation', 'performance', 'participation', 'projectReport'].includes(a.type)) {
      return 'Assigned'
    }

    return 'Draft'
  }, [marksSpreadsheetData])

  const allRemindersList = useMemo(() => {
    const list = []
    const isSessional = offering?.course?.courseType === 'sessional'
  const isIDP = Boolean(
    (offering?.course?.courseCode || '').replace(/\s+/g, '').toUpperCase() === 'CSE301' ||
    (offering?.course?.courseName || '').toLowerCase().includes('integrated design project') ||
    (offering?.course?.courseTitle || '').toLowerCase().includes('integrated design project')
  )

    if (isSessional) {
      // ══════════════════════════════════════════════════════════
      // SESSIONAL / LAB COURSE REMINDERS
      // ══════════════════════════════════════════════════════════
      const sessionalStudents = (students && students.length > 0) ? students : (marksSpreadsheetData?.students || [])
      const enabledComponents = (labAssessmentConfig?.components || []).filter(c => c.isEnabled && (Number(c.maxMarks) || 0) > 0)

      if (enabledComponents.length === 0) {
        list.push({
          type: 'assessment_missing',
          id: `lab_config_missing_${offering._id}`,
          priority: 1, // High Priority
          title: 'Setup Lab Assessments',
          text: 'No lab assessment components configured yet. Go to Lab Assessments tab to set up CPE, Lab Report, and other components.',
          actionLabel: 'Lab Assessments',
          actionTab: 'labSetup'
        })
      } else {
        const totalMarks = enabledComponents.reduce((acc, c) => acc + (Number(c.maxMarks) || 0), 0)
        if (totalMarks !== 100) {
          list.push({
            type: 'assessment_missing',
            id: `lab_total_marks_mismatch_${offering._id}`,
            priority: 2,
            title: 'Lab Marks Allocation Incomplete',
            text: `Configured lab component marks currently sum to ${totalMarks}/100. Total must be exactly 100 marks.`,
            actionLabel: 'Review Allocation',
            actionTab: 'labSetup'
          })
        }

        const compDisplayNames = {
          cpe: isIDP ? 'Project Proposal' : 'Continuous Performance Evaluation (CPE)',
          labReport: isIDP ? 'Term Final Presentation' : 'Lab Report',
          labFinal: 'Lab Final Exam',
          midTerm: 'Mid Term Exam',
          quiz: 'Quiz Test',
          viva: 'Viva-Voce',
          presentation: 'Presentation',
          attendance: 'Attendance',
          assignment: 'Assignment',
          project: 'Project / Thesis',
          projectReport: 'Project / Thesis Report'
        }

        // Student marks lookup
        const studentMarksLookup = {}
        ;(labStudentMarks || []).forEach(m => {
          const sMongoId = m.student?._id?.toString() || m.student?.toString()
          const sRollId = m.student?.studentId || m.student?.id
          if (sMongoId) studentMarksLookup[sMongoId] = m
          if (sRollId) studentMarksLookup[sRollId] = m
        })

        enabledComponents.forEach(comp => {
          const isMulti = ['cpe', 'labReport'].includes(comp.key)
          const compName = compDisplayNames[comp.key] || comp.name || comp.key

          if (isMulti) {
            const activeSessions = (labEvalCOs || []).filter(e => e.componentKey === comp.key && e.isActive !== false)
            if (activeSessions.length === 0) {
              list.push({
                type: 'assessment_missing',
                id: `lab_active_sessions_missing_${comp.key}`,
                priority: 2,
                title: isIDP ? `Configure Assessment: ${compName}` : `Configure Sessions: ${compName}`,
                text: isIDP
                  ? `${compName} has no active assessment setup. Please check Project Setup.`
                  : `${compName} has no active sessions. Please activate at least one session in Lab Assessments.`,
                actionLabel: isIDP ? 'Project Setup' : 'Configure Sessions',
                actionTab: 'labSetup'
              })
            } else {
              activeSessions.forEach(session => {
                const evalNum = session.evaluationNumber
                const sessionLabel = comp.key === 'cpe' ? `Evaluation ${evalNum < 10 ? '0' + evalNum : evalNum}` : `Report ${evalNum < 10 ? '0' + evalNum : evalNum}`

                // Check CO Mapping: only for standard sessional courses (IDP maps COs at the rubric criteria level)
                if (!isIDP && (!session.co || session.co.trim() === '' || session.co.includes('Select CO'))) {
                  list.push({
                    type: 'mapping',
                    id: `lab_co_missing_${comp.key}_session_${evalNum}`,
                    priority: 2,
                    title: `CO Mapping Pending: ${compName} (${sessionLabel})`,
                    text: `${compName} - ${sessionLabel} has no mapped Course Outcome (CO). Map a CO to calculate outcome attainment.`,
                    actionLabel: 'Map CO',
                    actionTab: 'labSetup'
                  })
                }

                // Check Marks Entry
                if (sessionalStudents.length > 0) {
                  let enteredCount = 0
                  sessionalStudents.forEach(st => {
                    const sMongoId = st._id?.toString()
                    const sRoll = st.id || st.studentId
                    const labDoc = studentMarksLookup[sMongoId] || (sRoll ? studentMarksLookup[sRoll] : null)
                    if (labDoc && labDoc.componentScores) {
                      const cs = labDoc.componentScores.find(c => c.componentKey === comp.key)
                      if (cs && cs.evaluationScores) {
                        const ev = cs.evaluationScores.find(e => e.evaluationNumber === evalNum)
                        if (ev) {
                          if (ev.isAbsent) {
                            enteredCount++
                          } else if (ev.totalScore !== undefined && ev.totalScore !== null && ev.totalScore !== '') {
                            enteredCount++
                          } else if (ev.criterionScores && ev.criterionScores.length > 0 && ev.criterionScores.some(c => c.score !== undefined && c.score !== null && c.score !== '' && Number(c.score) >= 0)) {
                            enteredCount++
                          }
                        }
                      }
                    }
                  })

                  if (enteredCount < sessionalStudents.length) {
                    const itemTitle = isIDP
                      ? `Pending Marks: ${comp.key === 'cpe' ? 'Project Proposal' : 'Term Final Presentation'}`
                      : `Pending Marks: ${comp.key === 'cpe' ? 'CPE' : 'Lab Report'} (${sessionLabel})`

                    const itemText = isIDP
                      ? `Marks for ${comp.key === 'cpe' ? 'Project Proposal' : 'Term Final Presentation'} are not fully entered. (${enteredCount}/${sessionalStudents.length} student marks recorded)`
                      : `Marks for ${comp.key === 'cpe' ? 'CPE' : 'Lab Report'} (${sessionLabel}) are not fully entered. (${enteredCount}/${sessionalStudents.length} student marks recorded)`

                    list.push({
                      type: 'marks',
                      id: `lab_marks_pending_${comp.key}_session_${evalNum}`,
                      priority: 1, // High Priority
                      title: itemTitle,
                      text: itemText,
                      actionLabel: 'Enter Marks',
                      actionTab: comp.key === 'cpe' ? 'labCPE' : 'labReport',
                      actionSessionNum: evalNum
                    })
                  }
                }
              })
            }
          } else {
            // Simple components: labFinal, midQuiz, viva, attendance, assignment, project
            if (!comp.co || comp.co.trim() === '' || comp.co.includes('Select CO')) {
              list.push({
                type: 'mapping',
                id: `lab_co_missing_${comp.key}`,
                priority: 2,
                title: `CO Mapping Pending: ${compName}`,
                text: `${compName} has no mapped Course Outcome (CO). Map a CO to calculate outcome attainment.`,
                actionLabel: 'Map CO',
                actionTab: 'labSetup'
              })
            }

            if (sessionalStudents.length > 0) {
              let enteredCount = 0
              sessionalStudents.forEach(st => {
                const sMongoId = st._id?.toString()
                const sRoll = st.id || st.studentId
                const labDoc = studentMarksLookup[sMongoId] || (sRoll ? studentMarksLookup[sRoll] : null)
                if (labDoc && labDoc.componentScores) {
                  const cs = labDoc.componentScores.find(c => c.componentKey === comp.key)
                  if (cs) {
                    if (cs.isAbsent) {
                      enteredCount++
                    } else if (cs.directScore !== null && cs.directScore !== undefined && cs.directScore !== '') {
                      enteredCount++
                    }
                  }
                }
              })

              if (enteredCount < sessionalStudents.length) {
                list.push({
                  type: 'marks',
                  id: `lab_marks_pending_${comp.key}`,
                  priority: 1, // High Priority
                  title: `Pending Marks: ${compName}`,
                  text: `Marks for ${compName} are not fully entered. (${enteredCount}/${sessionalStudents.length} student marks recorded)`,
                  actionLabel: 'Enter Marks',
                  actionTab: 'labOtherMarks',
                  actionComponentKey: comp.key
                })
              }
            }
          }
        })
      }

      // Check Course Surveys for sessional
      if (survey) {
        const now = new Date()
        const closeDate = new Date(survey.closeDate)
        const openDate = new Date(survey.openDate)
        const surveyClosed = closeDate < now
        const surveyOpened = openDate <= now && !surveyClosed
        const formattedCloseDate = closeDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) + ', ' + closeDate.getFullYear()

        if (survey.status === 'Published' && surveyOpened) {
          const daysLeft = Math.ceil((closeDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
          list.push({
            type: 'survey',
            id: `survey_active_${survey._id}`,
            priority: 2,
            title: 'Course Survey is Open',
            text: `The active questionnaire is open and closes on ${formattedCloseDate} (${daysLeft} day${daysLeft > 0 ? (daysLeft > 1 ? 's' : '') : 's'} remaining). Submissions: ${surveyResponsesCount} student${surveyResponsesCount === 1 ? '' : 's'}.`,
            actionLabel: 'Manage Survey',
            actionTab: 'evaluation'
          })
        } else if (survey.status === 'Draft') {
          list.push({
            type: 'survey',
            id: `survey_draft_${survey._id}`,
            priority: 3,
            title: 'Draft Survey Configured',
            text: `A course feedback survey is structured but has not been published yet. Students cannot access drafts.`,
            actionLabel: 'Publish Survey',
            actionTab: 'evaluation'
          })
        }
      } else {
        list.push({
          type: 'survey',
          id: `survey_missing_${offering._id}`,
          priority: 3,
          title: 'Setup Course Survey',
          text: `No student feedback survey is configured for this offering.`,
          actionLabel: 'Configure Survey',
          actionTab: 'evaluation'
        })
      }

      // Teacher Requests (CO-PO approval / rejection)
      if (teacherRequests && teacherRequests.length > 0) {
        teacherRequests.forEach(req => {
          const courseCode = offering.course?.courseCode || 'course'
          const reviewTime = req.reviewedAt ? new Date(req.reviewedAt).getTime() : 0
          const isRecentDecision = !reviewTime || (Date.now() - reviewTime < 14 * 24 * 3600 * 1000)

          if (req.status === 'pending') {
            list.push({
              type: 'copo_request_pending',
              id: `copo_req_${req._id}`,
              priority: 2,
              title: 'CO-PO Request Pending',
              text: `Your change request for ${courseCode} is awaiting Admin / Head review.`,
              actionLabel: 'View Request',
              actionTab: 'coMapping'
            })
          } else if (req.status === 'approved' && isRecentDecision) {
            list.push({
              type: 'copo_request_approved',
              id: `copo_req_${req._id}`,
              priority: 2,
              title: 'CO-PO Request Approved! 🎉',
              text: `Your requested CO-PO changes for ${courseCode} have been approved by Admin and updated in Course Database.`,
              actionLabel: 'View Mappings',
              actionTab: 'coMapping'
            })
          } else if (req.status === 'rejected' && isRecentDecision) {
            list.push({
              type: 'copo_request_rejected',
              id: `copo_req_${req._id}`,
              priority: 1,
              title: 'CO-PO Request Rejected ❌',
              text: `Your CO-PO edit request for ${courseCode} was rejected by Admin. ${req.adminNote ? `Admin Note: "${req.adminNote}"` : ''}`,
              actionLabel: 'View Details',
              actionTab: 'coMapping'
            })
          }
        })
      }

      list.sort((x, y) => x.priority - y.priority)
      return list
    }

    // 1. Check Assessment Marks Completion
    const activeAssessments = marksSpreadsheetData.assessments || []
    const studentsList = marksSpreadsheetData.students || []
    const metadataMap = marksSpreadsheetData.metadata || {}
    const marksMap = marksSpreadsheetData.marks || {}

    // Add high-priority reminder if no assessments configured
    if (activeAssessments.length === 0) {
      list.push({
        type: 'assessment_missing',
        id: `assessment_missing_${offering._id}`,
        priority: 1, // High Priority
        title: 'Setup Course Assessments',
        text: 'No assessments configured yet. Create one to begin tracking student outcomes.',
        actionLabel: 'Create Assessment',
        actionTab: 'assessments'
      })
    }

    activeAssessments.forEach(a => {
      const questions = metadataMap[a._id] || []
      const hasQuestions = questions.length > 0

      let enteredCount = 0
      studentsList.forEach(s => {
        const sId = s._id
        const examMark = marksMap[sId]?.[a._id]
        if (examMark) {
          if (hasQuestions) {
            const allEntered = questions.every(q => {
              const m = examMark.questionMarks?.[q.questionNumber]
              return m !== undefined && m !== null && m !== ''
            })
            if (allEntered) enteredCount++
          } else {
            const m = examMark.totalMark
            if (m !== undefined && m !== null && m !== '') {
              enteredCount++
            }
          }
        }
      })

      const isComplete = studentsList.length > 0 && enteredCount === studentsList.length
      if (!isComplete) {
        let typeLabel = a.type
        if (a.type === 'cts') typeLabel = 'Class Test'
        else if (a.type === 'midTerm') typeLabel = 'Mid Term'
        else if (a.type === 'final') typeLabel = 'Final Exam'
        else if (a.type === 'assignments') typeLabel = 'Assignment'
        else if (a.type === 'presentation') typeLabel = 'Presentation'
        else if (a.type === 'attendance') typeLabel = 'Attendance'
        else if (a.type === 'performance') typeLabel = 'Class Performance'
        else if (a.type === 'participation') typeLabel = 'Class Participation'
        else if (a.type === 'projectReport') typeLabel = 'Project Report'

        const creditsVal = parseFloat(offering?.course?.creditHours || offering?.course?.numCredits) || 3
        const standardCTCount = Math.max(1, Math.floor(creditsVal))
        const isExtra = Boolean(a.isExtraCT || (a.name && a.name.toLowerCase().startsWith('extra ct')))
        const displayName = isExtra ? `Extra CT (CT-${standardCTCount + 1})` : a.name

        list.push({
          type: 'marks',
          id: `marks_pending_${a._id}`,
          priority: 1, // High Priority
          title: `Pending Marks: ${displayName}`,
          text: `Marks for ${typeLabel} (${displayName}) are not fully entered. (${enteredCount}/${studentsList.length} student marks recorded)`,
          actionLabel: 'Enter Marks',
          actionTab: 'marksEntry',
          actionAssessmentId: a._id
        })
      }
    })

    // 2. Check Course Surveys (Only active if assessments exist)
    if (activeAssessments.length > 0) {
      if (survey) {
        const now = new Date()
        const closeDate = new Date(survey.closeDate)
        const openDate = new Date(survey.openDate)
        const surveyClosed = closeDate < now
        const surveyOpened = openDate <= now && !surveyClosed

        const formattedCloseDate = closeDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) + ', ' + closeDate.getFullYear()

        if (survey.status === 'Published' && surveyOpened) {
          const daysLeft = Math.ceil((closeDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
          list.push({
            type: 'survey',
            id: `survey_active_${survey._id}`,
            priority: 2, // Medium Priority
            title: 'Course Survey is Open',
            text: `The active questionnaire is open and closes on ${formattedCloseDate} (${daysLeft} day${daysLeft > 0 ? (daysLeft > 1 ? 's' : '') : 's'} remaining). Submissions: ${surveyResponsesCount} student${surveyResponsesCount === 1 ? '' : 's'}.`,
            actionLabel: 'Manage Survey',
            actionTab: 'evaluation'
          })
        } else if (survey.status === 'Draft') {
          list.push({
            type: 'survey',
            id: `survey_draft_${survey._id}`,
            priority: 3, // Low Priority
            title: 'Draft Survey Configured',
            text: `A course feedback survey is structured but has not been published yet. Students cannot access drafts.`,
            actionLabel: 'Publish Survey',
            actionTab: 'evaluation'
          })
        }
      } else {
        list.push({
          type: 'survey',
          id: `survey_missing_${offering._id}`,
          priority: 3, // Low Priority
          title: 'Setup Course Survey',
          text: `No student feedback survey is configured for this offering.`,
          actionLabel: 'Configure Survey',
          actionTab: 'evaluation'
        })
      }
    }

    // 3. Check Deadlines
    activeAssessments.forEach(a => {
      if (a.type === 'assignments' || a.type === 'presentation') {
        if (a.deadline) {
          const now = new Date()
          const deadlineDate = new Date(a.deadline)
          const daysDiff = Math.ceil((deadlineDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
          const formattedDeadline = deadlineDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) + ', ' + deadlineDate.getFullYear()

          if (daysDiff > 0) {
            list.push({
              type: 'deadline_upcoming',
              id: `deadline_up_${a._id}`,
              priority: daysDiff <= 3 ? 1 : 2, // High priority if <= 3 days left
              title: `${a.type === 'presentation' ? 'Presentation Scheduled' : 'Assignment Deadline'}`,
              text: `${a.name} is due/scheduled on ${formattedDeadline} (in ${daysDiff} day${daysDiff > 1 ? 's' : ''}).`,
              actionLabel: 'View Details',
              actionTab: 'assessments'
            })
          } else if (a.status !== 'Evaluated') {
            const daysAgo = Math.abs(daysDiff)
            list.push({
              type: 'deadline_overdue',
              id: `deadline_over_${a._id}`,
              priority: 1, // Critical Overdue
              title: `Overdue: ${a.name}`,
              text: `${a.name} deadline passed on ${formattedDeadline} (${daysAgo} day${daysAgo > 1 ? 's' : ''} ago) and is pending evaluation.`,
              actionLabel: 'Evaluate Now',
              actionTab: 'marksEntry',
              actionAssessmentId: a._id
            })
          }
        }
      }
    })

    // 4. CO-PO Request Notifications for Teacher Reminders
    if (teacherRequests && teacherRequests.length > 0) {
      teacherRequests.forEach(req => {
        const courseCode = offering.course?.courseCode || 'course'
        const reviewTime = req.reviewedAt ? new Date(req.reviewedAt).getTime() : 0
        const isRecentDecision = !reviewTime || (Date.now() - reviewTime < 14 * 24 * 3600 * 1000)

        if (req.status === 'pending') {
          list.push({
            type: 'copo_request_pending',
            id: `copo_req_${req._id}`,
            priority: 2,
            title: 'CO-PO Edit Request Pending Review',
            text: `Your request to modify CO-PO mapping/add COs for ${courseCode} has been submitted to the Admin and is pending approval.`,
            actionLabel: 'View Request Tracker',
            actionTab: 'coMapping'
          })
        } else if (req.status === 'in_review') {
          list.push({
            type: 'copo_request_review',
            id: `copo_req_${req._id}`,
            priority: 1,
            title: 'CO-PO Request In Review 💬',
            text: `Your CO-PO modification request for ${courseCode} is currently under review by Department Dean / HOD.`,
            actionLabel: 'Track Progress',
            actionTab: 'coMapping'
          })
        } else if (req.status === 'approved' && isRecentDecision) {
          list.push({
            type: 'copo_request_approved',
            id: `copo_req_${req._id}`,
            priority: 2,
            title: 'CO-PO Request Approved! 🎉',
            text: `Your requested CO-PO changes for ${courseCode} have been approved by Admin and updated in Course Database.`,
            actionLabel: 'View Mappings',
            actionTab: 'coMapping'
          })
        } else if (req.status === 'rejected' && isRecentDecision) {
          list.push({
            type: 'copo_request_rejected',
            id: `copo_req_${req._id}`,
            priority: 1,
            title: 'CO-PO Request Rejected ❌',
            text: `Your CO-PO edit request for ${courseCode} was rejected by Admin. ${req.adminNote ? `Admin Note: "${req.adminNote}"` : ''}`,
            actionLabel: 'View Details',
            actionTab: 'coMapping'
          })
        }
      })
    }

    // Sort: lower priority number denotes higher importance
    list.sort((x, y) => x.priority - y.priority)
    return list
  }, [marksSpreadsheetData, survey, surveyResponsesCount, offering, teacherRequests, labAssessmentConfig, labEvalCOs, labStudentMarks, students])

  const reminders = useMemo(() => {
    return allRemindersList.filter(r => !dismissedReminderIds.includes(r.id))
  }, [allRemindersList, dismissedReminderIds])

  const handleReminderAction = (reminder) => {
    handleSelectTab(reminder.actionTab)
    if (reminder.actionAssessmentId) {
      setSelectedAssessmentId(reminder.actionAssessmentId)
      initializeTempMarks(
        marksSpreadsheetData.marks,
        reminder.actionAssessmentId,
        marksSpreadsheetData.metadata[reminder.actionAssessmentId],
        marksSpreadsheetData.students
      )
    }
    if (reminder.actionComponentKey) {
      setSelectedLabOtherCompKey(reminder.actionComponentKey)
    }
  }

  useEffect(() => {
    setQBankPath({ type: null, session: null, section: null })
    loadAllData()
  }, [propOffering])

  const loadAllData = async () => {
    if (!students || students.length === 0) {
      setLoading(true)
    }
    try {
      const offeringId = propOffering._id
      const courseId = propOffering.course?._id || offering?.course?._id

      // 1. Fire all primary dashboard requests in parallel via Promise.allSettled
      const [
        offeringResult,
        studentResult,
        assessmentsResult,
        attainmentResult,
        qBankResult,
        coResult,
        poResult,
        surveyResult,
        marksResult,
        copoReqResult,
        actResult
      ] = await Promise.allSettled([
        apiService.getCourseOffering(offeringId),
        apiService.getTeacherStudents(offeringId),
        apiService.getAssessments(offeringId),
        apiService.getAttainmentData(offeringId),
        courseId ? apiService.getQuestionBank(courseId) : Promise.resolve({ papers: [] }),
        courseId ? apiService.getCourseOutcomes(courseId) : Promise.resolve({ outcomes: [] }),
        apiService.getProgramOutcomes(),
        apiService.getSurveys(offeringId),
        apiService.getMarksSpreadsheet(offeringId),
        courseId ? apiService.getMyCOPORequests(courseId) : Promise.resolve({ requests: [] }),
        apiService.getRecentActivities(offeringId)
      ])

      // 2. Unpack Offering & CO-PO Mapping
      const currentOffering = (offeringResult.status === 'fulfilled' && offeringResult.value?.offering)
        ? offeringResult.value.offering
        : propOffering
      setOffering(currentOffering)

      const rawMapping = currentOffering.course?.coPoMapping || {}
      const normalizedCoMapping = {}
      Object.keys(rawMapping).forEach(coKey => {
        const normCo = coKey.replace(/\s+/g, '').toUpperCase()
        normalizedCoMapping[normCo] = {}
        if (rawMapping[coKey] && typeof rawMapping[coKey] === 'object') {
          Object.keys(rawMapping[coKey]).forEach(poKey => {
            const normPo = poKey.replace(/\s+/g, '').toUpperCase()
            normalizedCoMapping[normCo][normPo] = rawMapping[coKey][poKey]
          })
        }
      })
      setCoMapping(normalizedCoMapping)

      // 3. Unpack Students
      if (studentResult.status === 'fulfilled') {
        setStudents(studentResult.value?.students || [])
      }

      // 4. Unpack Assessments
      if (assessmentsResult.status === 'fulfilled') {
        const assessmentsData = assessmentsResult.value?.assessments || {}
        const flatAssessments = [
          ...(assessmentsData.cts || []),
          ...(assessmentsData.midTerm || []),
          ...(assessmentsData.final || []),
          ...(assessmentsData.assignments || []),
        ].filter(a => a && a._id)

        if (assessmentsData.attendance && assessmentsData.attendance._id) flatAssessments.push(assessmentsData.attendance)
        if (assessmentsData.performance && assessmentsData.performance._id) flatAssessments.push(assessmentsData.performance)
        if (assessmentsData.presentation && assessmentsData.presentation._id) flatAssessments.push(assessmentsData.presentation)
        if (assessmentsData.participation && assessmentsData.participation._id) flatAssessments.push(assessmentsData.participation)
        if (assessmentsData.projectReport && assessmentsData.projectReport._id) flatAssessments.push(assessmentsData.projectReport)

        setAssessments(flatAssessments)

        // Auto-resume question paper editor if URL specifies paper parameter
        const params = new URLSearchParams(window.location.search)
        const targetPaperId = params.get('paper')
        if (targetPaperId) {
          if (flatAssessments.length > 0) {
            const match = flatAssessments.find(a => a._id === targetPaperId)
            if (match && !isDirectMarksAssessment(match)) setActiveAssessmentForPaper(match)
          }
          if (isSessional) {
            const labFake = parseLabPaperId(targetPaperId)
            if (labFake) setActiveAssessmentForPaper(labFake)
          }
        }
      }

      // 5. Unpack Attainment
      if (attainmentResult.status === 'fulfilled' && attainmentResult.value) {
        setAttainmentData(attainmentResult.value)
        if (attainmentResult.value.kpiConfig) {
          setKpiInput(attainmentResult.value.kpiConfig)
        }
      }

      // 6. Unpack Question Bank
      if (qBankResult.status === 'fulfilled') {
        const rawPapers = qBankResult.value?.papers || []
        setQBankPapers(rawPapers.filter(p => !isDirectMarksAssessment(p?.assessment)))
      }

      // 7. Unpack Course Outcomes & Program Outcomes
      if (coResult.status === 'fulfilled') {
        setDbCourseOutcomes(coResult.value?.outcomes || coResult.value || [])
      }
      if (poResult.status === 'fulfilled') {
        setDbProgramOutcomes(poResult.value?.programOutcomes || poResult.value || [])
      }

      // 8. Unpack Survey (and fetch analytics asynchronously in background)
      if (surveyResult.status === 'fulfilled' && surveyResult.value?.survey) {
        const surveyObj = surveyResult.value.survey
        setSurvey(surveyObj)
        apiService.getSurveyAnalytics(surveyObj._id)
          .then(analytics => setSurveyResponsesCount(analytics.responses?.length || 0))
          .catch(() => setSurveyResponsesCount(0))
      } else {
        setSurvey(null)
        setSurveyResponsesCount(0)
      }

      // 9. Unpack Marks Spreadsheet
      if (marksResult.status === 'fulfilled' && marksResult.value) {
        const res = marksResult.value
        setMarksSpreadsheetData(res)
        if (res.assessments && res.assessments.length > 0) {
          if (!selectedAssessmentId) {
            setSelectedAssessmentId(res.assessments[0]._id)
            initializeTempMarks(res.marks, res.assessments[0]._id, res.metadata?.[res.assessments[0]._id], res.students)
          }
        }
      }

      // 10. Unpack Teacher Requests
      if (copoReqResult.status === 'fulfilled') {
        setTeacherRequests(copoReqResult.value?.requests || [])
      }

      // 11b. For sessional courses: load Lab Assessment Config, Evaluation COs, and Marks (for Assessment Summary + Reminders)
      const isSessionalCourse = currentOffering?.course?.courseType === 'sessional'
      if (isSessionalCourse && offeringId) {
        try {
          const labCfgData = await apiService.getLabConfig(offeringId)
          if (labCfgData?.config) setLabAssessmentConfig(labCfgData.config)
        } catch (e) {
          console.warn('Could not load lab config for sessional:', e.message)
        }
        try {
          const evalRes = await apiService.getLabEvaluationCO(offeringId)
          if (evalRes?.mappings) setLabEvalCOs(evalRes.mappings)
        } catch (e) {
          console.warn('Could not load lab evaluation COs for sessional:', e.message)
        }
        try {
          const marksRes = await apiService.getLabMarks(offeringId)
          if (marksRes?.marks) setLabStudentMarks(marksRes.marks)
        } catch (e) {
          console.warn('Could not load lab student marks for sessional:', e.message)
        }
        // 11c. Load per-student CO data for heatmap
        try {
          const coData = await apiService.getLabStudentCOData(offeringId)
          if (coData?.studentCOs) setSessionalStudentCOs(coData.studentCOs)
          if (coData?.studentPOs) setSessionalStudentPOs(coData.studentPOs)
        } catch (e) {
          console.warn('Could not load student CO data for sessional:', e.message)
        }
      }

      // 11. Unpack Recent Activities
      if (actResult.status === 'fulfilled' && actResult.value?.activities) {
        const formattedActs = actResult.value.activities.map(act => {
          const actId = act._id || act.id || Math.random().toString(36).substr(2, 9)
          const dateVal = act.createdAt ? new Date(act.createdAt) : new Date()
          const diffMs = Date.now() - dateVal.getTime()
          const diffMins = Math.floor(diffMs / 60000)
          const diffHours = Math.floor(diffMins / 60)
          const diffDays = Math.floor(diffHours / 24)

          let relativeTime = 'Just now'
          if (diffDays > 0) {
            relativeTime = `${diffDays} day${diffDays > 1 ? 's' : ''} ago`
          } else if (diffHours > 0) {
            relativeTime = `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`
          } else if (diffMins > 0) {
            relativeTime = `${diffMins} min${diffMins > 1 ? 's' : ''} ago`
          }

          const message = sanitizeActivityMsg(act.description || act.msg || act.action || 'Activity recorded', isIDP)
          return {
            ...act,
            _id: actId,
            id: actId,
            msg: message,
            description: message,
            time: relativeTime,
            relativeTime,
            createdAt: act.createdAt || new Date().toISOString(),
            action: act.action || 'Activity'
          }
        })
        setActivities(formattedActs)
      } else {
        setActivities([
          { id: 1, _id: 1, msg: `Course Dashboard opened for ${offering.course?.courseCode}`, description: `Course Dashboard opened for ${offering.course?.courseCode}`, time: 'Just now', relativeTime: 'Just now', action: 'Activity' }
        ])
      }

    } catch (err) {
      console.error('Error loading dashboard data:', err);
    } finally {
      setLoading(false)
    }
  }

  const handleResetActivities = async () => {
    if (!window.confirm('Are you sure you want to clear all recent activity logs for this course? This action cannot be undone.')) {
      return
    }
    const offId = offering?._id || propOffering?._id
    if (!offId) return
    try {
      await apiService.resetRecentActivities(offId)
      setActivities([])
    } catch (err) {
      console.error(err)
      alert('Failed to reset course activity logs: ' + err.message)
    }
  }



  const loadMarksSpreadsheet = async () => {
    try {
      const res = await apiService.getMarksSpreadsheet(offering._id)
      setMarksSpreadsheetData(res)
      if (res.assessments && res.assessments.length > 0) {
        // Default to first assessment if not selected
        const defaultId = selectedAssessmentId || res.assessments[0]._id
        setSelectedAssessmentId(defaultId)
        initializeTempMarks(res.marks, defaultId, res.metadata[defaultId], res.students)
      }
    } catch (err) {
      alert('Failed to load marks spreadsheet: ' + err.message)
    }
  }

  const [restoredDraftInfo, setRestoredDraftInfo] = useState(null)

  const getMarksDraftKey = useCallback((asmtId) => {
    if (!offering?._id || !asmtId) return null
    return `obe_marks_draft_${offering._id}_${asmtId}`
  }, [offering?._id])

  const initializeTempMarks = (marksMap, assessmentId, questions = [], studentsList = []) => {
    const temp = {}
    studentsList.forEach(s => {
      const sId = s._id
      temp[sId] = {}
      const existing = marksMap[sId]?.[assessmentId]

      if (questions && questions.length > 0) {
        let allQAbsent = true
        let hasAnyQ = false
        let qSum = 0
        questions.forEach(q => {
          const val = existing?.questionMarks?.[q.questionNumber] ?? ''
          temp[sId][q.questionNumber] = val
          if (val !== '') {
            hasAnyQ = true
            if (val === 'A' || String(val).trim().toUpperCase() === 'A') {
              // absent
            } else {
              allQAbsent = false
              qSum += parseFloat(val) || 0
            }
          }
        })

        if (hasAnyQ && allQAbsent) {
          temp[sId]['_ctTotal'] = 'A'
        } else if (existing?.totalMark === 'A' || existing?.isAbsent) {
          temp[sId]['_ctTotal'] = 'A'
          questions.forEach(q => {
            if (temp[sId][q.questionNumber] === '') {
              temp[sId][q.questionNumber] = 'A'
            }
          })
        } else if (hasAnyQ) {
          temp[sId]['_ctTotal'] = qSum
        } else if (existing?.totalMark !== undefined && existing?.totalMark !== null && existing?.totalMark !== '') {
          temp[sId]['_ctTotal'] = existing.totalMark
          const enteredTotal = parseFloat(existing.totalMark) || 0
          const totalMaxMarks = questions.reduce((sum, q) => sum + (parseFloat(q.maxMarks) || 0), 0)
          let accum = 0
          questions.forEach(q => {
            const qMax = parseFloat(q.maxMarks) || 0
            const proportion = totalMaxMarks > 0 ? qMax / totalMaxMarks : 1 / questions.length
            const distributed = Math.round((enteredTotal * proportion) * 2) / 2
            temp[sId][q.questionNumber] = distributed
            accum += distributed
          })
          const diff = enteredTotal - accum
          if (Math.abs(diff) > 0.01 && questions.length > 0) {
            const lastQ = questions[questions.length - 1].questionNumber
            temp[sId][lastQ] = Math.round(((temp[sId][lastQ] || 0) + diff) * 2) / 2
          }
        } else {
          temp[sId]['_ctTotal'] = ''
        }
      } else {
        temp[sId]['marks'] = existing?.totalMark ?? ''
      }
    })

    // Check for local unsaved marks draft
    const draftKey = getMarksDraftKey(assessmentId)
    if (draftKey) {
      try {
        const savedDraftRaw = localStorage.getItem(draftKey)
        if (savedDraftRaw) {
          const savedDraft = JSON.parse(savedDraftRaw)
          if (savedDraft && savedDraft.tempMarks && Object.keys(savedDraft.tempMarks).length > 0) {
            let hasAnyRealDraftValue = false
            Object.keys(savedDraft.tempMarks).forEach(sId => {
              if (temp[sId] && savedDraft.tempMarks[sId]) {
                Object.entries(savedDraft.tempMarks[sId]).forEach(([k, v]) => {
                  // Never overwrite an existing database mark with an empty string/blank from an unintended draft!
                  if (v !== '' && v !== undefined && v !== null) {
                    temp[sId][k] = v
                    hasAnyRealDraftValue = true
                  }
                })
              }
            })
            if (hasAnyRealDraftValue) {
              setRestoredDraftInfo({
                timestamp: savedDraft.timestamp ? new Date(savedDraft.timestamp).toLocaleTimeString() : 'recently',
                assessmentId
              })
            } else {
              setRestoredDraftInfo(null)
              try { localStorage.removeItem(draftKey) } catch (e) {}
            }
          } else {
            setRestoredDraftInfo(null)
          }
        } else {
          setRestoredDraftInfo(null)
        }
      } catch (e) {
        console.error('Failed to load local marks draft:', e)
        setRestoredDraftInfo(null)
      }
    } else {
      setRestoredDraftInfo(null)
    }

    setTempMarks(temp)
  }

  // Helper to persist current marks strictly as a local draft (zero database pollution)
  const saveCurrentDraftToLocalStorage = (asmtId = selectedAssessmentId) => {
    if (!asmtId || !offering?._id || !tempMarks || Object.keys(tempMarks).length === 0) return
    const draftKey = getMarksDraftKey(asmtId)
    if (draftKey) {
      try {
        localStorage.setItem(draftKey, JSON.stringify({
          tempMarks,
          timestamp: Date.now()
        }))
      } catch (e) {}
    }
  }

  // Persist unsaved tempMarks to localStorage as draft
  useEffect(() => {
    if (selectedAssessmentId && offering?._id && Object.keys(tempMarks).length > 0) {
      const draftKey = getMarksDraftKey(selectedAssessmentId)
      if (draftKey) {
        try {
          // Only save to localStorage if tempMarks actually has entered values
          const hasValues = Object.values(tempMarks).some(sMarks => 
            sMarks && Object.values(sMarks).some(v => v !== '' && v !== undefined && v !== null)
          )
          if (hasValues) {
            localStorage.setItem(draftKey, JSON.stringify({
              tempMarks,
              timestamp: Date.now()
            }))
          }
        } catch (e) {}
      }
    }
  }, [tempMarks, selectedAssessmentId, offering?._id, getMarksDraftKey])

  const handleDiscardMarksDraft = () => {
    const draftKey = getMarksDraftKey(selectedAssessmentId)
    if (draftKey) {
      try { localStorage.removeItem(draftKey) } catch (e) {}
    }
    setRestoredDraftInfo(null)
    initializeTempMarks(
      marksSpreadsheetData.marks,
      selectedAssessmentId,
      marksSpreadsheetData.metadata[selectedAssessmentId],
      marksSpreadsheetData.students
    )
  }

  // Seamless bi-directional mode switcher that guarantees marks are never lost or zeroed
  const handleMarksEntryModeChange = (newMode) => {
    setMarksEntryMode(newMode)
    const questions = marksSpreadsheetData.metadata[selectedAssessmentId] || []
    if (!questions || questions.length === 0) return

    setTempMarks(prev => {
      const next = { ...prev }
      const totalMaxMarks = questions.reduce((sum, q) => sum + (parseFloat(q.maxMarks) || 0), 0)

      Object.keys(next).forEach(sId => {
        const sMarks = { ...(next[sId] || {}) }
        if (newMode === 'total') {
          // If switching to total, compute _ctTotal from entered question marks if _ctTotal is empty
          const hasTotal = sMarks._ctTotal !== undefined && sMarks._ctTotal !== null && sMarks._ctTotal !== ''
          if (!hasTotal) {
            const hasAnyQ = questions.some(q => sMarks[q.questionNumber] !== undefined && sMarks[q.questionNumber] !== '')
            if (hasAnyQ) {
              const allQAbsent = questions.every(q => String(sMarks[q.questionNumber]).trim().toUpperCase() === 'A')
              if (allQAbsent) {
                sMarks._ctTotal = 'A'
              } else {
                sMarks._ctTotal = questions.reduce((acc, q) => {
                  const val = sMarks[q.questionNumber]
                  return acc + (String(val).trim().toUpperCase() === 'A' ? 0 : (parseFloat(val) || 0))
                }, 0)
              }
            }
          }
        } else if (newMode === 'perQuestion') {
          // If switching to per-question, distribute _ctTotal into question marks if questions are empty
          const hasAnyQ = questions.some(q => sMarks[q.questionNumber] !== undefined && sMarks[q.questionNumber] !== '')
          const hasTotal = sMarks._ctTotal !== undefined && sMarks._ctTotal !== null && sMarks._ctTotal !== ''
          if (!hasAnyQ && hasTotal) {
            if (String(sMarks._ctTotal).trim().toUpperCase() === 'A') {
              questions.forEach(q => { sMarks[q.questionNumber] = 'A' })
            } else {
              const enteredTotal = parseFloat(sMarks._ctTotal) || 0
              let accum = 0
              questions.forEach(q => {
                const qMax = parseFloat(q.maxMarks) || 0
                const proportion = totalMaxMarks > 0 ? qMax / totalMaxMarks : 1 / questions.length
                const distributed = Math.round((enteredTotal * proportion) * 2) / 2
                sMarks[q.questionNumber] = distributed
                accum += distributed
              })
              const diff = enteredTotal - accum
              if (Math.abs(diff) > 0.01 && questions.length > 0) {
                const lastQ = questions[questions.length - 1].questionNumber
                sMarks[lastQ] = Math.round(((sMarks[lastQ] || 0) + diff) * 2) / 2
              }
            }
          }
        }
        next[sId] = sMarks
      })
      return next
    })
  }

  const handleAssessmentChange = (id) => {
    const currentId = selectedAssessmentId
    if (currentId && currentId !== id) {
      // Strictly save local draft only — never push to database until explicitly requested
      saveCurrentDraftToLocalStorage(currentId)
    }
    setSelectedAssessmentId(id)
    initializeTempMarks(
      marksSpreadsheetData.marks,
      id,
      marksSpreadsheetData.metadata[id],
      marksSpreadsheetData.students
    )
  }

  // ─── Browser History & Navigation Synchronization Handlers ───
  const handleSelectTab = (tabId, pushHistory = true) => {
    if (tabId === activeTab && !activeAssessmentForPaper) return;
    if (activeTab === 'marksEntry') {
      // Strictly save local draft only — never push to database until explicitly requested
      saveCurrentDraftToLocalStorage(selectedAssessmentId);
    }
    setActiveTab(tabId);
    localStorage.setItem("teacherActiveTab", tabId);

    if (activeAssessmentForPaper) {
      setActiveAssessmentForPaper(null);
    }

    if (pushHistory && offering?._id) {
      const url = new URL(window.location.href);
      url.searchParams.set('offering', offering._id);
      url.searchParams.set('tab', tabId);
      url.searchParams.delete('paper');
      window.history.pushState({
        view: 'offering',
        offeringId: offering._id,
        tab: tabId,
        paperId: null
      }, '', url.toString());
    }
  };

  const handleOpenQuestionPaper = (assessment, pushHistory = true) => {
    if (!assessment) return;
    if (isDirectMarksAssessment(assessment)) {
      alert('This assessment is for direct marks entry only and does not require a question paper. Please enter marks in the Marks Entry tab.');
      return;
    }
    wakeUpMLService({ silent: true });
    setActiveAssessmentForPaper(assessment);
    if (pushHistory && offering?._id && assessment?._id) {
      const isSess = offering?.course?.courseType === 'sessional';
      const targetTab = isSess ? 'labSetup' : 'assessments';
      const url = new URL(window.location.href);
      url.searchParams.set('offering', offering._id);
      url.searchParams.set('tab', targetTab);
      url.searchParams.set('paper', assessment._id);
      window.history.pushState({
        view: 'paper',
        offeringId: offering._id,
        tab: targetTab,
        paperId: assessment._id
      }, '', url.toString());
    }
  };

  const handleCloseQuestionPaper = () => {
    setActiveAssessmentForPaper(null);
    const url = new URL(window.location.href);
    url.searchParams.delete('paper');
    const isSess = offering?.course?.courseType === 'sessional';
    const fallbackTab = isSess ? 'labSetup' : 'assessments';
    if (offering?._id) {
      window.history.pushState({
        view: 'offering',
        offeringId: offering._id,
        tab: activeTab || fallbackTab,
        paperId: null
      }, '', url.toString());
    }
    loadAllData();
  };

  useEffect(() => {
    const handlePopState = (e) => {
      const state = e.state;
      const params = new URLSearchParams(window.location.search);
      const paperId = state?.paperId || params.get('paper');
      const tabId = state?.tab || params.get('tab');

      if (paperId) {
        // Navigated forward to question paper editor
        const match = assessments.find(a => a._id === paperId);
        if (match) {
          const aType = (match.type || '').toLowerCase();
          const aName = (match.name || '').toLowerCase();
          const isDirect = ['attendance', 'performance', 'participation'].includes(match.type) ||
            aType.includes('attendance') || aType.includes('performance') || aType.includes('participation') ||
            aName.includes('attendance') || aName.includes('performance') || aName.includes('participation');
          if (!isDirect) {
            setActiveAssessmentForPaper(match);
          }
        } else if (isSessional) {
          const labFake = parseLabPaperId(paperId);
          if (labFake) {
            setActiveAssessmentForPaper(labFake);
          }
        }
      } else {
        // Navigated back from question paper editor to dashboard
        if (activeAssessmentForPaper) {
          setActiveAssessmentForPaper(null);
          loadAllData();
        }
        if (tabId && tabId !== activeTab) {
          setActiveTab(tabId);
        }
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [assessments, activeAssessmentForPaper, activeTab, isSessional]);

  const handleSpreadsheetMarkChange = (studentId, key, val, maxVal, questionsList = []) => {
    // If teacher inputs 'a' or 'A', treat as Absent
    const isAbsentInput = typeof val === 'string' && val.trim().toUpperCase() === 'A'
    if (isAbsentInput) {
      setTempMarks(prev => {
        const studentPrev = prev[studentId] || {}
        if (key === '_ctTotal') {
          const newObj = { ...studentPrev, _ctTotal: 'A' }
          if (questionsList && questionsList.length > 0) {
            questionsList.forEach(q => { newObj[q.questionNumber] = 'A' })
          }
          return { ...prev, [studentId]: newObj }
        } else {
          const newObj = { ...studentPrev, [key]: 'A' }
          if (questionsList && questionsList.length > 0) {
            const allQAbsent = questionsList.every(q => {
              const qVal = q.questionNumber === key ? 'A' : newObj[q.questionNumber]
              return String(qVal).trim().toUpperCase() === 'A'
            })
            if (allQAbsent) {
              newObj._ctTotal = 'A'
            } else {
              newObj._ctTotal = questionsList.reduce((acc, q) => {
                const qVal = q.questionNumber === key ? 'A' : newObj[q.questionNumber]
                return acc + (String(qVal).trim().toUpperCase() === 'A' ? 0 : (parseFloat(qVal) || 0))
              }, 0)
            }
          }
          return { ...prev, [studentId]: newObj }
        }
      })
      return
    }

    if (val !== '' && (isNaN(val) || parseFloat(val) < 0 || parseFloat(val) > maxVal)) {
      return // invalid
    }
    setTempMarks(prev => {
      const studentPrev = prev[studentId] || {}
      if (key === '_ctTotal') {
        const newObj = { ...studentPrev, _ctTotal: val }
        if (questionsList && questionsList.length > 0) {
          if (val === '') {
            questionsList.forEach(q => { newObj[q.questionNumber] = '' })
          } else {
            const enteredTotal = parseFloat(val) || 0
            const totalMaxMarks = questionsList.reduce((sum, q) => sum + (parseFloat(q.maxMarks) || 0), 0)
            let accum = 0
            questionsList.forEach(q => {
              const qMax = parseFloat(q.maxMarks) || 0
              const proportion = totalMaxMarks > 0 ? qMax / totalMaxMarks : 1 / questionsList.length
              const distributed = Math.round((enteredTotal * proportion) * 2) / 2
              newObj[q.questionNumber] = distributed
              accum += distributed
            })
            const diff = enteredTotal - accum
            if (Math.abs(diff) > 0.01 && questionsList.length > 0) {
              const lastQ = questionsList[questionsList.length - 1].questionNumber
              newObj[lastQ] = Math.round(((newObj[lastQ] || 0) + diff) * 2) / 2
            }
          }
        }
        return { ...prev, [studentId]: newObj }
      } else {
        const newObj = { ...studentPrev, [key]: val }
        if (questionsList && questionsList.length > 0) {
          const enteredQs = questionsList.filter(q => {
            const qVal = q.questionNumber === key ? val : newObj[q.questionNumber]
            return qVal !== undefined && qVal !== null && qVal !== ''
          })
          if (enteredQs.length === 0) {
            newObj._ctTotal = ''
          } else if (enteredQs.every(q => {
            const qVal = q.questionNumber === key ? val : newObj[q.questionNumber]
            return String(qVal).trim().toUpperCase() === 'A'
          })) {
            newObj._ctTotal = 'A'
          } else {
            newObj._ctTotal = questionsList.reduce((acc, q) => {
              const qVal = q.questionNumber === key ? val : newObj[q.questionNumber]
              return acc + (String(qVal).trim().toUpperCase() === 'A' ? 0 : (parseFloat(qVal) || 0))
            }, 0)
          }
        }
        return { ...prev, [studentId]: newObj }
      }
    })
  }

  const saveSpreadsheetMarks = async () => {
    setSaving(true)
    try {
      const questions = marksSpreadsheetData.metadata[selectedAssessmentId] || []
      const selectedAsmt = (marksSpreadsheetData.assessments || []).find(a => a._id === selectedAssessmentId)
      const isCTWithUniformCO = selectedAsmt && selectedAsmt.type === 'cts' && questions.length > 0 &&
        new Set(questions.map(q => (q.co || 'NONE').toUpperCase().replace(/[\s-_]/g, ''))).size === 1
      const isTotalMode = marksEntryMode === 'total' && isCTWithUniformCO

      const payload = marksSpreadsheetData.students.map(s => {
        const sId = s._id
        const studentTemp = tempMarks[sId] || {}

        let totalMark = 0
        const questionMarks = {}
        let isEmpty = true
        let isAbsent = false

        if (questions && questions.length > 0) {
          if (isTotalMode) {
            // Total mode: distribute the entered total proportionally across questions
            let totalVal = studentTemp['_ctTotal']
            // Fallback if _ctTotal is empty but question marks exist
            if ((totalVal === undefined || totalVal === null || totalVal === '') && questions.some(q => studentTemp[q.questionNumber] !== undefined && studentTemp[q.questionNumber] !== '')) {
              const allQAbsent = questions.every(q => String(studentTemp[q.questionNumber]).trim().toUpperCase() === 'A')
              if (allQAbsent) {
                totalVal = 'A'
              } else {
                totalVal = questions.reduce((acc, q) => acc + (String(studentTemp[q.questionNumber]).trim().toUpperCase() === 'A' ? 0 : (parseFloat(studentTemp[q.questionNumber]) || 0)), 0)
              }
            }

            if (totalVal !== undefined && totalVal !== null && totalVal !== '') {
              if (String(totalVal).trim().toUpperCase() === 'A') {
                totalMark = 0
                isAbsent = true
                questions.forEach(q => {
                  questionMarks[q.questionNumber] = 'A'
                })
              } else {
                const enteredTotal = parseFloat(totalVal) || 0
                const totalMaxMarks = questions.reduce((sum, q) => sum + (parseFloat(q.maxMarks) || 0), 0)
                questions.forEach(q => {
                  const qMax = parseFloat(q.maxMarks) || 0
                  const proportion = totalMaxMarks > 0 ? qMax / totalMaxMarks : 1 / questions.length
                  const distributed = Math.round((enteredTotal * proportion) * 2) / 2 // round to nearest 0.5
                  questionMarks[q.questionNumber] = distributed
                  totalMark += distributed
                })
                // Adjust rounding difference on last question
                const diff = enteredTotal - totalMark
                if (Math.abs(diff) > 0.01 && questions.length > 0) {
                  const lastQ = questions[questions.length - 1].questionNumber
                  questionMarks[lastQ] = (questionMarks[lastQ] || 0) + diff
                  totalMark = enteredTotal
                }
              }
              isEmpty = false
            }
          } else {
            // Per-question mode
            let anyEntered = false
            let allAbsent = questions.length > 0
            questions.forEach(q => {
              const val = studentTemp[q.questionNumber]
              if (val !== undefined && val !== null && val !== '') {
                anyEntered = true
                if (String(val).trim().toUpperCase() === 'A') {
                  questionMarks[q.questionNumber] = 'A'
                  isAbsent = true
                } else {
                  allAbsent = false
                  const markVal = parseFloat(val) || 0
                  questionMarks[q.questionNumber] = markVal
                  totalMark += markVal
                }
              } else {
                allAbsent = false
              }
            })

            // Fallback: if questions not entered, but _ctTotal was entered
            if (!anyEntered && studentTemp['_ctTotal'] !== undefined && studentTemp['_ctTotal'] !== null && studentTemp['_ctTotal'] !== '') {
              const totalVal = studentTemp['_ctTotal']
              if (String(totalVal).trim().toUpperCase() === 'A') {
                totalMark = 0
                isAbsent = true
                allAbsent = true
                anyEntered = true
                questions.forEach(q => { questionMarks[q.questionNumber] = 'A' })
              } else {
                const enteredTotal = parseFloat(totalVal) || 0
                const totalMaxMarks = questions.reduce((sum, q) => sum + (parseFloat(q.maxMarks) || 0), 0)
                let accum = 0
                questions.forEach(q => {
                  const qMax = parseFloat(q.maxMarks) || 0
                  const proportion = totalMaxMarks > 0 ? qMax / totalMaxMarks : 1 / questions.length
                  const distributed = Math.round((enteredTotal * proportion) * 2) / 2
                  questionMarks[q.questionNumber] = distributed
                  accum += distributed
                })
                const diff = enteredTotal - accum
                if (Math.abs(diff) > 0.01 && questions.length > 0) {
                  const lastQ = questions[questions.length - 1].questionNumber
                  questionMarks[lastQ] = (questionMarks[lastQ] || 0) + diff
                }
                totalMark = enteredTotal
                anyEntered = true
                allAbsent = false
              }
            }

            if (anyEntered) {
              isEmpty = false
              if (allAbsent) isAbsent = true
            }
          }
        } else {
          const val = studentTemp['marks']
          if (val !== undefined && val !== null && val !== '') {
            if (String(val).trim().toUpperCase() === 'A') {
              totalMark = 0
              isAbsent = true
            } else {
              totalMark = parseFloat(val) || 0
            }
            isEmpty = false
          }
        }

        return {
          studentId: sId,
          questionMarks,
          totalMark,
          isAbsent,
          isEmpty
        }
      })

      await apiService.saveMarksSpreadsheet(offering._id, {
        assessmentId: selectedAssessmentId,
        marks: payload
      })

      const draftKey = getMarksDraftKey(selectedAssessmentId)
      if (draftKey) {
        try { localStorage.removeItem(draftKey) } catch (e) {}
      }
      setRestoredDraftInfo(null)

      alert('Marks saved and attainments calculated successfully!')
      loadAllData() // refresh assessments & attainment tables
      loadMarksSpreadsheet() // refresh database marks
    } catch (err) {
      alert('Failed to save marks: ' + err.message)
    } finally {
      setSaving(false)
    }
  }

  // Build create assessment payload based on type
  const buildAssessmentPayload = () => {
    const { type, maxMarks, durationValue, durationUnit, co, deadline, isExtraCT, parentCTId, parentCTName } = newAssessment
    const payload = { type, maxMarks, isExtraCT, parentCTId, parentCTName }

    if (type === 'cts' || type === 'midTerm' || type === 'final') {
      // Duration as formatted string
      const val = parseInt(durationValue) || 0
      if (durationUnit === 'Hours') {
        payload.examDuration = val === 1 ? '1 Hour' : `${val} Hours`
      } else {
        payload.examDuration = `${val} Minutes`
      }
    } else if (type === 'assignments' || type === 'presentation' || type === 'projectReport') {
      payload.deadline = deadline || null
      payload.co = co || 'NONE'
    } else if (type === 'attendance' || type === 'performance' || type === 'participation') {
      payload.co = co || 'NONE'
    }

    return payload
  }

  // Smart defaults when assessment type changes
  const handleAssessmentTypeChange = (type) => {
    const defaults = { type, maxMarks: newAssessment.maxMarks, isExtraCT: false, parentCTId: '', parentCTName: '' }
    const credits = parseFloat(offering?.course?.creditHours || offering?.course?.numCredits) || 3
    const standardCTCount = Math.max(1, Math.floor(credits))

    if (type === 'cts') {
      const existingCTs = assessments.filter(a => a.type === 'cts')
      const stdCTs = existingCTs.filter(a => !a.isExtraCT)
      if (stdCTs.length >= standardCTCount && stdCTs.length > 0) {
        const parent = stdCTs[0]
        Object.assign(defaults, {
          isExtraCT: true,
          parentCTId: parent._id,
          parentCTName: parent.name,
          maxMarks: parent.maxMarks || 10,
          durationValue: 30,
          durationUnit: 'Minutes',
          co: parent.co || 'NONE',
          deadline: ''
        })
      } else {
        Object.assign(defaults, { maxMarks: 10, durationValue: 30, durationUnit: 'Minutes', co: 'NONE', deadline: '' })
      }
    } else if (type === 'midTerm') {
      Object.assign(defaults, { maxMarks: Math.round(credits * 30), durationValue: 90, durationUnit: 'Minutes', co: 'NONE', deadline: '' })
    } else if (type === 'final') {
      Object.assign(defaults, { maxMarks: Math.round(credits * 50), durationValue: 3, durationUnit: 'Hours', co: 'NONE', deadline: '' })
    } else if (type === 'assignments' || type === 'presentation' || type === 'projectReport') {
      Object.assign(defaults, { maxMarks: 10, durationValue: 0, durationUnit: 'Minutes', co: 'NONE', deadline: '' })
    } else if (type === 'attendance' || type === 'performance' || type === 'participation') {
      Object.assign(defaults, { maxMarks: type === 'attendance' ? 5 : 10, durationValue: 0, durationUnit: 'Minutes', co: 'NONE', deadline: '' })
    }
    setNewAssessment(defaults)
  }

  const openCreateModal = () => {
    const existingTypes = {}
    assessments.forEach(a => { existingTypes[a.type] = true })

    // Check if total marks cap is already reached
    const credits = parseFloat(offering?.course?.creditHours || offering?.course?.numCredits) || 3
    const courseMax = credits === 2 ? 200 : 300
    const currentTotal = assessments
      .filter(a => !(a.type === 'cts' && (a.isExtraCT || (a.name && a.name.toLowerCase().startsWith('extra ct')))))
      .reduce((sum, a) => sum + (parseFloat(a.maxMarks) || 0), 0)

    if (currentTotal >= courseMax) {
      // Only allow Extra CT creation when cap is reached
      const stdCTs = assessments.filter(a => a.type === 'cts' && !a.isExtraCT)
      const standardCTCount = Math.max(1, Math.floor(credits))
      if (stdCTs.length >= standardCTCount && stdCTs.length > 0) {
        // Allow Extra CT
        handleAssessmentTypeChange('cts')
        setShowCreateDialog(true)
        return
      }
      alert(`Total allocated marks (${currentTotal}/${courseMax}) have reached the maximum for this ${credits}-credit course. No more assessments can be created except Extra CTs.`)
      return
    }

    let typeToUse = newAssessment.type || 'cts'
    if (['midTerm', 'final', 'attendance', 'performance', 'presentation', 'participation', 'projectReport'].includes(typeToUse) && existingTypes[typeToUse]) {
      typeToUse = 'cts'
    }
    handleAssessmentTypeChange(typeToUse)
    setShowCreateDialog(true)
  }

  // Create assessment
  const handleCreateAssessment = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      const payload = buildAssessmentPayload()
      await apiService.createAssessment(offering._id, payload)
      alert('Assessment created successfully.')
      setShowCreateDialog(false)
      loadAllData()
    } catch (err) {
      alert('Failed to create assessment: ' + err.message)
    } finally {
      setSaving(false)
    }
  }

  // Open Delete Confirmation Modal for Theory Assessment
  const handleOpenDeleteModal = (assessment) => {
    if (!assessment) return
    const marksCount = getStudentMarksCountForAssessment(assessment._id)
    setDeleteAssessmentModal({
      assessment,
      marksCount
    })
  }

  // Confirm and execute Assessment Deletion
  const handleConfirmDeleteAssessment = async () => {
    if (!deleteAssessmentModal?.assessment) return
    const id = deleteAssessmentModal.assessment._id
    setDeletingAssessment(true)
    try {
      await apiService.deleteAssessment(id)
      setDeleteAssessmentModal(null)
      loadAllData()
    } catch (err) {
      alert('Failed to delete assessment: ' + err.message)
    } finally {
      setDeletingAssessment(false)
    }
  }

  // Count students with marks entered for an assessment in theory
  const getStudentMarksCountForAssessment = (assessmentId) => {
    if (!marksSpreadsheetData?.marks) return 0
    let count = 0
    Object.values(marksSpreadsheetData.marks).forEach(sMarks => {
      const aMark = sMarks?.[assessmentId]
      if (aMark && (aMark.isAbsent || (aMark.totalMark !== undefined && aMark.totalMark !== null && aMark.totalMark !== '') || (aMark.questionMarks && aMark.questionMarks.some(q => q.mark > 0 || q.isAbsent)))) {
        count++
      }
    })
    return count
  }

  // Open Theory Transfer Modal
  const handleOpenTheoryTransferModal = (assessment) => {
    if (!assessment) return

    const singleTypes = ['attendance', 'performance', 'participation', 'presentation', 'projectReport']
    const existingTypes = {}
    assessments.forEach(a => { existingTypes[a.type] = true })

    const convertTypes = [
      { type: 'presentation', label: 'Presentation' },
      { type: 'attendance', label: 'Attendance' },
      { type: 'assignments', label: 'Assignment' },
      { type: 'performance', label: 'Class Performance' },
      { type: 'participation', label: 'Class Participation' },
      { type: 'projectReport', label: 'Project Report' },
      { type: 'cts', label: 'Class Test (CT)' }
    ].filter(t => (!singleTypes.includes(t.type) || !existingTypes[t.type]) && t.type !== assessment.type)

    const existingTargets = assessments.filter(a => a._id !== assessment._id && !['midTerm', 'final'].includes(a.type))

    const defaultTargetType = convertTypes[0]?.type || ''
    const defaultCO = defaultTargetType === 'attendance' ? 'NONE' : (assessment.co && assessment.co !== 'NONE' ? assessment.co : (availableCourseCOs[0] || 'CO1'))

    setTheoryTransferModal({
      source: assessment,
      targetMode: defaultTargetType ? 'new' : (existingTargets[0] ? 'existing' : 'new'),
      targetType: defaultTargetType,
      targetName: '',
      targetAssessmentId: existingTargets[0]?._id || '',
      targetMaxMarks: assessment.maxMarks || 10,
      targetCO: defaultCO,
      availableNewTypes: convertTypes,
      existingTargets
    })
  }

  // Confirm Theory Transfer Marks
  const handleConfirmTheoryTransferMarks = async () => {
    if (!theoryTransferModal) return
    try {
      setTransferringTheoryMarks(true)
      const { source, targetMode, targetType, targetName, targetAssessmentId, targetMaxMarks, targetCO } = theoryTransferModal
      await apiService.transferTheoryAssessmentMarks({
        offeringId: offering._id,
        sourceAssessmentId: source._id,
        targetMode,
        targetType,
        targetName,
        targetAssessmentId,
        targetMaxMarks,
        targetCO
      })

      setTheoryTransferModal(null)
      await loadAllData()
    } catch (err) {
      alert('Failed to transfer assessment marks: ' + (err.message || 'Unknown error'))
    } finally {
      setTransferringTheoryMarks(false)
    }
  }

  // Update Mapped CO dynamically for marks-entry-only assessments (Attendance, Performance, Participation, etc.)
  const handleDirectAssessmentCOChange = async (assessment, newCO) => {
    if (!assessment || !assessment._id) return
    const targetCO = newCO === 'NONE' ? 'NONE' : newCO
    if (assessment.co === targetCO) return

    setUpdatingCOAssessmentId(assessment._id)

    // 1. Optimistic local state update for zero-latency UI reaction
    setAssessments(prev => prev.map(a => a._id === assessment._id ? { ...a, co: targetCO } : a))
    setMarksSpreadsheetData(prev => {
      if (!prev || !prev.assessments) return prev
      return {
        ...prev,
        assessments: prev.assessments.map(a => a._id === assessment._id ? { ...a, co: targetCO } : a)
      }
    })
    setCombinedBatchSpreadsheetData(prev => {
      if (!prev || !prev.assessments) return prev
      return {
        ...prev,
        assessments: prev.assessments.map(a => a._id === assessment._id ? { ...a, co: targetCO } : a)
      }
    })

    // 2. Persist to database & trigger server-side attainment recalculation
    try {
      await apiService.updateAssessment(assessment._id, { co: targetCO })
      await loadAllData()
    } catch (err) {
      console.error('Failed to update assessment CO:', err)
      alert('Failed to update mapped CO: ' + (err.message || 'Unknown error'))
      loadAllData()
    } finally {
      setUpdatingCOAssessmentId(null)
    }
  }

  // Save modified KPI configuration
  const saveKpiConfig = async () => {
    setSaving(true)
    try {
      await apiService.updateKpiConfig(offering._id, kpiInput)
      alert('KPI Thresholds updated successfully!')
      loadAllData()
    } catch (err) {
      alert('Failed to update KPIs: ' + err.message)
    } finally {
      setSaving(false)
    }
  }

  // Duplicate paper from bank
  const handleDuplicatePaper = async (paperId) => {
    try {
      await apiService.duplicateQuestionPaper(paperId, offering._id)
      alert('Question paper duplicated into your current offering successfully! Check the Assessments tab.')
      loadAllData()
    } catch (err) {
      alert('Failed to duplicate paper: ' + err.message)
    }
  }

  // Client-side export to Word
  const exportToWord = (htmlContent, fileName = 'question_paper.doc') => {
    const header = "<html xmlns:o='urn:schemas-microsoft-com:office:office' " +
      "xmlns:w='urn:schemas-microsoft-com:office:word' " +
      "xmlns='http://www.w3.org/TR/REC-html40'>" +
      "<head><title>Question Paper</title><style>" +
      "body { font-family: 'Times New Roman', Times, serif; padding: 20px; }" +
      "table { border-collapse: collapse; width: 100%; }" +
      "th, td { border: 1px solid black; padding: 8px; text-align: left; }" +
      "</style></head><body>"
    const footer = "</body></html>"
    const sourceHTML = header + htmlContent + footer

    const blob = new Blob(['\ufeff' + sourceHTML], {
      type: 'application/msword'
    })

    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = fileName
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  // Client side export to PDF / Print
  const handlePrint = (htmlContent) => {
    const printWindow = window.open('', '_blank')
    printWindow.document.write(`
      <html>
        <head>
          <title>Print Question Paper</title>
          <style>
            body { font-family: 'Times New Roman', Times, serif; padding: 40px; line-height: 1.6; }
            table { border-collapse: collapse; width: 100%; margin-top: 10px; }
            th, td { border: 1px solid #000; padding: 8px; text-align: left; }
            .header-table { border: none !important; margin-bottom: 20px; }
            .header-table td { border: none !important; }
            @media print {
              body { padding: 0; }
              button { display: none; }
            }
          </style>
        </head>
        <body>
          ${htmlContent}
          <script>
            window.onload = function() {
              window.print();
              setTimeout(function() { window.close(); }, 500);
            }
          </script>
        </body>
      </html>
    `)
    printWindow.document.close()
  }

function EditorLoadingFallback() {
  const [showSlowNotice, setShowSlowNotice] = useState(false)
  const [showReload, setShowReload] = useState(false)

  useEffect(() => {
    const timer1 = setTimeout(() => setShowSlowNotice(true), 3000)
    const timer2 = setTimeout(() => setShowReload(true), 10000)
    return () => {
      clearTimeout(timer1)
      clearTimeout(timer2)
    }
  }, [])

  return (
    <div className="bg-white rounded-2xl shadow-md border border-gray-200/80 p-12 flex flex-col items-center justify-center gap-4 min-h-[50vh] text-center max-w-lg mx-auto my-12">
      <div className="relative flex items-center justify-center">
        <Loader2 className="animate-spin text-green-700" size={44} />
      </div>
      <div className="space-y-1">
        <h3 className="text-gray-800 font-bold text-lg">Loading Question Paper Editor...</h3>
        <p className="text-gray-500 text-sm font-medium">Preparing editor tools, math engines & formatting canvas</p>
      </div>
      {showSlowNotice && (
        <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-2.5 text-xs text-green-800 font-medium animate-fadeIn">
          Loading editor assets from cloud. Opening shortly...
        </div>
      )}
      {showReload && (
        <button
          onClick={() => window.location.reload()}
          className="mt-2 px-4 py-2 bg-green-700 hover:bg-green-800 text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer"
        >
          Reload Page
        </button>
      )}
    </div>
  )
}

  // If question paper editor is open, render it instead of the dashboard
  if (activeAssessmentForPaper) {
    const isLab = !!activeAssessmentForPaper._labContext;
    return (
      <ErrorBoundary>
        <Suspense fallback={<EditorLoadingFallback />}>
          {isLab ? (
            <LabQuestionPaperEditor
              assessment={activeAssessmentForPaper}
              offering={offering}
              onBack={handleCloseQuestionPaper}
            />
          ) : (
            <QuestionPaperEditor
              assessment={activeAssessmentForPaper}
              offering={offering}
              onBack={handleCloseQuestionPaper}
            />
          )}
        </Suspense>
      </ErrorBoundary>
    )
  }

  const semName = offering.semester?.semesterName || '';
  const formattedSemName = semName ? semName.charAt(0).toUpperCase() + semName.slice(1).toLowerCase() : '';
  const academicYear = offering.academicYear || offering.semester?.academicYear || '';
  const sessionDisplay = formattedSemName && academicYear ? `${formattedSemName} (${academicYear})` : formattedSemName || academicYear || 'N/A';

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Top Banner / Course Header */}
      <div className="no-print bg-gradient-to-br from-white via-green-50/20 to-blue-50/20 rounded-2xl shadow-xl p-6 border border-green-200 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-start gap-3.5">
          <button
            onClick={onBackToDashboard}
            className="p-2 mt-0.5 hover:bg-green-50 rounded-xl text-green-700 transition-colors border border-green-200 shrink-0 cursor-pointer shadow-xs hover:shadow-sm"
            title="Back to Course Sections"
          >
            <ArrowLeft size={17} />
          </button>
          <div className="space-y-1">
            <h1 className="text-2xl font-extrabold text-gray-800 tracking-tight">
              {offering.course?.courseCode} — {offering.course?.courseName}
            </h1>
            <p className="text-gray-500 font-semibold text-sm">
              {sessionDisplay} • Batch {offering.batch?.name || 'N/A'} • {offering.course?.creditHours} Credits
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 pl-11 md:pl-0">
          <span className="bg-purple-50 text-purple-700 border border-purple-200 text-xs px-3 py-1.5 rounded-lg font-bold">
            Level {offering.course?.level || '1'}, Term {offering.course?.term || 'I'}
          </span>
          <span className="bg-blue-50 text-blue-700 border border-blue-200 text-xs px-3 py-1.5 rounded-lg font-bold">
            Section {offering.section || 'A'}
          </span>
          <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs px-3 py-1.5 rounded-lg font-bold">
            {students.length} Students
          </span>
        </div>
      </div>

      {/* Tabs Menu -- Theory vs Sessional */}
      {(() => {
        const isSessional = offering && offering.course && offering.course.courseType === 'sessional';
        const theoryTabs = [
          { id: 'overview', label: 'Course Overview', icon: BookOpen },
          { id: 'coMapping', label: 'CO-PO Mapping', icon: Network },
          { id: 'students', label: 'Student Table', icon: Users },
          { id: 'assessments', label: 'Assessments', icon: ClipboardList },
          { id: 'questionBank', label: 'Question Archives', icon: FolderOpen },
          { id: 'marksEntry', label: 'Marks Entry', icon: CheckSquare },
          { id: 'attainment', label: 'Attainment', icon: Award },
          { id: 'reports', label: 'Reports', icon: BarChart3 },
          { id: 'evaluation', label: 'Course Survey', icon: MessageSquare },
        ];
        const sessionalTabs = [
          { id: 'overview', label: 'Course Overview', icon: BookOpen },
          { id: 'coMapping', label: 'CO-PO Mapping', icon: Network },
          { id: 'students', label: 'Student Table', icon: Users },
          { id: 'labSetup', label: 'Lab Assessments', icon: FlaskConical },
          { id: 'labCPE', label: 'CPE Marks', icon: PenLine },
          { id: 'labReport', label: 'Lab Report', icon: FileText },
          { id: 'labOtherMarks', label: 'Component Marks', icon: LayoutList },
          { id: 'labMarksheet', label: 'Marksheet', icon: ClipboardCheck },
          { id: 'attainment', label: 'Attainment', icon: Award },
          { id: 'reports', label: 'Reports', icon: BarChart3 },
          { id: 'evaluation', label: 'Course Survey', icon: MessageSquare },
          { id: 'questionBank', label: 'Question Archives', icon: FolderOpen },
        ];
        const idpTabs = [
          { id: 'overview', label: 'Course Overview', icon: BookOpen },
          { id: 'coMapping', label: 'CO-PO Mapping', icon: Network },
          { id: 'projectGroups', label: 'Project Groups', icon: FolderGit2 },
          { id: 'students', label: 'Student Table', icon: Users },
          { id: 'labSetup', label: 'Project Setup', icon: FlaskConical },
          { id: 'labCPE', label: 'Project Proposal', icon: PenLine },
          { id: 'labReport', label: 'Term Final Presentation', icon: Presentation },
          { id: 'labMarksheet', label: 'Marksheet', icon: ClipboardCheck },
          { id: 'attainment', label: 'Attainment', icon: Award },
          { id: 'reports', label: 'Reports', icon: BarChart3 },
          { id: 'evaluation', label: 'Course Survey', icon: MessageSquare },
        ];
        const tabs = isIDP ? idpTabs : isSessional ? sessionalTabs : theoryTabs;
        return (
          <div className="no-print bg-white rounded-xl shadow-md border border-gray-150 p-2 flex flex-wrap gap-1">
            {isIDP ? (
              <div className="w-full flex items-center justify-between px-2 pb-1.5 border-b border-emerald-100 mb-1">
                <div className="flex items-center gap-2">
                  <Award size={14} className="text-emerald-700" />
                  <span className="text-xs font-bold text-emerald-800 uppercase tracking-wide">Integrated Design Project (CSE 301) — Project Showcasing & Evaluation</span>
                </div>
                <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                  Proposal (50%) + Final Presentation (50%)
                </span>
              </div>
            ) : isSessional ? (
              <div className="w-full flex items-center gap-2 px-2 pb-1.5 border-b border-emerald-100 mb-1">
                <FlaskConical size={14} className="text-emerald-700" />
                <span className="text-xs font-bold text-emerald-800 uppercase tracking-wide">Sessional / Lab Course</span>
              </div>
            ) : (
              <div className="w-full flex items-center gap-2 px-2 pb-1.5 border-b border-emerald-100 mb-1">
                <BookOpen size={14} className="text-emerald-700" />
                <span className="text-xs font-bold text-emerald-800 uppercase tracking-wide">Theory Course</span>
              </div>
            )}
            {tabs.map(tab => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => handleSelectTab(tab.id)}
                  className={[
                    'flex items-center rounded-lg font-bold transition-all cursor-pointer',
                    isSessional
                      ? 'gap-1.5 px-2.5 sm:px-3 py-2 text-xs sm:text-[13px] xl:text-sm xl:px-3.5'
                      : 'gap-2 px-4 py-2.5 text-sm',
                    isActive
                      ? 'bg-gradient-to-r from-emerald-700 via-emerald-800 to-teal-950 text-white shadow-md border border-emerald-950/20'
                      : 'text-gray-600 hover:bg-emerald-50 hover:text-emerald-800'
                  ].filter(Boolean).join(' ')}
                >
                  <Icon size={16} />
                  {tab.label}
                </button>
              );
            })}
          </div>
        );
      })()}

      {loading ? (
        <div className="bg-white rounded-2xl shadow-md border p-12 flex flex-col items-center justify-center gap-4">
          <Loader2 className="animate-spin text-green-700" size={36} />
          <p className="text-gray-500 font-semibold">Loading tab content...</p>
        </div>
      ) : (
        <div className="transition-all duration-300">
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Course Details (Left, Row 1) */}
              <div className="lg:col-span-2">
                <div className="bg-white rounded-2xl shadow-md border border-gray-150 p-6 space-y-4">
                  {/* Top Header */}
                  <div className="flex items-center justify-between border-b pb-3.5">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 bg-emerald-50 text-emerald-700 rounded-xl border border-emerald-200/80 shadow-xs">
                        <BookOpen size={20} />
                      </div>
                      <div>
                        <h3 className="text-lg font-bold text-slate-800 tracking-tight">Course Details</h3>
                        <p className="text-xs text-gray-500 font-medium">Academic course specifications & instructor overview</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-3 py-1 bg-emerald-100/80 text-emerald-950 border border-emerald-300/80 text-xs font-medium rounded-lg shadow-xs">
                        {offering.course?.courseCode}
                      </span>
                      {offering.semester?.status === 'completed' || offering.semester?.status === 'inactive' ? (
                        <span className="px-2.5 py-1 bg-red-50 text-red-700 border border-red-200 text-xs font-medium rounded-lg flex items-center gap-1.5 shadow-xs">
                          <span className="w-2 h-2 rounded-full bg-red-600"></span>
                          Completed Session
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 bg-blue-50 text-blue-700 border border-blue-200 text-xs font-medium rounded-lg flex items-center gap-1.5 shadow-xs">
                          <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse"></span>
                          Active Session
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Course Title Banner */}
                  <div className="bg-gradient-to-r from-emerald-700 via-emerald-800 to-teal-950 rounded-xl p-4 text-white shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3 border border-emerald-950/20">
                    <div className="space-y-1">
                      <div className="text-[11px] font-bold text-emerald-200 uppercase tracking-wider">Course Name & Subject</div>
                      <h4 className="text-lg font-extrabold tracking-tight text-white">{offering.course?.courseName}</h4>
                    </div>
                    <div className="shrink-0 flex items-center gap-2">
                      <span className="px-3 py-1.5 bg-white/10 backdrop-blur-md border border-white/20 text-white rounded-lg text-xs font-extrabold flex items-center gap-1.5 shadow-xs">
                        <Award size={14} className="text-emerald-300" />
                        {offering.course?.creditHours} Credit Hours
                      </span>
                    </div>
                  </div>

                  {/* Details Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 pt-1">
                    <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-200/80 space-y-1 hover:bg-slate-50 transition-all">
                      <div className="flex items-center gap-1.5 text-gray-500 text-xs font-medium">
                        <Layers size={14} className="text-indigo-600 shrink-0" />
                        <span>Level & Term</span>
                      </div>
                      <p className="text-indigo-950 font-medium text-xs bg-indigo-50 px-2.5 py-1 rounded-lg border border-indigo-200 inline-block">
                        Level {offering.course?.level || '1'}, Term {offering.course?.term || 'I'}
                      </p>
                    </div>

                    <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-200/80 space-y-1 hover:bg-slate-50 transition-all">
                      <div className="flex items-center gap-1.5 text-gray-500 text-xs font-medium">
                        <GraduationCap size={14} className="text-emerald-600 shrink-0" />
                        <span>Department</span>
                      </div>
                      <p className="text-emerald-950 font-medium text-xs bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200 inline-block">
                        Department of {offering.course?.department || 'CSE'}
                      </p>
                    </div>

                    <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-200/80 space-y-1 hover:bg-slate-50 transition-all">
                      <div className="flex items-center gap-1.5 text-gray-500 text-xs font-medium">
                        <User size={14} className="text-blue-600 shrink-0" />
                        <span>Assigned Instructor</span>
                      </div>
                      <p className="text-slate-900 font-bold text-xs truncate">
                        {offering.teacher?.fullName || 'Not Assigned'}
                      </p>
                    </div>

                    <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-200/80 space-y-1 hover:bg-slate-50 transition-all">
                      <div className="flex items-center gap-1.5 text-gray-500 text-xs font-medium">
                        <Calendar size={14} className="text-teal-600 shrink-0" />
                        <span>Academic Session</span>
                      </div>
                      <p className="text-slate-900 font-medium text-xs">
                        {offering.semester?.semesterName} ({offering.academicYear})
                      </p>
                    </div>

                    <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-200/80 space-y-1 hover:bg-slate-50 transition-all">
                      <div className="flex items-center gap-1.5 text-gray-500 text-xs font-medium">
                        <Users size={14} className="text-purple-600 shrink-0" />
                        <span>Batch / Section</span>
                      </div>
                      <p className="text-purple-950 font-medium text-xs bg-purple-50 px-2.5 py-1 rounded-lg border border-purple-200 inline-block">
                        {offering.batch?.batchName || 'Batch'} {offering.section ? `- Sec ${offering.section}` : ''}
                      </p>
                    </div>

                    <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-200/80 space-y-1 hover:bg-slate-50 transition-all">
                      <div className="flex items-center gap-1.5 text-gray-500 text-xs font-medium">
                        <CheckSquare size={14} className="text-amber-600 shrink-0" />
                        <span>Course Outcomes</span>
                      </div>
                      <p className="text-amber-950 font-medium text-xs bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200 inline-block">
                        {offering.course?.numCOs || 4} Mapped COs
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Course Reminders (Right, Row 1) */}
              <div className="lg:col-span-1">
                <div className="bg-white rounded-2xl shadow-md border border-gray-150 p-6 flex flex-col h-full lg:max-h-[383px] space-y-4">
                  <div className="flex items-center justify-between border-b pb-3.5 shrink-0">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 bg-rose-50 text-rose-700 rounded-xl border border-rose-200/80 shadow-xs">
                        <Bell size={18} />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-slate-800 tracking-tight">Course Reminders</h3>
                        <p className="text-[11px] text-gray-500 font-medium">Pending tasks & action items</p>
                      </div>
                    </div>
                    {reminders.length > 0 ? (
                      <span className="bg-rose-100/90 text-rose-900 border border-rose-300 text-xs px-2.5 py-0.5 rounded-full font-medium shadow-xs">
                        {reminders.length} Pending
                      </span>
                    ) : (
                      <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs px-2.5 py-0.5 rounded-full font-medium">
                        Completed
                      </span>
                    )}
                  </div>

                  <div className="overflow-y-auto pr-1 space-y-3 flex-1 min-h-0 max-h-[260px]" style={{ scrollbarWidth: 'thin', scrollbarColor: '#10b981 transparent' }}>
                    {reminders.length === 0 ? (
                      <div className="text-center py-8 bg-emerald-50/40 rounded-xl border border-emerald-100 p-4">
                        <CheckCircle2 className="text-emerald-600 mx-auto mb-2" size={28} />
                        <p className="text-xs text-emerald-900 font-extrabold">All Caught Up!</p>
                        <p className="text-[11px] text-emerald-700 font-medium mt-0.5">No pending reminders for this course.</p>
                      </div>
                    ) : (
                      reminders.map((reminder) => {
                        const isMandatory = isReminderMandatory(reminder)
                        const isAnimating = animatingDismissIds.includes(reminder.id)

                        let borderStyle = 'border-l-4 border-l-blue-500 bg-blue-50/30 border-gray-150'
                        let iconBg = 'bg-blue-50 border-blue-200 text-blue-700'
                        if (reminder.priority === 1) {
                          borderStyle = 'border-l-4 border-l-rose-500 bg-rose-50/20 border-gray-150'
                          iconBg = 'bg-rose-50 border-rose-200 text-rose-700'
                        } else if (reminder.priority === 2) {
                          borderStyle = 'border-l-4 border-l-amber-500 bg-amber-50/20 border-gray-150'
                          iconBg = 'bg-amber-50 border-amber-200 text-amber-800'
                        }

                        return (
                          <div
                            key={reminder.id}
                            className={`p-3 rounded-xl border flex items-start gap-2.5 hover:shadow-xs transition-all duration-300 transform ${
                              isAnimating
                                ? 'opacity-0 -translate-x-full scale-90 max-h-0 py-0 margin-0 overflow-hidden'
                                : 'opacity-100 translate-x-0 scale-100'
                            } ${borderStyle}`}
                          >
                            <div className={`p-1.5 rounded-lg border shrink-0 ${iconBg}`}>
                              <AlertCircle size={15} />
                            </div>
                            <div className="flex-1 min-w-0 space-y-1">
                              <div className="flex items-start justify-between gap-1">
                                <p className="text-xs font-extrabold text-slate-900 truncate pr-1">{reminder.title}</p>
                                {!isMandatory ? (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      handleDismissReminder(reminder.id)
                                    }}
                                    className="p-1 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors shrink-0"
                                    title="Dismiss notification"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                ) : (
                                  <span
                                    title="Action Required: This reminder cannot be deleted until completed"
                                    className="text-[9px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200 shrink-0"
                                  >
                                    Required
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-600 font-medium leading-snug">{reminder.text}</p>
                              <button
                                onClick={() => handleReminderAction(reminder)}
                                className="text-[11px] text-emerald-700 hover:text-emerald-800 font-extrabold flex items-center gap-1 mt-1 hover:underline outline-none group"
                              >
                                <span>{reminder.actionLabel}</span>
                                <ChevronRight size={12} className="group-hover:translate-x-0.5 transition-transform" />
                              </button>
                            </div>
                          </div>
                        )
                      })
                    )}
                  </div>
                </div>
              </div>

              {/* Assessment Summary (Left, Row 2) */}
              <div className="lg:col-span-2">
                <div className="bg-white rounded-2xl shadow-md border border-gray-150 p-6 space-y-4 h-full">
                  <div className="flex items-center justify-between border-b pb-3.5">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 bg-teal-50 text-teal-700 rounded-xl border border-teal-200/80 shadow-xs">
                        <ClipboardList size={20} />
                      </div>
                      <div>
                        <h3 className="text-lg font-bold text-slate-800 tracking-tight">Assessment Summary</h3>
                        <p className="text-xs text-gray-500 font-medium">Evaluation modules, mark distributions, & execution status</p>
                      </div>
                    </div>
                    <span className="px-3 py-1 bg-slate-100 text-slate-800 border border-slate-200 text-xs font-medium rounded-lg shadow-xs">
                      {isSessional
                        ? `${(labAssessmentConfig?.components || []).filter(c => c.isEnabled).length} Configured Modules`
                        : `${assessments.length} Configured Modules`}
                    </span>
                  </div>

                  {isSessional ? (
                    // ── Sessional / Lab Assessment Summary ──
                    (() => {
                      const enabledComponents = (labAssessmentConfig?.components || []).filter(c => c.isEnabled)
                      if (enabledComponents.length === 0) {
                        return (
                          <p className="text-gray-500 text-sm py-6 text-center italic font-semibold">
                            No lab components configured yet. Go to Lab Assessments tab to configure CPE, Lab Report, and other components.
                          </p>
                        )
                      }
                      const compLabels = {
                        cpe: isIDP ? 'Project Proposal' : 'CPE',
                        labReport: isIDP ? 'Term Final Presentation' : 'Lab Report',
                        labFinal: 'Lab Final',
                        midTerm: 'Mid Term',
                        quiz: 'Quiz Test',
                        viva: 'Viva-Voce',
                        presentation: 'Presentation',
                        attendance: 'Attendance',
                        assignment: 'Assignment',
                        project: 'Project / Thesis',
                        projectReport: 'Project / Thesis Report'
                      }

                      // Helper to get formatted creation date
                      const getComponentCreationDate = (comp) => {
                        let dateObj = null

                        // 1. Direct comp.createdAt
                        if (comp.createdAt) {
                          const d = new Date(comp.createdAt)
                          if (!isNaN(d.getTime())) dateObj = d
                        }

                        // 2. Check comp._id hex timestamp if ObjectId
                        if (!dateObj && comp._id) {
                          try {
                            const hex = comp._id.toString().substring(0, 8)
                            const ts = parseInt(hex, 16) * 1000
                            if (!isNaN(ts) && ts > 0) dateObj = new Date(ts)
                          } catch (err) {}
                        }

                        // 3. For cpe / labReport, check first session creation or date
                        if (!dateObj && ['cpe', 'labReport'].includes(comp.key)) {
                          const sessions = (labEvalCOs || []).filter(e => e.componentKey === comp.key && (e.createdAt || e.date))
                          if (sessions.length > 0) {
                            sessions.sort((a, b) => (a.evaluationNumber || 0) - (b.evaluationNumber || 0))
                            const first = sessions[0]
                            const raw = first.createdAt || first.date
                            if (raw) {
                              const d = new Date(raw)
                              if (!isNaN(d.getTime())) dateObj = d
                            }
                          }
                        }

                        // 4. Check matching question paper createdAt
                        if (!dateObj) {
                          const matchingPaper = (qBankPapers || []).find(p => 
                            p.componentKey === comp.key || 
                            p.assessment?._labContext?.componentKey === comp.key
                          )
                          if (matchingPaper?.createdAt) {
                            const d = new Date(matchingPaper.createdAt)
                            if (!isNaN(d.getTime())) dateObj = d
                          }
                        }

                        // 5. Check activities for component creation or config
                        if (!dateObj && Array.isArray(activities) && activities.length > 0) {
                          const compKeyLower = (comp.key || '').toLowerCase()
                          const compNameLower = (comp.name || '').toLowerCase()
                          const matchAct = activities.find(act => {
                            const msg = (act.msg || act.description || '').toLowerCase()
                            const isCreate = msg.includes('created') || msg.includes('config') || msg.includes('initial')
                            if (!isCreate) return false
                            return msg.includes(compKeyLower) || msg.includes(compNameLower) || msg.includes('lab')
                          })
                          if (matchAct && matchAct.createdAt) {
                            const d = new Date(matchAct.createdAt)
                            if (!isNaN(d.getTime())) dateObj = d
                          }
                        }

                        // 6. Check labAssessmentConfig.createdAt or _id
                        if (!dateObj && labAssessmentConfig?.createdAt) {
                          const d = new Date(labAssessmentConfig.createdAt)
                          if (!isNaN(d.getTime())) dateObj = d
                        }
                        if (!dateObj && labAssessmentConfig?._id) {
                          try {
                            const hex = labAssessmentConfig._id.toString().substring(0, 8)
                            const ts = parseInt(hex, 16) * 1000
                            if (!isNaN(ts) && ts > 0) dateObj = new Date(ts)
                          } catch (err) {}
                        }

                        // 7. Check offering.createdAt or offering._id
                        if (!dateObj && (offering?.createdAt || propOffering?.createdAt)) {
                          const d = new Date(offering?.createdAt || propOffering?.createdAt)
                          if (!isNaN(d.getTime())) dateObj = d
                        }
                        if (!dateObj && (offering?._id || propOffering?._id)) {
                          try {
                            const offId = offering?._id || propOffering?._id
                            const hex = offId.toString().substring(0, 8)
                            const ts = parseInt(hex, 16) * 1000
                            if (!isNaN(ts) && ts > 0) dateObj = new Date(ts)
                          } catch (err) {}
                        }

                        if (!dateObj) dateObj = new Date()

                        return dateObj.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
                      }

                      // Helper to get formatted duration / deadline
                      const getComponentDurationOrDeadline = (comp) => {
                        if (isIDP) return 'N/A'
                        if (['cpe', 'labReport'].includes(comp.key)) {
                          const sessions = (labEvalCOs || []).filter(e => e.componentKey === comp.key && e.date)
                          if (sessions.length === 0) return 'N/A'
                          sessions.sort((a, b) => (b.evaluationNumber || 0) - (a.evaluationNumber || 0))
                          const last = sessions[0]
                          const d = new Date(last.date)
                          if (isNaN(d.getTime())) return `${last.date} (Last Session)`
                          const formatted = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-')
                          return `${formatted} (Last Session)`
                        }

                        // Check if a saved QP exists for this component
                        const matchingPaper = (qBankPapers || []).find(p => 
                          p.componentKey === comp.key || 
                          p.assessment?._labContext?.componentKey === comp.key ||
                          (p.assessment?.name && p.assessment.name.toLowerCase().includes(comp.key.toLowerCase()))
                        )
                        const qpDuration = matchingPaper?.duration || matchingPaper?.meta?.duration || matchingPaper?.headerCustom?.duration || matchingPaper?.assessment?.examDuration
                        const qpDeadline = matchingPaper?.deadline || matchingPaper?.meta?.deadline || matchingPaper?.assessment?.deadline

                        // Quiz Test: 20 Minutes standard
                        if (comp.key === 'quiz') {
                          return qpDuration || comp.examDuration || comp.duration || '20 Minutes'
                        }

                        // Lab Final: 3 Hours standard
                        if (comp.key === 'labFinal') {
                          return qpDuration || comp.examDuration || comp.duration || '3 Hours'
                        }

                        // Mid Term: 90 Minutes standard
                        if (comp.key === 'midTerm' || comp.key === 'midQuiz') {
                          return qpDuration || comp.examDuration || comp.duration || '90 Minutes'
                        }

                        // Assignment / Project / Presentation
                        if (['assignment', 'project', 'projectReport', 'presentation'].includes(comp.key)) {
                          const rawDeadline = comp.deadline || qpDeadline
                          if (rawDeadline) {
                            const d = new Date(rawDeadline)
                            if (!isNaN(d.getTime())) {
                              return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
                            }
                            return rawDeadline
                          }
                          if (qpDuration || comp.examDuration || comp.duration) {
                            return qpDuration || comp.examDuration || comp.duration
                          }
                          return 'N/A'
                        }

                        if (qpDuration || comp.examDuration || comp.duration) {
                          return qpDuration || comp.examDuration || comp.duration
                        }

                        return 'N/A'
                      }

                      // Helper to get active session count
                      const getComponentSessions = (comp) => {
                        if (isIDP) return 1
                        if (['cpe', 'labReport'].includes(comp.key)) {
                          const activeCount = (labEvalCOs || []).filter(e => e.componentKey === comp.key && e.isActive).length
                          return activeCount
                        }
                        return 1
                      }

                      // Helper to determine status: Draft | Assigned | Evaluated | Ongoing
                      const getComponentStatus = (comp) => {
                        if (['cpe', 'labReport'].includes(comp.key)) {
                          if (comp.isCompleted) {
                            return { label: 'Evaluated', badge: 'bg-emerald-50 text-emerald-800 border-emerald-300' }
                          }
                          return { label: 'Ongoing', badge: 'bg-purple-50 text-purple-700 border-purple-200' }
                        }

                        // Single component status:
                        // 1. Evaluated: if all enrolled students have marks recorded
                        const hasStudents = (students || []).length > 0
                        const isFullyEvaluated = hasStudents && (labStudentMarks || []).length >= students.length && students.every(st => {
                          const sMarks = (labStudentMarks || []).find(m => String(m.student?._id || m.student) === String(st._id))
                          if (!sMarks) return false
                          const cs = (sMarks.componentScores || []).find(c => c.componentKey === comp.key)
                          return cs && (cs.directScore !== null && cs.directScore !== undefined || cs.isAbsent)
                        })

                        if (isFullyEvaluated) {
                          return { label: 'Evaluated', badge: 'bg-emerald-50 text-emerald-800 border-emerald-300' }
                        }

                        // 2. Assigned: if CO is mapped (or questions paper configured)
                        if (comp.co && comp.co.trim()) {
                          return { label: 'Assigned', badge: 'bg-blue-50 text-blue-800 border-blue-200' }
                        }

                        // 3. Draft: CO or template not set
                        return { label: 'Draft', badge: 'bg-amber-50 text-amber-800 border-amber-200' }
                      }

                      return (
                        <div className="overflow-x-auto border border-gray-200 rounded-xl shadow-2xs">
                          <table className="w-full text-xs text-left border-collapse">
                            <thead>
                              <tr className="bg-emerald-50/80 text-emerald-900 font-semibold uppercase text-[11px] border-b border-emerald-200 tracking-wider">
                                <th className="py-3 px-3.5">Component</th>
                                <th className="py-3 px-3">Creation Date</th>
                                <th className="py-3 px-3 text-center">Max Marks</th>
                                <th className="py-3 px-3 text-center">Sessions</th>
                                <th className="py-3 px-3">Duration / Deadline</th>
                                <th className="py-3 px-3 text-center">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-150 text-gray-700 font-medium">
                              {enabledComponents.map(comp => {
                                const creationDateStr = getComponentCreationDate(comp)
                                const durationOrDeadlineStr = getComponentDurationOrDeadline(comp)
                                const sessionsCount = getComponentSessions(comp)
                                const statusInfo = getComponentStatus(comp)

                                return (
                                  <tr key={comp.key} className="hover:bg-emerald-50/30 transition-colors">
                                    <td className="py-3 px-3.5 font-extrabold text-slate-900">{compLabels[comp.key] || comp.name}</td>
                                    <td className="py-3 px-3 text-slate-600 font-semibold whitespace-nowrap">
                                      {creationDateStr}
                                    </td>
                                    <td className="py-3 px-3 text-center">
                                      <span className="inline-block px-2.5 py-0.5 bg-emerald-100 text-emerald-800 border border-emerald-200/80 font-black text-xs rounded-md">
                                        {comp.maxMarks}
                                      </span>
                                    </td>
                                    <td className="py-3 px-3 text-center font-extrabold text-slate-700">
                                      {sessionsCount}
                                    </td>
                                    <td className="py-3 px-3 font-semibold text-slate-700 whitespace-nowrap">
                                      {durationOrDeadlineStr}
                                    </td>
                                    <td className="py-3 px-3 text-center">
                                      <span className={`text-[11px] px-2.5 py-0.5 rounded-lg font-medium tracking-tight border shadow-2xs ${statusInfo.badge}`}>
                                        {statusInfo.label}
                                      </span>
                                    </td>
                                  </tr>
                                )
                              })}
                            </tbody>
                          </table>
                        </div>
                      )
                    })()
                  ) : (
                    // ── Theory Course Assessment Summary ──
                    assessments.length === 0 ? (
                      <p className="text-gray-500 text-sm py-6 text-center italic font-semibold">No assessments configured yet. Create one in the Assessments tab.</p>
                    ) : (
                      <div className="overflow-x-auto border border-gray-200 rounded-xl shadow-2xs">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50/90 text-slate-700 font-semibold uppercase text-[11px] border-b border-gray-200 tracking-wider">
                            <th className="py-3 px-3.5">Assessment Name</th>
                            <th className="py-3 px-3">Creation Date</th>
                            <th className="py-3 px-3 text-center">Max Marks</th>
                            <th className="py-3 px-3 text-center">Questions</th>
                            <th className="py-3 px-3">Duration / Deadline</th>
                            <th className="py-3 px-3 text-center">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-150 text-gray-700 font-medium">
                          {assessments.map(a => {
                            const creditsVal = parseFloat(offering?.course?.creditHours || offering?.course?.numCredits) || 3
                            const standardCTCount = Math.max(1, Math.floor(creditsVal))
                            const isExtra = Boolean(a.isExtraCT || (a.name && a.name.toLowerCase().startsWith('extra ct')))
                            const displayName = isExtra ? `Extra CT (CT-${standardCTCount + 1})` : a.name

                            // Determine Creation Date
                            let dateObj = null
                            if (a.createdAt) {
                              const d = new Date(a.createdAt)
                              if (!isNaN(d.getTime())) dateObj = d
                            }

                            if (!dateObj && a._id) {
                              try {
                                const hex = a._id.toString().substring(0, 8)
                                const ts = parseInt(hex, 16) * 1000
                                if (!isNaN(ts) && ts > 0) dateObj = new Date(ts)
                              } catch (err) {}
                            }

                            if (!dateObj && Array.isArray(activities) && activities.length > 0) {
                              const aNameLower = (a.name || '').toLowerCase().trim()
                              const aTypeLower = (a.type || '').toLowerCase().trim()

                              const matchAct = activities.find(act => {
                                const details = (act.details || '').toLowerCase()
                                const action = (act.action || '').toLowerCase()
                                const isCreate = action.includes('created') || details.includes('created')
                                if (!isCreate) return false

                                if (isExtra && (details.includes('extra ct') || details.includes('extra'))) return true
                                if (aNameLower && details.includes(aNameLower)) return true
                                if (aTypeLower === 'cts' && (details.includes('class test') || details.includes('ct'))) return true
                                if (aTypeLower === 'midterm' && details.includes('mid')) return true
                                if (aTypeLower === 'final' && details.includes('final')) return true
                                if (aTypeLower === 'assignments' && details.includes('assign')) return true
                                if (aTypeLower === 'attendance' && details.includes('attend')) return true
                                if (aTypeLower === 'performance' && details.includes('perform')) return true
                                if (aTypeLower === 'presentation' && details.includes('present')) return true

                                return false
                              })

                              if (matchAct && matchAct.createdAt) {
                                const d = new Date(matchAct.createdAt)
                                if (!isNaN(d.getTime())) dateObj = d
                              }
                            }

                            const formattedCreationDate = dateObj
                              ? dateObj.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
                              : new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

                            return (
                              <tr key={a._id} className="hover:bg-emerald-50/30 transition-colors">
                                <td className="py-3 px-3.5 font-extrabold text-slate-900">{displayName}</td>
                                <td className="py-3 px-3 text-slate-600 font-semibold">{formattedCreationDate}</td>
                                <td className="py-3 px-3 text-center">
                                  <span className="inline-block px-2.5 py-0.5 bg-slate-100 text-slate-800 border border-slate-200/80 font-black text-xs rounded-md">
                                    {a.maxMarks}
                                  </span>
                                </td>
                                <td className="py-3 px-3 text-center font-extrabold text-slate-700">{a.numQuestions || 0}</td>
                                <td className="py-3 px-3 font-semibold text-slate-700">
                                  {['assignments', 'presentation'].includes(a.type)
                                    ? (a.deadline ? new Date(a.deadline).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'N/A')
                                    : (a.examDuration || 'N/A')}
                                </td>
                                <td className="py-3 px-3 text-center">
                                  {(() => {
                                    const status = getAssessmentStatus(a)
                                    let badgeStyle = 'bg-amber-50 text-amber-800 border border-amber-200'
                                    if (status === 'Evaluated') badgeStyle = 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                                    else if (status === 'Assigned') badgeStyle = 'bg-blue-50 text-blue-800 border border-blue-200'
                                    return (
                                      <span className={`text-[11px] px-2.5 py-0.5 rounded-lg font-medium tracking-tight shadow-2xs ${badgeStyle}`}>
                                        {status}
                                      </span>
                                    )
                                  })()}
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                      </div>
                    )
                  )}

                  {/* Status Explanation Legend */}
                  <div className="mt-4 pt-3.5 border-t border-gray-150 text-xs font-semibold">
                    <div className={'grid grid-cols-1 gap-3 w-full text-gray-500 ' + (isSessional ? 'md:grid-cols-4' : 'md:grid-cols-3')}>
                      <div className="flex items-start gap-2.5 bg-amber-50/40 p-2.5 rounded-xl border border-amber-200/60">
                        <span className="shrink-0 text-[10px] px-2 py-0.5 rounded-md font-medium bg-amber-100 text-amber-900 border border-amber-300">
                          Draft
                        </span>
                        <span className="leading-snug font-medium text-slate-700 text-[11px]">
                          Assessment templates, marks division, or Course Outcome (CO) mappings are incomplete.
                        </span>
                      </div>

                      <div className="flex items-start gap-2.5 bg-blue-50/40 p-2.5 rounded-xl border border-blue-200/60">
                        <span className="shrink-0 text-[10px] px-2 py-0.5 rounded-md font-medium bg-blue-100 text-blue-900 border border-blue-300">
                          Assigned
                        </span>
                        <span className="leading-snug font-medium text-slate-700 text-[11px]">
                          Templates and mappings are complete. Ready for evaluation, but marks entry is pending.
                        </span>
                      </div>

                      {isSessional && (
                        <div className="flex items-start gap-2.5 bg-purple-50/40 p-2.5 rounded-xl border border-purple-200/60">
                          <span className="shrink-0 text-[10px] px-2 py-0.5 rounded-md font-medium bg-purple-100 text-purple-800 border border-purple-200">
                            Ongoing
                          </span>
                          <span className="leading-snug font-medium text-slate-700 text-[11px]">
                            Multi-session evaluations active across the term until marked complete.
                          </span>
                        </div>
                      )}

                      <div className="flex items-start gap-2.5 bg-emerald-50/40 p-2.5 rounded-xl border border-emerald-200/60">
                        <span className="shrink-0 text-[10px] px-2 py-0.5 rounded-md font-medium bg-emerald-100 text-emerald-900 border border-emerald-300">
                          Evaluated
                        </span>
                        <span className="leading-snug font-medium text-slate-700 text-[11px]">
                          Evaluation is complete. Student marks have been fully entered and recorded.
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right panel: Recent Activities (Right, Row 2) */}
              <div className="lg:col-span-1 lg:relative min-h-[350px]">
                <div className="bg-white rounded-2xl shadow-md border border-gray-150 p-6 flex flex-col gap-4 h-full lg:absolute lg:inset-0">
                  {(() => {
                    const getActivityIconAndColor = (actionType) => {
                      const action = (actionType || '').trim().toLowerCase()
                      if (action.includes('survey')) {
                        return { bg: 'bg-emerald-50 border-emerald-250 text-emerald-700', label: 'Survey' }
                      }
                      if (action.includes('marks')) {
                        return { bg: 'bg-teal-50 border-teal-250 text-teal-700', label: 'Marks' }
                      }
                      if (action.includes('assessment')) {
                        return { bg: 'bg-blue-50 border-blue-250 text-blue-700', label: 'Assessment' }
                      }
                      if (action.includes('paper') || action.includes('question')) {
                        return { bg: 'bg-indigo-50 border-indigo-250 text-indigo-700', label: 'Paper' }
                      }
                      if (action.includes('mapping') || action.includes('kpi') || action.includes('config')) {
                        return { bg: 'bg-amber-50 border-amber-250 text-amber-700', label: 'Config' }
                      }
                      return { bg: 'bg-gray-50 border-gray-250 text-gray-600', label: 'Activity' }
                    }

                    return (
                      <>
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b pb-3.5 gap-2">
                          <div className="flex items-center gap-2">
                            <div className="p-1.5 bg-indigo-50 text-indigo-700 rounded-lg border border-indigo-200/80">
                              <History size={16} />
                            </div>
                            <h3 className="text-base font-bold text-slate-800 tracking-tight">Recent Activities</h3>
                          </div>
                          <select
                            value={activityFilter}
                            onChange={(e) => setActivityFilter(e.target.value)}
                            className="text-[11px] bg-slate-50 border border-slate-200 text-slate-800 px-2.5 py-1 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 font-extrabold cursor-pointer shadow-2xs"
                          >
                            <option value="today">Today</option>
                            <option value="yesterday">Yesterday (Day 1 - 2)</option>
                            <option value="1week">1 Week (Day 3 - 9)</option>
                            <option value="15days">15 Days (Day 10 - 24)</option>
                            <option value="1month">1 Month (Day 25 - 54)</option>
                            <option value="older">Older (Day 55+)</option>
                            <option value="all">All</option>
                          </select>
                        </div>

                        <div 
                          className="overflow-y-auto pr-1 space-y-4 flex-1" 
                          style={{ 
                            scrollbarWidth: 'thin', 
                            scrollbarColor: '#10b981 transparent' 
                          }}
                        >
                          {groupedActivities.length === 0 ? (
                            <div className="text-center py-8">
                              <p className="text-xs text-gray-400 italic">No recent activities found.</p>
                            </div>
                          ) : (
                            <div className="space-y-4 pt-1">
                              {groupedActivities.map((group) => {
                                const isExpanded = expandedActivities[group.category] !== false
                                const badge = getActivityIconAndColor(group.category)

                                return (
                                  <div key={group.category} className="space-y-2">
                                    {/* Category header (Clickable to toggle) */}
                                    <div 
                                      onClick={() => setExpandedActivities(prev => ({ ...prev, [group.category]: !isExpanded }))}
                                      className="flex items-center justify-between cursor-pointer hover:bg-gray-50 p-2 rounded-xl border border-gray-150 transition-colors select-none"
                                    >
                                      <div className="flex items-center gap-2.5">
                                        <span className={`h-6 w-6 rounded-full flex items-center justify-center text-[9px] font-extrabold border shadow-sm ${badge.bg}`}>
                                          {badge.label[0]}
                                        </span>
                                        <span className="text-xs font-bold text-gray-800 uppercase tracking-wider">
                                          {group.category} Modules
                                        </span>
                                        <span className="text-[10px] text-gray-400 bg-gray-100 px-2 py-0.25 rounded-md font-extrabold">
                                          {group.items.length}
                                        </span>
                                      </div>
                                      <div>
                                        <ChevronRight 
                                          size={14} 
                                          className={`text-gray-400 transition-transform ${isExpanded ? 'rotate-95' : ''}`} 
                                        />
                                      </div>
                                    </div>

                                    {/* Sub-Timeline of Module activities */}
                                    {isExpanded && (
                                      <div className="relative border-l border-dotted border-gray-300 ml-[23px] pl-4 mt-2 mb-3 space-y-4">
                                        {group.items.map((act) => (
                                          <div key={act.id || act._id} className="relative select-none text-[11px] leading-relaxed">
                                            {/* Sub timeline bullet dot */}
                                            <span className="absolute -left-[19px] top-[5px] h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                            
                                            <div className="text-gray-700 font-medium break-words">
                                              {sanitizeActivityMsg(act.msg || act.description || act.action || 'Activity recorded', isIDP)}
                                            </div>
                                            
                                            <div className="text-[9px] text-gray-400 mt-0.5 font-semibold flex items-center gap-1">
                                              <Calendar size={8} className="text-gray-300" />
                                              <span>{act.time || act.relativeTime || 'Just now'}</span>
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )
                              })}
                            </div>
                          )}
                        </div>

                        {/* Reset button at the bottom */}
                        <div className="pt-3 border-t border-gray-100 flex justify-end shrink-0">
                          <button
                            onClick={handleResetActivities}
                            className="text-[10px] font-bold text-red-500 hover:text-red-700 flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer select-none border border-transparent hover:border-red-200"
                          >
                            <Trash2 size={11} />
                            Reset Course Activities
                          </button>
                        </div>
                      </>
                    )
                  })()}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: STUDENTS */}
          {activeTab === 'students' && (
            isSessional ? (
              <Suspense fallback={
                <div className="bg-white rounded-2xl shadow-sm border border-emerald-100 p-12 flex flex-col items-center justify-center gap-3">
                  <Loader2 size={36} className="animate-spin text-emerald-700" />
                  <p className="text-gray-500 font-semibold text-xs">Loading Lab Student Table...</p>
                </div>
              }>
                <LabStudentTable
                  offering={offering}
                  students={students}
                  dbCourseOutcomes={dbCourseOutcomes}
                />
              </Suspense>
            ) : (
            <div className="space-y-6">
              {(() => {
                // Grade helper
                const getGradeAndGP = (percentage) => {
                  if (percentage >= 80) return { grade: 'A+', gp: 4.00 }
                  if (percentage >= 75) return { grade: 'A', gp: 3.75 }
                  if (percentage >= 70) return { grade: 'A-', gp: 3.50 }
                  if (percentage >= 65) return { grade: 'B+', gp: 3.25 }
                  if (percentage >= 60) return { grade: 'B', gp: 3.00 }
                  if (percentage >= 55) return { grade: 'B-', gp: 2.75 }
                  if (percentage >= 50) return { grade: 'C+', gp: 2.50 }
                  if (percentage >= 45) return { grade: 'C', gp: 2.25 }
                  return { grade: 'F', gp: 0.00 }
                }

                // Build structured assessments
                const cts = assessments.filter(a => a.type === 'cts')
                const midTerm = assessments.filter(a => a.type === 'midTerm')
                const finals = assessments.filter(a => a.type === 'final')
                // All other continuous assessments (Assignments, Participation, Performance, Attendance, Presentation, Project Report, etc.)
                const othersAsmts = assessments.filter(a => !['cts', 'midTerm', 'final'].includes(a.type))

                // Flattened assessment list (matching ComprehensiveReports order)
                const allAsmts = []
                cts.forEach(a => allAsmts.push({ ...a, type: 'cts' }))
                othersAsmts.forEach(a => allAsmts.push(a))
                midTerm.forEach(a => allAsmts.push({ ...a, type: 'midTerm' }))
                finals.forEach(a => allAsmts.push({ ...a, type: 'final' }))

                if (students.length === 0) {
                  return (
                    <div className="bg-white rounded-2xl shadow-md border border-gray-150 p-6 text-center py-12 text-gray-500 font-semibold">
                      No students currently enrolled in this course offering.
                    </div>
                  )
                }

                const meta = marksSpreadsheetData.metadata || {}
                const mks = marksSpreadsheetData.marks || {}

                // Build marksheet columns
                const cols = []
                const credits = parseFloat(offering?.course?.creditHours || offering?.course?.numCredits) || 3
                const standardCTCount = Math.max(1, Math.floor(credits))
                const ctAsmts = allAsmts.filter(a => a.type === 'cts')
                const stdCTs = ctAsmts.filter(a => !isExtraCT(a))

                // CTs
                ctAsmts.forEach(a => {
                  const qMeta = meta[a._id?.toString()] || []
                  const mappedCO = a.co || Array.from(new Set(qMeta.map(q => q.co).filter(c => c && c !== 'NONE'))).join(', ')
                  const isExtra = isExtraCT(a)
                  const displayName = isExtra ? `Extra CT (CT-${standardCTCount + 1})` : a.name
                  const targetCT = isExtra ? getTargetCTName(a, stdCTs) : null
                  cols.push({
                    id: a._id?.toString() || `cts_${a.name}`,
                    name: displayName,
                    parent: 'CT',
                    assessment: a,
                    isQuestion: false,
                    isExtraCT: isExtra,
                    targetCTName: targetCT,
                    co: isExtra ? targetCT : mappedCO,
                    rawCO: mappedCO,
                    maxMarks: parseFloat(a.maxMarks) || 0
                  })
                })

                // Best CT Total summary column (Only added IF AND ONLY IF an Extra CT exists!)
                const hasExtraCT = ctAsmts.some(a => Boolean(a.isExtraCT || (a.name && a.name.toLowerCase().startsWith('extra ct'))))
                if (hasExtraCT && ctAsmts.length > 0) {
                  const maxBestCTTotal = credits === 2 ? 20 : 30
                  cols.push({
                    id: 'best_ct_total',
                    name: 'Best CT Total',
                    parent: 'CT',
                    isBestCTTotal: true,
                    co: `BEST ${stdCTs.length || standardCTCount}`,
                    maxMarks: maxBestCTTotal
                  })
                }

                // Others (All continuous assessments: Assignments, Attendance, Participation, Performance, Presentation, Project Report)
                othersAsmts.forEach(a => {
                  const qMeta = meta[a._id?.toString()] || []
                  const mappedCO = a.co || Array.from(new Set(qMeta.map(q => q.co).filter(c => c && c !== 'NONE'))).join(', ')
                  const displayName = a.name === 'Presentation' ? 'Present.' : a.name === 'Assignment' ? 'Assign.' : a.name === 'Class Participation' ? 'Class Participation' : a.name === 'Project Report' ? 'Project Report' : a.name
                  cols.push({
                    id: a._id?.toString() || `${a.type}_${a.name}`,
                    name: displayName,
                    parent: 'Others',
                    assessment: a,
                    isQuestion: false,
                    co: mappedCO,
                    maxMarks: parseFloat(a.maxMarks) || 0
                  })
                })
                // Mid Term
                allAsmts.filter(a => a.type === 'midTerm').forEach(a => {
                  const questions = meta[a._id?.toString()]
                  if (questions && questions.length > 0) {
                    questions.forEach(q => {
                      const qName = (q.questionNumber || '').toString().startsWith('Q') ? q.questionNumber : `Q${q.questionNumber}`
                      cols.push({ id: `${a._id}_q_${q.questionNumber}`, name: qName, parent: 'Mid Term', assessment: a, isQuestion: true, questionNumber: q.questionNumber, co: q.co, maxMarks: parseFloat(q.maxMarks) || 0 })
                    })
                  } else {
                    cols.push({ id: a._id?.toString() || `mid_${a.name}`, name: a.name, parent: 'Mid Term', assessment: a, isQuestion: false, co: a.co, maxMarks: parseFloat(a.maxMarks) || 0 })
                  }
                })
                // Term Final
                allAsmts.filter(a => a.type === 'final').forEach(a => {
                  const questions = meta[a._id?.toString()]
                  if (questions && questions.length > 0) {
                    questions.forEach(q => {
                      const qName = (q.questionNumber || '').toString().startsWith('Q') ? q.questionNumber : `Q${q.questionNumber}`
                      cols.push({ id: `${a._id}_q_${q.questionNumber}`, name: qName, parent: 'Term Final', assessment: a, isQuestion: true, questionNumber: q.questionNumber, co: q.co, maxMarks: parseFloat(q.maxMarks) || 0 })
                    })
                  } else {
                    cols.push({ id: a._id?.toString() || `final_${a.name}`, name: a.name, parent: 'Term Final', assessment: a, isQuestion: false, co: a.co, maxMarks: parseFloat(a.maxMarks) || 0 })
                  }
                })

                // Parent header section max marks and col-spans
                const contMax = credits === 2 ? 40 : 60
                const midMax = credits === 2 ? 60 : 90
                const finalMax = credits === 2 ? 100 : 150
                const courseTotalMax = credits === 2 ? 200 : 300

                const contSpan = cols.filter(c => c.parent === 'CT' || c.parent === 'Others').length
                const midSpan = cols.filter(c => c.parent === 'Mid Term').length
                const finalSpan = cols.filter(c => c.parent === 'Term Final').length

                // Total max marks (Set strictly to standard course total: 300 for 3-credits, 200 for 2-credits)
                const totalMax = courseTotalMax

                // Helper to get a student's mark for a specific column
                const getColMark = (student, col) => {
                  if (col.isBestCTTotal) {
                    let bestSum = 0
                    const activeStdCTs = stdCTs.length > 0 ? stdCTs : ctAsmts.filter(a => !isExtraCT(a)).slice(0, standardCTCount)
                    activeStdCTs.forEach(stdCT => {
                      const extraList = ctAsmts.filter(a => isMatchingExtraCT(a, stdCT))
                      const pairedGroup = [stdCT, ...extraList]
                      const marks = pairedGroup.map(asmt => parseFloat(getStudentAssessmentMark(student, asmt) || 0))
                      bestSum += Math.max(0, ...marks)
                    })
                    return bestSum
                  }
                  const a = col.assessment
                  const aId = a._id ? a._id.toString() : ''
                  const studentDbId = student._id ? student._id.toString() : ''
                  const studentId = student.id
                  let sMarks = null
                  if (studentDbId && mks[studentDbId]?.[aId]) sMarks = mks[studentDbId][aId]
                  else if (mks[studentId]?.[aId]) sMarks = mks[studentId][aId]
                  else {
                    if (!col.isQuestion) { const key = `${a.type}_${a.name}`; return mks[studentId]?.[key] ?? 0 }
                    return 0
                  }
                  if (!sMarks) return 0
                  if (col.isQuestion) {
                    const rawQ = col.questionNumber
                    const plainQ = String(rawQ || '').replace(/^Q/i, '')
                    const qmVal = sMarks.questionMarks?.[rawQ] ?? sMarks.questionMarks?.[plainQ] ?? sMarks.questionMarks?.[`Q${plainQ}`]
                    return parseFloat(qmVal ?? 0) || 0
                  }
                  let totalVal = parseFloat(sMarks.totalMark ?? sMarks.marks ?? 0) || 0
                  if (totalVal === 0 && sMarks.questionMarks && typeof sMarks.questionMarks === 'object') {
                    const qVals = Object.values(sMarks.questionMarks)
                    if (qVals.length > 0) {
                      totalVal = qVals.reduce((sum, v) => sum + (parseFloat(v) || 0), 0)
                    }
                  }
                  return totalVal
                }

                // Helper to get a student's total assessment mark
                const getStudentAssessmentMark = (student, assessment) => {
                  const aId = assessment._id ? assessment._id.toString() : ''
                  const studentDbId = student._id ? student._id.toString() : ''
                  const studentId = student.id
                  let sMarks = null
                  if (studentDbId && mks[studentDbId]?.[aId]) sMarks = mks[studentDbId][aId]
                  else if (mks[studentId]?.[aId]) sMarks = mks[studentId][aId]
                  else { const key = `${assessment.type}_${assessment.name}`; return mks[studentId]?.[key] ?? 0 }
                  if (!sMarks) return 0
                  let val = parseFloat(sMarks.totalMark ?? sMarks.marks ?? 0) || 0
                  if (val === 0 && sMarks.questionMarks && typeof sMarks.questionMarks === 'object') {
                    const qVals = Object.values(sMarks.questionMarks)
                    if (qVals.length > 0) {
                      val = qVals.reduce((sum, v) => sum + (parseFloat(v) || 0), 0)
                    }
                  }
                  return val
                }

                // Compute student totals taking Best CTs for paired CT slots
                const studentTotals = {}
                const nonCTs = allAsmts.filter(a => a.type !== 'cts')
                const activeStdCTs = stdCTs.length > 0 ? stdCTs : ctAsmts.filter(a => !isExtraCT(a)).slice(0, standardCTCount)

                students.forEach(s => {
                  let obtained = 0
                  // Non-CT assessments
                  nonCTs.forEach(a => {
                    obtained += parseFloat(getStudentAssessmentMark(s, a) || 0)
                  })

                  // CT slots (Standard CT + Extra CT pair best mark)
                  activeStdCTs.forEach(stdCT => {
                    const extraList = ctAsmts.filter(a => isMatchingExtraCT(a, stdCT))
                    const pairedGroup = [stdCT, ...extraList]
                    const marks = pairedGroup.map(asmt => parseFloat(getStudentAssessmentMark(s, asmt) || 0))
                    obtained += Math.max(0, ...marks)
                  })

                  studentTotals[s.id] = obtained
                })

                // Compute column averages and batch average GPA
                let totalGP = 0
                let passCount = 0
                students.forEach(s => {
                  const pct = totalMax > 0 ? (studentTotals[s.id] / totalMax) * 100 : 0
                  const { gp } = getGradeAndGP(pct)
                  totalGP += gp
                  if (pct >= (attainmentData.kpiConfig?.targetPassMarks || 40)) {
                    passCount++
                  }
                })
                const avgGPA = students.length > 0 ? totalGP / students.length : 0
                const passRatePct = students.length > 0 ? ((passCount / students.length) * 100).toFixed(0) : 0
                const totalAvg = students.length > 0 ? Object.values(studentTotals).reduce((s, v) => s + v, 0) / students.length : 0

                // Check if any assessment or marks data exists
                const hasAssessments = allAsmts.length > 0
                const hasMarks = Object.keys(mks).length > 0

                const renderTableBody = () => {
                  const sortedStudents = [...students].sort((a, b) => {
                    return String(a.id || '').localeCompare(String(b.id || ''))
                  })

                  if (!hasAssessments || !hasMarks) {
                    return sortedStudents.map(student => (
                      <tr key={student._id || student.id} className="hover:bg-green-50/30 transition-colors">
                        <td className="px-3 py-2 border border-gray-200 font-bold sticky left-0 bg-white group-hover:bg-green-50/20 z-20 w-[135px] text-xs text-gray-900">{student.id}</td>
                        <td className="px-3 py-2 border border-gray-200 font-semibold text-gray-800 text-xs">
                          <div className="flex items-center gap-1.5">
                            <span>{student.name}</span>
                            {student.enrollmentType === 'retake' && (
                              <span
                                title={`Retake Student (Batch ${student.originalBatch || 'N/A'})`}
                                className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-normal bg-red-50/40 text-red-700 border border-red-200/50 tracking-tight select-none shrink-0"
                              >
                                Re-B:{String(student.originalBatch || '').trim().replace(/^batch\s*/i, '').replace(/^b/i, '') || 'Retake'}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2 border border-gray-200 text-center text-gray-400 italic font-medium text-xs">No assessments/marks entered yet.</td>
                      </tr>
                    ))
                  }

                  return sortedStudents.map(student => {
                    const totalScore = studentTotals[student.id] || 0
                    const pct = totalMax > 0 ? (totalScore / totalMax) * 100 : 0
                    const { grade, gp } = getGradeAndGP(pct)
                    const isPassed = pct >= (attainmentData.kpiConfig?.targetPassMarks || 40)
                    return (
                      <tr key={student._id || student.id} className="group transition-colors duration-150 hover:bg-emerald-50/40">
                        <td className="px-3 py-2 border border-gray-200 font-bold sticky left-0 bg-white group-hover:bg-[#ecfdf5] transition-colors duration-150 z-20 text-gray-900 text-xs w-[135px] min-w-[135px] whitespace-nowrap">{student.id}</td>
                        <td className="px-3 py-2 border border-gray-200 font-semibold text-gray-800 sticky left-[135px] bg-white group-hover:bg-[#ecfdf5] transition-colors duration-150 z-20 w-[170px] min-w-[170px] shadow-[3px_0_6px_-2px_rgba(0,0,0,0.08)] text-xs">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate">{student.name}</span>
                            {student.enrollmentType === 'retake' && (
                              <span
                                title={`Retake Student (Batch ${student.originalBatch || 'N/A'})`}
                                className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-normal bg-red-50/40 text-red-700 border border-red-200/50 tracking-tight select-none shrink-0"
                              >
                                Re-B:{String(student.originalBatch || '').trim().replace(/^batch\s*/i, '').replace(/^b/i, '') || 'Retake'}
                              </span>
                            )}
                          </div>
                        </td>
                        {cols.map(col => (
                          <td key={col.id} className={`px-2 py-2 border border-gray-200 text-center text-xs transition-colors duration-150 ${col.isBestCTTotal ? 'bg-emerald-50/70 group-hover:bg-emerald-100/90 font-bold text-emerald-950 border-x border-green-300' : 'font-normal text-gray-700 group-hover:bg-emerald-50/30'}`}>
                            {getColMark(student, col)}
                          </td>
                        ))}
                        <td className="px-3 py-2 border border-gray-200 text-center font-bold text-emerald-950 bg-green-50/40 group-hover:bg-emerald-100/70 transition-colors duration-150 text-xs">{totalScore.toFixed(1)}</td>
                        <td className="px-3 py-2 border border-gray-200 text-center font-bold text-emerald-950 bg-emerald-50/60 group-hover:bg-emerald-100/80 transition-colors duration-150 text-xs">{pct.toFixed(1)}</td>
                        <td className="px-3 py-2 border border-gray-200 text-center font-bold text-gray-800 group-hover:bg-emerald-50/30 transition-colors duration-150 text-xs">{grade}</td>
                        <td className="px-3 py-2 border border-gray-200 text-center font-semibold text-gray-700 group-hover:bg-emerald-50/30 transition-colors duration-150 text-xs">{gp.toFixed(2)}</td>
                        <td className="px-3 py-2 border border-gray-200 text-center group-hover:bg-emerald-50/30 transition-colors duration-150 text-xs">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${isPassed ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                            {isPassed ? 'Pass' : 'Fail'}
                          </span>
                        </td>
                      </tr>
                    )
                  })
                }

                const renderTableMarkup = (isFullscreen = false) => (
                  <div className={`border border-gray-200 rounded-xl bg-white shadow-inner overflow-auto ${isFullscreen ? 'h-full w-full max-h-full' : 'max-h-[600px]'}`}>
                    <table className="w-full border-collapse text-left text-xs" style={{ tableLayout: 'auto' }}>
                      <thead className="sticky top-0 z-30">
                        {hasAssessments && hasMarks ? (
                          <>
                            <tr className="bg-gradient-to-r from-emerald-900 via-green-800 to-emerald-900 text-white text-xs uppercase font-bold tracking-wider shadow-sm">
                              <th colSpan="2" className="px-3.5 py-3 border border-emerald-950 sticky left-0 bg-emerald-950 z-40 text-left font-bold w-[305px]">Student Info</th>
                              {contSpan > 0 && (
                                <th colSpan={contSpan} className="px-2 py-3 border border-emerald-950 bg-emerald-800 text-center font-bold">
                                  Continuous Assessment ({contMax} Marks)
                                </th>
                              )}
                              {midSpan > 0 && (
                                <th colSpan={midSpan} className="px-2 py-3 border border-emerald-950 bg-green-700 text-center font-bold">
                                  Mid Term ({midMax} Marks)
                                </th>
                              )}
                              {finalSpan > 0 && (
                                <th colSpan={finalSpan} className="px-2 py-3 border border-emerald-950 bg-emerald-800 text-center font-bold">
                                  Term-Final ({finalMax} Marks)
                                </th>
                              )}
                              <th colSpan="5" className="px-3.5 py-3 border border-emerald-950 bg-emerald-950 text-center font-bold">
                                Overall Results
                              </th>
                            </tr>
                            <tr className="bg-green-50/90 text-green-950 border-b-2 border-green-800 font-bold text-xs">
                              <th className="px-3 py-2.5 border border-green-300 sticky left-0 bg-green-50 z-40 w-[135px] min-w-[135px] font-bold text-green-950">Roll ID</th>
                              <th className="px-3 py-2.5 border border-green-300 sticky left-[135px] bg-green-50 z-40 w-[170px] min-w-[170px] truncate font-bold text-green-950 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.15)]">Student Name</th>
                              {cols.map(col => (
                                <th key={col.id} className={`px-2 py-2.5 border border-green-300 min-w-[80px] text-center ${col.isBestCTTotal ? 'bg-green-100/90 text-green-950 font-bold' : 'bg-green-50/90'}`}>
                                  <div className="text-xs font-bold text-green-950 tracking-tight">{col.name}</div>
                                  {col.co && <div className="text-[10px] font-semibold text-green-700">({col.co})</div>}
                                  <div className="text-[9px] font-normal text-gray-500">Max: {col.maxMarks}</div>
                                </th>
                              ))}
                              <th className="px-3 py-2.5 border border-green-300 min-w-[80px] bg-green-100/90 text-green-950 text-center font-bold">Total ({totalMax})</th>
                              <th className="px-3 py-2.5 border border-green-300 min-w-[80px] bg-emerald-100/90 text-emerald-950 text-center font-bold">Total (100)</th>
                              <th className="px-3 py-2.5 border border-green-300 min-w-[60px] bg-green-100/90 text-green-950 text-center font-bold">Grade</th>
                              <th className="px-3 py-2.5 border border-green-300 min-w-[60px] bg-green-100/90 text-green-950 text-center font-bold">CGPA</th>
                              <th className="px-3 py-2.5 border border-green-300 min-w-[75px] bg-green-100/90 text-green-950 text-center font-bold">Pass/Fail</th>
                            </tr>
                          </>
                        ) : (
                          <tr className="bg-green-700 text-white text-xs font-bold uppercase">
                            <th className="px-3 py-3 border border-green-800 w-[135px]">Roll ID</th>
                            <th className="px-3 py-3 border border-green-800 w-[170px]">Student Name</th>
                            <th className="px-3 py-3 border border-green-800 text-center">Status</th>
                          </tr>
                        )}
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {renderTableBody(isFullscreen)}
                        {hasAssessments && hasMarks && students.length > 0 && (
                          <tr className="bg-green-100/90 font-bold text-green-950 border-t-2 border-green-800">
                            <td colSpan="2" className="px-3 py-2.5 border border-green-300 font-bold sticky left-0 bg-green-100 text-green-950 z-20 text-xs w-[305px]">
                              Class Average
                            </td>
                            {cols.map(col => {
                              const marksList = students.map(s => getColMark(s, col))
                              const avg = marksList.length > 0 ? marksList.reduce((sum, val) => sum + val, 0) / marksList.length : 0
                              return (
                                <td key={col.id} className="px-2 py-2 border border-green-300 text-center text-xs font-bold text-green-950 bg-green-50">
                                  {avg.toFixed(1)}
                                </td>
                              )
                            })}
                            <td className="px-3 py-2 border border-green-300 text-center font-bold text-green-950 bg-green-100 text-xs">{totalAvg.toFixed(1)}</td>
                            <td className="px-3 py-2 border border-green-300 text-center font-bold text-emerald-950 bg-emerald-100 text-xs">{(totalMax > 0 ? (totalAvg / totalMax) * 100 : 0).toFixed(1)}</td>
                            <td className="px-3 py-2 border border-green-300 text-center font-bold text-gray-500 text-xs">-</td>
                            <td className="px-3 py-2 border border-green-300 text-center font-bold text-green-950 bg-green-100 text-xs">Avg GPA: {avgGPA.toFixed(2)}</td>
                            <td className="px-3 py-2 border border-green-300 text-center font-bold text-green-900 bg-green-100 text-xs">
                              <span className="px-2 py-0.5 rounded-full bg-green-200 text-green-900 text-xs font-bold">
                                {passRatePct}% Pass
                              </span>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )

                const handleExportExcel = () => {
                  const semName = offering.semester?.semesterName || offering.semester?.name || (typeof offering.semester === 'string' ? offering.semester : '')
                  const acadYear = offering.academicYear || offering.semester?.academicYear || ''
                  const fullSemester = (semName && acadYear && !semName.includes(acadYear)) ? `${semName} (${acadYear})` : (semName || acadYear || '')

                  exportStudentTableToExcel({
                    courseInfo: {
                      courseCode: offering.course?.courseCode,
                      courseName: offering.course?.courseName || offering.course?.courseTitle,
                      batchName: offering.batch?.name || offering.batch?.batchName || offering.batch,
                      semesterName: fullSemester,
                      sectionName: offering.section?.name || offering.section?.sectionName || offering.section
                    },
                    students,
                    cols,
                    studentTotals,
                    getColMark,
                    totalMax,
                    credits,
                    avgGPA,
                    passRatePct,
                    totalAvg,
                    getGradeAndGP
                  })
                }

                return (
                  <>
                    <div className="bg-white rounded-2xl shadow-lg p-6 border border-green-100 space-y-4">
                      <div className="flex items-center justify-between border-b-2 border-green-800 pb-2">
                        <h3 className="text-lg font-black text-green-950 uppercase tracking-wide">
                          Student Table
                        </h3>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleExportExcel}
                            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-extrabold transition shadow-xs hover:shadow cursor-pointer group"
                            title="Export complete student table to styled Excel (.xlsx)"
                          >
                            <FileDown size={14} className="group-hover:scale-110 transition-transform text-emerald-200" />
                            <span>Export to Excel</span>
                          </button>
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
                      {renderTableMarkup(false)}
                    </div>

                    {/* Fullscreen Table Modal */}
                    {isTableFullscreen && (
                      <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md p-4 sm:p-6 flex flex-col items-center justify-center animate-fadeIn">
                        <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full h-full flex flex-col p-5 space-y-4 overflow-hidden">
                          <div className="flex items-center justify-between border-b border-gray-200 pb-3 shrink-0">
                            <div className="flex items-center gap-3">
                              <div className="p-2.5 bg-green-100 text-green-800 rounded-xl border border-green-200">
                                <Users size={22} />
                              </div>
                              <div>
                                <h3 className="text-lg font-black text-green-950 uppercase tracking-wide flex items-center gap-2">
                                  Student Table — Full Screen View
                                </h3>
                                <p className="text-xs text-gray-500 font-medium">
                                  Comprehensive marks overview for <span className="font-bold text-gray-800">{offering.course?.courseCode} — {offering.course?.courseName}</span>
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
                                <span>Exit Full Screen</span>
                              </button>
                            </div>
                          </div>

                          <div className="flex-1 min-h-0 w-full overflow-hidden">
                            {renderTableMarkup(true)}
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                )
              })()}
            </div>
            )
          )}

          {/* TAB 3: ASSESSMENTS */}
          {activeTab === 'assessments' && (
            <div className="space-y-6">
              <div className="flex justify-between items-center">
                <h2 className="text-xl font-extrabold text-gray-800">Assessments Management</h2>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowNotesModal(true)}
                    className="group flex items-center gap-2.5 bg-gradient-to-r from-emerald-50 to-teal-50 hover:from-emerald-100 hover:to-teal-100 text-emerald-950 border border-emerald-300/90 hover:border-emerald-400 px-3.5 py-2 rounded-xl transition-all font-bold shadow-xs hover:shadow-sm cursor-pointer active:scale-98"
                    title={notesStatus?.hasNotes ? `Reference Questions Active: ${notesStatus.totalChunks} questions loaded across ${notesStatus.files?.length || 1} doc(s)` : 'Attach reference questions/notes for real-time exam suggestions'}
                  >
                    <span className="w-6 h-6 rounded-lg bg-emerald-600 text-white flex items-center justify-center text-xs shadow-xs group-hover:scale-105 transition-transform">
                      <BookOpen size={13} />
                    </span>
                    <span className="text-xs font-black tracking-tight text-emerald-950">Reference Questions</span>
                    {notesStatus?.hasNotes ? (
                      <span className="flex items-center gap-1.5 text-[11px] font-extrabold bg-emerald-600 text-white px-2.5 py-0.5 rounded-full shadow-2xs">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-200 animate-pulse" />
                        {notesStatus.totalChunks} Qs
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold text-gray-500 bg-white/90 border border-gray-200 px-2 py-0.5 rounded-full">
                        + Attach
                      </span>
                    )}
                  </button>
                  <button
                    onClick={openCreateModal}
                    className="flex items-center gap-2 bg-gradient-to-r from-emerald-700 via-emerald-800 to-teal-950 hover:from-emerald-600 hover:via-emerald-700 hover:to-teal-900 text-white px-4 py-2 rounded-xl transition-all font-bold shadow-md hover:shadow-lg cursor-pointer"
                  >
                    <Plus size={16} />
                    Create Assessment
                  </button>
                </div>
              </div>

              {assessments.length === 0 ? (
                <div className="bg-white rounded-2xl border-2 border-dashed border-gray-300 p-12 text-center text-gray-500">
                  No assessments configured yet. Click "Create Assessment" to begin.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {assessments.map(a => {
                    const isExamType = ['cts', 'midTerm', 'final'].includes(a.type)
                    const isSubmissionType = ['assignments', 'presentation', 'projectReport'].includes(a.type)
                    const isDirectMarksType = isDirectMarksAssessment(a)
                    const isExtra = isExtraCT(a)
                    const stdCTsList = assessments.filter(c => c.type === 'cts' && !isExtraCT(c))
                    const targetParentName = isExtra ? getTargetCTName(a, stdCTsList) : ''
                    const creditsVal = parseFloat(offering?.course?.creditHours || offering?.course?.numCredits) || 3
                    const standardCTCount = Math.max(1, Math.floor(creditsVal))

                    return (
                      <div key={a._id} className="bg-white rounded-2xl shadow-md border border-gray-150 p-6 flex flex-col justify-between hover:shadow-lg transition-all duration-200">
                        <div className="space-y-4">
                          <div className="flex items-center justify-between border-b pb-2">
                            <div className="flex items-center gap-2">
                              <h3 className="text-lg font-bold text-gray-800">
                                {isExtra ? `Extra CT (CT-${standardCTCount + 1})` : a.name}
                              </h3>
                              {isExtra && (
                                <span className="text-[10px] px-2 py-0.5 rounded-md font-extrabold bg-indigo-100 text-indigo-800 border border-indigo-200">
                                  Extra CT
                                </span>
                              )}
                            </div>
                            {(() => {
                              const status = getAssessmentStatus(a)
                              let badgeStyle = 'bg-yellow-50 text-yellow-750 border border-yellow-250'
                              if (status === 'Evaluated') badgeStyle = 'bg-emerald-50 text-emerald-700 border border-emerald-250'
                              else if (status === 'Assigned') badgeStyle = 'bg-blue-50 text-blue-700 border border-blue-205'
                              return (
                                <span className={`text-xs px-2.5 py-0.5 rounded-full font-bold ${badgeStyle}`}>
                                  {status}
                                </span>
                              )
                            })()}
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-xs text-gray-600 font-semibold">
                            <div>Type: <span className="font-bold text-gray-800 capitalize">{a.type === 'cts' ? 'CT' : a.type === 'midTerm' ? 'Mid Term' : a.type === 'final' ? 'Final' : a.type === 'assignments' ? 'Assignment' : a.type}</span></div>
                            <div>Max Marks: <span className="font-bold text-gray-800">{a.maxMarks}</span></div>
                            {isExamType && (
                              <>
                                <div>Questions: <span className="font-bold text-gray-800">{a.numQuestions || 0}</span></div>
                                <div>Duration: <span className="font-bold text-gray-800">{a.examDuration || 'N/A'}</span></div>
                              </>
                            )}
                            {isSubmissionType && (
                              <div className="col-span-2">Deadline: <span className="font-bold text-orange-700">{a.deadline ? new Date(a.deadline).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Not Set'}</span></div>
                            )}
                            {isDirectMarksType ? (
                              <div className="col-span-2 flex items-center justify-between py-0.5">
                                <span className="text-gray-600 font-semibold">Mapped CO:</span>
                                <div className="flex items-center gap-1.5">
                                  <select
                                    value={a.co && a.co !== 'NONE' ? a.co : 'NONE'}
                                    onChange={(e) => handleDirectAssessmentCOChange(a, e.target.value)}
                                    disabled={updatingCOAssessmentId === a._id}
                                    className={`text-xs font-bold rounded-lg px-2.5 py-1 border transition-all cursor-pointer outline-none shadow-2xs ${
                                      a.co && a.co !== 'NONE'
                                        ? 'bg-blue-50 text-blue-700 border-blue-300 hover:bg-blue-100 hover:border-blue-400 focus:ring-2 focus:ring-blue-400'
                                        : 'bg-gray-50 text-gray-500 border-gray-200 hover:bg-gray-100 hover:border-gray-300 focus:ring-2 focus:ring-gray-300'
                                    } ${updatingCOAssessmentId === a._id ? 'opacity-50 cursor-wait' : ''}`}
                                    title="Click to select or change mapped CO"
                                  >
                                    <option value="NONE">None</option>
                                    {availableCourseCOs.map(co => (
                                      <option key={co} value={co} className="font-semibold text-gray-800">{co}</option>
                                    ))}
                                  </select>
                                  {updatingCOAssessmentId === a._id && (
                                    <Loader2 size={13} className="animate-spin text-blue-600 shrink-0" />
                                  )}
                                </div>
                              </div>
                            ) : (() => {
                              const qMeta = (marksSpreadsheetData.metadata || {})[a._id] || []
                              const displayCO = a.co || Array.from(new Set(qMeta.map(q => q.co).filter(c => c && c !== 'NONE'))).join(', ')
                              if (displayCO && displayCO !== 'NONE' && displayCO !== '') {
                                return <div className="col-span-2">Mapped CO: <span className="font-bold text-blue-700">{displayCO}</span></div>
                              } else {
                                return <div className="col-span-2">Mapped CO: <span className="font-bold text-gray-400">None</span></div>
                              }
                            })()}
                            {isExtra && targetParentName && (
                              <div className="col-span-2 text-indigo-900 bg-indigo-50/80 px-2.5 py-1.5 rounded-lg border border-indigo-200/80 font-bold flex items-center justify-between text-xs mt-1">
                                <span className="text-indigo-700 font-semibold">Mapped Target:</span>
                                <span className="font-extrabold text-indigo-950 bg-white px-2 py-0.5 rounded shadow-xs border border-indigo-200">{targetParentName}</span>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="mt-6 pt-4 border-t border-gray-100 flex items-center justify-between">
                          {!isDirectMarksType ? (
                            <button
                              onClick={() => handleOpenQuestionPaper(a)}
                              onMouseEnter={() => {
                                preloadQuestionPaperEditor();
                                wakeUpMLService({ silent: true });
                              }}
                              onFocus={() => {
                                preloadQuestionPaperEditor();
                                wakeUpMLService({ silent: true });
                              }}
                              className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 border border-blue-200 text-blue-700 hover:bg-blue-100 rounded-lg text-xs font-bold transition-all cursor-pointer"
                            >
                              <Edit size={14} />
                              Open Q.Paper
                            </button>
                          ) : (
                            <span className="text-xs text-gray-400 italic">Marks entry only</span>
                          )}
                          <div className="flex items-center gap-1.5">
                            {!['midTerm', 'final'].includes(a.type) && (
                              <button
                                type="button"
                                onClick={() => handleOpenTheoryTransferModal(a)}
                                className="p-1.5 hover:bg-indigo-50 text-indigo-600 rounded-lg border border-transparent hover:border-indigo-200 transition-all cursor-pointer group shadow-2xs"
                                title={`Transfer / convert ${a.name} marks to another assessment`}
                              >
                                <ArrowRightLeft size={16} className="group-hover:rotate-180 transition-transform duration-300" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleOpenDeleteModal(a)}
                              className="p-1.5 hover:bg-red-50 text-red-600 rounded-lg border border-transparent hover:border-red-200 transition-all cursor-pointer group hover:scale-110 active:scale-95 shadow-2xs"
                              title={`Delete ${a.name}`}
                            >
                              <Trash2 size={16} className="group-hover:rotate-12 group-hover:scale-110 transition-transform duration-200" />
                            </button>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              {/* Create Assessment Dialog Modal */}
              {showCreateDialog && typeof document !== 'undefined' && createPortal(
                (() => {
                const isExam = ['cts', 'midTerm', 'final'].includes(newAssessment.type)
                const isSubmission = ['assignments', 'presentation', 'projectReport'].includes(newAssessment.type)
                const isDirectMarks = ['attendance', 'performance', 'participation'].includes(newAssessment.type)
                // Get allocated COs for the course
                const courseCOs = dbCourseOutcomes.length > 0
                  ? dbCourseOutcomes.map(o => o.code)
                  : Array.from({ length: offering.course?.numCOs || 4 }, (_, i) => `CO${i + 1}`)

                const singleTypes = ['midTerm', 'final', 'attendance', 'performance', 'presentation', 'participation', 'projectReport']
                const existingTypes = {}
                assessments.forEach(a => { existingTypes[a.type] = true })
                const isTypeDisabled = singleTypes.includes(newAssessment.type) && existingTypes[newAssessment.type]

                return (
                  <div className="fixed inset-0 bg-black/60 backdrop-blur-2xs z-[100000] flex items-center justify-center p-4 animate-fadeIn">
                    <div className="bg-white rounded-2xl shadow-2xl border max-w-md w-full p-6 space-y-6 animate-scaleUp">
                      <h3 className="text-xl font-bold text-gray-800 border-b pb-3">Create New Assessment</h3>
                      <form onSubmit={handleCreateAssessment} className="space-y-4 text-sm">
                        {/* Assessment Type */}
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">Assessment Type</label>
                          <select
                            value={newAssessment.type}
                            onChange={(e) => handleAssessmentTypeChange(e.target.value)}
                            className="w-full border border-gray-300 px-3 py-2 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent outline-none bg-gray-50/50 font-semibold"
                          >
                            <option value="cts">Class Test (CT)</option>
                            <option value="midTerm" disabled={Boolean(existingTypes['midTerm'])}>
                              Mid Term Examination {existingTypes['midTerm'] ? '(Already Created)' : ''}
                            </option>
                            <option value="final" disabled={Boolean(existingTypes['final'])}>
                              Final Examination {existingTypes['final'] ? '(Already Created)' : ''}
                            </option>
                            <option value="assignments">
                              Assignment (Multiple Allowed)
                            </option>
                            <option value="attendance" disabled={Boolean(existingTypes['attendance'])}>
                              Attendance {existingTypes['attendance'] ? '(Already Created)' : ''}
                            </option>
                            <option value="performance" disabled={Boolean(existingTypes['performance'])}>
                              Class Performance {existingTypes['performance'] ? '(Already Created)' : ''}
                            </option>
                            <option value="participation" disabled={Boolean(existingTypes['participation'])}>
                              Class Participation {existingTypes['participation'] ? '(Already Created)' : ''}
                            </option>
                            <option value="presentation" disabled={Boolean(existingTypes['presentation'])}>
                              Presentation {existingTypes['presentation'] ? '(Already Created)' : ''}
                            </option>
                            <option value="projectReport" disabled={Boolean(existingTypes['projectReport'])}>
                              Project Report {existingTypes['projectReport'] ? '(Already Created)' : ''}
                            </option>
                          </select>
                          {isTypeDisabled && (
                            <p className="text-[11px] font-bold text-red-600 mt-1.5 bg-red-50 p-2 rounded-xl border border-red-200">
                              This assessment type has already been created for this course offering. Only 1 instance is allowed.
                            </p>
                          )}
                        </div>

                        {/* Category Mark Limit Validation System */}
                        {(() => {
                          const credits = parseFloat(offering?.course?.creditHours || offering?.course?.numCredits) || 3
                          const continuousLimit = credits === 2 ? 40 : 60
                          const midLimit = credits === 2 ? 60 : 90
                          const finalLimit = credits === 2 ? 100 : 150

                          const isContinuous = ['cts', 'assignments', 'attendance', 'presentation', 'performance', 'participation', 'projectReport'].includes(newAssessment.type)
                          const isMid = newAssessment.type === 'midTerm'
                          const isFinal = newAssessment.type === 'final'

                          const currentContinuous = assessments
                            .filter(a => !(a.type === 'cts' && (a.isExtraCT || (a.name && a.name.toLowerCase().startsWith('extra ct')))) && ['cts', 'assignments', 'attendance', 'presentation', 'performance', 'participation', 'projectReport'].includes(a.type))
                            .reduce((sum, a) => sum + (parseFloat(a.maxMarks) || 0), 0)

                          const currentMid = assessments
                            .filter(a => a.type === 'midTerm')
                            .reduce((sum, a) => sum + (parseFloat(a.maxMarks) || 0), 0)

                          const currentFinal = assessments
                            .filter(a => a.type === 'final')
                            .reduce((sum, a) => sum + (parseFloat(a.maxMarks) || 0), 0)

                          let prospective = 0
                          let limit = 60
                          let catName = ''

                          if (isContinuous) {
                            const addedMarks = newAssessment.isExtraCT ? 0 : (parseFloat(newAssessment.maxMarks) || 0)
                            prospective = currentContinuous + addedMarks
                            limit = continuousLimit
                            catName = 'Continuous Assessments (CTs, Assignments, Attendance, Presentation, Performance, Participation, Project Report)'
                          } else if (isMid) {
                            prospective = currentMid + (parseFloat(newAssessment.maxMarks) || 0)
                            limit = midLimit
                            catName = 'Mid Term Examination'
                          } else if (isFinal) {
                            prospective = currentFinal + (parseFloat(newAssessment.maxMarks) || 0)
                            limit = finalLimit
                            catName = 'Final Term Examination'
                          }

                          // Overall course total check
                          const courseMax = credits === 2 ? 200 : 300
                          const currentTotal = assessments
                            .filter(a => !(a.type === 'cts' && (a.isExtraCT || (a.name && a.name.toLowerCase().startsWith('extra ct')))))
                            .reduce((sum, a) => sum + (parseFloat(a.maxMarks) || 0), 0)
                          const addedForTotal = newAssessment.isExtraCT ? 0 : (parseFloat(newAssessment.maxMarks) || 0)
                          const prospectiveTotal = currentTotal + addedForTotal
                          const isOverCourseMax = prospectiveTotal > courseMax && !newAssessment.isExtraCT

                          return (
                            <>
                              {prospective > limit && (
                                <div className="p-3 bg-amber-50 border-2 border-amber-300 rounded-xl space-y-1 text-xs text-amber-900 shadow-sm">
                                  <div className="flex items-center gap-2 font-black text-amber-950">
                                    <AlertTriangle size={18} className="text-amber-600 shrink-0" />
                                    <span>Category Mark Limit Warning ({prospective} / {limit} Marks)</span>
                                  </div>
                                  <p className="text-[11px] font-semibold text-amber-900 leading-relaxed">
                                    Adding this assessment will set total marks for <strong>{catName}</strong> to <strong>{prospective} Marks</strong>, which exceeds the standard limit of <strong>{limit} Marks</strong> for a {credits}-credit course (Total: {courseMax} Marks).
                                  </p>
                                </div>
                              )}
                              {isOverCourseMax && (
                                <div className="p-3 bg-red-50 border-2 border-red-400 rounded-xl space-y-1 text-xs text-red-900 shadow-sm">
                                  <div className="flex items-center gap-2 font-black text-red-950">
                                    <AlertTriangle size={18} className="text-red-600 shrink-0" />
                                    <span>Course Total Marks Exceeded ({prospectiveTotal} / {courseMax} Marks)</span>
                                  </div>
                                  <p className="text-[11px] font-semibold text-red-900 leading-relaxed">
                                    Total allocated marks across all assessments would be <strong>{prospectiveTotal} Marks</strong>, exceeding the maximum of <strong>{courseMax} Marks</strong> for a {credits}-credit course. Reduce the marks for this assessment or existing assessments. Only Extra CTs (which replace, not add) are allowed.
                                  </p>
                                  <p className="text-[10px] font-bold text-red-800 mt-1">
                                    Currently allocated: {currentTotal} / {courseMax} Marks — Available: {Math.max(0, courseMax - currentTotal)} Marks
                                  </p>
                                </div>
                              )}
                            </>
                          )
                        })()}

                        {/* Extra CT Notice & Target CT Selection */}
                        {newAssessment.type === 'cts' && (() => {
                          const credits = parseFloat(offering?.course?.creditHours || offering?.course?.numCredits) || 3
                          const standardCTCount = Math.max(1, Math.floor(credits))
                          const existingCTs = assessments.filter(a => a.type === 'cts')
                          const stdCTs = existingCTs.filter(a => !a.isExtraCT)
                          const isExtra = newAssessment.isExtraCT || stdCTs.length >= standardCTCount

                          if (isExtra && stdCTs.length > 0) {
                            const currentParent = stdCTs.find(c => c._id === newAssessment.parentCTId) || stdCTs[0]
                            return (
                              <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl space-y-2 text-xs">
                                <div className="flex items-center gap-2 font-bold text-indigo-900">
                                  <AlertCircle size={16} className="text-indigo-600 shrink-0" />
                                  <span>Standard CT Limit ({stdCTs.length}/{standardCTCount} CTs) Reached</span>
                                </div>
                                <p className="text-[11px] text-indigo-700 font-medium leading-relaxed">
                                  Creating an <strong>Extra CT</strong> mapped to a standard CT. The system will calculate the <strong>Best Mark</strong> between them for total marks and CO attainment.
                                </p>

                                <div>
                                  <label className="block text-[11px] font-bold text-indigo-900 mb-1">
                                    Target Standard CT to Map With:
                                  </label>
                                  <select
                                    value={currentParent._id}
                                    onChange={(e) => {
                                      const sel = stdCTs.find(c => c._id === e.target.value) || stdCTs[0]
                                      setNewAssessment({
                                        ...newAssessment,
                                        isExtraCT: true,
                                        parentCTId: sel._id,
                                        parentCTName: sel.name,
                                        maxMarks: sel.maxMarks || 10,
                                        co: sel.co || 'NONE'
                                      })
                                    }}
                                    className="w-full border border-indigo-300 px-3 py-2 rounded-lg bg-white font-extrabold text-indigo-950 text-xs outline-none focus:ring-2 focus:ring-indigo-500/20"
                                  >
                                    {stdCTs.map(ct => (
                                      <option key={ct._id} value={ct._id}>
                                        {ct.name} (Max: {ct.maxMarks}{ct.co && ct.co !== 'NONE' ? `, CO: ${ct.co}` : ''})
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div className="text-[10px] font-semibold text-indigo-800 bg-indigo-100/60 px-2 py-1 rounded">
                                  Extra CT Name: <span className="font-bold text-indigo-950">Extra CT (CT-${standardCTCount + 1})</span>
                                </div>
                              </div>
                            )
                          }
                          return null
                        })()}

                        {/* Total Marks — all types */}
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="block text-xs font-bold text-gray-700">Total Marks</label>
                            {newAssessment.isExtraCT && (
                              <span className="text-[10px] font-extrabold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                                Auto-Mapped ({newAssessment.parentCTName || 'Target CT'})
                              </span>
                            )}
                          </div>
                          <input
                            type="number"
                            min="1"
                            value={newAssessment.maxMarks}
                            disabled={Boolean(newAssessment.isExtraCT)}
                            onChange={(e) => !newAssessment.isExtraCT && setNewAssessment({ ...newAssessment, maxMarks: parseInt(e.target.value) || 0 })}
                            className={`w-full border border-gray-300 px-3 py-2 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent outline-none font-semibold ${newAssessment.isExtraCT ? 'bg-gray-100 text-gray-500 cursor-not-allowed border-dashed' : 'bg-gray-50/50'}`}
                            required
                          />
                          {newAssessment.isExtraCT && (
                            <p className="text-[10px] text-indigo-600 mt-1 font-semibold italic">
                              Total Marks are locked to match {newAssessment.parentCTName || 'the target standard CT'}'s max marks. Only exam duration can be modified.
                            </p>
                          )}
                        </div>

                        {/* Duration — CT / Mid / Final only */}
                        {isExam && (
                          <div>
                            <label className="block text-xs font-bold text-gray-700 mb-1">Exam Duration</label>
                            <div className="flex gap-2">
                              <input
                                type="number"
                                min="1"
                                value={newAssessment.durationValue}
                                onChange={(e) => setNewAssessment({ ...newAssessment, durationValue: parseInt(e.target.value) || 0 })}
                                className="flex-1 border border-gray-300 px-3 py-2 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent outline-none bg-gray-50/50 font-semibold"
                                placeholder="Duration"
                              />
                              <select
                                value={newAssessment.durationUnit}
                                onChange={(e) => setNewAssessment({ ...newAssessment, durationUnit: e.target.value })}
                                className="w-28 border border-gray-300 px-3 py-2 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent outline-none bg-gray-50/50 font-semibold"
                              >
                                <option value="Minutes">Minutes</option>
                                <option value="Hours">Hours</option>
                              </select>
                            </div>
                            <p className="text-[10px] text-gray-400 mt-1 font-medium">Questions & CO mapping are set in the Q.Paper Editor after creation.</p>
                          </div>
                        )}

                        {/* Deadline — Assignment / Presentation only */}
                        {isSubmission && (
                          <div>
                            <label className="block text-xs font-bold text-gray-700 mb-1">Submission Deadline</label>
                            <input
                              type="date"
                              value={newAssessment.deadline}
                              onChange={(e) => setNewAssessment({ ...newAssessment, deadline: e.target.value })}
                              className="w-full border border-gray-300 px-3 py-2 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent outline-none bg-gray-50/50 font-semibold"
                            />
                          </div>
                        )}

                        {/* CO Mapped — Attendance / Performance only */}
                        {isDirectMarks && (
                          <div>
                            <label className="block text-xs font-bold text-gray-700 mb-1">Mapped CO</label>
                            <select
                              value={newAssessment.co}
                              onChange={(e) => setNewAssessment({ ...newAssessment, co: e.target.value })}
                              className="w-full border border-gray-300 px-3 py-2 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent outline-none bg-gray-50/50 font-semibold"
                            >
                              <option value="NONE">None</option>
                              {courseCOs.map(co => (
                                <option key={co} value={co}>{co}</option>
                              ))}
                            </select>
                            <p className="text-[10px] text-gray-400 mt-1 font-medium">No question paper needed — only marks entry after creation.</p>
                          </div>
                        )}

                        {/* Compute course total for submit button disable logic */}
                        {(() => {
                          const credits = parseFloat(offering?.course?.creditHours || offering?.course?.numCredits) || 3
                          const courseMax = credits === 2 ? 200 : 300
                          const currentTotal = assessments
                            .filter(a => !(a.type === 'cts' && (a.isExtraCT || (a.name && a.name.toLowerCase().startsWith('extra ct')))))
                            .reduce((sum, a) => sum + (parseFloat(a.maxMarks) || 0), 0)
                          const addedForTotal = newAssessment.isExtraCT ? 0 : (parseFloat(newAssessment.maxMarks) || 0)
                          const prospectiveTotal = currentTotal + addedForTotal
                          const isOverCourseMax = prospectiveTotal > courseMax && !newAssessment.isExtraCT
                          const isDisabled = saving || isTypeDisabled || isOverCourseMax

                          return (
                            <div className="flex gap-3 pt-2">
                              <button
                                type="submit"
                                disabled={isDisabled}
                                className={`flex-1 py-2.5 rounded-xl font-bold transition-all disabled:opacity-50 ${isOverCourseMax ? 'bg-red-400 cursor-not-allowed text-white' : 'bg-gradient-to-r from-emerald-700 via-emerald-800 to-teal-950 hover:from-emerald-600 hover:via-emerald-700 hover:to-teal-900 text-white shadow-md border border-emerald-950/20'}`}
                                title={isOverCourseMax ? `Total marks (${prospectiveTotal}) exceed course max (${courseMax})` : ''}
                              >
                                {saving ? 'Creating...' : isOverCourseMax ? `Exceeds ${courseMax} Marks Limit` : 'Create'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setShowCreateDialog(false)}
                                className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 py-2.5 rounded-xl font-bold border transition-all"
                              >
                                Cancel
                              </button>
                            </div>
                          )
                        })()}
                      </form>
                    </div>
                  </div>
                )
              })(),
              document.body
            )}

            {/* Theory Assessment Transfer / Convert Marks Modal */}
            {theoryTransferModal && typeof document !== 'undefined' && createPortal(
              (() => {
                const source = theoryTransferModal.source
                const targetMode = theoryTransferModal.targetMode
                const targetType = theoryTransferModal.targetType
                const targetAssessmentId = theoryTransferModal.targetAssessmentId
                const availableNewTypes = theoryTransferModal.availableNewTypes || []
                const existingTargets = theoryTransferModal.existingTargets || []
                const marksCount = getStudentMarksCountForAssessment(source._id)
                const sMax = Number(source.maxMarks) || 10
                const tMax = Number(theoryTransferModal.targetMaxMarks) || sMax
                const sampleScore = Math.min(8, sMax)
                const samplePct = sMax > 0 ? Math.round((sampleScore / sMax) * 100) : 0
                const scaledSample = sMax > 0 ? Math.round(((sampleScore / sMax) * tMax) * 10) / 10 : 0

                const isTargetAttendance = targetMode === 'new' && targetType === 'attendance'

                const selectedExisting = existingTargets.find(a => a._id === targetAssessmentId)
                const displayTargetName = targetMode === 'existing'
                  ? (selectedExisting?.name || 'Existing Assessment')
                  : (theoryTransferModal.targetName?.trim() || availableNewTypes.find(t => t.type === targetType)?.label || 'New Assessment')

                return (
                  <div
                    className="fixed inset-0 z-[100000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-2xs animate-fadeIn"
                    onClick={() => !transferringTheoryMarks && setTheoryTransferModal(null)}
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
                              Convert theory assessment marks without losing student data
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => !transferringTheoryMarks && setTheoryTransferModal(null)}
                          className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-xl transition-colors cursor-pointer"
                        >
                          <X size={18} />
                        </button>
                      </div>

                      {/* Visualizer Card */}
                      <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                          {/* Source */}
                          <div className="bg-white border border-indigo-200 rounded-xl p-3 shadow-2xs space-y-1">
                            <span className="text-[10px] uppercase font-bold tracking-wider text-indigo-600">Source (Current)</span>
                            <div className="flex items-center gap-2">
                              <Award size={16} className="text-indigo-600 shrink-0" />
                              <span className="font-extrabold text-xs text-gray-900 truncate">{source.name}</span>
                            </div>
                            <div className="flex items-center gap-2 text-[11px] text-gray-600 pt-0.5 font-medium">
                              <span>Max: <strong className="text-gray-900">{source.maxMarks}</strong></span>
                              {source.co && source.co !== 'NONE' && (
                                <span className="px-1.5 py-0.2 bg-indigo-50 text-indigo-700 rounded font-bold text-[10px]">
                                  {source.co}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Target */}
                          <div className="bg-white border border-emerald-200 rounded-xl p-3 shadow-2xs space-y-1">
                            <span className="text-[10px] uppercase font-bold tracking-wider text-emerald-600">Target (New)</span>
                            <div className="flex items-center gap-2">
                              <CheckSquare size={16} className="text-emerald-600 shrink-0" />
                              <span className="font-extrabold text-xs text-gray-900 truncate">{displayTargetName}</span>
                            </div>
                            <div className="flex items-center gap-2 text-[11px] text-gray-600 pt-0.5 font-medium">
                              <span>Max: <strong className="text-gray-900">{tMax}</strong></span>
                              <span className="px-1.5 py-0.2 bg-emerald-50 text-emerald-700 rounded font-bold text-[10px]">
                                {isTargetAttendance ? 'No CO' : (theoryTransferModal.targetCO || 'CO1')}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-50 border border-amber-200/80 rounded-xl text-amber-900 text-xs">
                          <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                          <span><strong>{marksCount} student(s)</strong> currently have marks that will be transferred.</span>
                        </div>
                      </div>

                      {/* Controls */}
                      <div className="space-y-4 text-xs">
                        {/* Mode & Target selector */}
                        <div className="space-y-2">
                          <label className="font-bold text-gray-700">Select Target Assessment:</label>
                          <div className="space-y-2">
                            {availableNewTypes.length > 0 && (
                              <div>
                                <label className="text-[11px] text-gray-500 font-semibold mb-1 block">Convert to a New Assessment Type:</label>
                                <select
                                  value={targetMode === 'new' ? targetType : ''}
                                  onChange={e => {
                                    const val = e.target.value
                                    setTheoryTransferModal(prev => ({
                                      ...prev,
                                      targetMode: 'new',
                                      targetType: val,
                                      targetCO: val === 'attendance' ? 'NONE' : (prev.targetCO !== 'NONE' ? prev.targetCO : (availableCourseCOs[0] || 'CO1'))
                                    }))
                                  }}
                                  className="w-full px-3 py-2 bg-white border border-gray-300 rounded-xl font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
                                >
                                  <option value="" disabled>-- Choose New Assessment Type --</option>
                                  {availableNewTypes.map(t => (
                                    <option key={t.type} value={t.type}>
                                      Convert to {t.label} (New)
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}

                            {existingTargets.length > 0 && (
                              <div className="pt-1">
                                <label className="text-[11px] text-gray-500 font-semibold mb-1 block">Or Transfer Marks Into an Existing Assessment:</label>
                                <select
                                  value={targetMode === 'existing' ? targetAssessmentId : ''}
                                  onChange={e => {
                                    const val = e.target.value
                                    const sel = existingTargets.find(a => a._id === val)
                                    setTheoryTransferModal(prev => ({
                                      ...prev,
                                      targetMode: 'existing',
                                      targetAssessmentId: val,
                                      targetMaxMarks: sel?.maxMarks || prev.targetMaxMarks,
                                      targetCO: sel?.co || prev.targetCO
                                    }))
                                  }}
                                  className="w-full px-3 py-2 bg-white border border-gray-300 rounded-xl font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
                                >
                                  <option value="" disabled>-- Choose Existing Assessment --</option>
                                  {existingTargets.map(a => (
                                    <option key={a._id} value={a._id}>
                                      Transfer into {a.name} (Max: {a.maxMarks}{a.co && a.co !== 'NONE' ? `, ${a.co}` : ''})
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* CO & Max Marks */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                          {/* Target CO */}
                          <div className="space-y-1.5">
                            <label className="font-bold text-gray-700">Target Course Outcome (CO):</label>
                            {isTargetAttendance ? (
                              <div className="px-3 py-2 bg-gray-100 border border-gray-200 rounded-xl text-gray-500 font-semibold text-xs">
                                Attendance has no CO
                              </div>
                            ) : (
                              <select
                                value={theoryTransferModal.targetCO || 'NONE'}
                                onChange={e => setTheoryTransferModal(prev => ({ ...prev, targetCO: e.target.value }))}
                                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-xl font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
                              >
                                <option value="NONE">None</option>
                                {availableCourseCOs.map(co => (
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
                              value={theoryTransferModal.targetMaxMarks ?? sMax}
                              onChange={e => {
                                const val = e.target.value === '' ? '' : Math.max(1, Number(e.target.value) || sMax)
                                setTheoryTransferModal(prev => ({ ...prev, targetMaxMarks: val }))
                              }}
                              className="w-full px-3 py-2 bg-white border border-gray-300 rounded-xl font-extrabold text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
                            />
                          </div>
                        </div>

                        {/* Scaling notice */}
                        <div className="space-y-2">
                          {tMax === sMax ? (
                            <div className="flex items-center gap-2 px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 text-xs">
                              <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                              <span><strong>Direct 1:1 Transfer:</strong> Both assessments have {tMax} Marks. Student marks will transfer directly.</span>
                            </div>
                          ) : (
                            <div className="p-3 bg-indigo-50/80 border border-indigo-200 rounded-xl space-y-1.5 text-xs text-indigo-950">
                              <div className="flex items-center gap-2 font-bold text-indigo-900">
                                <span className="w-2 h-2 rounded-full bg-indigo-600 shrink-0" />
                                <span>Automatic Proportional Percentage Scaling</span>
                              </div>
                              <p className="text-[11px] text-indigo-800 leading-relaxed">
                                Student marks will be automatically scaled to strictly preserve their original percentage.
                                <br />
                                <span className="inline-block mt-1 font-semibold text-indigo-900 bg-white/90 px-2 py-0.5 rounded border border-indigo-200 shadow-2xs">
                                  Example: A student with {sampleScore}/{sMax} ({samplePct}%) will receive <strong>{scaledSample}/{tMax}</strong> ({samplePct}%).
                                </span>
                              </p>
                            </div>
                          )}
                        </div>

                        {/* Outcome summary */}
                        <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 text-[11px] text-gray-600 space-y-1 leading-relaxed">
                          <p className="font-bold text-gray-800">What happens after confirmation?</p>
                          <ul className="list-disc pl-4 space-y-0.5">
                            <li><strong>{source.name}</strong> will be permanently deleted from database.</li>
                            <li><strong>{displayTargetName}</strong> will hold the transferred student marks.</li>
                            <li>Marksheet &amp; CO-PO Attainments will update automatically in real-time.</li>
                          </ul>
                        </div>
                      </div>

                      {/* Footer */}
                      <div className="flex items-center justify-end gap-3 pt-2 border-t border-gray-100">
                        <button
                          type="button"
                          onClick={() => setTheoryTransferModal(null)}
                          disabled={transferringTheoryMarks}
                          className="px-4 py-2 border border-gray-300 hover:bg-gray-100 text-gray-700 text-xs font-bold rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleConfirmTheoryTransferMarks}
                          disabled={transferringTheoryMarks || (targetMode === 'new' && !targetType) || (targetMode === 'existing' && !targetAssessmentId)}
                          className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {transferringTheoryMarks ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <ArrowRightLeft size={14} />
                          )}
                          <span>{transferringTheoryMarks ? 'Transferring Marks...' : 'Confirm & Transfer Marks'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })(),
              document.body
            )}

            {/* Theory Assessment Delete Confirmation Modal */}
            {deleteAssessmentModal && typeof document !== 'undefined' && createPortal(
              (() => {
                const assessment = deleteAssessmentModal.assessment
                const marksCount = deleteAssessmentModal.marksCount || 0
                return (
                  <div className="fixed inset-0 bg-black/60 backdrop-blur-2xs z-[100000] flex items-center justify-center p-4 animate-fadeIn overscroll-contain">
                    <div className="bg-white rounded-3xl shadow-2xl border border-red-200 max-w-md w-full overflow-hidden animate-scaleUp">
                      {/* Header */}
                      <div className="bg-gradient-to-r from-red-600 to-rose-600 text-white px-6 py-5 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center shadow-inner">
                            <Trash2 size={20} className="text-white" />
                          </div>
                          <div>
                            <h3 className="text-base font-bold text-white leading-tight">Delete Assessment</h3>
                            <p className="text-xs text-red-100 font-medium">Permanently remove assessment & data</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => !deletingAssessment && setDeleteAssessmentModal(null)}
                          disabled={deletingAssessment}
                          className="p-1.5 hover:bg-white/20 rounded-xl text-white/80 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <X size={18} />
                        </button>
                      </div>

                      {/* Body */}
                      <div className="p-6 space-y-4">
                        {/* Target Assessment Info Card */}
                        <div className="p-3.5 bg-gray-50 border border-gray-200 rounded-2xl flex items-center justify-between">
                          <div>
                            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Assessment Name</p>
                            <h4 className="text-base font-extrabold text-gray-800 mt-0.5">{assessment?.name}</h4>
                            <p className="text-xs text-gray-500 font-medium">Type: <span className="font-semibold text-gray-700">{assessment?.type}</span></p>
                          </div>
                          <div className="text-right">
                            <span className="inline-block px-2.5 py-1 bg-red-50 text-red-700 border border-red-200 rounded-xl text-xs font-black">
                              Max {assessment?.maxMarks || 0} Marks
                            </span>
                          </div>
                        </div>

                        {/* Warning Message based on student marks entered */}
                        {marksCount > 0 ? (
                          <div className="p-4 bg-amber-50/80 border border-amber-300 rounded-2xl space-y-2">
                            <div className="flex items-start gap-2.5">
                              <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
                              <div>
                                <p className="text-xs font-bold text-amber-900">
                                  {marksCount} student(s) currently have marks entered!
                                </p>
                                <p className="text-[11.5px] text-amber-800 leading-relaxed mt-1">
                                  If you proceed, <strong>all recorded student marks</strong>, associated question papers, questions, and metadata will be <strong>permanently deleted from the database</strong>. Attainment calculations will also be updated.
                                </p>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="p-4 bg-red-50/70 border border-red-200 rounded-2xl space-y-2">
                            <div className="flex items-start gap-2.5">
                              <AlertCircle size={18} className="text-red-600 shrink-0 mt-0.5" />
                              <div>
                                <p className="text-xs font-bold text-red-900">
                                  No student marks entered yet.
                                </p>
                                <p className="text-[11.5px] text-red-800 leading-relaxed mt-1">
                                  Deleting this assessment will permanently remove its question paper, individual questions, and metadata from the database.
                                </p>
                              </div>
                            </div>
                          </div>
                        )}

                        <p className="text-[11px] font-semibold text-gray-500 text-center">
                          Are you sure you want to delete this assessment? This action cannot be undone.
                        </p>
                      </div>

                      {/* Footer Buttons */}
                      <div className="px-6 py-4 bg-gray-50 border-t border-gray-150 flex items-center justify-end gap-2.5">
                        <button
                          type="button"
                          onClick={() => setDeleteAssessmentModal(null)}
                          disabled={deletingAssessment}
                          className="px-4 py-2 border border-gray-300 hover:bg-gray-100 text-gray-700 text-xs font-bold rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleConfirmDeleteAssessment}
                          disabled={deletingAssessment}
                          className="flex items-center gap-2 px-5 py-2.5 bg-red-600 hover:bg-red-700 active:scale-95 text-white text-xs font-extrabold rounded-xl shadow-md shadow-red-500/20 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {deletingAssessment ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <Trash2 size={14} />
                          )}
                          <span>{deletingAssessment ? 'Deleting...' : 'Yes, Delete Assessment'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })(),
              document.body
            )}

              {/* Reference Notes Modal */}
              <ReferenceNotesModal
                isOpen={showNotesModal}
                onClose={() => setShowNotesModal(false)}
                courseId={activeCourseId}
                courseTitle={offering?.course?.courseName || offering?.course?.title || offering?.course?.courseTitle || ''}
                onNotesUpdated={fetchNotesStatus}
              />
            </div>
          )}

          {/* TAB 4: QUESTION BANK */}
          {activeTab === 'questionBank' && (() => {
            const validQBankPapers = qBankPapers.filter(p => {
              if (isDirectMarksAssessment(p?.assessment)) return false
              if (p?.componentKey === 'viva' || p?.assessment?.type === 'viva') return false
              if (isSessional) {
                return Boolean(p?.isLabPaper || p?.componentKey || p?.assessment?._labContext)
              } else {
                return !p?.isLabPaper && !p?.componentKey && !p?.assessment?._labContext
              }
            })

            const defaultSessionalGroups = [
              'Continuous Performance Evaluation',
              'Lab Report',
              'Lab Final Exam',
              'Lab Mid Exam'
            ]
            const configuredLabComps = (labAssessmentConfig?.components || [])
              .filter(c => c.isEnabled && !['viva', 'attendance', 'cpe', 'labReport', 'labFinal', 'midTerm'].includes(c.key))
              .map(c => {
                if (c.key === 'quiz') return 'Quiz Test'
                if (c.key === 'presentation') return 'Presentation'
                if (c.key === 'assignment') return 'Assignment'
                if (c.key === 'project') return 'Project / Thesis'
                if (c.key === 'projectReport') return 'Project / Thesis Report'
                return c.name || c.key
              })
            const savedGroups = validQBankPapers.map(p => getQBankGroupName(p, isSessional)).filter(Boolean)
            const groupsToShow = isSessional
              ? [...new Set([...defaultSessionalGroups, ...configuredLabComps, ...savedGroups])]
              : [...new Set(validQBankPapers.map(p => getQBankGroupName(p, isSessional)).filter(Boolean))].sort()

            return (
              <div className="space-y-6">
                <div className="flex justify-between items-center border-b pb-3">
                  <h2 className="text-xl font-extrabold text-gray-800 font-sans">Stored Question Papers</h2>
                  <p className="text-sm text-gray-500 font-semibold">Search and reuse question papers</p>
                </div>

                {/* Breadcrumb Navigation */}
                {(validQBankPapers.length > 0 || isSessional) && (
                  <div className="flex items-center gap-2 text-sm text-gray-500 font-semibold mb-6 bg-gray-50 p-4 rounded-xl border border-gray-150">
                    <button
                      onClick={() => setQBankPath({ type: null, session: null, section: null })}
                      className="text-green-700 hover:text-green-800 hover:underline transition-colors flex items-center gap-1"
                    >
                      <FolderOpen size={14} />
                      Question Archives
                    </button>

                    {qBankPath.type && (
                      <>
                        <ChevronRight size={14} className="text-gray-400" />
                        <button
                          onClick={() => setQBankPath({ ...qBankPath, session: null, section: null })}
                          className="text-green-700 hover:text-green-800 hover:underline transition-colors"
                        >
                          {qBankPath.type}
                        </button>
                      </>
                    )}

                    {qBankPath.session && (
                      <>
                        <ChevronRight size={14} className="text-gray-400" />
                        <button
                          onClick={() => setQBankPath({ ...qBankPath, section: null })}
                          className="text-green-700 hover:text-green-800 hover:underline transition-colors"
                        >
                          {qBankPath.session}
                        </button>
                      </>
                    )}

                    {qBankPath.section && (
                      <>
                        <ChevronRight size={14} className="text-gray-400" />
                        <span className="text-gray-800">Section {qBankPath.section}</span>
                      </>
                    )}
                  </div>
                )}

                {(!isSessional && validQBankPapers.length === 0) ? (
                  <div className="bg-white rounded-2xl border p-12 text-center text-gray-500 font-semibold shadow-sm">
                    No question papers found for this course in the question archives.
                  </div>
                ) : (
                  <div>
                    {/* LEVEL 1: Select Assessment Name */}
                    {!qBankPath.type && (() => {
                      const getGroupVisuals = (name) => {
                        const n = (name || '').toLowerCase()
                        if (n.includes('continuous performance') || n === 'cpe') {
                          return { icon: PenLine, bg: 'bg-indigo-50', text: 'text-indigo-700', hoverBorder: 'hover:border-indigo-300', badge: 'bg-indigo-100 text-indigo-800 border-indigo-200' }
                        }
                        if (n.includes('lab report')) {
                          return { icon: FileSpreadsheet, bg: 'bg-teal-50', text: 'text-teal-700', hoverBorder: 'hover:border-teal-300', badge: 'bg-teal-100 text-teal-800 border-teal-200' }
                        }
                        if (n.includes('lab final')) {
                          return { icon: GraduationCap, bg: 'bg-rose-50', text: 'text-rose-700', hoverBorder: 'hover:border-rose-300', badge: 'bg-rose-100 text-rose-800 border-rose-200' }
                        }
                        if (n.includes('lab mid') || n.includes('mid term') || n.includes('midterm')) {
                          return { icon: BookOpen, bg: 'bg-orange-50', text: 'text-orange-700', hoverBorder: 'hover:border-orange-300', badge: 'bg-orange-100 text-orange-800 border-orange-200' }
                        }
                        if (n.includes('quiz')) {
                          return { icon: HelpCircle, bg: 'bg-amber-50', text: 'text-amber-700', hoverBorder: 'hover:border-amber-300', badge: 'bg-amber-100 text-amber-800 border-amber-200' }
                        }
                        if (n.includes('presentation')) {
                          return { icon: Presentation, bg: 'bg-cyan-50', text: 'text-cyan-700', hoverBorder: 'hover:border-cyan-300', badge: 'bg-cyan-100 text-cyan-800 border-cyan-200' }
                        }
                        if (n.includes('project report')) {
                          return { icon: FileText, bg: 'bg-emerald-50', text: 'text-emerald-700', hoverBorder: 'hover:border-emerald-300', badge: 'bg-emerald-100 text-emerald-800 border-emerald-200' }
                        }
                        if (n.includes('project')) {
                          return { icon: Target, bg: 'bg-blue-50', text: 'text-blue-700', hoverBorder: 'hover:border-blue-300', badge: 'bg-blue-100 text-blue-800 border-blue-200' }
                        }
                        if (n.includes('assignment')) {
                          return { icon: Award, bg: 'bg-amber-50', text: 'text-amber-700', hoverBorder: 'hover:border-amber-300', badge: 'bg-amber-100 text-amber-800 border-amber-200' }
                        }
                        return { icon: ClipboardList, bg: 'bg-green-50', text: 'text-green-700', hoverBorder: 'hover:border-green-300', badge: 'bg-green-105 text-green-850 border-green-200' }
                      }

                      return (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                          {groupsToShow.map(name => {
                            const vis = getGroupVisuals(name)
                            const IconComp = vis.icon
                            const count = validQBankPapers.filter(p => getQBankGroupName(p, isSessional) === name).length
                            return (
                              <div
                                key={name}
                                onClick={() => setQBankPath({ type: name, session: null, section: null })}
                                className={`bg-white hover:bg-gray-50/50 cursor-pointer p-6 rounded-2xl border-2 border-gray-150 ${vis.hoverBorder} shadow-sm hover:shadow-md transition-all duration-300 transform hover:-translate-y-1 flex items-center justify-between group`}
                              >
                                <div className="flex items-center gap-4">
                                  <div className={`p-3 ${vis.bg} ${vis.text} rounded-xl group-hover:scale-110 transition-transform duration-200`}>
                                    <IconComp size={22} />
                                  </div>
                                  <div>
                                    <h4 className="text-base font-bold text-gray-800 group-hover:text-gray-900 transition-colors">{name}</h4>
                                    <p className="text-[11px] text-gray-400 font-semibold mt-0.5">Click to view sessions</p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className={`text-[11px] ${vis.badge} font-bold px-2.5 py-0.5 rounded-full border`}>
                                    {count}
                                  </span>
                                  <ChevronRight size={16} className="text-gray-400 group-hover:text-gray-700 transition-colors" />
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      )
                    })()}

                    {/* LEVEL 2: Select Session */}
                    {qBankPath.type && !qBankPath.session && (() => {
                      const papersForType = validQBankPapers.filter(p => getQBankGroupName(p, isSessional) === qBankPath.type)
                      const uniqueSessions = [...new Set(papersForType.map(p => getQBankSessionName(p)).filter(Boolean))].sort()
                      const isMidOrFinal = ['final', 'mid term', 'midterm', 'mid', 'lab final', 'lab mid'].some(kw => (qBankPath.type || '').toLowerCase().includes(kw))

                      if (papersForType.length === 0) {
                        return (
                          <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center space-y-3 shadow-xs">
                            <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
                              <FolderOpen size={26} />
                            </div>
                            <h4 className="font-extrabold text-gray-800 text-base">No Saved Question Papers Yet</h4>
                            <p className="text-xs text-gray-500 font-semibold max-w-md mx-auto">
                              No question papers have been saved for <span className="font-bold text-gray-700">{qBankPath.type}</span> in this sessional course yet.
                              You can create, customize, and save question papers in the <span className="font-bold text-emerald-800">Lab Assessments</span> tab.
                            </p>
                            <button
                              onClick={() => setActiveTab('labSetup')}
                              className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
                            >
                              <FlaskConical size={14} /> Open Lab Assessments
                            </button>
                          </div>
                        )
                      }

                      return (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                          {uniqueSessions.map(sessionName => {
                            const papersInSession = papersForType.filter(p => getQBankSessionName(p) === sessionName)
                            const hasSections = !isMidOrFinal && papersInSession.some(p => p.courseOffering?.section)
                            return (
                              <div
                                key={sessionName}
                                onClick={() => setQBankPath({ ...qBankPath, session: sessionName })}
                                className="bg-white hover:bg-blue-50/10 cursor-pointer p-6 rounded-2xl border-2 border-gray-150 hover:border-blue-300 shadow-sm hover:shadow-md transition-all duration-300 transform hover:-translate-y-1 flex items-center justify-between group"
                              >
                                <div className="flex items-center gap-4">
                                  <div className="p-3 bg-blue-50 text-blue-700 rounded-xl group-hover:bg-blue-100 transition-colors">
                                    <BookOpen size={22} />
                                  </div>
                                  <div>
                                    <h4 className="text-base font-bold text-gray-800 group-hover:text-blue-700 transition-colors">{sessionName}</h4>
                                    <p className="text-[11px] text-gray-400 font-semibold mt-0.5">
                                      {hasSections ? 'Click to view sections' : 'Click to view papers'}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="text-[11px] bg-blue-105 text-blue-850 font-bold px-2.5 py-0.5 rounded-full border border-blue-200">
                                    {papersInSession.length}
                                  </span>
                                  <ChevronRight size={16} className="text-gray-400 group-hover:text-blue-600 transition-colors" />
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      )
                    })()}

                    {/* LEVEL 3: Select Section (Only for CTs/Assessments that actually have sections) */}
                    {qBankPath.type && qBankPath.session && !qBankPath.section && (() => {
                      const papersForSession = validQBankPapers.filter(
                        p => getQBankGroupName(p, isSessional) === qBankPath.type &&
                          getQBankSessionName(p) === qBankPath.session
                      )
                      const isMidOrFinal = ['final', 'mid term', 'midterm', 'mid', 'lab final', 'lab mid'].some(kw => (qBankPath.type || '').toLowerCase().includes(kw))
                      const uniqueSections = [...new Set(papersForSession.map(p => p.courseOffering?.section).filter(Boolean))].sort()

                      // If Mid/Final or no sections exist, skip Level 3
                      if (isMidOrFinal || uniqueSections.length === 0) return null

                      return (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                          {uniqueSections.map(sectionName => (
                            <div
                              key={sectionName}
                              onClick={() => setQBankPath({ ...qBankPath, section: sectionName })}
                              className="bg-white hover:bg-purple-50/10 cursor-pointer p-6 rounded-2xl border-2 border-gray-150 hover:border-purple-300 shadow-sm hover:shadow-md transition-all duration-300 transform hover:-translate-y-1 flex items-center justify-between group"
                            >
                              <div className="flex items-center gap-4">
                                <div className="p-3 bg-purple-50 text-purple-700 rounded-xl group-hover:bg-purple-100 transition-colors">
                                  <Users size={22} />
                                </div>
                                <div>
                                  <h4 className="text-base font-bold text-gray-800 group-hover:text-purple-700 transition-colors">Section {sectionName}</h4>
                                  <p className="text-[11px] text-gray-400 font-semibold mt-0.5">Click to view papers</p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-[11px] bg-purple-105 text-purple-850 font-bold px-2.5 py-0.5 rounded-full border border-purple-200">
                                  {papersForSession.filter(p => p.courseOffering?.section === sectionName).length}
                                </span>
                                <ChevronRight size={16} className="text-gray-400 group-hover:text-purple-600 transition-colors" />
                              </div>
                            </div>
                          ))}
                        </div>
                      )
                    })()}

                    {/* LEVEL 4: Render individual papers */}
                    {qBankPath.type && qBankPath.session && (() => {
                      const papersForSession = validQBankPapers.filter(
                        p => getQBankGroupName(p, isSessional) === qBankPath.type &&
                          getQBankSessionName(p) === qBankPath.session
                      )
                      const isMidOrFinal = ['final', 'mid term', 'midterm', 'mid', 'lab final', 'lab mid'].some(kw => (qBankPath.type || '').toLowerCase().includes(kw))
                      const uniqueSections = [...new Set(papersForSession.map(p => p.courseOffering?.section).filter(Boolean))].sort()
                      const shouldShowSections = !isMidOrFinal && uniqueSections.length > 0

                      // If section selection is active and not yet chosen, let Level 3 handle it
                      if (shouldShowSections && !qBankPath.section) return null

                      let finalPapers = qBankPath.section
                        ? papersForSession.filter(p => p.courseOffering?.section === qBankPath.section)
                        : papersForSession

                      // Deduplicate Mid/Final if multiple identical section copies exist
                      if (isMidOrFinal && finalPapers.length > 1) {
                        const seen = new Set()
                        finalPapers = finalPapers.filter(p => {
                          const key = (p.content || p._id || '').substring(0, 100)
                          if (seen.has(key)) return false
                          seen.add(key)
                          return true
                        })
                      }

                      return (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          {finalPapers.map(paper => {
                            const isOwn = paper.createdBy?._id === user?.id
                            const isCurrentOfferingPaper = (paper.courseOffering?._id?.toString() || '') === (offering?._id?.toString() || '')

                            return (
                              <div key={paper._id} className="bg-white rounded-2xl shadow-md border border-gray-150 p-6 flex flex-col justify-between hover:shadow-lg transition-all duration-200">
                                <div className="space-y-4">
                                  <div className="flex items-center justify-between border-b pb-2">
                                    <div>
                                      <h3 className="text-lg font-bold text-gray-800">{paper.assessment?.name}</h3>
                                      <p className="text-xs text-gray-400 font-semibold">Course Code: {paper.courseOffering?.course?.courseCode || offering?.course?.courseCode}</p>
                                    </div>
                                    <span className="text-xs bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold px-2.5 py-0.5 rounded-full capitalize">
                                      {paper.isLabPaper ? (paper.componentKey === 'midTerm' || paper.componentKey === 'midQuiz' ? 'Lab Mid' : paper.componentKey === 'labFinal' ? 'Lab Final' : paper.componentKey === 'quiz' ? 'Quiz Test' : (paper.componentKey || paper.assessment?.type)) : paper.assessment?.type}
                                    </span>
                                  </div>
                                  <div className="grid grid-cols-2 gap-2 text-xs text-gray-600 font-semibold">
                                    <div>Teacher: <span className="font-bold text-gray-800">{paper.courseOffering?.teacher?.fullName || 'Course Teacher'}</span></div>
                                    <div>Semester: <span className="font-bold text-gray-800">{getQBankSessionName(paper)}</span></div>
                                    {paper.courseOffering?.section && !isMidOrFinal && (
                                      <div>Section: <span className="font-bold text-gray-800">{paper.courseOffering.section}</span></div>
                                    )}
                                    <div>Max Marks: <span className="font-bold text-gray-800">{paper.assessment?.maxMarks || 20}</span></div>
                                    <div>Questions: <span className="font-bold text-gray-800">{paper.assessment?.numQuestions || 0}</span></div>
                                  </div>
                                </div>

                                <div className="mt-6 pt-4 border-t border-gray-100 flex flex-wrap gap-2 justify-between items-center">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <button
                                      type="button"
                                      onClick={() => setShowPreviewPaper(paper)}
                                      className="flex items-center gap-1 px-2.5 py-1.5 bg-gray-50 hover:bg-gray-100 border text-gray-700 rounded-lg text-xs font-bold transition-all cursor-pointer shadow-2xs"
                                    >
                                      <Eye size={12} />
                                      Preview
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => exportToWord(paper.content, `${paper.assessment?.name || 'QP'}.doc`)}
                                      className="flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100 rounded-lg text-xs font-bold transition-all cursor-pointer shadow-2xs"
                                    >
                                      <FileDown size={12} />
                                      Word
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => handlePrint(paper.content)}
                                      className="flex items-center gap-1 px-2.5 py-1.5 bg-purple-50 border border-purple-200 text-purple-700 hover:bg-purple-100 rounded-lg text-xs font-bold transition-all cursor-pointer shadow-2xs"
                                    >
                                      <Printer size={12} />
                                      Print
                                    </button>
                                  </div>

                                  {isCurrentOfferingPaper && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (paper.isLabPaper && (paper._labContext || paper.assessment?._labContext)) {
                                          const labCtx = paper._labContext || paper.assessment?._labContext
                                          const fake = {
                                            _id: labCtx.componentKey + (labCtx.evalNum ? '_eval' + labCtx.evalNum : '') + '_' + offering?._id,
                                            name: paper.assessment?.name,
                                            type: paper.assessment?.type || labCtx.componentKey,
                                            totalMarks: paper.assessment?.maxMarks || 0,
                                            maxMarks: paper.assessment?.maxMarks || 0,
                                            _labContext: labCtx
                                          }
                                          setActiveAssessmentForPaper(fake)
                                        } else {
                                          setActiveAssessmentForPaper(paper.assessment)
                                        }
                                      }}
                                      className="flex items-center gap-1 px-3 py-1.5 bg-blue-50 border border-blue-200 text-blue-700 hover:bg-blue-100 rounded-lg text-xs font-bold transition-all cursor-pointer shadow-2xs"
                                      title="Open in Question Paper Editor"
                                    >
                                      <Edit size={12} />
                                      <span>Edit Paper</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      )
                    })()}
                  </div>
                )}

                {/* Preview Modal (Full-Screen Portal with Scroll Lock) */}
                {showPreviewPaper && typeof document !== 'undefined' && createPortal(
                  <div className="fixed inset-0 bg-black/60 backdrop-blur-2xs z-[100000] flex items-center justify-center p-4 animate-fadeIn overscroll-contain">
                    <div className="bg-white rounded-3xl shadow-2xl border max-w-4xl w-full max-h-[90vh] flex flex-col p-6 space-y-4 animate-scaleUp">
                      <div className="flex justify-between items-center border-b pb-3">
                        <div>
                          <h3 className="text-lg font-bold text-gray-800">
                            Preview: {showPreviewPaper.assessment?.name}
                          </h3>
                          <p className="text-xs text-gray-500 font-medium">
                            Course: {showPreviewPaper.courseOffering?.course?.courseCode} • {getQBankSessionName(showPreviewPaper)}
                            {showPreviewPaper.courseOffering?.section ? ` • Section ${showPreviewPaper.courseOffering.section}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowPreviewPaper(null)}
                          className="p-1.5 hover:bg-gray-100 text-gray-400 hover:text-gray-700 rounded-xl transition-colors cursor-pointer"
                        >
                          <X size={18} />
                        </button>
                      </div>
                      <div className="flex-1 overflow-y-auto border rounded-2xl p-6 bg-white custom-scrollbar shadow-inner" style={{ fontFamily: "'Times New Roman', Times, serif" }}>
                        <div dangerouslySetInnerHTML={{ __html: showPreviewPaper.content }} />
                      </div>
                      <div className="flex justify-end gap-2 pt-3 border-t">
                        <button
                          type="button"
                          onClick={() => exportToWord(showPreviewPaper.content, `${showPreviewPaper.assessment?.name || 'QP'}.doc`)}
                          className="flex items-center gap-1.5 px-4 py-2 bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs"
                        >
                          <FileDown size={14} />
                          Word (.doc)
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrint(showPreviewPaper.content)}
                          className="flex items-center gap-1.5 px-4 py-2 bg-purple-50 border border-purple-200 text-purple-700 hover:bg-purple-100 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs"
                        >
                          <Printer size={14} />
                          Print
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowPreviewPaper(null)}
                          className="px-4 py-2 bg-gray-800 hover:bg-gray-900 text-white font-bold rounded-xl text-xs transition-all cursor-pointer shadow-2xs"
                        >
                          Close
                        </button>
                      </div>
                    </div>
                  </div>,
                  document.body
                )}
              </div>
            )
          })()}

          {/* TAB 5: MARKS ENTRY (SPREADSHEET UI) */}
          {activeTab === 'marksEntry' && (() => {
            const assessments = marksSpreadsheetData.assessments || []
            const selectedAssessment = assessments.find(a => a._id === selectedAssessmentId)
            const questions = selectedAssessment ? (marksSpreadsheetData.metadata[selectedAssessmentId] || []) : []
            const studentList = [...(marksSpreadsheetData.students || [])].sort((a, b) => {
              return String(a.id || '').localeCompare(String(b.id || ''))
            })
            const hasQuestions = questions && questions.length > 0

            const fullyEnteredCount = selectedAssessment ? studentList.filter(s => {
              const sMarks = tempMarks[s._id] || {}
              if (hasQuestions) {
                const qEntered = questions.every(q => sMarks[q.questionNumber] !== undefined && sMarks[q.questionNumber] !== '')
                const totalEntered = sMarks['_ctTotal'] !== undefined && sMarks['_ctTotal'] !== ''
                const hasAnyQ = questions.some(q => sMarks[q.questionNumber] !== undefined && sMarks[q.questionNumber] !== '')
                return qEntered || totalEntered || hasAnyQ
              } else {
                return sMarks['marks'] !== undefined && sMarks['marks'] !== ''
              }
            }).length : 0

            return (
              <div className="bg-white rounded-2xl shadow-md border border-gray-150 p-6 space-y-6">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b pb-4">
                  <div>
                    <div className="flex items-center gap-3">
                      <h3 className="text-lg font-extrabold text-gray-800">OBE Marks Sheet Spreadsheet</h3>
                      {selectedAssessment && (
                        <span className={`text-xs px-2.5 py-0.5 rounded-full font-bold border transition-colors ${fullyEnteredCount === studentList.length ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
                          {fullyEnteredCount === studentList.length ? '✓ Fully Entered' : `⚠️ Entered: ${fullyEnteredCount}/${studentList.length} Students`}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 mt-1 font-semibold">Spreadsheet-style entry. Total calculates dynamically on the fly.</p>
                  </div>

                  {assessments.length > 0 && (
                    <div className="flex items-center gap-2">
                       <label className="text-xs font-bold text-gray-700 whitespace-nowrap">Selected Assessment:</label>
                      <select
                        value={selectedAssessmentId}
                        onChange={(e) => handleAssessmentChange(e.target.value)}
                        className="border border-gray-300 px-3 py-1.5 rounded-lg focus:ring-2 focus:ring-green-500 outline-none bg-gray-50/50 font-semibold text-sm"
                      >
                        {assessments.map(a => (
                          <option key={a._id} value={a._id}>{a.name} ({a.type})</option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {restoredDraftInfo && restoredDraftInfo.assessmentId === selectedAssessmentId && (
                  <div className="bg-amber-50/90 border border-amber-200 rounded-xl px-3 py-1.5 flex items-center justify-between gap-3 text-amber-900 text-xs font-medium shadow-xs max-w-md">
                    <div className="flex items-center gap-1.5 truncate">
                      <AlertTriangle size={14} className="text-amber-600 shrink-0" />
                      <span className="truncate">Restored draft marks ({restoredDraftInfo.timestamp})</span>
                    </div>
                    <button onClick={handleDiscardMarksDraft} className="text-[11px] bg-amber-200/70 hover:bg-amber-300 px-2 py-0.5 rounded text-amber-900 font-semibold transition-colors shrink-0">
                      Discard Draft
                    </button>
                  </div>
                )}

                {assessments.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    No assessments configured yet. Create one in the Assessments tab.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {(() => {
                      if (!selectedAssessment) return null

                      // Detect if this CT has all questions mapped to the same CO
                      const isCT = selectedAssessment.type === 'cts'
                      const uniqueCOs = hasQuestions ? new Set(questions.map(q => (q.co || 'NONE').toUpperCase().replace(/[\s-_]/g, ''))) : new Set()
                      const allSameCO = isCT && hasQuestions && uniqueCOs.size === 1 && !uniqueCOs.has('NONE')
                      const hasDifferentCOs = isCT && hasQuestions && uniqueCOs.size > 1
                      const showModeToggle = isCT && hasQuestions
                      const effectiveMode = showModeToggle ? (allSameCO ? marksEntryMode : 'perQuestion') : 'perQuestion'
                      const isTotalMode = effectiveMode === 'total'
                      const sharedCO = allSameCO ? questions[0]?.co : null

                      return (
                        <div className="space-y-4">
                          {/* Entry Mode Toggle for CTs */}
                          {showModeToggle && (
                            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 p-3 bg-gradient-to-r from-emerald-50 to-green-50 border border-green-200 rounded-xl">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-extrabold text-green-900">Entry Mode:</span>
                                <select
                                  value={effectiveMode}
                                  onChange={(e) => handleMarksEntryModeChange(e.target.value)}
                                  disabled={hasDifferentCOs}
                                  className={`border px-3 py-1.5 rounded-lg text-xs font-bold outline-none transition-all ${
                                    hasDifferentCOs
                                      ? 'border-gray-300 bg-gray-100 text-gray-500 cursor-not-allowed'
                                      : 'border-green-400 bg-white text-green-900 focus:ring-2 focus:ring-green-500 cursor-pointer'
                                  }`}
                                >
                                  <option value="total" disabled={hasDifferentCOs}>Total Marks (Single Entry)</option>
                                  <option value="perQuestion">Per Question (Q1, Q2...)</option>
                                </select>
                              </div>
                              {hasDifferentCOs && (
                                <div className="text-[11px] font-semibold leading-relaxed text-amber-700">
                                  ⚠️ Questions have different COs ({Array.from(uniqueCOs).join(', ')}) — per-question entry is required for accurate CO attainment.
                                </div>
                              )}
                            </div>
                          )}

                          <div className="overflow-x-auto border border-gray-200 rounded-xl max-h-[500px]">
                            <table className="w-full border-collapse text-sm text-left">
                              <thead className="bg-green-50/80 sticky top-0 z-10 border-b">
                                <tr>
                                  <th className="px-4 py-3 border-r font-bold text-gray-700 min-w-[120px]">Student ID</th>
                                  <th className="px-4 py-3 border-r font-bold text-gray-700 min-w-[200px]">Student Name</th>
                                  {isTotalMode ? (
                                    <th className="px-4 py-3 border-r font-bold text-gray-700 text-center min-w-[90px]">
                                      <div>Total Marks</div>
                                      <div className="text-[10px] text-gray-500 font-semibold">Max: {selectedAssessment.maxMarks} • {sharedCO}</div>
                                    </th>
                                  ) : hasQuestions ? (
                                    questions.map(q => (
                                      <th key={q.questionNumber} className="px-4 py-3 border-r font-bold text-gray-700 text-center min-w-[90px]">
                                        <div>{q.questionNumber}</div>
                                        <div className="text-[10px] text-gray-500 font-semibold">Max: {q.maxMarks} • {q.co}</div>
                                      </th>
                                    ))
                                  ) : (
                                    <th className="px-4 py-3 border-r font-bold text-gray-700 text-center min-w-[100px]">
                                      <div>Marks</div>
                                      <div className="text-[10px] text-gray-500 font-semibold">Max: {selectedAssessment.maxMarks}</div>
                                    </th>
                                  )}
                                  <th className="px-4 py-3 font-bold text-gray-700 text-center min-w-[90px]">{isTotalMode ? 'Entered' : 'Total Marks'}</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y font-semibold text-gray-700">
                                {studentList.map(s => {
                                  const sId = s._id
                                  const sMarks = tempMarks[sId] || {}

                                  // Accurately determine whether marks have been entered for this student
                                  let isStudentEntered = false
                                  let sum = 0
                                  let isAllAbsent = false

                                  if (isTotalMode) {
                                    const tVal = sMarks['_ctTotal']
                                    if (tVal !== undefined && tVal !== null && tVal !== '') {
                                      isStudentEntered = true
                                      isAllAbsent = String(tVal).trim().toUpperCase() === 'A'
                                      sum = isAllAbsent ? 0 : (parseFloat(tVal) || 0)
                                    } else if (hasQuestions) {
                                      const enteredQs = questions.filter(q => sMarks[q.questionNumber] !== undefined && sMarks[q.questionNumber] !== null && sMarks[q.questionNumber] !== '')
                                      if (enteredQs.length > 0) {
                                        isStudentEntered = true
                                        isAllAbsent = enteredQs.every(q => String(sMarks[q.questionNumber]).trim().toUpperCase() === 'A')
                                        sum = isAllAbsent ? 0 : enteredQs.reduce((acc, q) => {
                                          const val = sMarks[q.questionNumber]
                                          return acc + (String(val).trim().toUpperCase() === 'A' ? 0 : (parseFloat(val) || 0))
                                        }, 0)
                                      }
                                    }
                                  } else if (hasQuestions) {
                                    const enteredQs = questions.filter(q => sMarks[q.questionNumber] !== undefined && sMarks[q.questionNumber] !== null && sMarks[q.questionNumber] !== '')
                                    if (enteredQs.length > 0) {
                                      isStudentEntered = true
                                      isAllAbsent = enteredQs.every(q => String(sMarks[q.questionNumber]).trim().toUpperCase() === 'A')
                                      sum = isAllAbsent ? 0 : enteredQs.reduce((acc, q) => {
                                        const val = sMarks[q.questionNumber]
                                        return acc + (String(val).trim().toUpperCase() === 'A' ? 0 : (parseFloat(val) || 0))
                                      }, 0)
                                    } else if (sMarks['_ctTotal'] !== undefined && sMarks['_ctTotal'] !== null && sMarks['_ctTotal'] !== '') {
                                      isStudentEntered = true
                                      isAllAbsent = String(sMarks['_ctTotal']).trim().toUpperCase() === 'A'
                                      sum = isAllAbsent ? 0 : (parseFloat(sMarks['_ctTotal']) || 0)
                                    }
                                  } else {
                                    const mVal = sMarks['marks']
                                    if (mVal !== undefined && mVal !== null && mVal !== '') {
                                      isStudentEntered = true
                                      isAllAbsent = String(mVal).trim().toUpperCase() === 'A'
                                      sum = isAllAbsent ? 0 : (parseFloat(mVal) || 0)
                                    }
                                  }

                                  return (
                                    <tr key={sId} className="hover:bg-green-50/10">
                                      <td className="px-4 py-2 border-r font-bold text-gray-900 bg-white">{s.id}</td>
                                      <td className="px-4 py-2 border-r bg-white">
                                        <div className="flex items-center gap-1.5">
                                          <span>{s.name}</span>
                                          {s.enrollmentType === 'retake' && (
                                            <span
                                              title={`Retake Student (Batch ${s.originalBatch || 'N/A'})`}
                                              className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-normal bg-red-50/40 text-red-700 border border-red-200/50 tracking-tight select-none shrink-0"
                                            >
                                              Re-B:{String(s.originalBatch || '').trim().replace(/^batch\s*/i, '').replace(/^b/i, '') || 'Retake'}
                                            </span>
                                          )}
                                        </div>
                                      </td>
                                      {isTotalMode ? (
                                        <td className="px-2 py-1.5 border-r text-center">
                                          {(() => {
                                            let displayTotal = sMarks['_ctTotal']
                                            if (displayTotal === undefined || displayTotal === '') {
                                              const hasAnyQ = questions.some(q => sMarks[q.questionNumber] !== undefined && sMarks[q.questionNumber] !== '')
                                              if (hasAnyQ) {
                                                const allQAbsent = questions.length > 0 && questions.every(q => String(sMarks[q.questionNumber]).trim().toUpperCase() === 'A')
                                                if (allQAbsent) {
                                                  displayTotal = 'A'
                                                } else {
                                                  displayTotal = questions.reduce((acc, q) => acc + (String(sMarks[q.questionNumber]).trim().toUpperCase() === 'A' ? 0 : (parseFloat(sMarks[q.questionNumber]) || 0)), 0)
                                                }
                                              } else {
                                                displayTotal = ''
                                              }
                                            }
                                            const isAbsent = String(displayTotal).trim().toUpperCase() === 'A'
                                            return (
                                              <input
                                                type="text"
                                                inputMode="decimal"
                                                value={displayTotal}
                                                onChange={(e) => handleSpreadsheetMarkChange(sId, '_ctTotal', e.target.value, parseFloat(selectedAssessment.maxMarks), questions)}
                                                onWheel={(e) => e.target.blur()}
                                                className={`w-16 border rounded px-1.5 py-1 text-center font-bold outline-none text-xs transition-all ${
                                                  isAbsent
                                                    ? 'border-red-500 bg-red-50 text-red-600 font-black focus:ring-1 focus:ring-red-500 ring-1 ring-red-300'
                                                    : 'border-gray-300 text-gray-800 focus:ring-1 focus:ring-green-500'
                                                }`}
                                                placeholder="—"
                                              />
                                            )
                                          })()}
                                        </td>
                                      ) : hasQuestions ? (
                                        questions.map(q => {
                                          const val = sMarks[q.questionNumber] ?? ''
                                          const isAbsent = String(val).trim().toUpperCase() === 'A'
                                          return (
                                            <td key={q.questionNumber} className="px-2 py-1.5 border-r text-center">
                                              <input
                                                type="text"
                                                inputMode="decimal"
                                                value={val}
                                                onChange={(e) => handleSpreadsheetMarkChange(sId, q.questionNumber, e.target.value, q.maxMarks)}
                                                onWheel={(e) => e.target.blur()}
                                                className={`w-16 border rounded px-1.5 py-1 text-center font-bold outline-none text-xs transition-all ${
                                                  isAbsent
                                                    ? 'border-red-500 bg-red-50 text-red-600 font-black focus:ring-1 focus:ring-red-500 ring-1 ring-red-300'
                                                    : 'border-gray-300 text-gray-800 focus:ring-1 focus:ring-green-500'
                                                }`}
                                                placeholder="—"
                                              />
                                            </td>
                                          )
                                        })
                                      ) : (
                                        <td className="px-2 py-1.5 border-r text-center">
                                          {(() => {
                                            const val = sMarks['marks'] ?? ''
                                            const isAbsent = String(val).trim().toUpperCase() === 'A'
                                            return (
                                              <input
                                                type="text"
                                                inputMode="decimal"
                                                value={val}
                                                onChange={(e) => handleSpreadsheetMarkChange(sId, 'marks', e.target.value, selectedAssessment.maxMarks)}
                                                onWheel={(e) => e.target.blur()}
                                                className={`w-16 border rounded px-1.5 py-1 text-center font-bold outline-none text-xs transition-all ${
                                                  isAbsent
                                                    ? 'border-red-500 bg-red-50 text-red-600 font-black focus:ring-1 focus:ring-red-500 ring-1 ring-red-300'
                                                    : 'border-gray-300 text-gray-800 focus:ring-1 focus:ring-green-500'
                                                }`}
                                                placeholder="—"
                                              />
                                            )
                                          })()}
                                        </td>
                                      )}
                                      <td className={`px-4 py-2 text-center font-extrabold ${!isStudentEntered ? 'bg-white text-gray-400' : isAllAbsent ? 'bg-red-50/60 text-red-600' : 'bg-gray-50/50 text-gray-800'}`}>
                                        {!isStudentEntered ? (
                                          <span className="text-gray-400 font-medium text-xs">—</span>
                                        ) : isAllAbsent ? (
                                          <span className="inline-flex items-center justify-center gap-1 text-red-600 font-extrabold">
                                            <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[11px] font-black border border-red-200">A</span>
                                            <span className="text-[11px] text-gray-500 font-medium">({sum.toFixed(1)} / {selectedAssessment.maxMarks})</span>
                                          </span>
                                        ) : (
                                          `${sum.toFixed(1)} / ${selectedAssessment.maxMarks}`
                                        )}
                                      </td>
                                    </tr>
                                  )
                                })}
                              </tbody>
                            </table>
                          </div>

                          <div className="flex justify-end pt-2">
                            <button
                              onClick={saveSpreadsheetMarks}
                              disabled={saving}
                              className="flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-700 via-emerald-800 to-teal-950 hover:from-emerald-600 hover:via-emerald-700 hover:to-teal-900 text-white px-6 py-3 rounded-xl transition-all font-bold shadow-md hover:shadow-lg disabled:opacity-50 border border-emerald-950/20"
                            >
                              <Save size={18} />
                              {saving ? 'Saving Marks...' : 'Save Spreadsheet Marks'}
                            </button>
                          </div>
                        </div>
                      )
                    })()}
                  </div>
                )}
              </div>
            )
          })()}

          {/* TAB 6: CO-PO MAPPING */}
          {activeTab === 'coMapping' && (() => {
            const poListSorted = Array.from({ length: 12 }, (_, i) => `PO${i + 1}`)

            // Dynamically collect only active & proposed COs (hide all unused/unadded COs)
            const activeCoSet = new Set()

            if (dbCourseOutcomes && dbCourseOutcomes.length > 0) {
              dbCourseOutcomes.forEach(c => {
                const code = (c.code || '').replace(/\s+/g, '').toUpperCase()
                if (code) activeCoSet.add(code)
              })
            }

            if (coMapping && typeof coMapping === 'object') {
              Object.keys(coMapping).forEach(coKey => {
                const code = coKey.replace(/\s+/g, '').toUpperCase()
                const hasMappings = Object.values(coMapping[coKey] || {}).some(v => v === 1)
                if (hasMappings && code) {
                  activeCoSet.add(code)
                }
              })
            }

            // Fallback if course has no COs defined in DB or mapping yet
            if (activeCoSet.size === 0) {
              const num = offering?.course?.numCOs || 4
              for (let i = 1; i <= num; i++) {
                activeCoSet.add(`CO${i}`)
              }
            }

            // In editing mode, dynamically include any proposed new COs
            if (proposedCOs && proposedCOs.length > 0) {
              proposedCOs.forEach(p => {
                const code = (p.code || '').replace(/\s+/g, '').toUpperCase()
                if (code) activeCoSet.add(code)
              })
            }

            // Sort dynamically by numeric index (e.g. CO1, CO2, CO3, CO4, CO6, CO9...)
            const allDisplayCOs = Array.from(activeCoSet).sort((a, b) => {
              const numA = parseInt(a.replace(/\D/g, ''), 10) || 0
              const numB = parseInt(b.replace(/\D/g, ''), 10) || 0
              return numA - numB
            })

            const activeRequest = teacherRequests.find(r => r.status === 'pending' || r.status === 'in_review')
            const latestResolvedRequest = teacherRequests.find(r => r.status === 'approved' || r.status === 'rejected')

            return (
              <div className="bg-white rounded-2xl shadow-md border border-gray-150 p-6 space-y-6">
                {/* Header with Edit Toggle */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-4">
                  <div>
                    <h3 className="text-xl font-extrabold text-gray-800">Course Outcome (CO) - Program Outcome (PO) Mapping</h3>
                    <p className="text-xs text-gray-500 mt-1 font-semibold">
                      {isEditingCoMapping
                        ? '✏️ Editing Mode: Toggle mapping cells or add new COs below. Changes require Admin & HOD approval.'
                        : 'This mapping is master-managed by the Department. You can propose edits or add new COs for Admin approval.'}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    {!isEditingCoMapping ? (
                      <button
                        onClick={handleToggleEditMapping}
                        disabled={!!activeRequest}
                        className="px-4 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl font-extrabold text-xs shadow-md hover:shadow-lg transition flex items-center gap-2 disabled:opacity-50"
                        title={activeRequest ? 'You have an active request in review. Please wait for resolution.' : 'Edit Mapping / Add CO'}
                      >
                        <Edit size={16} />
                        Propose Mappings / Add CO
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={handleToggleEditMapping}
                          className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold text-xs transition"
                        >
                          Cancel Editing
                        </button>

                        <button
                          onClick={handleSubmitRequestToAdmin}
                          disabled={submittingRequest}
                          className="px-5 py-2.5 bg-gradient-to-r from-emerald-700 via-emerald-800 to-teal-950 hover:from-emerald-600 hover:via-emerald-700 hover:to-teal-900 text-white rounded-xl font-extrabold text-xs shadow-md transition flex items-center gap-2 disabled:opacity-50 border border-emerald-950/20"
                        >
                          {submittingRequest ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                          Submit Request to Admin
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* CO-PO Matrix Table */}
                <div className="w-full overflow-hidden space-y-3">
                  {isEditingCoMapping && (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs font-semibold text-amber-900 flex items-center justify-between">
                      <span>💡 <strong>Click cells to toggle mapping.</strong> Yellow highlighted cells indicate your unsaved changes. Program Outcomes (POs) are institutionally fixed.</span>
                      <span className="font-bold bg-amber-200 px-2 py-0.5 rounded-md">Editing Active</span>
                    </div>
                  )}

                  <table className="w-full border-collapse border border-gray-200 table-fixed">
                    <thead>
                      {/* PO Names Row */}
                      <tr className="bg-gray-50 text-xs font-bold text-gray-600 border-b">
                        <th className="border px-1 py-3.5 w-[65px] sm:w-[75px] text-gray-700 bg-gray-100 font-black text-xs sm:text-sm text-center align-middle">CO \\ PO</th>
                        {poListSorted.map((poNum) => {
                          const dbPoDescription = dbProgramOutcomes.find(p => p.code.replace(/\s+/g, '').toUpperCase() === poNum)?.description || PO_NAMES[poNum]
                          const colorClass = PO_COLORS[poNum] || 'bg-gray-50'
                          const textColorClass = PO_TEXT_COLORS[poNum] || 'text-gray-700'
                          return (
                            <th
                              key={poNum}
                              className={`border px-0.5 py-3 text-center align-middle ${colorClass} ${textColorClass}`}
                              title={dbPoDescription}
                            >
                              <div className="font-black text-xs sm:text-sm mb-1 uppercase tracking-tight">{poNum}</div>
                              <div className="text-[9px] sm:text-[10px] font-semibold leading-tight break-words text-center px-0.5 opacity-95">
                                {dbPoDescription}
                              </div>
                            </th>
                          )
                        })}
                      </tr>
                    </thead>
                    <tbody>
                      {allDisplayCOs.map((coNum) => {
                        const isDbCo = dbCourseOutcomes.some(c => c.code.replace(/\s+/g, '').toUpperCase() === coNum)
                        const isProposedNew = proposedCOs.some(p => p.code === coNum)
                        const hasExistingMapping = Object.values(coMapping[coNum] || {}).some(v => v === 1)
                        const isCoActive = isDbCo || isProposedNew || hasExistingMapping
                        const isMarkedDeleted = deletedCOs.includes(coNum)

                        let coLabelClass = 'bg-blue-50/30 text-blue-700 font-bold'
                        if (isProposedNew) {
                          coLabelClass = 'bg-purple-100 text-purple-900 font-black'
                        } else if (isMarkedDeleted) {
                          coLabelClass = 'bg-red-100 text-red-700 font-black line-through'
                        } else if (!isCoActive) {
                          coLabelClass = 'bg-gray-100/60 text-gray-400 font-semibold'
                        }

                        return (
                          <tr key={coNum} className={`transition-colors ${!isCoActive ? 'opacity-50 bg-gray-50/50' : 'hover:bg-green-50/20'}`}>
                            <td className={`border px-1 py-2.5 sm:py-3 text-center text-xs sm:text-sm align-middle ${coLabelClass}`}>
                              {coNum}
                              {isProposedNew && <span className="block text-[9px] text-purple-700 font-extrabold">(New)</span>}
                              {isMarkedDeleted && <span className="block text-[9px] text-red-700 font-extrabold">(Deleted)</span>}
                              {!isCoActive && <span className="block text-[9px] text-gray-400 font-medium">(Unadded)</span>}
                            </td>
                            {poListSorted.map((poNum) => {
                              const activeMappingSource = isEditingCoMapping ? editableCoMapping : coMapping
                              const isMapped = activeMappingSource[coNum]?.[poNum] === 1

                              // Check if cell was modified in edit mode
                              const origVal = coMapping[coNum]?.[poNum] === 1
                              const isModified = isEditingCoMapping && (origVal !== isMapped)

                              let cellBg = isMapped ? 'bg-emerald-700 text-white font-black shadow-xs' : 'bg-yellow-50/50 text-transparent'
                              if (isEditingCoMapping) {
                                if (!isCoActive || isMarkedDeleted) {
                                  cellBg = 'bg-gray-100/40 text-gray-300 cursor-not-allowed select-none'
                                } else if (isModified) {
                                  cellBg = isMapped
                                    ? 'bg-amber-500 text-white font-black ring-2 ring-amber-400 shadow-md animate-pulse cursor-pointer'
                                    : 'bg-amber-100 text-amber-900 font-bold ring-2 ring-amber-300 cursor-pointer'
                                } else if (isMapped) {
                                  cellBg = 'bg-emerald-700 hover:bg-emerald-800 text-white font-black cursor-pointer shadow-xs'
                                } else {
                                  cellBg = 'bg-gray-50 hover:bg-gray-100 text-transparent cursor-pointer'
                                }
                              }

                              const cellTitle = !isCoActive
                                ? `Course Outcome ${coNum} is not created yet. Propose ${coNum} below to enable mapping.`
                                : isMarkedDeleted
                                ? `Course Outcome ${coNum} is marked for deletion.`
                                : isEditingCoMapping
                                ? `Click to ${isMapped ? 'unmap' : 'map'} ${coNum} to ${poNum}`
                                : ''

                              return (
                                <td
                                  key={poNum}
                                  onClick={() => isEditingCoMapping && isCoActive && !isMarkedDeleted && handleCellClickInEditMode(coNum, poNum)}
                                  className={`border px-1 py-2.5 sm:py-3 text-center align-middle transition-all duration-150 select-none text-xs sm:text-base ${cellBg}`}
                                  title={cellTitle}
                                >
                                  {isMapped ? (isModified ? '+ ✓' : '✓') : (isModified ? '- ✗' : '')}
                                </td>
                              )
                            })}
                          </tr>
                        )
                      })}

                      {/* Totals Row */}
                      <tr className="bg-gray-150/70 border-t-2 border-gray-300">
                        <td className="border px-1 py-3 font-black text-gray-700 bg-gray-200 text-center text-xs sm:text-sm align-middle">Total</td>
                        {poListSorted.map((poNum) => {
                          let total = 0
                          const currentMap = isEditingCoMapping ? editableCoMapping : coMapping
                          allDisplayCOs.forEach((coNum) => {
                            if (currentMap[coNum]?.[poNum] === 1) {
                              total++
                            }
                          })
                          return (
                            <td
                              key={poNum}
                              className="border px-1 py-3 text-center align-middle font-black text-gray-800 bg-gray-100/50 text-xs sm:text-sm"
                            >
                              {total}
                            </td>
                          )
                        })}
                      </tr>

                      {/* In Edit Mode: Quick Propose Row */}
                      {isEditingCoMapping && availableCoCodes.length > 0 && (
                        <tr className="bg-purple-50/40 border-t border-dashed border-purple-200">
                          <td colSpan={poListSorted.length + 1} className="py-2.5 px-4 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                document.getElementById('propose-new-co-section')?.scrollIntoView({ behavior: 'smooth' })
                              }}
                              className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-700 hover:text-purple-900 bg-purple-100 hover:bg-purple-200/80 px-3.5 py-1.5 rounded-xl transition border border-purple-300 shadow-2xs cursor-pointer"
                            >
                              <Plus size={14} /> Propose &amp; Add New CO ({availableCoCodes[0]}) to Table
                            </button>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Active Request Status Stepper (Rendered below CO-PO Matrix Table) */}
                {teacherRequests.length > 0 && (() => {
                  const currentReq = teacherRequests.find(r => r._id === selectedTeacherRequestId) || teacherRequests[0]
                  return (
                    <div className="bg-gray-50 border border-gray-200 rounded-2xl p-5 space-y-4 shadow-2xs">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-200 pb-3">
                        <div className="flex items-center gap-2">
                          <Clock size={16} className="text-blue-600" />
                          <h4 className="text-xs font-black uppercase tracking-wider text-gray-800">
                            Request Status Tracker
                          </h4>
                          {teacherRequests.length > 1 && (
                            <span className="text-[10px] font-extrabold bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full border border-blue-200">
                              {teacherRequests.length} Requests Total
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-3 flex-wrap">
                          {teacherRequests.length > 1 && (
                            <div className="flex items-center gap-2">
                              <label className="text-xs font-bold text-gray-600">Select Request:</label>
                              <select
                                value={currentReq._id}
                                onChange={(e) => setSelectedTeacherRequestId(e.target.value)}
                                className="border border-blue-300 bg-white text-blue-900 text-xs font-black px-3 py-1.5 rounded-xl shadow-2xs outline-none focus:ring-2 focus:ring-blue-500"
                              >
                                {teacherRequests.map((r, idx) => (
                                  <option key={r._id} value={r._id}>
                                    Request #{teacherRequests.length - idx}: {r.requestType === 'edit_mapping' ? 'Mapping Edit' : r.requestType === 'add_co' ? 'New CO' : 'New CO & Edit'} [{r.status.toUpperCase()}] ({new Date(r.submittedAt).toLocaleDateString()})
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}
                          <span className="text-[11px] font-extrabold text-gray-500">
                            Course: {offering.course?.courseCode}
                          </span>
                        </div>
                      </div>

                      <div key={currentReq._id} className="space-y-3">
                        {/* Stepper Progress Bar */}
                        <div className="grid grid-cols-3 gap-2 text-center text-xs font-extrabold pt-1">
                          <div className={`p-2.5 rounded-xl border flex items-center justify-center gap-1.5 ${
                            currentReq.status === 'pending' || currentReq.status === 'in_review' || currentReq.status === 'approved'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                              : 'bg-gray-100 text-gray-500 border-gray-200'
                          }`}>
                            <CheckCircle2 size={14} />
                            1. Submitted
                          </div>

                          <div className={`p-2.5 rounded-xl border flex items-center justify-center gap-1.5 ${
                            currentReq.status === 'in_review'
                              ? 'bg-blue-100 text-blue-900 border-blue-400 animate-pulse'
                              : currentReq.status === 'approved' || currentReq.status === 'rejected'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                              : 'bg-gray-100 text-gray-500 border-gray-200'
                          }`}>
                            <MessageSquare size={14} />
                            2. In Review (Dean/HOD)
                          </div>

                          <div className={`p-2.5 rounded-xl border flex items-center justify-center gap-1.5 ${
                            currentReq.status === 'approved'
                              ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
                              : currentReq.status === 'rejected'
                              ? 'bg-red-600 text-white border-red-700 shadow-sm'
                              : 'bg-gray-100 text-gray-500 border-gray-200'
                          }`}>
                            {currentReq.status === 'approved' ? <CheckCircle2 size={14} /> : currentReq.status === 'rejected' ? <AlertTriangle size={14} /> : null}
                            3. {currentReq.status === 'approved' ? 'Approved & DB Updated' : currentReq.status === 'rejected' ? 'Rejected' : 'Final Decision'}
                          </div>
                        </div>

                        {/* Request Details Info */}
                        <div className="bg-white p-4 rounded-xl border border-gray-200 text-xs space-y-2 font-medium shadow-2xs">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-gray-600 border-b pb-2">
                            <span>Request Type: <strong>{currentReq.requestType === 'edit_mapping' ? 'CO-PO Mapping Edit' : currentReq.requestType === 'add_co' ? 'New CO Proposal' : 'New CO & Mapping Edit'}</strong></span>
                            <div className="flex flex-wrap items-center gap-3 text-[11px]">
                              <span className="font-semibold text-gray-500">📅 Submitted: {currentReq.submittedAt ? new Date(currentReq.submittedAt).toLocaleString() : 'N/A'}</span>
                              {currentReq.reviewedAt && (
                                <span className="font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200">
                                  ✓ {currentReq.status === 'approved' ? 'Approved Date' : currentReq.status === 'rejected' ? 'Rejected Date' : 'Decision Date'}: {new Date(currentReq.reviewedAt).toLocaleString()}
                                </span>
                              )}
                            </div>
                          </div>
                          {currentReq.changesSummary && (
                            <p className="text-gray-800 font-semibold">Summary of Changes: {currentReq.changesSummary}</p>
                          )}
                          {currentReq.adminNote && (
                            <div className="mt-2 p-3 bg-blue-50/80 border border-blue-200 rounded-xl text-blue-950 font-bold space-y-1">
                              <div className="flex items-center gap-1.5 text-blue-900">
                                <MessageSquare size={14} className="text-blue-600" />
                                <span>Admin Response & Feedback:</span>
                              </div>
                              <p className="text-xs text-blue-950 font-medium pl-5">"{currentReq.adminNote}"</p>
                              {currentReq.reviewedBy && (
                                <span className="block text-[10px] text-blue-700 font-bold pl-5 mt-1">
                                  — Decision recorded by {currentReq.reviewedBy} on {new Date(currentReq.reviewedAt).toLocaleString()}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })()}

                {/* Proposed New CO Form (Visible in Edit Mode) */}
                {isEditingCoMapping && (
                  <div id="propose-new-co-section" className="p-5 bg-purple-50/60 border border-purple-200 rounded-2xl space-y-4 scroll-mt-6">
                    <div className="flex items-center justify-between border-b border-purple-200 pb-3">
                      <h4 className="text-xs font-black uppercase tracking-wider text-purple-900 flex items-center gap-2">
                        <Plus size={16} />
                        Propose New Course Outcome (CO)
                      </h4>
                      <span className="text-[11px] font-semibold text-purple-700">
                        Add extra COs to this course proposal
                      </span>
                    </div>

                    <form onSubmit={handleAddProposedCO} className="grid grid-cols-1 md:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">CO Code (Select Unused)</label>
                        {availableCoCodes.length > 0 ? (
                          <select
                            value={newCoForm.code}
                            onChange={(e) => setNewCoForm({ ...newCoForm, code: e.target.value })}
                            className="w-full border border-purple-300 px-3 py-2 rounded-xl text-xs font-black outline-none focus:ring-2 focus:ring-purple-500 bg-white text-purple-900"
                          >
                            {availableCoCodes.map((code) => (
                              <option key={code} value={code}>
                                {code}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <div className="p-2 bg-purple-100 border border-purple-300 rounded-xl text-xs font-bold text-purple-700 text-center">
                            All 12 COs Created
                          </div>
                        )}
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">CO Description / Learning Objective</label>
                        <input
                          type="text"
                          placeholder="e.g. Students will construct design patterns using Java & OOP principles..."
                          value={newCoForm.description}
                          onChange={(e) => setNewCoForm({ ...newCoForm, description: e.target.value })}
                          disabled={availableCoCodes.length === 0}
                          className="w-full border border-purple-300 px-3 py-2 rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-purple-500 bg-white disabled:opacity-50"
                        />
                      </div>

                      <div className="flex items-end">
                        <button
                          type="submit"
                          disabled={availableCoCodes.length === 0}
                          className="w-full py-2 bg-purple-700 hover:bg-purple-800 text-white rounded-xl font-extrabold text-xs shadow-sm transition flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                          <Plus size={14} />
                          Add CO to Proposal
                        </button>
                      </div>
                    </form>

                    {/* Proposed COs List */}
                    {proposedCOs.length > 0 && (
                      <div className="space-y-2 pt-2 border-t border-purple-200">
                        <p className="text-[11px] font-bold text-purple-900 uppercase">Proposed New COs in this Request:</p>
                        <div className="space-y-2">
                          {proposedCOs.map((pCo) => (
                            <div key={pCo.code} className="flex items-center justify-between bg-white p-3 rounded-xl border border-purple-200 shadow-2xs">
                              <div className="flex items-center gap-2">
                                <span className="font-black text-purple-700 bg-purple-100 px-2 py-0.5 rounded-md text-xs">{pCo.code}</span>
                                <span className="text-xs font-semibold text-gray-800">{pCo.description}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRemoveProposedCO(pCo.code)}
                                className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition"
                                title="Remove CO"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Outcomes Details Section from Database */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 border-t pt-6 mt-8">
                  {/* CO Details */}
                  <div className="space-y-4">
                    <h4 className="text-lg font-extrabold text-gray-800 flex items-center justify-between border-b pb-2">
                      <span className="flex items-center gap-2">
                        <span className="p-1 px-2.5 text-[10px] bg-blue-100 text-blue-700 rounded-md font-black">CO</span>
                        Course Outcomes (CO) Details
                      </span>
                      {isEditingCoMapping && (
                        <span className="text-[11px] font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                          Editing & Deletion Mode
                        </span>
                      )}
                    </h4>
                    {dbCourseOutcomes.length === 0 && proposedCOs.length === 0 ? (
                      <p className="text-sm text-gray-400 font-semibold italic">No Course Outcomes loaded from the database for this course.</p>
                    ) : (
                      <div className="space-y-3 max-h-[400px] overflow-y-auto pr-2">
                        {dbCourseOutcomes.map((co) => {
                          const isMarkedDeleted = deletedCOs.includes(co.code)
                          const editedObj = editedCOs.find(e => e.code === co.code)
                          const isEditingThis = editingCoCode === co.code

                          return (
                            <div
                              key={co._id || co.code}
                              className={`p-3.5 rounded-xl border transition-all duration-200 ${
                                isMarkedDeleted
                                  ? 'bg-red-50/70 border-red-300 opacity-80'
                                  : editedObj
                                  ? 'bg-amber-50/60 border-amber-300'
                                  : 'bg-gray-50/30 hover:bg-blue-50/20 border-gray-150'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 mb-1.5">
                                <div className="flex items-center gap-2">
                                  <span className={`font-black text-sm px-2 py-0.5 rounded-md ${
                                    isMarkedDeleted ? 'bg-red-100 text-red-700 line-through' : 'bg-blue-50/50 text-blue-700'
                                  }`}>
                                    {co.code}
                                  </span>
                                  {isMarkedDeleted && (
                                    <span className="text-[10px] font-extrabold text-red-700 bg-red-100 px-2 py-0.5 rounded-full border border-red-200">
                                      Marked for Deletion
                                    </span>
                                  )}
                                  {editedObj && !isMarkedDeleted && (
                                    <span className="text-[10px] font-extrabold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-300">
                                      Edited Description
                                    </span>
                                  )}
                                </div>

                                {isEditingCoMapping && (
                                  <div className="flex items-center gap-1.5">
                                    {isMarkedDeleted ? (
                                      <button
                                        type="button"
                                        onClick={() => handleUnmarkCoForDeletion(co.code)}
                                        className="text-xs font-bold text-blue-700 hover:text-blue-900 bg-white px-2.5 py-1 rounded-lg border border-blue-200 shadow-2xs"
                                      >
                                        Undo Deletion
                                      </button>
                                    ) : (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingCoCode(co.code)
                                            setEditingCoDesc(editedObj ? editedObj.description : co.description)
                                          }}
                                          className="p-1.5 text-blue-700 hover:bg-blue-100 rounded-lg transition border border-blue-200 bg-white"
                                          title="Edit Description"
                                        >
                                          <Edit size={14} />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleMarkCoForDeletion(co.code)}
                                          className="p-1.5 text-red-700 hover:bg-red-100 rounded-lg transition border border-red-200 bg-white"
                                          title="Delete CO from Course"
                                        >
                                          <Trash2 size={14} />
                                        </button>
                                      </>
                                    )}
                                  </div>
                                )}
                              </div>

                              {isEditingThis ? (
                                <div className="space-y-2 mt-2">
                                  <textarea
                                    rows={2}
                                    value={editingCoDesc}
                                    onChange={(e) => setEditingCoDesc(e.target.value)}
                                    className="w-full p-2.5 text-xs border border-blue-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none bg-white font-medium"
                                  />
                                  <div className="flex items-center gap-2 justify-end">
                                    <button
                                      type="button"
                                      onClick={() => setEditingCoCode(null)}
                                      className="px-3 py-1 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-bold"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleSaveEditedCoDescription(co.code)}
                                      className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-extrabold shadow-xs"
                                    >
                                      Save Description
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <p className={`text-xs font-medium leading-relaxed ${isMarkedDeleted ? 'text-red-600 line-through' : editedObj ? 'text-amber-900 font-semibold' : 'text-gray-600'}`}>
                                  {editedObj ? editedObj.description : co.description}
                                </p>
                              )}
                            </div>
                          )
                        })}

                        {proposedCOs.map((pCo) => (
                          <div key={pCo.code} className="p-3.5 bg-purple-50/40 border border-purple-200 rounded-xl transition-all duration-200">
                            <div className="flex items-center gap-2 mb-1.5">
                              <span className="font-black text-purple-700 text-sm bg-purple-100 px-2 py-0.5 rounded-md">{pCo.code} (Proposed New)</span>
                            </div>
                            <p className="text-xs text-gray-700 font-semibold leading-relaxed">{pCo.description}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* PO Details */}
                  <div className="space-y-4">
                    <h4 className="text-lg font-extrabold text-gray-800 flex items-center gap-2 border-b pb-2">
                      <span className="p-1 px-2.5 text-[10px] bg-green-100 text-green-700 rounded-md font-black">PO</span>
                      Mapped Program Outcomes (PO) Details
                    </h4>
                    {(() => {
                      const mappedPoKeys = new Set()
                      const currentMap = isEditingCoMapping ? editableCoMapping : coMapping
                      Object.keys(currentMap).forEach((coCode) => {
                        Object.keys(currentMap[coCode] || {}).forEach((poCode) => {
                          if (currentMap[coCode][poCode] === 1) {
                            mappedPoKeys.add(poCode)
                          }
                        })
                      })

                      const sortedPoKeys = Array.from(mappedPoKeys).sort((a, b) => {
                        const numA = parseInt(a.replace(/^\D+/g, ''), 10) || 0
                        const numB = parseInt(b.replace(/^\D+/g, ''), 10) || 0
                        return numA - numB
                      })

                      if (sortedPoKeys.length === 0) {
                        return (
                          <p className="text-sm text-gray-400 font-semibold italic">No Program Outcomes are currently mapped.</p>
                        )
                      }

                      return (
                        <div className="space-y-3 max-h-[350px] overflow-y-auto pr-2">
                          {sortedPoKeys.map((poKey) => {
                            const dbPo = dbProgramOutcomes.find((po) => po.code === poKey)
                            const poDesc = dbPo?.description || PO_NAMES[poKey] || 'N/A'
                            return (
                              <div key={poKey} className="p-3.5 bg-gray-50/30 hover:bg-green-50/20 border border-gray-150 rounded-xl transition-all duration-200">
                                <div className="flex items-center gap-2 mb-1.5">
                                  <span className="font-black text-green-700 text-sm bg-green-50/50 px-2 py-0.5 rounded-md">{poKey}</span>
                                </div>
                                <p className="text-xs text-gray-600 font-medium leading-relaxed">{poDesc}</p>
                              </div>
                            )
                          })}
                        </div>
                      )
                    })()}
                  </div>
                </div>
              </div>
            )
          })()}

          {/* TAB 7: ATTAINMENT */}
          {activeTab === 'attainment' && (() => {
            const mappedPoKeysForAttainment = new Set()
            Object.keys(coMapping).forEach((coCode) => {
              if (dbCourseOutcomes.length > 0) {
                const hasCoInDb = dbCourseOutcomes.some(
                  (c) => c.code.replace(/\s+/g, '').toUpperCase() === coCode
                )
                if (!hasCoInDb) return
              }
              Object.keys(coMapping[coCode] || {}).forEach((poCode) => {
                if (coMapping[coCode][poCode] === 1 || coMapping[coCode][poCode] === '1') {
                  mappedPoKeysForAttainment.add(poCode)
                }
              })
            })

            // Determine CO attainment data (seamlessly combine live calculation with DB state)
            const allCoKeys = Array.from(new Set([
              ...(dbCourseOutcomes.map(c => c.code.replace(/\s+/g, '').toUpperCase())),
              ...(liveAttainmentData?.coAttainment ? Object.keys(liveAttainmentData.coAttainment) : []),
              ...(attainmentData.coAttainments?.map(c => (c.co || '').replace(/\s+/g, '').toUpperCase()) || [])
            ])).filter(k => k.startsWith('CO'))

            const displayCoAttainments = allCoKeys.map(coKey => {
              const live = liveAttainmentData?.coAttainment?.[coKey]
              const db = attainmentData.coAttainments?.find(c => (c.co || '').replace(/\s+/g, '').toUpperCase() === coKey)
              const passPct = live ? live.passMarksPercentage : (db?.passMarksPercentage || 0)
              const kpiPct = live ? live.kpiPercentage : (db?.kpiPercentage || 0)
              return {
                co: coKey,
                passMarksPercentage: passPct,
                kpiPercentage: kpiPct,
                attained: kpiPct >= kpiInput.kpiCO
              }
            })

            // Determine PO attainment data (seamlessly combine live calculation with DB state)
            const allPoKeys = Array.from(new Set([
              ...(Array.from(mappedPoKeysForAttainment)),
              ...(liveAttainmentData?.poAttainment ? Object.keys(liveAttainmentData.poAttainment) : []),
              ...(attainmentData.poAttainments?.map(p => (p.po || '').replace(/\s+/g, '').toUpperCase()) || [])
            ])).filter(k => k.startsWith('PO'))

            const displayPoAttainments = allPoKeys.map(poKey => {
              const live = liveAttainmentData?.poAttainment?.[poKey]
              const db = attainmentData.poAttainments?.find(p => (p.po || '').replace(/\s+/g, '').toUpperCase() === poKey)
              const passPct = live ? live.passMarksPercentage : (db?.passMarksPercentage || 0)
              const kpiPct = live ? live.kpiPercentage : (db?.kpiPercentage || 0)
              return {
                po: poKey,
                passMarksPercentage: passPct,
                kpiPercentage: kpiPct,
                attained: kpiPct >= kpiInput.kpiPO
              }
            })

            return (
              <div className="space-y-6">
                {/* Threshold configurations with Sliders */}
                <div className="bg-gradient-to-r from-green-50/40 via-white to-emerald-50/40 rounded-2xl shadow-md border border-green-200 p-6 space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-150 pb-4">
                    <div>
                      <h3 className="text-xl font-extrabold text-gray-800 flex items-center gap-2">
                        <Target className="text-green-600" size={22} />
                        KPI Attainment Thresholds
                      </h3>
                      <p className="text-xs text-gray-500 font-medium mt-0.5">
                        Adjust target pass marks and CO/PO target percentages using the interactive sliders
                      </p>
                    </div>
                    <button
                      onClick={saveKpiConfig}
                      disabled={saving}
                      className="flex items-center gap-2 bg-gradient-to-r from-emerald-700 via-emerald-800 to-teal-950 hover:from-emerald-600 hover:via-emerald-700 hover:to-teal-900 text-white px-5 py-2.5 rounded-xl font-bold shadow-md hover:shadow-lg transition-all transform hover:scale-[1.02] disabled:opacity-50 text-sm cursor-pointer border border-emerald-950/20"
                    >
                      <Save size={18} />
                      {saving ? 'Saving Thresholds...' : 'Save Thresholds'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {/* Slider 1: Target Pass Marks */}
                    <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm space-y-3">
                      <div className="flex justify-between items-center">
                        <label className="text-xs font-extrabold text-gray-700 uppercase tracking-wider select-none">
                          Target Pass Marks (%)
                        </label>
                        <span className="text-lg font-black text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-lg border border-emerald-200 min-w-[54px] text-center inline-block tabular-nums">
                          {kpiInput.targetPassMarks}%
                        </span>
                      </div>
                      <div className="relative flex items-center">
                        <input
                          type="range"
                          min="1"
                          max="100"
                          value={kpiInput.targetPassMarks}
                          onChange={(e) => {
                            const val = Math.min(100, Math.max(1, parseInt(e.target.value, 10) || 0))
                            setKpiInput(prev => ({ ...prev, targetPassMarks: val }))
                          }}
                          style={{
                            background: `linear-gradient(to right, #059669 0%, #059669 ${kpiInput.targetPassMarks}%, #e5e7eb ${kpiInput.targetPassMarks}%, #e5e7eb 100%)`
                          }}
                          className="w-full h-2.5 rounded-lg appearance-none cursor-pointer accent-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-400 select-none"
                        />
                      </div>
                      <div className="flex justify-between text-[11px] font-bold text-gray-400 select-none">
                        <span>0%</span>
                        <span>50%</span>
                        <span>100%</span>
                      </div>
                    </div>

                    {/* Slider 2: CO Attainment Target KPI */}
                    <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm space-y-3">
                      <div className="flex justify-between items-center">
                        <label className="text-xs font-extrabold text-gray-700 uppercase tracking-wider select-none">
                          CO Attainment Target KPI (%)
                        </label>
                        <span className="text-lg font-black text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-lg border border-emerald-200 min-w-[54px] text-center inline-block tabular-nums">
                          {kpiInput.kpiCO}%
                        </span>
                      </div>
                      <div className="relative flex items-center">
                        <input
                          type="range"
                          min="1"
                          max="100"
                          value={kpiInput.kpiCO}
                          onChange={(e) => {
                            const val = Math.min(100, Math.max(1, parseInt(e.target.value, 10) || 0))
                            setKpiInput(prev => ({ ...prev, kpiCO: val }))
                          }}
                          style={{
                            background: `linear-gradient(to right, #059669 0%, #059669 ${kpiInput.kpiCO}%, #e5e7eb ${kpiInput.kpiCO}%, #e5e7eb 100%)`
                          }}
                          className="w-full h-2.5 rounded-lg appearance-none cursor-pointer accent-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-400 select-none"
                        />
                      </div>
                      <div className="flex justify-between text-[11px] font-bold text-gray-400 select-none">
                        <span>0%</span>
                        <span>50%</span>
                        <span>100%</span>
                      </div>
                    </div>

                    {/* Slider 3: PO Attainment Target KPI */}
                    <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm space-y-3">
                      <div className="flex justify-between items-center">
                        <label className="text-xs font-extrabold text-gray-700 uppercase tracking-wider select-none">
                          PO Attainment Target KPI (%)
                        </label>
                        <span className="text-lg font-black text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-lg border border-emerald-200 min-w-[54px] text-center inline-block tabular-nums">
                          {kpiInput.kpiPO}%
                        </span>
                      </div>
                      <div className="relative flex items-center">
                        <input
                          type="range"
                          min="1"
                          max="100"
                          value={kpiInput.kpiPO}
                          onChange={(e) => {
                            const val = Math.min(100, Math.max(1, parseInt(e.target.value, 10) || 0))
                            setKpiInput(prev => ({ ...prev, kpiPO: val }))
                          }}
                          style={{
                            background: `linear-gradient(to right, #059669 0%, #059669 ${kpiInput.kpiPO}%, #e5e7eb ${kpiInput.kpiPO}%, #e5e7eb 100%)`
                          }}
                          className="w-full h-2.5 rounded-lg appearance-none cursor-pointer accent-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-400 select-none"
                        />
                      </div>
                      <div className="flex justify-between text-[11px] font-bold text-gray-400 select-none">
                        <span>0%</span>
                        <span>50%</span>
                        <span>100%</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* CO/PO attainments side by side */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* CO Attainment */}
                  <div className="bg-white rounded-2xl shadow-md border border-gray-150 p-6 space-y-4">
                    <h3 className="text-lg font-extrabold text-gray-800 border-b pb-3">CO Attainment Status</h3>
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-sm text-left table-fixed">
                        <thead>
                          <tr className="bg-gray-50 border-b">
                            <th className="w-16 px-4 py-2 border-r font-bold text-gray-700">CO</th>
                            <th className="px-4 py-2 border-r font-bold text-gray-700 text-center">Above Pass Marks ({kpiInput.targetPassMarks}%)</th>
                            <th className="px-4 py-2 border-r font-bold text-gray-700 text-center">KPI Target ({kpiInput.kpiCO}%)</th>
                            <th className="w-36 px-4 py-2 font-bold text-gray-700 text-center">Attainment Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y font-semibold text-gray-700">
                          {displayCoAttainments && displayCoAttainments.length > 0 ? (
                            [...displayCoAttainments]
                              .filter(co => {
                                if (dbCourseOutcomes.length === 0) return true
                                const normCo = co.co.replace(/\s+/g, '').toUpperCase()
                                return dbCourseOutcomes.some(c => c.code.replace(/\s+/g, '').toUpperCase() === normCo)
                              })
                              .sort((a, b) => {
                                const numA = parseInt(a.co.replace(/^\D+/g, ''), 10) || 0
                                const numB = parseInt(b.co.replace(/^\D+/g, ''), 10) || 0
                                return numA - numB
                              })
                              .map(co => {
                                const liveData = liveAttainmentData?.coAttainment?.[co.co]
                                const passPct = liveData ? liveData.passMarksPercentage : (co.passMarksPercentage || 0)
                                const kpiPct = liveData ? liveData.kpiPercentage : (co.kpiPercentage || 0)
                                const isAttained = kpiPct >= kpiInput.kpiCO

                                return (
                                  <tr key={co.co}>
                                    <td className="px-4 py-3 border-r font-bold text-blue-700">{co.co}</td>
                                    <td className="px-4 py-3 border-r text-center tabular-nums">{passPct.toFixed(1)}%</td>
                                    <td className="px-4 py-3 border-r text-center tabular-nums">{kpiPct.toFixed(1)}%</td>
                                    <td className="px-4 py-3 text-center">
                                      <span className={`text-xs px-2.5 py-1 rounded-full font-bold shadow-sm inline-block min-w-[96px] text-center ${
                                        isAttained ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                                      }`}>
                                        {isAttained ? 'Attained' : 'Not Attained'}
                                      </span>
                                    </td>
                                  </tr>
                                )
                              })
                          ) : (
                            <tr>
                              <td colSpan="4" className="text-center py-6 text-gray-500 font-semibold">No attainment data found. Run a marks sheet update first.</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* PO Attainment */}
                  <div className="bg-white rounded-2xl shadow-md border border-gray-150 p-6 space-y-4">
                    <h3 className="text-lg font-extrabold text-gray-800 border-b pb-3">PO Attainment Status</h3>
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-sm text-left table-fixed">
                        <thead>
                          <tr className="bg-gray-50 border-b">
                            <th className="w-16 px-4 py-2 border-r font-bold text-gray-700">PO</th>
                            <th className="px-4 py-2 border-r font-bold text-gray-700 text-center">Above Pass Marks ({kpiInput.targetPassMarks}%)</th>
                            <th className="px-4 py-2 border-r font-bold text-gray-700 text-center">KPI Target ({kpiInput.kpiPO}%)</th>
                            <th className="w-36 px-4 py-2 font-bold text-gray-700 text-center">Attainment Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y font-semibold text-gray-700">
                          {displayPoAttainments && displayPoAttainments.length > 0 ? (
                            [...displayPoAttainments]
                              .filter(po => {
                                if (mappedPoKeysForAttainment.size === 0) return true
                                const normPo = po.po.replace(/\s+/g, '').toUpperCase()
                                return mappedPoKeysForAttainment.has(normPo)
                              })
                              .sort((a, b) => {
                                const numA = parseInt(a.po.replace(/^\D+/g, ''), 10) || 0
                                const numB = parseInt(b.po.replace(/^\D+/g, ''), 10) || 0
                                return numA - numB
                              })
                              .map(po => {
                                const liveData = liveAttainmentData?.poAttainment?.[po.po]
                                const passPct = liveData ? liveData.passMarksPercentage : (po.passMarksPercentage || 0)
                                const kpiPct = liveData ? liveData.kpiPercentage : (po.kpiPercentage || 0)
                                const isAttained = kpiPct >= kpiInput.kpiPO

                                return (
                                  <tr key={po.po}>
                                    <td className="px-4 py-3 border-r font-bold text-purple-700" title={PO_NAMES[po.po]}>{po.po}</td>
                                    <td className="px-4 py-3 border-r text-center tabular-nums">{passPct.toFixed(1)}%</td>
                                    <td className="px-4 py-3 border-r text-center tabular-nums">{kpiPct.toFixed(1)}%</td>
                                    <td className="px-4 py-3 text-center">
                                      <span className={`text-xs px-2.5 py-1 rounded-full font-bold shadow-sm inline-block min-w-[96px] text-center ${
                                        isAttained ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                                      }`}>
                                        {isAttained ? 'Attained' : 'Not Attained'}
                                      </span>
                                    </td>
                                  </tr>
                                )
                              })
                          ) : (
                            <tr>
                              <td colSpan="4" className="text-center py-6 text-gray-500 font-semibold">No attainment data found. Map outcomes and save marks first.</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            )
          })()}

          {/* TAB 8: REPORTS */}
          {activeTab === 'reports' && (
            <Suspense fallback={
              <div className="bg-white rounded-2xl shadow-md border p-12 flex flex-col items-center justify-center gap-4">
                <Loader2 className="animate-spin text-green-700" size={36} />
                <p className="text-gray-500 font-semibold">Loading Comprehensive Reports...</p>
              </div>
            }>
              <div className="bg-white rounded-2xl shadow-md border border-gray-150 p-6">
                {(() => {
                  if (reportScope === 'combined' && !combinedBatchSpreadsheetData && !loadingCombinedBatch) {
                    setLoadingCombinedBatch(true)
                    apiService.getCombinedBatchSpreadsheet(offering._id)
                      .then(res => {
                        setCombinedBatchSpreadsheetData(res)
                        setLoadingCombinedBatch(false)
                      })
                      .catch(err => {
                        console.error('Failed to load combined batch spreadsheet:', err)
                        setLoadingCombinedBatch(false)
                      })
                  }

                  if (reportScope === 'combined' && (loadingCombinedBatch || !combinedBatchSpreadsheetData)) {
                    return (
                      <div className="flex flex-col items-center justify-center py-16">
                        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600"></div>
                        <p className="mt-4 text-emerald-800 font-bold text-lg">Generating Combined Batch Report...</p>
                        <p className="text-sm text-gray-500 font-semibold">Aggregating students and assessment marks across all sections</p>
                      </div>
                    )
                  }

                  const activeSpreadsheetData = reportScope === 'combined' && combinedBatchSpreadsheetData
                    ? combinedBatchSpreadsheetData
                    : marksSpreadsheetData

                  const activeStudents = (activeSpreadsheetData.students || []).map(s => ({ id: s.id, name: s.name, _id: s._id, section: s.section }))
                  const activeAssessmentsList = activeSpreadsheetData.assessments || assessments

                  const isSessionalCourse = offering?.course?.courseType === 'sessional'

                  // For sessional courses — provide empty structured assessments to avoid crashes
                  const sessionalStructuredAssessments = {
                    cts: [], midTerm: [], final: [], assignments: [],
                    attendance: null, performance: null, presentation: null,
                    participation: null, projectReport: null
                  }

                  const cts = activeAssessmentsList.filter(a => a.type === 'cts')
                  const midTerm = activeAssessmentsList.filter(a => a.type === 'midTerm')
                  const final = activeAssessmentsList.filter(a => a.type === 'final')
                  const assignments = activeAssessmentsList.filter(a => a.type === 'assignments')
                  const attendance = activeAssessmentsList.find(a => a.type === 'attendance')
                  const performance = activeAssessmentsList.find(a => a.type === 'performance')
                  const presentation = activeAssessmentsList.find(a => a.type === 'presentation')
                  const participation = activeAssessmentsList.find(a => a.type === 'participation')
                  const projectReport = activeAssessmentsList.find(a => a.type === 'projectReport')

                  const structuredAssessments = {
                    cts,
                    midTerm,
                    final,
                    assignments,
                    attendance,
                    performance,
                    presentation,
                    participation,
                    projectReport
                  }

                  if (!isSessionalCourse && !activeSpreadsheetData.marks) {
                    return (
                      <div className="flex flex-col items-center justify-center py-12">
                        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
                        <p className="mt-4 text-gray-600 font-medium">Loading report calculations...</p>
                      </div>
                    )
                  }

                  const sectionsList = activeSpreadsheetData?.sections || marksSpreadsheetData?.sections || (offering.section ? [offering.section] : [])
                  const offeringCount = activeSpreadsheetData?.offeringCount || marksSpreadsheetData?.offeringCount || sectionsList.length
                  const hasMultipleSections = sectionsList.length > 1 || offeringCount > 1
                  const sectionDisplayName = reportScope === 'combined'
                    ? (sectionsList.length > 1 ? `All Sections (${sectionsList.join(', ')})` : `Section ${offering.section}`)
                    : offering.section

                  return (
                    <ComprehensiveReports
                      key={`comp-reports-${activeTab}-${reportScope}-${reportsDataVersion}`}
                      students={isSessionalCourse ? students : activeStudents}
                      marks={isSessionalCourse ? {} : (activeSpreadsheetData.marks || {})}
                      assessments={isSessionalCourse ? sessionalStructuredAssessments : structuredAssessments}
                      coMapping={coMapping}
                      courseInfo={{
                        ...offering.course,
                        courseTitle: offering.course?.courseName,
                        teacherName: offering.teacher?.fullName || user?.fullName,
                        teacherEmail: offering.teacher?.email || user?.email,
                        teacherDesignation: offering.teacher?.designation || user?.designation || 'Lecturer',
                        batchName: offering.batch?.name || offering.batch?.batchName || 'N/A',
                        semesterName: offering.semester?.semesterName,
                        sectionName: sectionDisplayName,
                        rawSectionName: offering.section,
                        academicYear: offering.academicYear || offering.semester?.academicYear,
                      }}
                      targetPassMarks={attainmentData.kpiConfig?.targetPassMarks}
                      kpiCO={attainmentData.kpiConfig?.kpiCO}
                      kpiPO={attainmentData.kpiConfig?.kpiPO}
                      metadataMap={isSessionalCourse ? {} : (activeSpreadsheetData.metadata || {})}
                      dbCourseOutcomes={dbCourseOutcomes}
                      dbProgramOutcomes={dbProgramOutcomes}
                      reportScope={reportScope}
                      onReportScopeChange={setReportScope}
                      hasMultipleSections={hasMultipleSections}
                      isSessional={isSessionalCourse}
                      preComputedCOAttainments={isSessionalCourse ? attainmentData.coAttainments : null}
                      preComputedPOAttainments={isSessionalCourse ? attainmentData.poAttainments : null}
                      labConfig={isSessionalCourse ? labAssessmentConfig : null}
                      labEvalCOs={isSessionalCourse ? labEvalCOs : []}
                      sessionalStudentCOs={isSessionalCourse ? sessionalStudentCOs : null}
                      sessionalStudentPOs={isSessionalCourse ? sessionalStudentPOs : null}
                      labStudentMarks={isSessionalCourse ? labStudentMarks : []}
                    />
                  )
                })()}
              </div>
            </Suspense>
          )}

          {/* TAB 9: COURSE SURVEY */}
          {activeTab === 'evaluation' && (
            <Suspense fallback={
              <div className="bg-white rounded-2xl shadow-md border p-12 flex flex-col items-center justify-center gap-4">
                <Loader2 className="animate-spin text-green-700" size={36} />
                <p className="text-gray-500 font-semibold">Loading Course Survey...</p>
              </div>
            }>
              <CourseSurvey
                offering={offering}
                dbCourseOutcomes={dbCourseOutcomes}
                dbProgramOutcomes={dbProgramOutcomes}
                coMapping={coMapping}
                initialSurvey={survey}
              />
            </Suspense>
          )}

          {/* LAB TABS -- only for sessional courses */}
          {activeTab === 'projectGroups' && (
            <Suspense fallback={
              <div className="bg-white rounded-2xl shadow-md border p-12 flex flex-col items-center justify-center gap-4">
                <Loader2 className="animate-spin text-emerald-700" size={36} />
                <p className="text-gray-500 font-semibold">Loading Project Groups...</p>
              </div>
            }>
              <ProjectGroupManagement
                offering={offering}
                students={students}
                onGroupsUpdated={refreshDashboardData}
              />
            </Suspense>
          )}

          {activeTab === 'labSetup' && (
            <Suspense fallback={
              <div className="bg-white rounded-2xl shadow-md border p-12 flex flex-col items-center justify-center gap-4">
                <Loader2 className="animate-spin text-blue-600" size={36} />
                <p className="text-gray-500 font-semibold">Loading Lab Assessments...</p>
              </div>
            }>
              <LabAssessmentSetup
                offering={offering}
                students={students}
                dbCourseOutcomes={dbCourseOutcomes}
                onOpenQuestionPaper={handleOpenQuestionPaper}
                onConfigSaved={refreshDashboardData}
              />
            </Suspense>
          )}

          {activeTab === 'labCPE' && (
            <Suspense fallback={
              <div className="bg-white rounded-2xl shadow-md border p-12 flex flex-col items-center justify-center gap-4">
                <Loader2 className="animate-spin text-indigo-600" size={36} />
                <p className="text-gray-500 font-semibold">Loading {isIDP ? 'Project Proposal' : 'CPE Marks'}...</p>
              </div>
            }>
              <LabCPEEntry
                offering={offering}
                students={students}
                componentKey="cpe"
                componentLabel={isIDP ? 'Project Proposal' : 'CPE'}
                onMarksSaved={refreshDashboardData}
              />
            </Suspense>
          )}

          {activeTab === 'labReport' && (
            <Suspense fallback={
              <div className="bg-white rounded-2xl shadow-md border p-12 flex flex-col items-center justify-center gap-4">
                <Loader2 className="animate-spin text-teal-600" size={36} />
                <p className="text-gray-500 font-semibold">Loading {isIDP ? 'Term Final Presentation' : 'Lab Report'}...</p>
              </div>
            }>
              <LabCPEEntry
                offering={offering}
                students={students}
                componentKey="labReport"
                componentLabel={isIDP ? 'Term Final Presentation' : 'Lab Report'}
                onMarksSaved={refreshDashboardData}
              />
            </Suspense>
          )}

          {activeTab === 'labOtherMarks' && (
            <Suspense fallback={
              <div className="bg-white rounded-2xl shadow-md border p-12 flex flex-col items-center justify-center gap-4">
                <Loader2 className="animate-spin text-emerald-700" size={36} />
                <p className="text-gray-500 font-semibold">Loading Component Marks...</p>
              </div>
            }>
              <LabOtherMarksEntry
                offering={offering}
                students={students}
                initialComponentKey={selectedLabOtherCompKey}
                onMarksSaved={refreshDashboardData}
              />
            </Suspense>
          )}

          {activeTab === 'labMarksheet' && (
            <Suspense fallback={
              <div className="bg-white rounded-2xl shadow-md border p-12 flex flex-col items-center justify-center gap-4">
                <Loader2 className="animate-spin text-purple-600" size={36} />
                <p className="text-gray-500 font-semibold">Loading Marksheet...</p>
              </div>
            }>
              <LabMarksheet offering={offering} students={students} />
            </Suspense>
          )}

          {/* TAB 10: PO RECOMMENDATION */}
          {activeTab === 'poRecommendation' && (
            <Suspense fallback={
              <div className="bg-white rounded-2xl shadow-md border p-12 flex flex-col items-center justify-center gap-4">
                <Loader2 className="animate-spin text-green-700" size={36} />
                <p className="text-gray-500 font-semibold">Loading PO Recommendation...</p>
              </div>
            }>
              <div className="bg-white rounded-2xl shadow-md border border-gray-150 p-6">
                <PORecommendationMatrix key={offering?._id || 'po-rec-matrix'} offering={offering} initialStudentList={students} />
              </div>
            </Suspense>
          )}
        </div>
      )}
    </div>
  )
}
