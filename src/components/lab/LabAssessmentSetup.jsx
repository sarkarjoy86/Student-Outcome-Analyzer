import { useState, useEffect, useMemo, lazy, Suspense } from 'react'
import { createPortal } from 'react-dom'
import { apiService } from '../../services/apiService'
import {
  FlaskConical, Save, Loader2, AlertCircle, CheckCircle2,
  Plus, Trash2, ChevronDown, ChevronUp, Calendar,
  FileText, BookOpen, GraduationCap, ClipboardList, Award,
  CheckSquare, Users, Target, X
} from 'lucide-react'

const LabQuestionPaperEditor = lazy(() => import('./LabQuestionPaperEditor'))

// Pre-load on module init for instant open
import('./LabQuestionPaperEditor').catch(() => {})

// ─── Component metadata ───────────────────────────────────────────────────────
const COMPONENT_META = {
  cpe:        { label: 'CPE', fullLabel: 'Continuous Performance Evaluation', multiEval: true,  hasQP: true,  icon: ClipboardList, color: 'indigo', desc: 'Multi-session rubric-based lab evaluation' },
  labReport:  { label: 'Lab Report',  fullLabel: 'Lab Report',                 multiEval: true,  hasQP: true,  icon: FileText,      color: 'teal',   desc: 'Weekly lab report submission and assessment' },
  labFinal:   { label: 'Lab Final',   fullLabel: 'Lab Final Exam',             multiEval: false, hasQP: true,  icon: GraduationCap, color: 'rose',   desc: 'End-of-semester lab practical examination' },
  midQuiz:    { label: 'Mid / Quiz',  fullLabel: 'Mid Term / Quiz',            multiEval: false, hasQP: true,  icon: BookOpen,      color: 'orange', desc: 'Mid-term practical test or quiz' },
  viva:       { label: 'Viva-Voce',   fullLabel: 'Viva-Voce',                  multiEval: false, hasQP: true,  icon: Users,         color: 'purple', desc: 'Oral examination — teacher question bank' },
  attendance: { label: 'Attendance',  fullLabel: 'Attendance',                  multiEval: false, hasQP: false, icon: CheckSquare,   color: 'green',  desc: 'Lab attendance marks' },
  assignment: { label: 'Assignment',  fullLabel: 'Assignment',                  multiEval: false, hasQP: true,  icon: Award,         color: 'yellow', desc: 'Lab assignment / project work' },
  project:    { label: 'Project',     fullLabel: 'Project',                     multiEval: false, hasQP: true,  icon: Target,        color: 'blue',   desc: 'Mini/major project submission' },
}

const ORDERED_KEYS = ['cpe','labReport','labFinal','midQuiz','viva','attendance','assignment','project']

const COLOR = {
  indigo: { bg:'bg-indigo-50', border:'border-indigo-200', text:'text-indigo-700', badgeBg:'bg-indigo-100', headerBg:'bg-indigo-600', ring:'focus:ring-indigo-300', togBg:'bg-indigo-600' },
  teal:   { bg:'bg-teal-50',   border:'border-teal-200',   text:'text-teal-700',   badgeBg:'bg-teal-100',   headerBg:'bg-teal-600',   ring:'focus:ring-teal-300',   togBg:'bg-teal-600'   },
  rose:   { bg:'bg-rose-50',   border:'border-rose-200',   text:'text-rose-700',   badgeBg:'bg-rose-100',   headerBg:'bg-rose-600',   ring:'focus:ring-rose-300',   togBg:'bg-rose-600'   },
  orange: { bg:'bg-orange-50', border:'border-orange-200', text:'text-orange-700', badgeBg:'bg-orange-100', headerBg:'bg-orange-500', ring:'focus:ring-orange-300', togBg:'bg-orange-500' },
  purple: { bg:'bg-purple-50', border:'border-purple-200', text:'text-purple-700', badgeBg:'bg-purple-100', headerBg:'bg-purple-600', ring:'focus:ring-purple-300', togBg:'bg-purple-600' },
  green:  { bg:'bg-green-50',  border:'border-green-200',  text:'text-green-700',  badgeBg:'bg-green-100',  headerBg:'bg-green-600',  ring:'focus:ring-green-300',  togBg:'bg-green-600'  },
  yellow: { bg:'bg-yellow-50', border:'border-yellow-200', text:'text-yellow-700', badgeBg:'bg-yellow-100', headerBg:'bg-yellow-600', ring:'focus:ring-yellow-300', togBg:'bg-yellow-600' },
  blue:   { bg:'bg-blue-50',   border:'border-blue-200',   text:'text-blue-700',   badgeBg:'bg-blue-100',   headerBg:'bg-blue-600',   ring:'focus:ring-blue-300',   togBg:'bg-blue-600'   },
}

