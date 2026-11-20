import { useState, useEffect, useRef } from 'react'
import { apiService } from '../../services/apiService'
import {
  Save, Loader2, AlertCircle, CheckCircle2, Plus, Trash2,
  ChevronDown, ChevronUp, FileText, Hash, Award, BookOpen, X
} from 'lucide-react'

/**
 * LabQuestionPaper
 * A lab-specific question/bank editor.
 * - For CPE, Lab Report, Lab Final, Mid/Quiz, Assignment, Project: simple question list with marks + CO
 * - For Viva: teacher-only question bank (notes, CO per question)
 */
export default function LabQuestionPaper({ offering, componentKey, evalNum, isVivaBank = false, availableCOs = [], onClose }) {
  const [questions, setQuestions] = useState([])
  const [meta, setMeta]           = useState({ title: '', duration: '', totalMarks: '', date: '' })
  const [loading, setLoading]     = useState(true)
  const [saving, setSaving]       = useState(false)
  const [error, setError]         = useState('')
  const [success, setSuccess]     = useState('')

  const compLabel = {
    cpe: 'CPE',
    labReport: 'Lab Report',
    labFinal: 'Lab Final Exam',
    midTerm: 'Mid Term Exam',
    quiz: 'Quiz Test',
    viva: 'Viva-Voce',
    presentation: 'Presentation',
    assignment: 'Assignment',
    project: 'Project / Thesis',
    projectReport: 'Project / Thesis Report'
  }[componentKey] || componentKey

  useEffect(() => { if (offering?._id) loadQP() }, [offering?._id, componentKey, evalNum])

  const loadQP = async () => {
    setLoading(true); setError('')
    try {
      const res = await apiService.getLabQuestionPaper(offering._id, componentKey, evalNum)
      const defaultDur = componentKey === 'quiz' ? '20 Minutes' : componentKey === 'labFinal' ? '3 Hours' : (componentKey === 'midTerm' || componentKey === 'midQuiz') ? '1 Hour 30 Minutes' : ''
      if (res.qp) {
        setMeta(res.qp.meta || { title: '', duration: defaultDur, totalMarks: '', date: '' })
        setQuestions(res.qp.questions || [])
      } else {
        setMeta({ title: '', duration: defaultDur, totalMarks: '', date: '' })
        setQuestions([])
      }
    } catch (err) {
      // 404 means no QP yet — that's fine
      const defaultDur = componentKey === 'quiz' ? '20 Minutes' : componentKey === 'labFinal' ? '3 Hours' : (componentKey === 'midTerm' || componentKey === 'midQuiz') ? '1 Hour 30 Minutes' : ''
      setMeta({ title: '', duration: defaultDur, totalMarks: '', date: '' })
      setQuestions([])
    } finally { setLoading(false) }
  }

  const addQuestion = () => {
    setQuestions(prev => [...prev, {
      id: Date.now(),
      text: '',
      marks: '',
      co: '',
      note: '',
    }])
  }

  const updateQ = (id, field, value) =>
    setQuestions(prev => prev.map(q => q.id === id ? { ...q, [field]: value } : q))

  const removeQ = id => setQuestions(prev => prev.filter(q => q.id !== id))

  const handleSave = async () => {
    setError(''); setSuccess(''); setSaving(true)
    try {
      await apiService.saveLabQuestionPaper(offering._id, componentKey, evalNum, { meta, questions })
      setSuccess('Saved!'); setTimeout(() => setSuccess(''), 2500)
    } catch (err) { setError(err.message || 'Failed to save') }
    finally { setSaving(false) }
  }

  const totalQMarks = questions.reduce((s, q) => s + (Number(q.marks) || 0), 0)

  if (loading) return (
    <div className="flex flex-col items-center justify-center py-12 gap-3">
      <Loader2 size={30} className="animate-spin text-indigo-500"/>
      <span className="text-gray-500 text-sm">Loading...</span>
    </div>
  )

  return (
    <div className="space-y-5">
      {/* Meta info */}
      {!isVivaBank && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="col-span-2">
            <label className="text-xs text-gray-500 font-semibold block mb-1">Paper Title / Exam Name</label>
            <input type="text" value={meta.title} onChange={e => setMeta(m => ({ ...m, title: e.target.value }))}
              placeholder={`e.g., ${compLabel} Evaluation${evalNum ? ' #' + evalNum : ''}`}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-300"/>
          </div>
          <div>
            <label className="text-xs text-gray-500 font-semibold block mb-1">Date</label>
            <input type="date" value={meta.date} onChange={e => setMeta(m => ({ ...m, date: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-300"/>
          </div>
          <div>
            <label className="text-xs text-gray-500 font-semibold block mb-1">Duration</label>
            <input type="text" value={meta.duration} onChange={e => setMeta(m => ({ ...m, duration: e.target.value }))}
              placeholder="e.g., 1 Hour"
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-300"/>
          </div>
        </div>
      )}

      {isVivaBank && (
        <div className="bg-purple-50 border border-purple-200 rounded-xl p-4 text-sm text-purple-800">
          <p className="font-bold mb-1">📋 Teacher Question Bank — Viva-Voce</p>
          <p className="text-xs text-purple-600">These questions are <strong>teacher-only</strong> reference notes. Students won't see them. Add questions you plan to ask during the viva.</p>
        </div>
      )}

      {/* Questions list */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-sm font-extrabold text-gray-800">{isVivaBank ? 'Question Bank' : 'Questions'}</span>
            <span className="text-xs text-gray-400 font-medium">({questions.length} questions{!isVivaBank ? `, Total: ${totalQMarks} marks` : ''})</span>
          </div>
          <button onClick={addQuestion}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow transition-all active:scale-95">
            <Plus size={13}/> Add Question
          </button>
        </div>

        {questions.length === 0 && (
          <div className="border-2 border-dashed border-gray-200 rounded-xl p-8 text-center">
            <FileText size={30} className="mx-auto text-gray-300 mb-2"/>
            <p className="text-gray-400 text-sm font-medium">No questions yet</p>
            <button onClick={addQuestion} className="mt-3 text-indigo-600 hover:underline text-sm font-semibold">+ Add First Question</button>
          </div>
        )}

        {questions.map((q, qi) => (
          <div key={q.id} className="bg-white border border-gray-200 rounded-xl p-4 space-y-2 shadow-sm">
            <div className="flex items-start gap-2">
              <span className="text-xs font-extrabold text-gray-400 mt-2 w-5 flex-shrink-0 text-right">{qi + 1}.</span>
              <textarea value={q.text} onChange={e => updateQ(q.id, 'text', e.target.value)}
                placeholder={isVivaBank ? 'Enter viva question...' : 'Enter question text...'}
                rows={2}
                className="flex-1 px-3 py-2 text-sm border border-gray-200 rounded-xl resize-none focus:outline-none focus:ring-2 focus:ring-indigo-300"/>
              <button onClick={() => removeQ(q.id)} className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors mt-0.5 flex-shrink-0">
                <Trash2 size={14}/>
              </button>
            </div>

            <div className="flex items-center gap-3 pl-7 flex-wrap">
              {!isVivaBank && (
                <div className="flex items-center gap-1.5">
                  <label className="text-xs text-gray-500 font-semibold">Marks</label>
                  <input type="number" min="0" value={q.marks} onChange={e => updateQ(q.id, 'marks', e.target.value)}
                    placeholder="0"
                    className="w-16 px-2 py-1 text-xs font-bold border border-gray-200 rounded-lg text-center focus:outline-none focus:ring-1 focus:ring-indigo-300"/>
                </div>
              )}
              <div className="flex items-center gap-1.5">
                <label className="text-xs text-gray-500 font-semibold">CO</label>
                <select value={q.co || ''} onChange={e => updateQ(q.id, 'co', e.target.value)}
                  className="text-xs font-bold border border-gray-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-indigo-300">
                  <option value="">— None —</option>
                  {availableCOs.map(co => <option key={co} value={co}>{co}</option>)}
                </select>
              </div>
              {isVivaBank && (
                <div className="flex items-center gap-1.5 flex-1">
                  <label className="text-xs text-gray-500 font-semibold">Note</label>
                  <input type="text" value={q.note || ''} onChange={e => updateQ(q.id, 'note', e.target.value)}
                    placeholder="Expected answer / hint..."
                    className="flex-1 px-2 py-1 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-purple-300"/>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between pt-2 border-t border-gray-100">
        <div className="flex items-center gap-2">
          {error && <span className="flex items-center gap-1 text-xs text-red-600 font-medium"><AlertCircle size={12}/>{error}</span>}
          {success && <span className="flex items-center gap-1 text-xs text-green-600 font-medium"><CheckCircle2 size={12}/>{success}</span>}
        </div>
        <div className="flex items-center gap-2">
          <button onClick={onClose} className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-xl border border-gray-200 transition-colors">
            Close
          </button>
          <button onClick={handleSave} disabled={saving}
            className="flex items-center gap-2 px-5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl font-bold text-sm shadow transition-all active:scale-95">
            {saving ? <Loader2 size={14} className="animate-spin"/> : <Save size={14}/>}
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  )
}
