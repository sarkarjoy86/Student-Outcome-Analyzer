import { useState, useEffect, useMemo } from 'react'
import { apiService } from '../../services/apiService'
import { exportLabMarksheetToExcel } from '../../utils/labMarksheetExcelExporter'
import { 
  Loader2, AlertCircle, RefreshCw, FileDown, Maximize2, Minimize2, 
  ClipboardCheck, Users, CheckCircle2, Award, TrendingUp 
} from 'lucide-react'

const COMPONENT_LABELS = {
  cpe:           'CPE',
  labReport:     'Lab Report',
  labFinal:      'Lab Final',
  midTerm:       'Mid Term',
  quiz:          'Quiz Test',
  viva:          'Viva',
  presentation:  'Presentation',
  attendance:    'Attendance',
  assignment:    'Assignment',
  project:       'Project / Thesis',
  projectReport: 'Project Report',
}

const GRADE_TABLE = [
  { min: 80, grade: 'A+', gp: 4.00 },
  { min: 75, grade: 'A',  gp: 3.75 },
  { min: 70, grade: 'A-', gp: 3.50 },
  { min: 65, grade: 'B+', gp: 3.25 },
  { min: 60, grade: 'B',  gp: 3.00 },
  { min: 55, grade: 'B-', gp: 2.75 },
  { min: 50, grade: 'C+', gp: 2.50 },
  { min: 45, grade: 'C',  gp: 2.25 },
  { min: 40, grade: 'D',  gp: 2.00 },
  { min: 0,  grade: 'F',  gp: 0.00 },
]

function getGrade(total) {
  for (const row of GRADE_TABLE) {
    if (total >= row.min) return row
  }
  return { grade: 'F', gp: 0.00 }
}

