import { useState, useEffect, useMemo, useRef } from 'react'
import { apiService } from '../../services/apiService'
import {
  Users, Plus, Trash2, Edit2, Search, CheckCircle2, AlertCircle,
  Loader2, X, Sparkles, FolderGit2, BookOpen, UserPlus, Shuffle,
  HelpCircle, ChevronRight, UserMinus
} from 'lucide-react'

export default function ProjectGroupManagement({ offering, students = [], onGroupsUpdated }) {
  const [groups, setGroups] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  
  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingGroup, setEditingGroup] = useState(null) // null = create new, obj = editing
  const [modalGroupName, setModalGroupName] = useState('')
  const [modalProjectTitle, setModalProjectTitle] = useState('')
  const [selectedStudentIds, setSelectedStudentIds] = useState([])
  const [modalSearchQuery, setModalSearchQuery] = useState('')
  const [modalSaving, setModalSaving] = useState(false)

  // Auto-partition modal
  const [isAutoModalOpen, setIsAutoModalOpen] = useState(false)
  const [autoGroupSize, setAutoGroupSize] = useState(3)
  const [autoSaving, setAutoSaving] = useState(false)

  useEffect(() => {
    if (offering?._id) {
      loadGroups()
    }
  }, [offering?._id])

  const loadGroups = async () => {
    setLoading(true)
    setError('')
    try {
      const res = await apiService.getLabGroups(offering._id)
      setGroups(res.groups || [])
    } catch (err) {
      console.error('Failed to load project groups:', err)
      setError(err.message || 'Failed to load project groups')
    } finally {
      setLoading(false)
    }
  }

  // Lookup map: studentId -> assigned group
  const assignedMap = useMemo(() => {
    const map = {}
    groups.forEach(g => {
      ;(g.students || []).forEach(st => {
        const id = st._id || st.id || st
        map[String(id)] = g
      })
    })
    return map
  }, [groups])

  // Effective list of enrolled students
  const enrolledStudents = useMemo(() => {
    return (students || []).map(s => ({
      _id: s._id || s.id,
      id: s.id || s.studentId,
      name: s.name || s.studentName,
    }))
  }, [students])

  // Count assigned vs unassigned
  const totalEnrolled = enrolledStudents.length
  const assignedStudentsCount = Object.keys(assignedMap).length
  const unassignedStudents = useMemo(() => {
    return enrolledStudents.filter(s => !assignedMap[String(s._id)])
  }, [enrolledStudents, assignedMap])

  // Next suggested group number
  const nextGroupNumber = useMemo(() => {
    if (groups.length === 0) return 1
    const maxNum = groups.reduce((max, g) => Math.max(max, g.groupNumber || 0), 0)
    return maxNum + 1
  }, [groups])

  // Open modal to create a new group
  const handleOpenCreateModal = () => {
    setEditingGroup(null)
    setModalGroupName(`G${nextGroupNumber}`)
    setModalProjectTitle('')
    setSelectedStudentIds([])
    setModalSearchQuery('')
    setIsModalOpen(true)
  }

  // Open modal to edit existing group
  const handleOpenEditModal = (group) => {
    setEditingGroup(group)
    setModalGroupName(group.groupName || `G${group.groupNumber}`)
    setModalProjectTitle(group.projectTitle || '')
    const curIds = (group.students || []).map(s => String(s._id || s.id || s))
    setSelectedStudentIds(curIds)
    setModalSearchQuery('')
    setIsModalOpen(true)
  }

  // Toggle student selection in modal
  const handleToggleStudent = (studentId) => {
    setSelectedStudentIds(prev => {
      const strId = String(studentId)
      if (prev.includes(strId)) {
        return prev.filter(id => id !== strId)
      } else {
        return [...prev, strId]
      }
    })
  }

  // Save (Create or Update) Group
  const handleSaveGroup = async (e) => {
    e?.preventDefault()
    if (!modalGroupName.trim()) {
      setError('Please provide a group name (e.g. G1)')
      return
    }

    setModalSaving(true)
    setError('')
    try {
      if (editingGroup) {
        // Update
        const res = await apiService.updateLabGroup(offering._id, editingGroup._id, {
          groupName: modalGroupName.trim(),
          projectTitle: modalProjectTitle.trim(),
          studentIds: selectedStudentIds
        })
        setGroups(res.groups || [])
        setSuccess(`Group ${modalGroupName} updated successfully!`)
      } else {
        // Create
        const res = await apiService.createLabGroup(offering._id, {
          groupName: modalGroupName.trim(),
          groupNumber: nextGroupNumber,
          projectTitle: modalProjectTitle.trim(),
          studentIds: selectedStudentIds
        })
        setGroups(res.groups || [])
        setSuccess(`Group ${modalGroupName} created with ${selectedStudentIds.length} student(s)!`)
      }

      setIsModalOpen(false)
      if (onGroupsUpdated) onGroupsUpdated()
      setTimeout(() => setSuccess(''), 4000)
    } catch (err) {
      console.error('Save group error:', err)
      setError(err.message || 'Failed to save group')
    } finally {
      setModalSaving(false)
    }
  }

  // Delete Group
  const handleDeleteGroup = async (group) => {
    if (!window.confirm(`Are you sure you want to delete group "${group.groupName}"? Students will be returned to the unassigned pool.`)) {
      return
    }

    setLoading(true)
    setError('')
    try {
      const res = await apiService.deleteLabGroup(offering._id, group._id)
      setGroups(res.groups || [])
      setSuccess(`Group ${group.groupName} deleted successfully.`)
      if (onGroupsUpdated) onGroupsUpdated()
      setTimeout(() => setSuccess(''), 4000)
    } catch (err) {
      console.error('Delete group error:', err)
      setError(err.message || 'Failed to delete group')
    } finally {
      setLoading(false)
    }
  }

  // Quick remove one student from group card directly
  const handleQuickRemoveStudent = async (group, studentId) => {
    const updatedIds = (group.students || [])
      .map(s => String(s._id || s.id || s))
      .filter(id => id !== String(studentId))

    try {
      const res = await apiService.updateLabGroup(offering._id, group._id, {
        studentIds: updatedIds
      })
      setGroups(res.groups || [])
      if (onGroupsUpdated) onGroupsUpdated()
    } catch (err) {
      setError(err.message || 'Failed to remove student')
    }
  }

  // Handle Auto-partition execution
  const handleRunAutoPartition = async () => {
    if (groups.length > 0 && !window.confirm(`Warning: Existing ${groups.length} groups will be replaced with new auto-partitioned groups of size ~${autoGroupSize}. Proceed?`)) {
      return
    }

    setAutoSaving(true)
    setError('')
    try {
      const allStudentIds = enrolledStudents.map(s => s._id)
      const res = await apiService.autoPartitionLabGroups(offering._id, autoGroupSize, allStudentIds)
      setGroups(res.groups || [])
      setIsAutoModalOpen(false)
      setSuccess(`Successfully partitioned into ${res.groups?.length || 0} groups!`)
      if (onGroupsUpdated) onGroupsUpdated()
      setTimeout(() => setSuccess(''), 4000)
    } catch (err) {
      console.error('Auto partition error:', err)
      setError(err.message || 'Failed to auto-partition groups')
    } finally {
      setAutoSaving(false)
    }
  }

  // Filter students for modal selection:
  // USER'S CRITICAL RULE: "সেকেন্ড গ্রুপের মধ্যে প্রথম গ্রুপে যারা অ্যালোকেট হয়ে গেছে তাদের নাম কিন্তু শো করাবে না।"
  // So: Only show students who are either:
  // 1. Unassigned, OR
  // 2. Already in the CURRENT group being edited.
  const modalEligibleStudents = useMemo(() => {
    const query = modalSearchQuery.toLowerCase().trim()
    return enrolledStudents.filter(st => {
      const stIdStr = String(st._id)
      const assignedGroup = assignedMap[stIdStr]
      
      // If student is assigned to another group, do not show them
      if (assignedGroup && (!editingGroup || String(assignedGroup._id) !== String(editingGroup._id))) {
        return false
      }

      if (!query) return true
      const idMatch = String(st.id || '').toLowerCase().includes(query)
      const nameMatch = String(st.name || '').toLowerCase().includes(query)
      return idMatch || nameMatch
    })
  }, [enrolledStudents, assignedMap, editingGroup, modalSearchQuery])

  return (
    <div className="space-y-6">
      {/* Top Banner / Header Card */}
      <div className="bg-gradient-to-r from-emerald-800 via-teal-800 to-slate-900 rounded-2xl p-6 text-white shadow-md relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-white/5 transform skew-x-12 pointer-events-none" />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-400/20 text-emerald-300 border border-emerald-400/30 text-xs font-bold uppercase tracking-wider">
                CSE 301 • Integrated Design Project
              </span>
              <span className="text-emerald-200 text-xs font-medium">Group-Based Evaluation</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2.5">
              <FolderGit2 className="text-emerald-300" size={26} />
              Project Group Management
            </h2>
            <p className="text-emerald-100/80 text-xs sm:text-sm max-w-2xl leading-relaxed">
              Form project teams (e.g. G1, G2, G3...) for project proposals and final presentations. Marks entered for project criteria will be conveniently organized by group batches.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              onClick={() => setIsAutoModalOpen(true)}
              className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 text-xs font-bold transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
              title="Auto-partition students into groups of equal size"
            >
              <Shuffle size={14} className="text-emerald-300" />
              Auto Partition
            </button>

            <button
              onClick={handleOpenCreateModal}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white font-extrabold text-xs sm:text-sm transition-all flex items-center gap-2 shadow-md cursor-pointer hover:shadow-lg"
            >
              <Plus size={16} />
              Create Group (G{nextGroupNumber})
            </button>
          </div>
        </div>

        {/* Stats Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-white/10">
          <div className="bg-white/10 backdrop-blur-xs rounded-xl p-3 border border-white/10">
            <div className="text-[11px] font-bold text-emerald-200 uppercase">Total Groups</div>
            <div className="text-xl font-black text-white mt-0.5">{groups.length}</div>
          </div>
          <div className="bg-white/10 backdrop-blur-xs rounded-xl p-3 border border-white/10">
            <div className="text-[11px] font-bold text-emerald-200 uppercase">Enrolled Students</div>
            <div className="text-xl font-black text-white mt-0.5">{totalEnrolled}</div>
          </div>
          <div className="bg-white/10 backdrop-blur-xs rounded-xl p-3 border border-white/10">
            <div className="text-[11px] font-bold text-emerald-200 uppercase">Assigned in Groups</div>
            <div className="text-xl font-black text-emerald-300 mt-0.5">{assignedStudentsCount}</div>
          </div>
          <div className="bg-white/10 backdrop-blur-xs rounded-xl p-3 border border-white/10">
            <div className="text-[11px] font-bold text-emerald-200 uppercase">Unassigned Pool</div>
            <div className={`text-xl font-black mt-0.5 ${unassignedStudents.length > 0 ? 'text-amber-300' : 'text-emerald-300'}`}>
              {unassignedStudents.length}
            </div>
          </div>
        </div>
      </div>

      {/* Alerts */}
      {error && (
        <div className="p-4 bg-red-50 border-2 border-red-200 rounded-2xl text-red-800 text-xs sm:text-sm font-bold flex items-center justify-between gap-3 animate-fadeIn">
          <div className="flex items-center gap-2">
            <AlertCircle size={18} className="text-red-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button onClick={() => setError('')} className="text-red-500 hover:text-red-800 p-1">
            <X size={16} />
          </button>
        </div>
      )}

      {success && (
        <div className="p-4 bg-emerald-50 border-2 border-emerald-200 rounded-2xl text-emerald-900 text-xs sm:text-sm font-bold flex items-center justify-between gap-3 animate-fadeIn">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
            <span>{success}</span>
          </div>
          <button onClick={() => setSuccess('')} className="text-emerald-500 hover:text-emerald-800 p-1">
            <X size={16} />
          </button>
        </div>
      )}

      {/* Unassigned Students Alert Banner */}
      {unassignedStudents.length > 0 && (
        <div className="p-4 bg-amber-50/80 border-2 border-amber-200 rounded-2xl text-amber-900 text-xs space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-black text-amber-950">
              <AlertCircle size={16} className="text-amber-600" />
              <span>{unassignedStudents.length} Student(s) not yet assigned to any group</span>
            </div>
            <button
              onClick={handleOpenCreateModal}
              className="text-[11px] bg-amber-600 hover:bg-amber-700 text-white font-bold px-3 py-1 rounded-lg transition-colors cursor-pointer"
            >
              + Create G{nextGroupNumber} with Unassigned
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {unassignedStudents.map(st => (
              <span key={st._id} className="px-2 py-0.5 bg-white text-amber-900 border border-amber-300 rounded-md text-[11px] font-semibold">
                {st.id} • {st.name}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Loading State */}
      {loading ? (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-150 p-12 flex flex-col items-center justify-center gap-3">
          <Loader2 size={36} className="animate-spin text-emerald-700" />
          <p className="text-gray-500 font-semibold text-xs">Loading project groups...</p>
        </div>
      ) : groups.length === 0 ? (
        /* Empty State */
        <div className="bg-white rounded-2xl shadow-sm border-2 border-dashed border-gray-200 p-12 text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto border border-emerald-200">
            <Users size={32} />
          </div>
          <div className="space-y-1">
            <h3 className="text-lg font-black text-slate-800">No Project Groups Formed Yet</h3>
            <p className="text-xs text-gray-500 max-w-md mx-auto">
              Start by creating group G1, G2, etc., or use the Auto Partition tool to automatically distribute all {totalEnrolled} enrolled students into equal group batches.
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              onClick={() => setIsAutoModalOpen(true)}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition-colors cursor-pointer"
            >
              Auto Partition ({totalEnrolled} Students)
            </button>
            <button
              onClick={handleOpenCreateModal}
              className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs transition-colors cursor-pointer flex items-center gap-1.5 shadow-sm"
            >
              <Plus size={14} /> Create First Group (G1)
            </button>
          </div>
        </div>
      ) : (
        /* Groups Cards Grid */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {groups.map((group) => {
            const memberStudents = group.students || []
            return (
              <div
                key={group._id}
                className="bg-white rounded-2xl shadow-sm border border-gray-200 hover:border-emerald-300 hover:shadow-md transition-all flex flex-col overflow-hidden"
              >
                {/* Card Top Header */}
                <div className="p-4 bg-gradient-to-r from-emerald-50/70 via-teal-50/50 to-white border-b border-gray-150 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="w-9 h-9 rounded-xl bg-emerald-700 text-white font-black text-sm flex items-center justify-center shadow-xs">
                      {group.groupName || `G${group.groupNumber}`}
                    </span>
                    <div>
                      <h4 className="font-black text-sm text-slate-800 tracking-tight">
                        {group.groupName || `Group ${group.groupNumber}`}
                      </h4>
                      <p className="text-[11px] text-gray-500 font-medium">
                        {memberStudents.length} Student{memberStudents.length !== 1 ? 's' : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleOpenEditModal(group)}
                      className="p-1.5 text-gray-400 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                      title="Edit Group"
                    >
                      <Edit2 size={14} />
                    </button>
                    <button
                      onClick={() => handleDeleteGroup(group)}
                      className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                      title="Delete Group"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {/* Project Title if set */}
                {group.projectTitle && (
                  <div className="px-4 py-2 bg-slate-50/70 border-b border-gray-100 text-xs">
                    <span className="font-bold text-gray-500 text-[10px] uppercase block">Project Title:</span>
                    <span className="font-semibold text-slate-800 line-clamp-1">{group.projectTitle}</span>
                  </div>
                )}

                {/* Member Students List */}
                <div className="p-4 flex-1 space-y-2">
                  <div className="text-[11px] font-bold text-gray-400 uppercase tracking-wider mb-1">
                    Assigned Members ({memberStudents.length})
                  </div>

                  {memberStudents.length === 0 ? (
                    <div className="py-4 text-center text-xs text-gray-400 italic bg-gray-50/50 rounded-xl border border-dashed border-gray-200">
                      No students assigned yet. Click "Add Students" below.
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-[220px] overflow-y-auto pr-1">
                      {memberStudents.map((st, sIdx) => {
                        const stId = st.studentId || st.id || 'N/A'
                        const stName = st.studentName || st.name || 'Student'
                        return (
                          <div
                            key={st._id || sIdx}
                            className="flex items-center justify-between p-2 rounded-xl bg-slate-50/80 hover:bg-emerald-50/50 border border-slate-200/60 text-xs transition-colors group"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-5 h-5 rounded-md bg-white text-slate-700 border border-slate-300 text-[10px] font-bold flex items-center justify-center shrink-0">
                                {sIdx + 1}
                              </span>
                              <div className="min-w-0">
                                <div className="font-black text-slate-800 truncate">{stId}</div>
                                <div className="text-[11px] text-gray-600 truncate">{stName}</div>
                              </div>
                            </div>

                            <button
                              onClick={() => handleQuickRemoveStudent(group, st._id)}
                              className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-red-600 p-1 rounded-md hover:bg-white transition-all cursor-pointer shrink-0"
                              title="Remove from group"
                            >
                              <UserMinus size={13} />
                            </button>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>

                {/* Card Bottom Action */}
                <div className="p-3 bg-gray-50/60 border-t border-gray-150 flex items-center justify-between gap-2">
                  <button
                    onClick={() => handleOpenEditModal(group)}
                    className="w-full py-2 px-3 bg-white hover:bg-emerald-50 text-emerald-800 hover:text-emerald-900 border border-gray-200 hover:border-emerald-300 rounded-xl font-bold text-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5 shadow-2xs"
                  >
                    <UserPlus size={14} />
                    Manage Members
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* MODAL: CREATE / EDIT GROUP WITH STUDENT SELECTOR                       */}
      {/* ══════════════════════════════════════════════════════════════════════ */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl border border-gray-150 max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-scaleUp">
            {/* Modal Header */}
            <div className="p-5 bg-gradient-to-r from-emerald-800 to-teal-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white/10 text-emerald-300 flex items-center justify-center border border-white/20">
                  <FolderGit2 size={20} />
                </div>
                <div>
                  <h3 className="font-black text-base">
                    {editingGroup ? `Edit Group: ${editingGroup.groupName}` : `Create New Group (${modalGroupName})`}
                  </h3>
                  <p className="text-xs text-emerald-100/80">
                    Assign enrolled students to this project team
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-white/70 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSaveGroup} className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Group Name & Project Title */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-700 block">
                    Group Identifier *
                  </label>
                  <input
                    type="text"
                    required
                    value={modalGroupName}
                    onChange={(e) => setModalGroupName(e.target.value)}
                    placeholder="e.g. G1"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-black text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-bold text-gray-700 block">
                    Project Topic / Title <span className="text-gray-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={modalProjectTitle}
                    onChange={(e) => setModalProjectTitle(e.target.value)}
                    placeholder="e.g. Smart IoT Monitoring System"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {/* Student Selection Section */}
              <div className="space-y-2 pt-2 border-t border-gray-150">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                    <Users size={14} className="text-emerald-700" />
                    Select Group Members
                  </label>
                  <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                    {selectedStudentIds.length} Selected
                  </span>
                </div>

                {/* Selected chips strip */}
                {selectedStudentIds.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 p-2 bg-emerald-50/60 rounded-xl border border-emerald-200">
                    {selectedStudentIds.map(stId => {
                      const stObj = enrolledStudents.find(s => String(s._id) === String(stId))
                      return (
                        <span
                          key={stId}
                          className="px-2 py-1 bg-white text-emerald-950 border border-emerald-300 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-2xs"
                        >
                          <span>{stObj?.id || stId}</span>
                          <button
                            type="button"
                            onClick={() => handleToggleStudent(stId)}
                            className="text-gray-400 hover:text-red-600 transition-colors cursor-pointer"
                          >
                            <X size={12} />
                          </button>
                        </span>
                      )
                    })}
                  </div>
                )}

                {/* Search input */}
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    value={modalSearchQuery}
                    onChange={(e) => setModalSearchQuery(e.target.value)}
                    placeholder="Search available students by Roll ID or Name..."
                    className="w-full pl-9 pr-3 py-2 bg-white border border-gray-300 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-2xs"
                  />
                </div>

                {/* Available students list */}
                <div className="border border-gray-200 rounded-xl max-h-[260px] overflow-y-auto divide-y divide-gray-150">
                  {modalEligibleStudents.length === 0 ? (
                    <div className="p-6 text-center text-xs text-gray-400 italic">
                      {modalSearchQuery ? 'No matching available students found.' : 'All enrolled students have already been assigned to other groups!'}
                    </div>
                  ) : (
                    modalEligibleStudents.map((st) => {
                      const isSelected = selectedStudentIds.includes(String(st._id))
                      return (
                        <div
                          key={st._id}
                          onClick={() => handleToggleStudent(st._id)}
                          className={`p-2.5 flex items-center justify-between cursor-pointer transition-colors ${
                            isSelected ? 'bg-emerald-50/80 hover:bg-emerald-100/60' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => {}} // Handled by container click
                              className="rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                            />
                            <div>
                              <div className="font-black text-xs text-slate-800">{st.id}</div>
                              <div className="text-[11px] text-gray-600">{st.name}</div>
                            </div>
                          </div>

                          {isSelected && (
                            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-md">
                              Added
                            </span>
                          )}
                        </div>
                      )
                    })
                  )}
                </div>

                <p className="text-[11px] text-gray-400 italic">
                  💡 Note: Students already allocated to other project groups are automatically hidden to maintain group exclusivity.
                </p>
              </div>

              {/* Modal Footer */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-gray-150">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={modalSaving}
                  className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {modalSaving ? (
                    <>
                      <Loader2 size={14} className="animate-spin" /> Saving...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={14} /> {editingGroup ? 'Update Group' : 'Save Group'}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* MODAL: AUTO PARTITION STUDENTS                                         */}
      {/* ══════════════════════════════════════════════════════════════════════ */}
      {isAutoModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl border border-gray-150 max-w-md w-full p-6 space-y-4 animate-scaleUp">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <Shuffle className="text-emerald-700" size={20} />
                <h3 className="font-black text-slate-800 text-base">Auto-Partition Students</h3>
              </div>
              <button onClick={() => setIsAutoModalOpen(false)} className="text-gray-400 hover:text-gray-600 p-1">
                <X size={16} />
              </button>
            </div>

            <p className="text-xs text-gray-600 leading-relaxed">
              Quickly partition all <strong>{totalEnrolled} enrolled students</strong> into equal groups (G1, G2, G3...) in numerical roll order.
            </p>

            <div className="space-y-2 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <label className="text-xs font-bold text-slate-800 block">
                Target Group Size (Students per Group)
              </label>
              <div className="flex items-center gap-3">
                {[2, 3, 4, 5].map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setAutoGroupSize(size)}
                    className={`flex-1 py-2 text-xs font-black rounded-lg border transition-all cursor-pointer ${
                      autoGroupSize === size
                        ? 'bg-emerald-700 text-white border-emerald-800 shadow-xs'
                        : 'bg-white text-slate-700 border-gray-300 hover:bg-slate-100'
                    }`}
                  >
                    {size} Students
                  </button>
                ))}
              </div>
              <div className="text-[11px] text-gray-500 pt-1">
                Estimated groups to be created: <strong>~{Math.ceil(totalEnrolled / autoGroupSize)} groups</strong>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsAutoModalOpen(false)}
                className="px-4 py-2 text-xs font-bold text-gray-600 hover:bg-gray-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={autoSaving || totalEnrolled === 0}
                onClick={handleRunAutoPartition}
                className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs rounded-xl flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
              >
                {autoSaving ? <Loader2 size={14} className="animate-spin" /> : <Shuffle size={14} />}
                Generate Groups
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
