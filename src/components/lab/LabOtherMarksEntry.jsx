import { useState, useEffect, useMemo } from 'react'
import { apiService } from '../../services/apiService'
import { Save, Loader2, AlertCircle, CheckCircle2, AlertTriangle } from 'lucide-react'

const SIMPLE_COMPONENTS = [
  'labFinal', 'midTerm', 'quiz', 'viva', 'presentation',
  'attendance', 'assignment', 'project', 'projectReport', 'midQuiz'
]

export default function LabOtherMarksEntry({ offering, students = [], initialComponentKey = '', onMarksSaved }) {
  const [config, setConfig] = useState(null)
  const [marks, setMarks] = useState({}) // { [compKey]: { [studentId]: { score: number|string, isAbsent: boolean } } }
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [localStudents, setLocalStudents] = useState([])
  const [selectedCompKey, setSelectedCompKey] = useState('')
  const [restoredDraftInfo, setRestoredDraftInfo] = useState(null)

  const effectiveStudents = useMemo(() => {
    return (students && students.length > 0) ? students : localStudents
  }, [students, localStudents])

  useEffect(() => {
    if (initialComponentKey) {
      setSelectedCompKey(initialComponentKey)
    }
  }, [initialComponentKey])

  useEffect(() => {
    if (offering?._id) loadAll()
  }, [offering?._id])

  const loadAll = async () => {
    setLoading(true)
    setError('')
    try {
      const [configData, marksData] = await Promise.all([
        apiService.getLabConfig(offering._id),
        apiService.getLabMarks(offering._id),
      ])
      const cfg = configData.config
      setConfig(cfg)

      // Fetch students if not provided via prop
      if (!students || students.length === 0) {
        try {
          const stuData = await apiService.getTeacherStudents(offering._id)
          setLocalStudents(stuData.students || [])
        } catch (e) {
          console.warn('Could not fetch students for lab component marks:', e.message)
        }
      } else {
        setLocalStudents([])
      }

      // Determine enabled simple components
      const enabledSimple = (cfg?.components || []).filter(c => SIMPLE_COMPONENTS.includes(c.key) && c.isEnabled)
      const initialCompKey = initialComponentKey && enabledSimple.some(c => c.key === initialComponentKey)
        ? initialComponentKey
        : (enabledSimple[0]?.key || SIMPLE_COMPONENTS[0])
      setSelectedCompKey(prev => prev && enabledSimple.some(c => c.key === prev) ? prev : initialCompKey)

      // Parse backend marks
      const lookup = {}
      SIMPLE_COMPONENTS.forEach(k => { lookup[k] = {} })
      ;(marksData.marks || []).forEach(m => {
        const sid = m.student?._id || m.student?.studentId || m.student
        ;(m.componentScores || []).forEach(cs => {
          if (SIMPLE_COMPONENTS.includes(cs.componentKey)) {
            if (!lookup[cs.componentKey]) lookup[cs.componentKey] = {}
            const compCfg = (cfg?.components || []).find(c => c.key === cs.componentKey)
            const compMax = compCfg?.maxMarks !== undefined ? compCfg.maxMarks : 100
            const isAbs = Boolean(cs.isAbsent)
            let scoreVal = ''
            if (isAbs) {
              scoreVal = 'A'
            } else if (cs.directScore !== null && cs.directScore !== undefined && cs.directScore !== '') {
              scoreVal = Math.min(compMax, Math.max(0, Number(cs.directScore) || 0))
            }
            lookup[cs.componentKey][sid] = {
              score: scoreVal,
              isAbsent: isAbs
            }
          }
        })
      })

      // Check localStorage draft for the active component
      const draftKey = `obe_lab_marks_draft_${offering._id}_${initialCompKey}`
      const savedDraftStr = localStorage.getItem(draftKey)
      if (savedDraftStr) {
        try {
          const parsedDraft = JSON.parse(savedDraftStr)
          if (parsedDraft?.marks && typeof parsedDraft.marks === 'object') {
            const draftCompCfg = (cfg?.components || []).find(c => c.key === initialCompKey)
            const draftCompMax = draftCompCfg?.maxMarks !== undefined ? draftCompCfg.maxMarks : 100
            const sanitizedDraftMarks = {}
            Object.entries(parsedDraft.marks).forEach(([sId, mObj]) => {
              if (mObj && typeof mObj === 'object') {
                let sc = mObj.score
                if (!mObj.isAbsent && sc !== '' && sc !== null && sc !== undefined) {
                  sc = Math.min(draftCompMax, Math.max(0, Number(sc) || 0))
                }
                sanitizedDraftMarks[sId] = { ...mObj, score: sc }
              }
            })
            lookup[initialCompKey] = { ...lookup[initialCompKey], ...sanitizedDraftMarks }
            setRestoredDraftInfo({
              compKey: initialCompKey,
              timestamp: parsedDraft.timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            })
          }
        } catch (e) {
          console.warn('Failed to parse draft for lab component marks:', e)
        }
      }

      setMarks(lookup)
    } catch (err) {
      setError(err.message || 'Failed to load component marks')
    } finally {
      setLoading(false)
    }
  }

  // Handle assessment selection change
  const handleComponentChange = (newKey) => {
    setSelectedCompKey(newKey)
    setError('')
    setSuccess('')

    // Check localStorage draft for the newly selected component
    const draftKey = `obe_lab_marks_draft_${offering._id}_${newKey}`
    const savedDraftStr = localStorage.getItem(draftKey)
    if (savedDraftStr) {
      try {
        const parsedDraft = JSON.parse(savedDraftStr)
        if (parsedDraft?.marks && typeof parsedDraft.marks === 'object') {
          const activeCfg = (config?.components || []).find(c => c.key === newKey)
          const compMax = activeCfg?.maxMarks !== undefined ? activeCfg.maxMarks : 100
          const sanitizedDraft = {}
          Object.entries(parsedDraft.marks).forEach(([sId, mObj]) => {
            if (mObj && typeof mObj === 'object') {
              let sc = mObj.score
              if (!mObj.isAbsent && sc !== '' && sc !== null && sc !== undefined) {
                sc = Math.min(compMax, Math.max(0, Number(sc) || 0))
              }
              sanitizedDraft[sId] = { ...mObj, score: sc }
            }
          })
          setMarks(prev => ({
            ...prev,
            [newKey]: { ...(prev[newKey] || {}), ...sanitizedDraft }
          }))
          setRestoredDraftInfo({
            compKey: newKey,
            timestamp: parsedDraft.timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          })
          return
        }
      } catch (e) {
        console.warn('Draft parse error on change:', e)
      }
    }
    setRestoredDraftInfo(null)
  }

  // Discard draft for current component
  const handleDiscardDraft = () => {
    if (!selectedCompKey) return
    const draftKey = `obe_lab_marks_draft_${offering._id}_${selectedCompKey}`
    localStorage.removeItem(draftKey)
    setRestoredDraftInfo(null)
    loadAll()
  }

  // Save to draft in localStorage
  const saveToDraftStorage = (compKey, updatedCompMarks) => {
    try {
      const draftKey = `obe_lab_marks_draft_${offering._id}_${compKey}`
      localStorage.setItem(draftKey, JSON.stringify({
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        marks: updatedCompMarks
      }))
    } catch (e) {
      console.warn('Could not save draft to localStorage:', e)
    }
  }

  // Update mark for a single student with STRICT max validation
  const updateMark = (studentId, rawValue, maxMarks) => {
    const trimmed = String(rawValue).trim()
    const isAbs = trimmed.toUpperCase() === 'A'

    if (isAbs) {
      setMarks(prev => {
        const currentCompMarks = prev[selectedCompKey] || {}
        const updatedCompMarks = {
          ...currentCompMarks,
          [studentId]: {
            score: 'A',
            isAbsent: true
          }
        }
        saveToDraftStorage(selectedCompKey, updatedCompMarks)
        return {
          ...prev,
          [selectedCompKey]: updatedCompMarks
        }
      })
      return
    }

    if (trimmed === '') {
      setMarks(prev => {
        const currentCompMarks = prev[selectedCompKey] || {}
        const updatedCompMarks = {
          ...currentCompMarks,
          [studentId]: {
            score: '',
            isAbsent: false
          }
        }
        saveToDraftStorage(selectedCompKey, updatedCompMarks)
        return {
          ...prev,
          [selectedCompKey]: updatedCompMarks
        }
      })
      return
    }

    // Only allow valid decimal digits
    if (!/^\d*\.?\d*$/.test(trimmed)) return

    // Strip leading zeroes e.g. "015" -> "15" (keep "0" or "0.5")
    let cleaned = trimmed
    if (cleaned.length > 1 && cleaned.startsWith('0') && !cleaned.startsWith('0.')) {
      cleaned = cleaned.replace(/^0+/, '') || '0'
    }

    const num = Number(cleaned)
    if (isNaN(num)) return
    if (num < 0 || num > maxMarks) {
      // STRICT VALIDATION: do not allow entering or displaying greater than maxMarks!
      return
    }

    const finalScore = String(cleaned).endsWith('.') ? cleaned : num

    setMarks(prev => {
      const currentCompMarks = prev[selectedCompKey] || {}
      const updatedCompMarks = {
        ...currentCompMarks,
        [studentId]: {
          score: finalScore,
          isAbsent: false
        }
      }
      saveToDraftStorage(selectedCompKey, updatedCompMarks)
      return {
        ...prev,
        [selectedCompKey]: updatedCompMarks
      }
    })
  }

  // Save current assessment marks to backend
  const handleSave = async () => {
    setError('')
    setSuccess('')
    setSaving(true)
    try {
      const compConfig = (config?.components || []).find(c => c.key === selectedCompKey)
      const maxMarks = compConfig?.maxMarks || 100

      const currentCompMarks = marks[selectedCompKey] || {}
      const marksData = effectiveStudents.map(student => {
        const sid = student._id || student.studentId || student.id
        const item = currentCompMarks[sid]
        const isAbsent = item?.isAbsent || String(item?.score).trim().toUpperCase() === 'A'
        let directScore = null
        if (isAbsent) {
          directScore = 0
        } else if (item?.score !== '' && item?.score !== null && item?.score !== undefined) {
          const num = Number(item.score)
          directScore = isNaN(num) ? null : Math.min(Math.max(num, 0), maxMarks)
        }

        return {
          studentId: sid,
          directScore,
          isAbsent
        }
      })

      await apiService.saveLabMarks(offering._id, selectedCompKey, marksData)

      // Clear draft upon successful save
      const draftKey = `obe_lab_marks_draft_${offering._id}_${selectedCompKey}`
      localStorage.removeItem(draftKey)
      setRestoredDraftInfo(null)

      setSuccess(`Marks saved for ${compConfig?.name || selectedCompKey}!`)
      setTimeout(() => setSuccess(''), 3500)
      if (onMarksSaved) onMarksSaved()
    } catch (err) {
      setError(err.message || 'Failed to save marks')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="bg-white rounded-2xl shadow-md border p-12 flex flex-col items-center justify-center gap-4">
        <Loader2 className="animate-spin text-emerald-700" size={36} />
        <p className="text-gray-500 font-semibold">Loading Component Marks...</p>
      </div>
    )
  }

  const enabledSimple = (config?.components || []).filter(c => SIMPLE_COMPONENTS.includes(c.key) && c.isEnabled)

  if (enabledSimple.length === 0) {
    return (
      <div className="bg-white rounded-2xl shadow-md border border-gray-150 p-10 flex flex-col items-center justify-center gap-3 text-center">
        <AlertCircle size={36} className="text-emerald-600" />
        <h3 className="text-base font-bold text-gray-800">No Component Marks Configured</h3>
        <p className="text-xs text-gray-500 max-w-md">
          Simple components (such as Lab Final Exam, Mid Term / Quiz, Viva-Voce, Attendance) are currently disabled.
          You can enable them anytime in the <strong>Lab Assessments</strong> tab.
        </p>
      </div>
    )
  }

  const selectedComp = enabledSimple.find(c => c.key === selectedCompKey) || enabledSimple[0]
  const currentCompMarks = marks[selectedComp.key] || {}

  // Calculate entered count
  const enteredCount = effectiveStudents.filter(student => {
    const sid = student._id || student.studentId || student.id
    const item = currentCompMarks[sid]
    if (!item) return false
    if (item.isAbsent) return true
    return item.score !== '' && item.score !== null && item.score !== undefined
  }).length

  const isFullyEntered = effectiveStudents.length > 0 && enteredCount === effectiveStudents.length

  return (
    <div className="bg-white rounded-2xl shadow-md border border-gray-150 p-6 space-y-6">
      {/* Top Header Card */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b pb-4">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h3 className="text-lg font-extrabold text-gray-800">Component Marks Spreadsheet</h3>
            <span
              className={`text-xs px-2.5 py-0.5 rounded-full font-bold border transition-colors ${
                isFullyEntered
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
            >
              {isFullyEntered ? '✓ Fully Entered' : `⚠️ Entered: ${enteredCount}/${effectiveStudents.length} Students`}
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-1 font-semibold">
            Spreadsheet-style entry for individual lab components. Total calculates dynamically on the fly.
          </p>
        </div>

        {/* Selected Assessment Dropdown */}
        <div className="flex items-center gap-2 flex-wrap">
          <label className="text-xs font-bold text-gray-700 whitespace-nowrap">Selected Assessment:</label>
          <select
            value={selectedComp.key}
            onChange={(e) => handleComponentChange(e.target.value)}
            className="border border-gray-300 px-3 py-1.5 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-gray-50/50 font-semibold text-sm"
          >
            {enabledSimple.map(comp => (
              <option key={comp.key} value={comp.key}>
                {comp.name} ({comp.maxMarks} Marks{comp.co ? ` • ${comp.co}` : ''})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Draft Restored Banner */}
      {restoredDraftInfo && restoredDraftInfo.compKey === selectedComp.key && (
        <div className="bg-amber-50/90 border border-amber-200 rounded-xl px-3 py-1.5 flex items-center justify-between gap-3 text-amber-900 text-xs font-medium shadow-xs max-w-md">
          <div className="flex items-center gap-1.5 truncate">
            <AlertTriangle size={14} className="text-amber-600 shrink-0" />
            <span className="truncate">Restored draft marks ({restoredDraftInfo.timestamp})</span>
          </div>
          <button
            onClick={handleDiscardDraft}
            className="text-[11px] bg-amber-200/70 hover:bg-amber-300 px-2 py-0.5 rounded text-amber-900 font-semibold transition-colors shrink-0"
          >
            Discard Draft
          </button>
        </div>
      )}

      {/* Control Bar: Entry Mode + Save Button */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3 bg-gradient-to-r from-emerald-50 to-green-50 border border-green-200 rounded-xl">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-extrabold text-green-900">Entry Mode:</span>
          <select
            disabled
            value="total"
            className="border border-green-400 bg-white text-green-900 px-3 py-1.5 rounded-lg text-xs font-bold outline-none cursor-default"
          >
            <option value="total">Total Marks (Single Entry)</option>
          </select>
          <span className="text-[11px] text-gray-500 font-medium ml-1">
            Type <kbd className="px-1.5 py-0.5 bg-white border border-gray-300 rounded font-bold text-gray-700 text-[10px]">A</kbd> to mark Absent (0 marks).
          </span>
        </div>
      </div>

      {/* Spreadsheet Table */}
      <div className="overflow-x-auto border border-gray-200 rounded-xl max-h-[550px]">
        <table className="w-full border-collapse text-sm text-left">
          <thead className="bg-green-50/80 sticky top-0 z-10 border-b">
            <tr>
              <th className="px-4 py-3 border-r font-bold text-gray-700 min-w-[140px] text-left">
                Student ID
              </th>
              <th className="px-4 py-3 border-r font-bold text-gray-700 min-w-[200px] text-left">
                Student Name
              </th>
              <th className="px-4 py-3 border-r font-bold text-gray-700 text-center min-w-[140px]">
                <div>Total Marks</div>
                <div className="text-[10px] text-gray-500 font-semibold">
                  Max: {selectedComp.maxMarks} {selectedComp.co ? `• ${selectedComp.co}` : ''}
                </div>
              </th>
              <th className="px-4 py-3 font-bold text-gray-700 text-center min-w-[120px]">
                Entered
              </th>
            </tr>
          </thead>
          <tbody className="divide-y font-semibold text-gray-700">
            {effectiveStudents.map((student, idx) => {
              const sid = student._id || student.studentId || student.id
              const roll = student.studentId || student.id || sid
              const name = student.name || student.fullName || 'Unknown'

              const item = currentCompMarks[sid]
              const isAbsent = Boolean(item?.isAbsent) || String(item?.score).trim().toUpperCase() === 'A'
              const val = isAbsent ? 'A' : (item?.score ?? '')

              let displayStatus = <span className="text-amber-500 font-semibold text-xs">Not Entered</span>
              if (isAbsent) {
                displayStatus = (
                  <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-red-100 text-red-700 border border-red-200">
                    Absent (0)
                  </span>
                )
              } else if (val !== '' && val !== null && val !== undefined) {
                displayStatus = (
                  <span className="font-bold text-emerald-700">
                    {val} / {selectedComp.maxMarks}
                  </span>
                )
              }

              return (
                <tr
                  key={sid}
                  className={`hover:bg-emerald-50/20 transition-colors ${
                    idx % 2 === 0 ? 'bg-white' : 'bg-gray-50/40'
                  }`}
                >
                  <td className="px-4 py-2.5 border-r font-bold text-gray-800 text-xs">
                    {roll}
                  </td>
                  <td className="px-4 py-2.5 border-r font-semibold text-gray-700 text-xs truncate max-w-[220px]">
                    {name}
                  </td>
                  <td className="px-4 py-2 border-r text-center">
                    <input
                      type="text"
                      value={val}
                      onChange={(e) => updateMark(sid, e.target.value, selectedComp.maxMarks)}
                      placeholder="—"
                      className={`w-20 px-2 py-1 text-center text-xs font-bold rounded-lg border outline-none transition-all ${
                        isAbsent
                          ? 'border-red-400 bg-red-50 text-red-600 font-extrabold focus:ring-2 focus:ring-red-400'
                          : 'border-gray-300 bg-white text-gray-800 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500'
                      }`}
                    />
                  </td>
                  <td className="px-4 py-2 text-center text-xs">
                    {displayStatus}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>

        {effectiveStudents.length === 0 && (
          <div className="p-10 text-center text-gray-400 font-medium">
            No students enrolled for this course offering.
          </div>
        )}
      </div>

      {/* Bottom Action Row with Alerts & Save Spreadsheet Marks Button (Exact Theory Style) */}
      <div className="flex items-center justify-between pt-2 flex-wrap gap-3">
        <div className="flex items-center gap-2">
          {error && (
            <span className="flex items-center gap-1 text-xs text-red-600 font-bold bg-red-50 border border-red-200 px-3 py-1.5 rounded-xl">
              <AlertCircle size={14} /> {error}
            </span>
          )}
          {success && (
            <span className="flex items-center gap-1 text-xs text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl">
              <CheckCircle2 size={14} /> {success}
            </span>
          )}
        </div>

        <button
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-2 px-6 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-xl font-bold text-sm shadow-md hover:shadow-lg transition-all active:scale-95 cursor-pointer ml-auto"
        >
          {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
          <span>{saving ? 'Saving...' : 'Save Spreadsheet Marks'}</span>
        </button>
      </div>
    </div>
  )
}