export default function LabMarksheet({ offering }) {
  const isIDP = Boolean(
    (offering?.course?.courseCode || '').replace(/\s+/g, '').toUpperCase() === 'CSE301' ||
    (offering?.course?.courseName || '').toLowerCase().includes('integrated design project') ||
    (offering?.course?.courseTitle || '').toLowerCase().includes('integrated design project')
  )

  const [data, setData]             = useState(null)
  const [groups, setGroups]         = useState([])
  const [localStudents, setLocalStudents] = useState([])
  const [loading, setLoading]       = useState(true)
  const [error, setError]           = useState('')
  const [isFullscreen, setIsFullscreen] = useState(false)

  useEffect(() => {
    if (offering?._id) loadMarksheet()
  }, [offering?._id])

  const loadMarksheet = async () => {
    setLoading(true)
    setError('')
    try {
      const [res, groupsRes, stuRes] = await Promise.all([
        apiService.getLabMarksheet(offering._id),
        isIDP ? apiService.getLabGroups(offering._id).catch(() => ({ groups: [] })) : Promise.resolve({ groups: [] }),
        apiService.getTeacherStudents(offering._id).catch(() => ({ students: [] }))
      ])

      let markData = res
      if (!markData?.config) {
        try {
          const cfgRes = await apiService.getLabConfig(offering._id)
          if (cfgRes?.config) {
            markData = { ...res, config: cfgRes.config }
          }
        } catch (e) {
          console.warn('Fallback config fetch error:', e)
        }
      }

      setData(markData)
      if (groupsRes?.groups) setGroups(groupsRes.groups)
      if (stuRes?.students) setLocalStudents(stuRes.students)
    } catch (err) {
      setError(err.message || 'Failed to load marksheet')
    } finally {
      setLoading(false)
    }
  }

  // Build sorted student list and stats
  const { students, enabledComponents, summaryStats } = useMemo(() => {
    if (!data?.config) return { students: [], enabledComponents: [], summaryStats: {} }

    const config = data.config
    const marks = data.marks || []
    const enabled = (config.components || []).filter(c => c.isEnabled)

    // Lookup student ID -> group
    const studentGroupMap = {}
    groups.forEach(g => {
      ;(g.students || []).forEach(st => {
        const id = String(st._id || st.id || st)
        studentGroupMap[id] = g
      })
    })

    const studentMap = {}

    // 1. Populate enrolled students first
    localStudents.forEach(st => {
      const sid = String(st._id || st.id || st.studentId)
      const grp = studentGroupMap[sid]
      studentMap[sid] = {
        name: st.name || st.studentName || 'Unknown',
        roll: st.id || st.studentId || sid,
        groupName: grp?.groupName || '',
        componentScores: {},
        totalMark: 0
      }
    })

    // 2. Overlay student marks from DB
    marks.forEach(m => {
      const student = m.student
      const sid = String(student?._id || student?.studentId || m.student)
      const grp = studentGroupMap[sid] || studentGroupMap[String(student?._id)] || studentGroupMap[String(student?.studentId)]
      if (!studentMap[sid]) {
        studentMap[sid] = { 
          name: student?.name || 'Unknown', 
          roll: student?.studentId || sid, 
          groupName: grp?.groupName || '',
          componentScores: {},
          totalMark: 0
        }
      }
      ;(m.componentScores || []).forEach(cs => {
        studentMap[sid].componentScores[cs.componentKey] = cs.scaledScore || 0
      })
      studentMap[sid].totalMark = m.totalMark || 0
    })

    const studentList = Object.entries(studentMap).sort((a, b) => 
      String(a[1].roll).localeCompare(String(b[1].roll), undefined, { numeric: true })
    )

    // Summary calculations
    const totals = studentList.map(([, s]) => s.totalMark || 0)
    const avgTotal = totals.length > 0 ? (totals.reduce((a, b) => a + b, 0) / totals.length) : 0
    const passed = totals.filter(t => t >= 40).length
    const highest = totals.length > 0 ? Math.max(...totals) : 0
    const lowest = totals.length > 0 ? Math.min(...totals) : 0
    const gps = studentList.map(([, s]) => getGrade(s.totalMark || 0).gp)
    const avgGP = gps.length > 0 ? (gps.reduce((a, b) => a + b, 0) / gps.length) : 0

    // Per-component averages
    const compAverages = {}
    enabled.forEach(comp => {
      const sum = studentList.reduce((acc, [, s]) => acc + (s.componentScores[comp.key] || 0), 0)
      compAverages[comp.key] = studentList.length > 0 ? (sum / studentList.length) : 0
    })

    return {
      students: studentList,
      enabledComponents: enabled,
      summaryStats: {
        avgTotal,
        passed,
        highest,
        lowest,
        avgGP,
        passRate: studentList.length > 0 ? ((passed / studentList.length) * 100) : 0,
        compAverages
      }
    }
  }, [data])

  // Handle Export to Excel
  const handleExportExcel = () => {
    const semName = offering?.semester?.semesterName || offering?.semester?.name || offering?.semester || ''
    const acadYear = offering?.academicYear || offering?.semester?.academicYear || ''
    const fullSemester = (semName && acadYear && !semName.includes(acadYear)) ? `${semName} (${acadYear})` : (semName || acadYear)

    exportLabMarksheetToExcel({
      courseInfo: {
        courseCode: offering?.course?.courseCode,
        courseName: offering?.course?.courseName || offering?.course?.courseTitle,
        batchName: offering?.batch?.name || offering?.batch?.batchName || offering?.batch,
        semesterName: fullSemester,
        sectionName: offering?.section?.name || offering?.section?.sectionName || offering?.section
      },
      students,
      enabledComponents,
      componentLabels: COMPONENT_LABELS,
      summaryStats,
      getGrade
    })
  }

  if (loading) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-emerald-100 p-16 flex flex-col items-center justify-center gap-4">
        <Loader2 size={40} className="animate-spin text-emerald-700" />
        <p className="text-gray-600 font-bold text-sm">Loading Lab Marksheet...</p>
      </div>
    )
  }

  if (error || !data?.config) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-red-200 p-10 flex flex-col items-center gap-3">
        <AlertCircle size={36} className="text-red-500" />
        <p className="text-red-700 font-bold text-sm">{error || 'Lab configuration not found. Please set up lab components first.'}</p>
        <button 
          onClick={loadMarksheet} 
          className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs transition cursor-pointer"
        >
          <RefreshCw size={14} /> Retry
        </button>
      </div>
    )
  }

  // Reusable Table Markup
  const renderTableMarkup = (fullscreenMode = false) => {
    return (
      <div className={`border border-gray-200 rounded-xl bg-white shadow-inner overflow-auto ${fullscreenMode ? 'h-full w-full max-h-full' : 'max-h-[620px]'}`}>
        <table className="w-full border-collapse text-left text-xs" style={{ tableLayout: 'auto' }}>
          <thead className="sticky top-0 z-30">
            {/* TIER 1: Parent Component Category Bar (Green Theme matching Student Table) */}
            <tr className="bg-gradient-to-r from-emerald-900 via-green-800 to-emerald-900 text-white text-xs uppercase font-bold tracking-wider shadow-sm">
              <th
                colSpan={2}
                className="px-3.5 py-3 border border-emerald-950 sticky left-0 bg-emerald-950 z-40 text-left font-bold w-[280px] min-w-[280px]"
              >
                Student Info
              </th>

              <th
                colSpan={enabledComponents.length}
                className="px-3 py-3 border border-emerald-950 bg-emerald-800/95 text-center font-bold tracking-wider"
              >
                Course Assessment Components ({enabledComponents.reduce((acc, c) => acc + (c.maxMarks || 0), 0)} Marks)
              </th>

              <th
                colSpan={3}
                className="px-3.5 py-3 border border-emerald-950 bg-emerald-950 text-center font-bold w-[210px] min-w-[210px] whitespace-nowrap"
              >
                Overall Results
              </th>
            </tr>

            {/* TIER 2: Column Headers Row */}
            <tr className="bg-green-50/90 text-green-950 border-b-2 border-green-800 font-bold text-xs">
              <th className="px-3 py-2.5 border border-green-300 sticky left-0 bg-green-50 z-40 w-[120px] min-w-[120px] font-bold text-green-950">
                Roll ID
              </th>
              <th className="px-3 py-2.5 border border-green-300 sticky left-[120px] bg-green-50 z-40 w-[160px] min-w-[160px] truncate font-bold text-green-950 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.15)]">
                Student Name
              </th>

              {enabledComponents.map(comp => (
                <th
                  key={comp.key}
                  className="px-3 py-2 border border-green-300 text-center bg-green-50/90 min-w-[95px]"
                >
                  <div className="text-xs font-bold text-green-950 tracking-tight whitespace-nowrap">
                    {isIDP ? (comp.key === 'cpe' ? 'Project Proposal' : comp.key === 'labReport' ? 'Term Final Presentation' : comp.name) : (COMPONENT_LABELS[comp.key] || comp.name)}
                  </div>
                  {comp.co && (
                    <div className="text-[10px] font-semibold text-green-700 leading-tight">
                      ({comp.co})
                    </div>
                  )}
                  <div className="text-[9px] font-semibold text-gray-500 whitespace-nowrap mt-0.5">
                    Max: {comp.maxMarks}
                  </div>
                </th>
              ))}

              <th className="px-2.5 py-2.5 border border-green-300 w-[80px] min-w-[75px] bg-emerald-100/90 text-emerald-950 text-center font-bold whitespace-nowrap">
                Total (100)
              </th>
              <th className="px-2 py-2.5 border border-green-300 w-[65px] min-w-[60px] bg-green-100/90 text-green-950 text-center font-bold whitespace-nowrap">
                Grade
              </th>
              <th className="px-2 py-2.5 border border-green-300 w-[65px] min-w-[60px] bg-green-100/90 text-green-950 text-center font-bold whitespace-nowrap">
                GP
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-gray-200">
            {students.map(([sid, s]) => {
              const total = s.totalMark || 0
              const { grade, gp } = getGrade(total)
              const isPassed = total >= 40

              return (
                <tr
                  key={sid}
                  className="group transition-colors duration-150 hover:bg-emerald-50/40"
                >
                  {/* Sticky Roll ID */}
                  <td className="px-3 py-2 border border-gray-200 font-bold sticky left-0 bg-white group-hover:bg-[#ecfdf5] transition-colors duration-150 z-20 text-gray-900 text-xs w-[120px] min-w-[120px] whitespace-nowrap">
                    {s.roll}
                  </td>

                  {/* Sticky Student Name */}
                  <td
                    className="px-3 py-2 border border-gray-200 font-semibold text-gray-800 sticky left-[120px] bg-white group-hover:bg-[#ecfdf5] transition-colors duration-150 z-20 w-[160px] min-w-[160px] truncate shadow-[3px_0_6px_-2px_rgba(0,0,0,0.08)] text-xs"
                    title={s.name}
                  >
                    <div className="flex items-center gap-1.5 truncate">
                      {isIDP && s.groupName && (
                        <span className="inline-flex items-center justify-center px-1.5 py-0.2 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300 shrink-0">
                          {s.groupName}
                        </span>
                      )}
                      <span className="truncate">{s.name}</span>
                    </div>
                  </td>

                  {/* Component Marks */}
                  {enabledComponents.map(comp => (
                    <td
                      key={comp.key}
                      className="px-3 py-2 border border-gray-200 text-center text-xs font-semibold text-gray-700 min-w-[95px]"
                    >
                      {(s.componentScores[comp.key] || 0).toFixed(1)}
                    </td>
                  ))}

                  {/* Total Mark */}
                  <td className="px-2.5 py-2 border border-green-200 text-center font-black text-emerald-950 bg-emerald-50/70 text-xs">
                    {total.toFixed(1)}
                  </td>

                  {/* Grade Pill */}
                  <td className={`px-2 py-2 border border-green-200 text-center font-extrabold text-xs ${isPassed ? 'text-green-700 bg-green-50/50' : 'text-red-600 bg-red-50/50'}`}>
                    {grade}
                  </td>

                  {/* GP */}
                  <td className="px-2 py-2 border border-green-200 text-center font-bold text-gray-800 bg-green-50/30 text-xs">
                    {gp.toFixed(2)}
                  </td>
                </tr>
              )
            })}

            {/* Bottom Summary Row (Averages) */}
            <tr className="bg-emerald-100/90 text-emerald-950 font-bold border-t-2 border-green-800 sticky bottom-0 z-20 shadow-sm">
              <td className="px-3 py-2 border border-green-300 font-black sticky left-0 bg-emerald-100 z-30 text-emerald-950 text-xs uppercase tracking-wide">
                Class Average
              </td>
              <td className="px-3 py-2 border border-green-300 font-bold sticky left-[120px] bg-emerald-100 z-30 text-emerald-900 text-xs shadow-[3px_0_6px_-2px_rgba(0,0,0,0.08)]">
                {students.length} Students
              </td>

              {enabledComponents.map(comp => (
                <td
                  key={comp.key}
                  className="px-3 py-2 border border-green-300 text-center text-xs font-bold text-green-950 bg-green-50"
                >
                  {(summaryStats.compAverages?.[comp.key] || 0).toFixed(1)}
                </td>
              ))}

              <td className="px-2.5 py-2 border border-green-300 text-center font-black text-emerald-950 bg-emerald-100 text-xs">
                {(summaryStats.avgTotal || 0).toFixed(1)}
              </td>
              <td className="px-2 py-2 border border-green-300 text-center font-bold text-gray-500 text-xs">
                -
              </td>
              <td className="px-2 py-2 border border-green-300 text-center font-bold text-green-950 bg-green-100 text-xs">
                {(summaryStats.avgGP || 0).toFixed(2)}
              </td>
            </tr>
          </tbody>
        </table>

        {students.length === 0 && (
          <div className="p-12 text-center text-gray-400 font-semibold text-sm">
            No marks entered yet. Enter marks from CPE, Lab Report, and Component Marks tabs.
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Top Banner Card (Styled exactly like Student Table) */}
      <div className="bg-white rounded-2xl shadow-lg p-6 border border-green-100 space-y-4">
        <div className="flex items-center justify-between border-b-2 border-green-800 pb-2 flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-black text-green-950 uppercase tracking-wide">
              Lab Marksheet
            </h3>
            <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-green-100 text-green-800 border border-green-300">
              {students.length} Students
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Refresh Button */}
            <button
              type="button"
              onClick={loadMarksheet}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-gray-50 hover:bg-gray-100 text-gray-700 border border-gray-300 rounded-xl text-xs font-extrabold transition shadow-xs cursor-pointer group"
              title="Refresh Marksheet"
            >
              <RefreshCw size={14} className="group-hover:rotate-180 transition-transform text-gray-600" />
              <span>Refresh</span>
            </button>

            {/* Export to Excel Button */}
            <button
              type="button"
              onClick={handleExportExcel}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-extrabold transition shadow-xs hover:shadow cursor-pointer group"
              title="Export complete marksheet to styled Excel (.xlsx)"
            >
              <FileDown size={14} className="group-hover:scale-110 transition-transform text-emerald-200" />
              <span>Export to Excel</span>
            </button>

            {/* Full Screen Button */}
            <button
              type="button"
              onClick={() => setIsFullscreen(true)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-green-50 hover:bg-green-100 text-green-800 border border-green-300 rounded-xl text-xs font-extrabold transition shadow-xs cursor-pointer group"
              title="View Marksheet Fullscreen"
            >
              <Maximize2 size={14} className="group-hover:scale-110 transition-transform text-green-700" />
              <span>Full Screen</span>
            </button>
          </div>
        </div>

        {/* Course Info Subline */}
        <div className="text-xs text-gray-600 font-medium flex items-center gap-2 flex-wrap">
          <span className="font-bold text-gray-900">{offering.course?.courseCode}</span>
          <span>&bull;</span>
          <span>{offering.course?.courseName || offering.course?.title || ''}</span>
          <span>&bull;</span>
          <span>Batch {offering.batch?.name || offering.batch?.batchName || offering.batch || ''}</span>
          <span>&bull;</span>
          <span>Section {offering.section?.name || offering.section?.sectionName || offering.section || ''}</span>
        </div>

        {/* Standard Marksheet Table */}
        {renderTableMarkup(false)}

        {/* Summary Statistics Card */}
        {students.length > 0 && (
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 text-xs font-semibold text-emerald-950">
            <div className="flex items-center gap-6 flex-wrap">
              <span>Total Students: <strong className="text-emerald-900">{students.length}</strong></span>
              <span>Class Average: <strong className="text-emerald-900">{(summaryStats.avgTotal || 0).toFixed(2)} / 100</strong></span>
              <span>Average GP: <strong className="text-emerald-900">{(summaryStats.avgGP || 0).toFixed(2)}</strong></span>
              <span>Highest: <strong className="text-emerald-900">{(summaryStats.highest || 0).toFixed(1)}</strong></span>
              <span>Lowest: <strong className="text-emerald-900">{(summaryStats.lowest || 0).toFixed(1)}</strong></span>
            </div>
            <div className="flex items-center gap-2">
              <span>Pass Rate:</span>
              <span className={`px-2.5 py-0.5 rounded-full font-bold text-xs ${
                summaryStats.passRate >= 60 
                  ? 'bg-green-100 text-green-800 border border-green-300' 
                  : 'bg-red-100 text-red-800 border border-red-300'
              }`}>
                {summaryStats.passed} / {students.length} ({summaryStats.passRate.toFixed(0)}%)
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Fullscreen Table Modal */}
      {isFullscreen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md p-4 sm:p-6 flex flex-col items-center justify-center animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full h-full flex flex-col p-5 space-y-4 overflow-hidden">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3 shrink-0 flex-wrap gap-2">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-green-100 text-green-800 rounded-xl border border-green-200">
                  <ClipboardCheck size={22} />
                </div>
                <div>
                  <h3 className="text-lg font-black text-green-950 uppercase tracking-wide">
                    Lab Marksheet — Full Screen View
                  </h3>
                  <p className="text-xs text-gray-500 font-medium">
                    Continuous assessment tabulation for <span className="font-bold text-gray-800">{offering?.course?.courseCode} — {offering?.course?.courseName}</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="flex items-center gap-2 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-extrabold transition shadow-sm hover:shadow cursor-pointer border border-emerald-800 group"
                  title="Export complete marksheet to styled Excel (.xlsx)"
                >
                  <FileDown size={16} className="group-hover:scale-110 transition-transform text-emerald-200" />
                  <span>Export to Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsFullscreen(false)}
                  className="flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-extrabold transition shadow-xs cursor-pointer border border-slate-300"
                  title="Exit Full Screen (Esc)"
                >
                  <Minimize2 size={16} />
                  <span>Exit Full Screen</span>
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