const DEFAULT_CRITERIA = [
  { name: 'Problem Analysis',  weight: 40, maxScore: 4 },
  { name: 'Pseudo-code',       weight: 30, maxScore: 3 },
  { name: 'Implementation',    weight: 30, maxScore: 3 },
]

function Toggle({ checked, onChange, togBg = 'bg-indigo-600' }) {
  return (
    <label className="relative inline-flex items-center cursor-pointer">
      <input type="checkbox" className="sr-only peer" checked={checked} onChange={e => onChange(e.target.checked)} />
      <div className={'w-10 h-5 rounded-full relative transition-colors after:content-[\'\'] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-5 ' + (checked ? togBg : 'bg-gray-300')} />
    </label>
  )
}

export default function LabAssessmentSetup({ offering, students = [], dbCourseOutcomes = [], onOpenQuestionPaper }) {
  const [config, setConfig]           = useState(null)
  const [evalCOs, setEvalCOs]         = useState([])
  const [loading, setLoading]         = useState(true)
  const [saving, setSaving]           = useState(false)
  const [error, setError]             = useState('')
  const [success, setSuccess]         = useState('')
  const [openQP, setOpenQP]           = useState(null)
  const [modalEvalKey, setModalEvalKey] = useState(null)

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

  const availableCOs = useMemo(() => {
    const cos = (dbCourseOutcomes || []).map(c => c.coNumber || c.code || c.name).filter(Boolean)
    return cos.length > 0 ? cos : ['CO1','CO2','CO3','CO4','CO5','CO6']
  }, [dbCourseOutcomes])

  useEffect(() => { if (offering?._id) loadAll() }, [offering?._id])

  const loadAll = async () => {
    setLoading(true); setError('')
    try {
      const [configData, evalCOData] = await Promise.all([
        apiService.getLabConfig(offering._id),
        apiService.getLabEvaluationCO(offering._id),
      ])
      setConfig(configData.config)
      setEvalCOs(evalCOData.mappings || [])
    } catch (err) { setError(err.message || 'Failed to load') }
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
      type:      key === 'viva' ? 'viva' : key === 'labFinal' ? 'labFinal' : key === 'midQuiz' ? 'midQuiz' : 'labReport',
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

  const updateRubricCrit = (compKey, idx, field, value) =>
    setConfig(prev => ({
      ...prev,
      components: prev.components.map(c => {
        if (c.key !== compKey) return c
        const cr = [...(c.rubricCriteria || [])]; cr[idx] = { ...cr[idx], [field]: value }
        return { ...c, rubricCriteria: cr }
      })
    }))

  const addRubricCrit = compKey =>
    setConfig(prev => ({
      ...prev,
      components: prev.components.map(c =>
        c.key !== compKey ? c : { ...c, rubricCriteria: [...(c.rubricCriteria || []), { name: 'New Criterion', weight: 10, maxScore: 2 }] }
      )
    }))

  const removeRubricCrit = (compKey, idx) =>
    setConfig(prev => ({
      ...prev,
      components: prev.components.map(c =>
        c.key !== compKey ? c : { ...c, rubricCriteria: (c.rubricCriteria || []).filter((_, i) => i !== idx) }
      )
    }))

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
        await apiService.saveLabConfig(offering._id, { components: config.components, totalMarks: 100 })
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
        await apiService.saveLabConfig(offering._id, { components: config.components, totalMarks: 100 })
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
      setError('')
      // 1. Save full lab configuration (including updated numEvaluations from Add/Remove Session)
      if (config?.components) {
        const cfgRes = await apiService.saveLabConfig(offering._id, { components: config.components, totalMarks: 100 })
        if (cfgRes?.config) setConfig(cfgRes.config)
      }
      // 2. Save all evaluation sessions, COs, active states, dates (and delete any removed sessions & their marks)
      const res = await apiService.saveLabEvaluationCO(offering._id, evalCOs)
      if (res?.mappings) {
        setEvalCOs(res.mappings)
      }
      setSuccess('Sessions and configuration saved successfully!')
      setTimeout(() => setSuccess(''), 3000)
      setModalEvalKey(null)
      // Reload fresh config from server so the view reflects exactly what was persisted
      await loadAll()
    } catch (e) {
      setError(e.message || 'Failed to save configuration')
    } finally {
      setSaving(false)
    }
  }

  const addEvaluationSession = compKey => {
    const comp = getComp(compKey)
    if (!comp) return
    const newNum = (comp.numEvaluations || 0) + 1
    updateComp(compKey, 'numEvaluations', newNum)
    setEvalCOs(prev => [...prev, { componentKey: compKey, evaluationNumber: newNum, co: '', isActive: true, date: null, useCustomCriteria: false, rubricCriteria: [] }])
  }

  const removeLastSession = compKey => {
    const comp = getComp(compKey)
    if (!comp || comp.numEvaluations <= 1) return
    const removing = comp.numEvaluations
    updateComp(compKey, 'numEvaluations', removing - 1)
    setEvalCOs(prev => prev.filter(e => !(e.componentKey === compKey && e.evaluationNumber === removing)))
  }

  const handleSave = async () => {
    setError(''); setSuccess(''); setSaving(true)
    try {
      const enabledSum = (config.components || []).filter(c => c.isEnabled).reduce((s, c) => s + (Number(c.maxMarks) || 0), 0)
      if (Math.abs(enabledSum - 100) > 0.01) {
        setError('Enabled components must sum to 100. Current: ' + enabledSum)
        setSaving(false); return
      }
      await apiService.saveLabConfig(offering._id, { components: config.components, totalMarks: 100 })
      await apiService.saveLabEvaluationCO(offering._id, evalCOs)
      setSuccess('Lab assessment config saved!'); setTimeout(() => setSuccess(''), 3000)
    } catch (err) { setError(err.message || 'Failed to save') }
    finally { setSaving(false) }
  }

  // ── Full-page Question Paper Editor (like theory assessments) ──────────────
  if (openQP) {
    // Build a fake assessment object compatible with QuestionPaperEditor
    const compMeta = COMPONENT_META[openQP.key] || {}
    const compCfg  = getComp ? getComp(openQP.key) : null
    const fakeAssessment = {
      _id:       openQP.key + (openQP.evalNum ? '_eval' + openQP.evalNum : '') + '_' + (offering?._id || 'lab'),
      name:      compMeta.fullLabel + (openQP.evalNum ? ' — Evaluation #' + openQP.evalNum : ''),
      type:      openQP.key === 'viva' ? 'viva' : openQP.key === 'labFinal' ? 'labFinal' : openQP.key === 'midQuiz' ? 'midQuiz' : 'labReport',
      totalMarks: compCfg?.maxMarks || 0,
      maxMarks:   compCfg?.maxMarks || 0,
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
          {error && <span className="flex items-center gap-1 text-xs text-red-600 font-medium"><AlertCircle size={13}/>{error}</span>}
          {success && <span className="flex items-center gap-1 text-xs text-green-600 font-medium"><CheckCircle2 size={13}/>{success}</span>}
          <button onClick={handleSave} disabled={saving || !sumOk}
            className="flex items-center gap-2 px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-xl font-bold text-sm shadow-md transition-all active:scale-95 cursor-pointer">
            {saving ? <Loader2 size={15} className="animate-spin"/> : <Save size={15}/>}
            {saving ? 'Saving...' : 'Save Config'}
          </button>
        </div>
      </div>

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

          return (
            <div key={key} className={'bg-white rounded-2xl shadow-md border flex flex-col overflow-hidden transition-shadow hover:shadow-lg ' + (comp.isEnabled ? cls.border : 'border-gray-200')}>

              {/* Card Header */}
              <div className={'p-4 flex items-center justify-between gap-2 ' + (comp.isEnabled ? cls.bg : 'bg-gray-50/60')}>
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div className={'p-2 rounded-xl flex-shrink-0 ' + (comp.isEnabled ? cls.badgeBg : 'bg-gray-200')}>
                    <Icon size={18} className={comp.isEnabled ? cls.text : 'text-gray-400'} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={'font-extrabold text-sm ' + (comp.isEnabled ? cls.text : 'text-gray-400')}>{meta.fullLabel}</span>
                      {meta.multiEval && comp.isEnabled && (
                        <span className={'text-[10px] font-bold px-1.5 py-0.5 rounded-full ' + cls.badgeBg + ' ' + cls.text}>Multi-Eval</span>
                      )}
                    </div>
                    <p className="text-[11px] text-gray-500 mt-0.5 truncate">{meta.desc}</p>
                  </div>
                </div>
                <Toggle checked={comp.isEnabled} onChange={v => updateComp(key, 'isEnabled', v)} togBg={cls.togBg} />
              </div>

              {/* Card Body */}
              {comp.isEnabled && (
                <div className="p-4 flex flex-col gap-3 flex-1">

                  {/* Marks + sessions + CO row */}
                  <div className="flex items-center gap-3 flex-wrap">
                    <div className="flex items-center gap-2">
                      <label className="text-xs text-gray-500 font-semibold">Max Marks</label>
                      <input type="number" min="0" max="100" value={comp.maxMarks}
                        onChange={e => updateComp(key, 'maxMarks', Number(e.target.value))}
                        className={'w-16 px-2 py-1.5 text-sm font-extrabold border rounded-lg text-center focus:outline-none focus:ring-2 ' + cls.border + ' ' + cls.ring} />
                    </div>

                    {meta.multiEval && (
                      <div className="flex items-center gap-1.5">
                        <label className="text-xs text-gray-500 font-semibold">Sessions</label>
                        <div className="flex items-center border border-gray-200 rounded-lg overflow-hidden">
                          <button onClick={() => removeLastSession(key)} className="px-2 py-1.5 hover:bg-gray-100 text-gray-500 transition-colors cursor-pointer"><X size={11}/></button>
                          <span className="px-3 py-1.5 text-sm font-extrabold text-gray-800 border-x border-gray-200">{numEvals}</span>
                          <button onClick={() => addEvaluationSession(key)} className={'px-2 py-1.5 hover:bg-gray-100 transition-colors cursor-pointer ' + cls.text}><Plus size={11}/></button>
                        </div>
                        {perEvalMax && <span className="text-[11px] text-gray-400">({perEvalMax}/ea)</span>}
                      </div>
                    )}

                    {!meta.multiEval && key !== 'attendance' && (
                      <div className="flex items-center gap-2">
                        <label className="text-xs text-gray-500 font-semibold">CO</label>
                        <select value={comp.co || ''} onChange={e => updateComp(key, 'co', e.target.value)}
                          className={'text-xs font-bold border rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 ' + cls.border + ' ' + cls.ring}>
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
                        <span className="text-xs font-bold text-gray-700">Default Rubric Criteria</span>
                        <button onClick={() => addRubricCrit(key)}
                          className={'text-[10px] font-bold px-2 py-1 rounded-lg flex items-center gap-1 cursor-pointer ' + cls.badgeBg + ' ' + cls.text}>
                          <Plus size={10}/> Add
                        </button>
                      </div>
                      {(comp.rubricCriteria || []).length === 0 && (
                        <button onClick={() => updateComp(key, 'rubricCriteria', [...DEFAULT_CRITERIA])}
                          className="w-full text-xs text-gray-400 hover:text-indigo-600 py-1.5 border border-dashed border-gray-200 rounded-lg transition-colors cursor-pointer">
                          + Load default criteria (40/30/30)
                        </button>
                      )}
                      {(comp.rubricCriteria || []).map((cr, ci) => (
                        <div key={ci} className="flex items-center gap-2 bg-white rounded-lg p-2 border border-gray-100">
                          <input type="text" value={cr.name} placeholder="Criterion"
                            onChange={e => updateRubricCrit(key, ci, 'name', e.target.value)}
                            className="flex-1 px-2 py-1 text-xs font-semibold border border-gray-200 rounded focus:outline-none focus:ring-1 focus:ring-indigo-200"/>
                          <input type="number" min="0" max="100" value={cr.weight}
                            onChange={e => updateRubricCrit(key, ci, 'weight', Number(e.target.value))}
                            className="w-12 px-1 py-1 text-xs font-bold border border-gray-200 rounded text-center focus:outline-none"/>
                          <span className="text-[10px] text-gray-400">%</span>
                          <input type="number" min="0" max="100" value={cr.maxScore}
                            onChange={e => updateRubricCrit(key, ci, 'maxScore', Number(e.target.value))}
                            className="w-12 px-1 py-1 text-xs font-bold border border-gray-200 rounded text-center focus:outline-none"/>
                          <span className="text-[10px] text-gray-400">pts</span>
                          <button onClick={() => removeRubricCrit(key, ci)} className="text-red-400 hover:text-red-600 p-1 rounded cursor-pointer">
                            <Trash2 size={11}/>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Action buttons */}
                  <div className="flex items-center gap-2 mt-auto pt-2 flex-wrap border-t border-gray-100">
                    {meta.hasQP && (
                      <button onClick={() => handleOpenQP(key, null)}
                        className={'flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors hover:opacity-80 cursor-pointer ' + cls.border + ' ' + cls.text + ' ' + cls.bg}>
                        <FileText size={13}/>
                        {key === 'viva' ? 'Question Bank' : 'Open Q.Paper'}
                      </button>
                    )}
                    {meta.multiEval && (
                      <button onClick={() => setModalEvalKey(key)}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border border-gray-200 text-gray-700 bg-gray-50 hover:bg-gray-100 transition-colors cursor-pointer">
                        <Calendar size={13}/>
                        CO Mapping
                      </button>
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

        return (
          <div className="space-y-6">
            {/* Row 1: Continuous Performance Evaluation & Lab Report (2 wider columns) */}
            <div>
              <div className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-indigo-500"></span> Primary Multi-Evaluation Components
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {['cpe', 'labReport'].map(renderCard)}
              </div>
            </div>

            {/* Row 2: Lab Final, Mid/Quiz, Viva-Voce (3 columns) */}
            <div>
              <div className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-500"></span> Exams &amp; Oral Assessments
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {['labFinal', 'midQuiz', 'viva'].map(renderCard)}
              </div>
            </div>

            {/* Row 3: Attendance, Assignment, Project (3 columns) */}
            <div>
              <div className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span> Continuous &amp; Project Components
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {['attendance', 'assignment', 'project'].map(renderCard)}
              </div>
            </div>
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
              onClick={handleSaveAndCloseModal}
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
                          {numEvals} Sessions Total
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5">Configure date, mapped CO, active status, rubrics, and question papers for each session</p>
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
                      onClick={handleSaveAndCloseModal}
                      className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-white rounded-xl transition-all cursor-pointer ml-1"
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
                              onClick={() => updateEvalCO(key, n, 'useCustomCriteria', !ec.useCustomCriteria)}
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
                              onChange={e => updateEvalCO(key, n, 'isActive', e.target.checked)}
                              className="rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                            />
                            <span className="text-xs font-bold">{isActive ? 'Active' : 'Inactive'}</span>
                          </label>
                        </div>

                        {/* Custom Rubrics Section */}
                        {isRubric && ec.useCustomCriteria && (
                          <div className="mt-3 pt-3 border-t border-gray-100 space-y-2 bg-gray-50/70 p-3 rounded-xl border border-gray-200/60">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-xs font-bold text-gray-700">Custom Criteria for {label}</span>
                              {(ec.rubricCriteria || []).length === 0 && (
                                <button
                                  type="button"
                                  onClick={() => updateEvalCO(key, n, 'rubricCriteria', [...DEFAULT_CRITERIA])}
                                  className="text-xs text-teal-600 hover:text-teal-700 font-semibold border border-dashed border-teal-300 rounded-lg px-2.5 py-1 bg-white hover:bg-teal-50 transition-colors cursor-pointer"
                                >
                                  + Load default criteria (40% / 30% / 30%)
                                </button>
                              )}
                            </div>
                            {(ec.rubricCriteria || []).map((cr, ci) => (
                              <div key={ci} className="flex items-center gap-2 bg-white border border-gray-200 rounded-lg p-2 shadow-xs">
                                <input
                                  type="text"
                                  value={cr.name}
                                  placeholder="Criterion name"
                                  onChange={e => {
                                    const u = [...(ec.rubricCriteria || [])];
                                    u[ci] = { ...u[ci], name: e.target.value };
                                    updateEvalCO(key, n, 'rubricCriteria', u);
                                  }}
                                  className="flex-1 px-2 py-1 text-xs font-semibold border border-gray-200 rounded focus:outline-none"
                                />
                                <input
                                  type="number"
                                  min="0"
                                  max="100"
                                  value={cr.weight}
                                  onChange={e => {
                                    const u = [...(ec.rubricCriteria || [])];
                                    u[ci] = { ...u[ci], weight: Number(e.target.value) };
                                    updateEvalCO(key, n, 'rubricCriteria', u);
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
                                    const u = [...(ec.rubricCriteria || [])];
                                    u[ci] = { ...u[ci], maxScore: Number(e.target.value) };
                                    updateEvalCO(key, n, 'rubricCriteria', u);
                                  }}
                                  className="w-14 px-1 py-1 text-xs font-bold border border-gray-200 rounded text-center focus:outline-none"
                                />
                                <span className="text-xs text-gray-400 font-semibold">pts</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const u = (ec.rubricCriteria || []).filter((_, i) => i !== ci);
                                    updateEvalCO(key, n, 'rubricCriteria', u);
                                  }}
                                  className="text-red-400 hover:text-red-600 p-1 rounded cursor-pointer"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            ))}
                            <button
                              type="button"
                              onClick={() => {
                                const u = [...(ec.rubricCriteria || []), { name: 'New Criterion', weight: 10, maxScore: 2 }];
                                updateEvalCO(key, n, 'rubricCriteria', u);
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
                <div className="px-6 py-3.5 bg-gray-50 border-t border-gray-200 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => addEvaluationSession(key)}
                      className={'text-xs font-bold flex items-center gap-1.5 px-3.5 py-2 rounded-xl border transition-colors cursor-pointer ' + cls.border + ' ' + cls.text + ' ' + cls.bg}
                    >
                      <Plus size={13}/> Add Session
                    </button>
                    {numEvals > 1 && (
                      <button
                        type="button"
                        onClick={() => removeLastSession(key)}
                        className="text-xs font-bold text-red-600 hover:text-red-800 flex items-center gap-1 px-3.5 py-2 rounded-xl border border-red-200 hover:bg-red-50 transition-colors cursor-pointer"
                      >
                        <X size={13}/> Remove Last
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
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
            </div>
          )
        })(),
        document.body
      )}
    </div>
  )
}
