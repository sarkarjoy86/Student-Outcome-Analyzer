import { useState, useEffect, useMemo, lazy, Suspense } from 'react'
import { apiService } from '../../services/apiService'
import { BookOpen, Users, ChevronRight, AlertCircle, RefreshCw, GraduationCap, Filter, Loader2, ArrowLeft, Layers, FlaskConical, Award, X } from 'lucide-react'

const PORecommendationMatrix = lazy(() => import('../reports/PORecommendationMatrix'))
 
export default function Dashboard({ onSelectOffering }) {
  const [offerings, setOfferings] = useState([])
  const [activeSemester, setActiveSemester] = useState(null) // The globally active academic session from backend
  const [loading, setLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [semesterFilter, setSemesterFilter] = useState('current') // 'current' | 'completed' | 'all'
  const [selectedTerm, setSelectedTerm] = useState('ALL') // 'ALL' | 'Spring' | 'Fall' | 'Summer'
  const [selectedYear, setSelectedYear] = useState('ALL') // 'ALL' | '2026' | '2025' | ...
  const [selectedCourseGroup, setSelectedCourseGroup] = useState(null)
  const [selectedCategory, setSelectedCategory] = useState(null) // null = Landing Page with 2 Category Cards | 'theory' | 'sessional'
  const [selectedPoRecOffering, setSelectedPoRecOffering] = useState(null)
  const [showBatchSelectModal, setShowBatchSelectModal] = useState(false)
 
  // Default filter is 'current' on page load/reload; preserved across category navigation
  const handleSelectOffering = (offering) => {
    onSelectOffering(offering)
  }

  useEffect(() => {
    fetchInitialData()
  }, [])
 
  const fetchInitialData = async () => {
    setLoading(true)
    setError('')
    try {
      const data = await apiService.getTeacherCourseOfferings()
      setOfferings(data.offerings || [])
      if (data.activeSemester) setActiveSemester(data.activeSemester)
    } catch (err) {
      setError(err.message || 'Failed to load assigned course offerings.')
    } finally {
      setLoading(false)
    }
  }

  const handleRefresh = async () => {
    setIsRefreshing(true)
    const startTime = Date.now()
    try {
      const data = await apiService.getTeacherCourseOfferings()
      setOfferings(data.offerings || [])
      if (data.activeSemester) setActiveSemester(data.activeSemester)
    } catch (err) {
      setError(err.message || 'Failed to load assigned course offerings.')
    } finally {
      const elapsedTime = Date.now() - startTime
      const remainingTime = Math.max(0, 1000 - elapsedTime)
      setTimeout(() => {
        setIsRefreshing(false)
      }, remainingTime)
    }
  }

  // Derive active term/year: prefer the globally active session from backend,
  // fall back to any offering whose semester.status === 'active'
  const activeOfferings = offerings.filter((o) => o.semester?.status === 'active');
  const activeTerm = activeSemester?.semesterName
    ? activeSemester.semesterName.charAt(0).toUpperCase() + activeSemester.semesterName.slice(1).toLowerCase()
    : activeOfferings[0]?.semester?.semesterName
      ? activeOfferings[0].semester.semesterName.charAt(0).toUpperCase() + activeOfferings[0].semester.semesterName.slice(1).toLowerCase()
      : 'Fall';
  const activeYear = activeSemester?.academicYear || activeOfferings[0]?.academicYear || activeOfferings[0]?.semester?.academicYear || 2026;
  const isCurrent = semesterFilter === 'current';
  const isPrevious = semesterFilter === 'previous';

  // Helper for chronological semester ordering (Fall > Summer > Spring within a year)
  const getSeasonPriority = (name = '') => {
    const lower = String(name).toLowerCase();
    if (lower.includes('fall') || lower.includes('autumn')) return 3;
    if (lower.includes('summer')) return 2;
    if (lower.includes('spring')) return 1;
    return 0;
  };

  // Identify the single most recent completed (non-active) semester as "Previous Semester"
  const previousSemesterInfo = useMemo(() => {
    const completedList = offerings.filter((o) => o.semester?.status !== 'active');
    if (completedList.length === 0) return null;

    const sessionMap = new Map();
    completedList.forEach((o) => {
      const rawName = o.semester?.semesterName || '';
      const term = rawName
        ? rawName.charAt(0).toUpperCase() + rawName.slice(1).toLowerCase()
        : 'Other';
      const year = Number(o.academicYear || o.semester?.academicYear || 0);
      const key = `${term.toLowerCase()}__${year}`;
      if (!sessionMap.has(key)) {
        sessionMap.set(key, { key, term, year });
      }
    });

    const sorted = Array.from(sessionMap.values()).sort((a, b) => {
      if (a.year !== b.year) return b.year - a.year;
      return getSeasonPriority(b.term) - getSeasonPriority(a.term);
    });

    return sorted[0] || null;
  }, [offerings]);

  const isLockedFilter = isCurrent || isPrevious;

  // Dynamically extract available years and terms for Completed Semesters scope
  const availableYears = Array.from(
    new Set(
      offerings
        .filter((o) => o.semester?.status !== 'active')
        .map((o) => o.academicYear || o.semester?.academicYear)
        .filter(Boolean)
    )
  ).sort((a, b) => b - a)

  const availableTerms = Array.from(
    new Set(
      offerings
        .filter((o) => o.semester?.status !== 'active')
        .map((o) => {
          const raw = o.semester?.semesterName
          if (!raw) return null
          return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase()
        })
        .filter(Boolean)
    )
  ).sort()
  // Preload QuestionPaperEditor quietly in background so opening exams is instantaneous
  useEffect(() => {
    import('../marks/QuestionPaperEditor').catch(() => {})
  }, [])

  // Filtering logic:
  // - 'current' (Active Semester): strictly active semester offerings
  // - 'previous' (Previous Semester): strictly the single most recent completed semester
  // - 'completed' (Completed Semesters): all completed semesters (previous + older), newest first, with Term/Year filtering
  const filteredOfferings = offerings.filter((offering) => {
    const isSemActive = offering.semester?.status === 'active';
    const rawTerm = (offering.semester?.semesterName || '').toLowerCase();
    const semYear = Number(offering.academicYear || offering.semester?.academicYear || 0);
    const semKey = `${rawTerm}__${semYear}`;

    if (isCurrent) return isSemActive;
    if (isSemActive) return false;

    if (isPrevious) {
      return previousSemesterInfo ? semKey === previousSemesterInfo.key : false;
    }

    // Completed Semesters: allow optional Term / Year narrowing
    if (selectedTerm !== 'ALL') {
      if (rawTerm !== selectedTerm.toLowerCase()) return false;
    }
    if (selectedYear !== 'ALL') {
      if (String(semYear) !== String(selectedYear)) return false;
    }

    return true;
  });
 
  // Group filtered offerings by semesterName + academicYear
  const groupedOfferings = filteredOfferings.reduce((groups, offering) => {
    const semName = offering.semester?.semesterName || 'Other';
    // Format e.g., "SPRING" -> "Spring"
    const formattedSemName = semName.charAt(0).toUpperCase() + semName.slice(1).toLowerCase();
    const year = offering.academicYear || offering.semester?.academicYear || '';
    const sessionName = year ? `${formattedSemName} (${year})` : formattedSemName;
 
    if (!groups[sessionName]) {
      groups[sessionName] = [];
    }
    groups[sessionName].push(offering);
    return groups;
  }, {});

  // Group offerings inside each session by unique Course + Batch, aggregating sections and students
  const groupedCoursesBySession = useMemo(() => {
    const result = {};

    Object.entries(groupedOfferings).forEach(([sessionName, sectionOfferings]) => {
      const courseMap = new Map();

      sectionOfferings.forEach((offering) => {
        const courseId = offering.course?.courseCode || offering.course?._id || 'UNKNOWN';
        const batchName = offering.batch?.name || 'N/A';
        const groupKey = `${courseId}_${batchName}`;

        if (!courseMap.has(groupKey)) {
          courseMap.set(groupKey, {
            groupKey,
            sessionName,
            semesterId: offering.semester?._id || offering.semester?.semesterName,
            semesterName: offering.semester?.semesterName || 'SEMESTER',
            courseCode: offering.course?.courseCode || 'N/A',
            courseName: offering.course?.courseName || offering.course?.title || '',
            creditHours: offering.course?.creditHours,
            level: offering.course?.level || '1',
            term: offering.course?.term || 'I',
            batchName: batchName,
            batch: offering.batch,
            course: offering.course,
            courseType: offering.course?.courseType || 'theory',
            sections: [],
            totalStudents: 0
          });
        }

        const group = courseMap.get(groupKey);
        group.sections.push(offering);
        group.totalStudents += (offering.studentCount ?? 0);
      });

      // Sort sections alphabetically: Section A, Section B, Section C...
      courseMap.forEach((grp) => {
        grp.sections.sort((a, b) => String(a.section || '').localeCompare(String(b.section || '')));
      });

      result[sessionName] = Array.from(courseMap.values());
    });

    return result;
  }, [groupedOfferings]);

  // Unique batches in the currently selected course group
  const uniqueBatchesInGroup = useMemo(() => {
    if (!selectedCourseGroup || !selectedCourseGroup.sections) return [];
    const batchMap = new Map();
    selectedCourseGroup.sections.forEach((sec) => {
      const bName = sec.batch?.name || selectedCourseGroup.batchName || 'N/A';
      if (!batchMap.has(bName)) {
        batchMap.set(bName, {
          batchName: bName,
          batch: sec.batch || selectedCourseGroup.batch,
          offering: sec,
          sectionsCount: 1,
          studentCount: sec.studentCount || 0,
        });
      } else {
        const bObj = batchMap.get(bName);
        bObj.sectionsCount += 1;
        bObj.studentCount += (sec.studentCount || 0);
      }
    });
    return Array.from(batchMap.values());
  }, [selectedCourseGroup]);

  const handleOpenPoRec = () => {
    if (uniqueBatchesInGroup.length <= 1) {
      const targetOffering = uniqueBatchesInGroup[0]?.offering || selectedCourseGroup.sections[0];
      setSelectedPoRecOffering(targetOffering);
      const url = new URL(window.location.href);
      url.searchParams.set("view", "po-recommendation");
      window.history.pushState(
        { view: "po_recommendation", groupKey: selectedCourseGroup.groupKey },
        "",
        url.toString()
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setShowBatchSelectModal(true);
    }
  };

  const handleSelectBatchForPoRec = (batchObj) => {
    setSelectedPoRecOffering(batchObj.offering);
    setShowBatchSelectModal(false);
    const url = new URL(window.location.href);
    url.searchParams.set("view", "po-recommendation");
    window.history.pushState(
      { view: "po_recommendation", groupKey: selectedCourseGroup.groupKey, batchName: batchObj.batchName },
      "",
      url.toString()
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackFromPoRec = () => {
    setSelectedPoRecOffering(null);
    const url = new URL(window.location.href);
    url.searchParams.delete("view");
    window.history.pushState(
      { view: "course_group", groupKey: selectedCourseGroup?.groupKey },
      "",
      url.toString()
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectCourseGroup = (courseGroup) => {
    setSelectedCourseGroup(courseGroup);
    const url = new URL(window.location.href);
    url.searchParams.set("course", courseGroup.courseCode);
    if (courseGroup.batchName && courseGroup.batchName !== 'N/A') {
      url.searchParams.set("batch", courseGroup.batchName);
    }
    url.searchParams.delete("offering");
    url.searchParams.delete("tab");
    url.searchParams.delete("paper");
    window.history.pushState(
      {
        view: "course_group",
        groupKey: courseGroup.groupKey,
        courseCode: courseGroup.courseCode,
        batchName: courseGroup.batchName,
      },
      "",
      url.toString()
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackToAllCourses = () => {
    setSelectedPoRecOffering(null);
    setShowBatchSelectModal(false);
    setSelectedCourseGroup(null);
    const url = new URL(window.location.href);
    url.searchParams.delete("course");
    url.searchParams.delete("batch");
    url.searchParams.delete("offering");
    url.searchParams.delete("tab");
    url.searchParams.delete("paper");
    url.searchParams.delete("view");
    window.history.pushState({ view: "dashboard" }, "", url.toString());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSwitchToTheoryCourses = () => {
    setSelectedPoRecOffering(null);
    setShowBatchSelectModal(false);
    setSelectedCourseGroup(null);
    setSelectedCategory('theory');
    const url = new URL(window.location.href);
    url.searchParams.delete("course");
    url.searchParams.delete("batch");
    url.searchParams.delete("offering");
    url.searchParams.delete("tab");
    url.searchParams.delete("paper");
    url.searchParams.delete("view");
    window.history.pushState({ view: "dashboard", category: "theory" }, "", url.toString());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSwitchToSessionalCourses = () => {
    setSelectedPoRecOffering(null);
    setShowBatchSelectModal(false);
    setSelectedCourseGroup(null);
    setSelectedCategory('sessional');
    const url = new URL(window.location.href);
    url.searchParams.delete("course");
    url.searchParams.delete("batch");
    url.searchParams.delete("offering");
    url.searchParams.delete("tab");
    url.searchParams.delete("paper");
    url.searchParams.delete("view");
    window.history.pushState({ view: "dashboard", category: "sessional" }, "", url.toString());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Synchronize browser history (Browser Back/Forward, Mouse 3/4, Alt+Left) and URL query parameters
  useEffect(() => {
    const handlePopState = (e) => {
      const state = e.state;
      const params = new URLSearchParams(window.location.search);
      const courseCode = params.get("course");
      const batchName = params.get("batch");
      const viewParam = params.get("view");

      if (state?.view === "po_recommendation" || viewParam === "po-recommendation") {
        let foundGroup = null;
        Object.values(groupedCoursesBySession).forEach((courseList) => {
          const match = courseList.find((c) => {
            if (state?.groupKey && c.groupKey === state.groupKey) return true;
            if (courseCode && c.courseCode.toLowerCase() === courseCode.toLowerCase()) {
              if (!batchName || c.batchName === batchName) return true;
            }
            return false;
          });
          if (match) foundGroup = match;
        });
        if (foundGroup) {
          setSelectedCourseGroup(foundGroup);
          const target = foundGroup.sections[0];
          if (target) setSelectedPoRecOffering(target);
          return;
        }
      }

      if (state?.view === "course_group" || (courseCode && (!state || state.view !== "dashboard"))) {
        setSelectedPoRecOffering(null);
        let found = null;
        Object.values(groupedCoursesBySession).forEach((courseList) => {
          const match = courseList.find((c) => {
            if (state?.groupKey && c.groupKey === state.groupKey) return true;
            if (courseCode && c.courseCode.toLowerCase() === courseCode.toLowerCase()) {
              if (!batchName || c.batchName === batchName) return true;
            }
            return false;
          });
          if (match) found = match;
        });
        if (found) {
          setSelectedCourseGroup(found);
          return;
        }
      }

      // Navigated back to dashboard / all courses
      setSelectedPoRecOffering(null);
      setSelectedCourseGroup(null);
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [groupedCoursesBySession]);

  // Initial load or session refresh sync with URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const courseCode = params.get("course");
    const batchName = params.get("batch");
    const state = window.history.state;

    const viewParam = params.get("view");
    if (courseCode || state?.view === "course_group" || state?.view === "po_recommendation" || viewParam === "po-recommendation") {
      let found = null;
      Object.values(groupedCoursesBySession).forEach((courseList) => {
        const match = courseList.find((c) => {
          if (state?.groupKey && c.groupKey === state.groupKey) return true;
          if (courseCode && c.courseCode.toLowerCase() === courseCode.toLowerCase()) {
            if (!batchName || c.batchName === batchName) return true;
          }
          return false;
        });
        if (match) found = match;
      });
      if (found) {
        setSelectedCourseGroup(found);
        if (state?.view === "po_recommendation" || viewParam === "po-recommendation") {
          setSelectedPoRecOffering(found.sections[0]);
        }
      }
    } else if (!courseCode && (!state || state.view === "dashboard") && selectedCourseGroup) {
      setSelectedCourseGroup(null);
      setSelectedPoRecOffering(null);
    }
  }, [groupedCoursesBySession]);

  const uniqueFilteredCoursesCount = useMemo(() => {
    return Object.values(groupedCoursesBySession).reduce((sum, list) => {
      const filtered = selectedCategory ? list.filter(cg => (cg.courseType || 'theory') === selectedCategory) : list;
      return sum + filtered.length;
    }, 0);
  }, [groupedCoursesBySession, selectedCategory]);

  const totalUniqueCoursesCount = useMemo(() => {
    const list = selectedCategory ? offerings.filter(o => (o.course?.courseType || 'theory') === selectedCategory) : offerings;
    const set = new Set(list.map((o) => `${o.course?.courseCode || o.course?._id}_${o.batch?.name || ''}`));
    return set.size;
  }, [offerings, selectedCategory]);

  // Compute aggregated stats for Root Landing Page Category Cards (follows active filter)
  const categoryStats = useMemo(() => {
    const calc = (type) => {
      const filtered = filteredOfferings.filter(o => (o.course?.courseType || 'theory') === type);
      const courseKeys = new Set(
        filtered.map(o => `${o.semester?._id || o.semester?.semesterName || ''}_${o.academicYear || o.semester?.academicYear || ''}_${o.course?.courseCode || o.course?._id}_${o.batch?.name || ''}`)
      );
      const batches = Array.from(new Set(filtered.map(o => o.batch?.name).filter(Boolean))).sort((a, b) =>
        String(a).localeCompare(String(b), undefined, { numeric: true })
      );
      const levelTerms = Array.from(new Set(filtered.map(o => {
        const l = o.course?.level;
        const t = o.course?.term;
        return (l && t) ? `L-${l}, T-${t}` : null;
      }).filter(Boolean))).sort();
      const sessionCount = new Set(
        filtered.map(o => `${(o.semester?.semesterName || '').toLowerCase()}_${o.academicYear || o.semester?.academicYear || ''}`)
      ).size;

      const totalSections = filtered.length;
      const totalStudents = filtered.reduce((sum, o) => {
        return sum + (o.studentCount ?? (Array.isArray(o.students) ? o.students.length : 0));
      }, 0);

      return {
        courseCount: courseKeys.size,
        batches: batches.length > 0 ? batches.join(', ') : 'N/A',
        batchCount: batches.length,
        levelTerms: levelTerms.length > 0 ? levelTerms.join(', ') : 'N/A',
        sessionCount,
        totalSections,
        totalStudents
      };
    };

    const allCourseKeys = new Set(
      offerings.map(o => `${o.semester?._id || o.semester?.semesterName || ''}_${o.academicYear || o.semester?.academicYear || ''}_${o.course?.courseCode || o.course?._id}_${o.batch?.name || ''}`)
    );

    return {
      theory: calc('theory'),
      sessional: calc('sessional'),
      totalAllCourses: allCourseKeys.size,
      totalFilteredCourses: calc('theory').courseCount + calc('sessional').courseCount
    };
  }, [filteredOfferings, offerings]);

  // Dynamic session heading & badge label reflecting active filter on My Courses
  const filterDisplayInfo = useMemo(() => {
    if (isCurrent) {
      return {
        heading: `${activeTerm} (${activeYear})`,
        badge: 'Active Semester',
        badgeClass: 'bg-green-100 text-green-800',
        cardTag: activeTerm.toUpperCase()
      };
    }
    if (isPrevious) {
      const prevLabel = previousSemesterInfo
        ? (previousSemesterInfo.year ? `${previousSemesterInfo.term} (${previousSemesterInfo.year})` : previousSemesterInfo.term)
        : 'Previous Semester';
      return {
        heading: prevLabel,
        badge: 'Previous Semester',
        badgeClass: 'bg-amber-100 text-amber-800',
        cardTag: previousSemesterInfo ? previousSemesterInfo.term.toUpperCase() : 'PREVIOUS'
      };
    }
    const scopeLabel = 'Completed Semesters';
    const hasTerm = selectedTerm !== 'ALL';
    const hasYear = selectedYear !== 'ALL';
    let heading = scopeLabel;
    let cardTag = 'COMPLETED';
    if (hasTerm && hasYear) {
      heading = `${selectedTerm} (${selectedYear})`;
      cardTag = `${selectedTerm.toUpperCase()} ${selectedYear}`;
    } else if (hasTerm) {
      heading = `${selectedTerm} — ${scopeLabel}`;
      cardTag = selectedTerm.toUpperCase();
    } else if (hasYear) {
      heading = `${selectedYear} — ${scopeLabel}`;
      cardTag = String(selectedYear);
    }
    return {
      heading,
      badge: 'All Completed',
      badgeClass: 'bg-slate-100 text-slate-700',
      cardTag
    };
  }, [isCurrent, isPrevious, previousSemesterInfo, activeTerm, activeYear, selectedTerm, selectedYear]);

  // Reusable Filter Bar shared between My Courses landing page and Category course lists
  const renderFilterBar = (showingCount, totalCount) => {
    const lockedTermLabel = isCurrent
      ? activeTerm
      : previousSemesterInfo?.term || 'None';
    const lockedYearLabel = isCurrent
      ? String(activeYear)
      : previousSemesterInfo?.year ? String(previousSemesterInfo.year) : 'N/A';

    return (
      <div className="pt-3 border-t border-green-100/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Semester Scope Filter */}
          <div className="flex items-center gap-1.5 bg-green-50/80 px-3 py-1.5 rounded-xl border border-green-200 text-green-900 text-xs font-bold shadow-xs">
            <Filter size={13} className="text-green-700 shrink-0" />
            <span className="text-green-700 font-bold">Semester:</span>
            <select
              value={semesterFilter}
              onChange={(e) => {
                const val = e.target.value
                setSemesterFilter(val)
                if (val === 'current' || val === 'previous') {
                  setSelectedTerm('ALL')
                  setSelectedYear('ALL')
                }
              }}
              className="bg-transparent text-xs font-extrabold text-green-900 focus:outline-none cursor-pointer pr-1"
            >
              <option value="current">Active Semester</option>
              <option value="previous">Previous Semester</option>
              <option value="completed">Completed Semesters</option>
            </select>
          </div>

          {/* Term Filter */}
          <div
            className={`flex items-center gap-1.5 bg-green-50/80 px-3 py-1.5 rounded-xl border border-green-200 text-green-900 text-xs font-bold shadow-xs transition-all ${
              isLockedFilter ? 'cursor-default select-none' : 'focus-within:ring-2 focus-within:ring-green-400/40'
            }`}
          >
            <span className="text-green-700 font-bold">Term:</span>
            {isLockedFilter ? (
              <span className="text-xs font-extrabold text-green-900">{lockedTermLabel}</span>
            ) : (
              <select
                value={selectedTerm}
                onChange={(e) => setSelectedTerm(e.target.value)}
                className="bg-transparent text-xs font-extrabold text-green-900 focus:outline-none pr-1 cursor-pointer"
              >
                <option value="ALL">All Terms</option>
                {availableTerms.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            )}
          </div>

          {/* Year Filter */}
          <div
            className={`flex items-center gap-1.5 bg-green-50/80 px-3 py-1.5 rounded-xl border border-green-200 text-green-900 text-xs font-bold shadow-xs transition-all ${
              isLockedFilter ? 'cursor-default select-none' : 'focus-within:ring-2 focus-within:ring-green-400/40'
            }`}
          >
            <span className="text-green-700 font-bold">Year:</span>
            {isLockedFilter ? (
              <span className="text-xs font-extrabold text-green-900">{lockedYearLabel}</span>
            ) : (
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="bg-transparent text-xs font-extrabold text-green-900 focus:outline-none pr-1 cursor-pointer"
              >
                <option value="ALL">All Years</option>
                {availableYears.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            )}
          </div>

          {/* Reset filter shortcut */}
          {!isLockedFilter && (selectedTerm !== 'ALL' || selectedYear !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setSelectedTerm('ALL')
                setSelectedYear('ALL')
              }}
              className="text-[11px] font-bold text-gray-500 hover:text-red-600 px-2 py-1 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
              title="Reset Term and Year filters to All"
            >
              Reset
            </button>
          )}
        </div>

        {/* Courses Count Badge */}
        <div className="text-xs font-bold text-gray-500">
          Showing <span className="text-green-800 font-extrabold">{showingCount}</span> of {totalCount} Courses
        </div>
      </div>
    );
  };
 
  const sessionOrder = Object.keys(groupedCoursesBySession).sort((a, b) => {
    const yearA = parseInt(a.match(/\d+/)?.[0] || 0);
    const yearB = parseInt(b.match(/\d+/)?.[0] || 0);
    if (yearA !== yearB) {
      return yearB - yearA;
    }
    const getSeasonPriority = (name) => {
      const lower = name.toLowerCase();
      if (lower.includes('fall') || lower.includes('autumn')) return 3;
      if (lower.includes('summer')) return 2;
      if (lower.includes('spring')) return 1;
      return 0;
    };
    return getSeasonPriority(b) - getSeasonPriority(a);
  });

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-green-50/10 to-blue-50/10 p-8">
      <div className="max-w-6xl mx-auto space-y-8">
        {error && (
          <div className="p-4 rounded-xl flex items-center gap-3 bg-red-50 text-red-700 border border-red-200 shadow-sm font-medium">
            <AlertCircle size={20} />
            {error}
          </div>
        )}
 
        {/* Conditional View: 1. PO Recommendation Separate View OR 2. Drill-down Section Selection View OR 3. Main Courses Landing View */}
        {selectedPoRecOffering ? (
          <div className="space-y-6 animate-fadeIn">
            {/* Top Navigation Bar */}
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  onClick={handleBackFromPoRec}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-emerald-50 text-gray-700 hover:text-emerald-800 rounded-xl border border-gray-200 hover:border-emerald-300 shadow-xs hover:shadow-sm font-bold text-xs transition-all cursor-pointer group"
                >
                  <ArrowLeft size={15} className="group-hover:-translate-x-1 transition-transform text-emerald-700" />
                  <span>Back to Course Sections</span>
                </button>

                {(selectedCourseGroup?.courseType || selectedCategory) === 'sessional' ? (
                  <button
                    type="button"
                    onClick={handleSwitchToTheoryCourses}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-green-50 text-gray-700 hover:text-green-800 rounded-xl border border-gray-200 hover:border-green-300 shadow-xs hover:shadow-sm font-bold text-xs transition-all cursor-pointer group"
                  >
                    <BookOpen size={14} className="group-hover:scale-110 transition-transform text-green-700" />
                    <span>Back to Theory Courses</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSwitchToSessionalCourses}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-blue-50 text-gray-700 hover:text-blue-800 rounded-xl border border-gray-200 hover:border-blue-300 shadow-xs hover:shadow-sm font-bold text-xs transition-all cursor-pointer group"
                  >
                    <FlaskConical size={14} className="group-hover:scale-110 transition-transform text-blue-700" />
                    <span>Back to Sessional Courses</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs font-semibold text-gray-500 bg-white px-3.5 py-1.5 rounded-xl border border-gray-200 shadow-2xs flex-wrap">
                <span>Course: <strong className="text-gray-800">{selectedCourseGroup?.courseCode}</strong></span>
                <span className="text-gray-300">•</span>
                <span>Batch: <strong className="text-emerald-800">{selectedPoRecOffering.batch?.name || selectedCourseGroup?.batchName}</strong></span>
                <span className="text-gray-300">•</span>
                <span>Session: <strong className="text-gray-800">{selectedCourseGroup?.sessionName}</strong></span>
              </div>
            </div>

            {/* PO Recommendation Matrix Component */}
            <Suspense fallback={
              <div className="bg-white rounded-2xl shadow-md border border-emerald-100 p-12 flex flex-col items-center justify-center gap-4">
                <Loader2 className="animate-spin text-emerald-700" size={36} />
                <p className="text-gray-500 font-semibold">Loading PO Recommendation Matrix...</p>
              </div>
            }>
              <PORecommendationMatrix
                key={selectedPoRecOffering._id || 'po-rec-dashboard'}
                offering={selectedPoRecOffering}
                initialStudentList={[]}
              />
            </Suspense>
          </div>
        ) : selectedCourseGroup ? (
          /* Smooth Professional Drill-Down Section Selection View */
          <div className="space-y-6 animate-fadeIn">
            {/* Top Navigation & Session Info */}
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  onClick={handleBackToAllCourses}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-green-50 text-gray-700 hover:text-green-800 rounded-xl border border-gray-200 hover:border-green-300 shadow-xs hover:shadow-sm font-bold text-xs transition-all cursor-pointer group"
                >
                  <ArrowLeft size={15} className="group-hover:-translate-x-1 transition-transform text-green-700" />
                  <span>Back to All Courses</span>
                </button>

                {(selectedCourseGroup?.courseType || selectedCategory) === 'sessional' ? (
                  <button
                    type="button"
                    onClick={handleSwitchToTheoryCourses}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-green-50 text-gray-700 hover:text-green-800 rounded-xl border border-gray-200 hover:border-green-300 shadow-xs hover:shadow-sm font-bold text-xs transition-all cursor-pointer group"
                  >
                    <BookOpen size={14} className="group-hover:scale-110 transition-transform text-green-700" />
                    <span>Back to Theory Courses</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSwitchToSessionalCourses}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-blue-50 text-gray-700 hover:text-blue-800 rounded-xl border border-gray-200 hover:border-blue-300 shadow-xs hover:shadow-sm font-bold text-xs transition-all cursor-pointer group"
                  >
                    <FlaskConical size={14} className="group-hover:scale-110 transition-transform text-blue-700" />
                    <span>Back to Sessional Courses</span>
                  </button>
                )}
              </div>

              <span className="text-xs font-semibold text-gray-500 bg-white px-3 py-1.5 rounded-lg border border-gray-200 shadow-2xs">
                Session: <strong className="text-gray-700">{selectedCourseGroup.sessionName}</strong>
              </span>
            </div>

            {/* Selected Course Context Header Card (Acts as the primary heading in this view) */}
            <div className="bg-gradient-to-br from-white via-white to-green-50/30 p-6 md:p-7 rounded-2xl shadow-md border border-green-200/60 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="bg-green-100 text-green-800 text-xs px-2.5 py-1 rounded-full font-extrabold uppercase">
                      {selectedCourseGroup.semesterName}
                    </span>
                    <span className="bg-blue-100 text-blue-800 text-xs px-2.5 py-1 rounded-full font-extrabold uppercase tracking-wide">
                      {selectedCourseGroup.sections.length} {selectedCourseGroup.sections.length === 1 ? 'Section' : 'Sections'}
                    </span>
                  </div>
                  <h2 className="text-2xl md:text-3xl font-extrabold text-gray-800 pt-1">
                    {selectedCourseGroup.courseCode} — {selectedCourseGroup.courseName}
                  </h2>
                  <p className="text-gray-500 text-xs md:text-sm font-medium">
                    Choose a section below to enter the classroom and manage assessments, marks entry, and CO-PO attainment.
                  </p>
                </div>

                {/* PO Recommendation Button (Green Theme Color) */}
                <div className="shrink-0">
                  <button
                    type="button"
                    onClick={handleOpenPoRec}
                    className="flex items-center gap-2 px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold rounded-xl shadow-md hover:shadow-lg transition-all active:scale-95 cursor-pointer border border-emerald-800 group"
                    title={`View PO Recommendation for Batch ${selectedCourseGroup.batchName || ''}`}
                  >
                    <Award size={16} className="group-hover:scale-110 transition-transform text-emerald-200" />
                    <span>PO Recommendation</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-3 border-t border-gray-100 text-xs text-gray-600 font-semibold">
                <div>Batch: <span className="font-bold text-gray-800">{selectedCourseGroup.batchName}</span></div>
                <div className="text-gray-300">•</div>
                <div>Level & Term: <span className="font-bold text-purple-800">L-{selectedCourseGroup.level}, T-{selectedCourseGroup.term}</span></div>
                <div className="text-gray-300">•</div>
                <div>Credits: <span className="font-bold text-gray-800">{selectedCourseGroup.creditHours} Credits</span></div>
                <div className="text-gray-300">•</div>
                <div className="flex items-center gap-1.5">
                  <GraduationCap size={14} className="text-green-600" />
                  <span>Total Enrolled: <strong className="text-gray-800">{selectedCourseGroup.totalStudents} Students</strong></span>
                </div>
              </div>
            </div>

            {/* Sections Grid - Renders the individual section cards with their Open Classroom actions */}
            <div className="space-y-4">
              <h3 className="text-base font-bold text-gray-800 flex items-center gap-2">
                <Users size={18} className="text-green-700" />
                Available Sections
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {selectedCourseGroup.sections.map((offering) => (
                  <div
                    key={offering._id}
                    onClick={() => handleSelectOffering(offering)}
                    onMouseEnter={() => {
                      import('../marks/QuestionPaperEditor').catch(() => {})
                    }}
                    className="bg-white hover:bg-gradient-to-br hover:from-white hover:to-green-50/20 p-6 rounded-2xl shadow-md hover:shadow-xl border border-gray-200/60 hover:border-green-300 transition-all duration-300 cursor-pointer group flex flex-col justify-between"
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="bg-green-100 text-green-800 text-xs px-2.5 py-1 rounded-full font-extrabold uppercase">
                          {offering.semester?.semesterName || 'SEMESTER'}
                        </span>
                        <span className="bg-purple-100 text-purple-800 text-xs px-2.5 py-1 rounded-full font-extrabold uppercase tracking-wide">
                          Section {offering.section || 'A'}
                        </span>
                      </div>
                      <div>
                        <h3 className="text-xl font-bold text-gray-800 group-hover:text-green-800 transition-colors">
                          {offering.course?.courseCode}
                        </h3>
                        <p className="text-gray-600 text-sm font-semibold truncate">
                          {offering.course?.courseName}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-2 text-xs text-gray-500 font-semibold border-t border-gray-50">
                        <div>Batch: <span className="font-bold text-gray-700">{offering.batch?.name || 'N/A'}</span></div>
                        <div>Level & Term: <span className="font-bold text-purple-800">L-{offering.course?.level || '1'}, T-{offering.course?.term || 'I'}</span></div>
                        <div>Credits: <span className="font-bold text-gray-700">{offering.course?.creditHours} Credits</span></div>
                        <div className="flex items-center gap-1">
                          <GraduationCap size={12} className="text-green-600" />
                          Students: <span className="font-bold text-gray-700">{offering.studentCount ?? 0}</span>
                        </div>
                      </div>
                    </div>
                    
                    <div className="mt-6 pt-4 border-t border-gray-100 flex items-center justify-end text-sm font-bold text-green-700">
                      <span className="flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                        <span>Open Classroom</span>
                        <ChevronRight size={16} />
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : selectedCategory === null ? (
          /* ROOT LANDING VIEW: "My Courses" Header + 2 Category Cards (Theory & Sessional) */
          <div className="space-y-8 animate-fadeIn">
            {/* Header Card with Shared Filter Bar */}
            <div className="bg-gradient-to-br from-white via-white to-green-50/20 backdrop-blur-lg p-6 md:p-7 rounded-2xl shadow-xl border border-green-200/50 space-y-5">
              <div className="flex flex-row justify-between items-start gap-4">
                <div className="space-y-1 flex-1 min-w-0">
                  <h1 className="text-2xl md:text-3xl font-extrabold bg-gradient-to-r from-green-800 via-green-600 to-blue-700 bg-clip-text text-transparent">
                    My Courses
                  </h1>
                  <p className="text-gray-600 text-sm md:text-base font-medium">
                    Select a course category to manage assessments, marks entry, and CO-PO attainment.
                  </p>
                </div>

                <div className="shrink-0 flex items-center gap-2 pt-0.5">
                  <button
                    onClick={handleRefresh}
                    disabled={isRefreshing || loading}
                    title="Refresh Courses"
                    className="p-2 md:p-2.5 bg-white hover:bg-green-50 text-gray-600 hover:text-green-800 rounded-xl border border-gray-200 hover:border-green-300 shadow-xs hover:shadow-sm transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center cursor-pointer group"
                    aria-label="Refresh"
                  >
                    <RefreshCw size={16} className={`text-green-600 group-hover:rotate-180 transition-transform duration-500 ${isRefreshing ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {renderFilterBar(categoryStats.totalFilteredCourses, categoryStats.totalAllCourses)}
            </div>

            {/* Active/Filtered Session Heading & 2 Category Cards */}
            <div className="space-y-6">
              <h2 className="text-2xl font-extrabold text-gray-800 flex items-center gap-3 flex-wrap border-b pb-3 border-gray-200">
                <BookOpen size={24} className="text-green-700 font-semibold" />
                {filterDisplayInfo.heading}
                <span className={`text-xs px-3 py-1 rounded-full font-bold ${filterDisplayInfo.badgeClass}`}>
                  {filterDisplayInfo.badge}
                </span>
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Theory Courses Card */}
                <div
                  onClick={() => {
                    setSelectedCategory('theory')
                  }}
                  className="bg-white hover:bg-gradient-to-br hover:from-white hover:to-green-50/20 p-6 md:p-7 rounded-2xl shadow-md hover:shadow-xl border border-gray-200/60 hover:border-green-300 transition-all duration-300 cursor-pointer group flex flex-col justify-between"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="bg-green-100 text-green-800 text-xs px-2.5 py-1 rounded-full font-extrabold uppercase">
                        {filterDisplayInfo.cardTag}
                      </span>
                      <span className="bg-blue-100 text-blue-800 text-xs px-2.5 py-1 rounded-full font-extrabold uppercase tracking-wide">
                        {categoryStats.theory.courseCount} {categoryStats.theory.courseCount === 1 ? 'Course' : 'Courses'}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-xl font-bold text-gray-800 group-hover:text-green-800 transition-colors flex items-center gap-2">
                        <BookOpen size={20} className="text-green-700 shrink-0" />
                        Theory Courses
                      </h3>
                      <p className="text-gray-600 text-sm font-semibold truncate mt-0.5">
                        Assigned lecture &amp; theory-based curriculum
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2 text-xs text-gray-500 font-semibold border-t border-gray-50">
                      <div>
                        {categoryStats.theory.batchCount > 1 ? `Batches (${categoryStats.theory.batchCount}): ` : 'Batch: '}
                        <span className="font-bold text-gray-700">{categoryStats.theory.batches}</span>
                      </div>
                      <div>Level &amp; Term: <span className="font-bold text-purple-800">{categoryStats.theory.levelTerms}</span></div>
                      <div>Sections: <span className="font-bold text-gray-700">{categoryStats.theory.totalSections} {categoryStats.theory.totalSections === 1 ? 'Section' : 'Sections'}</span></div>
                      <div className="flex items-center gap-1">
                        <GraduationCap size={12} className="text-green-600" />
                        Students: <span className="font-bold text-gray-700">{categoryStats.theory.totalStudents}</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 pt-4 border-t border-gray-100 flex items-center justify-end text-sm font-bold text-green-700">
                    <span className="flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                      <span>Open Theory Courses</span>
                      <ChevronRight size={16} />
                    </span>
                  </div>
                </div>

                {/* Sessional (Lab) Courses Card */}
                <div
                  onClick={() => {
                    setSelectedCategory('sessional')
                  }}
                  className="bg-white hover:bg-gradient-to-br hover:from-white hover:to-blue-50/20 p-6 md:p-7 rounded-2xl shadow-md hover:shadow-xl border border-gray-200/60 hover:border-blue-300 transition-all duration-300 cursor-pointer group flex flex-col justify-between"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="bg-green-100 text-green-800 text-xs px-2.5 py-1 rounded-full font-extrabold uppercase">
                        {filterDisplayInfo.cardTag}
                      </span>
                      <span className="bg-blue-100 text-blue-800 text-xs px-2.5 py-1 rounded-full font-extrabold uppercase tracking-wide">
                        {categoryStats.sessional.courseCount} {categoryStats.sessional.courseCount === 1 ? 'Course' : 'Courses'}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-xl font-bold text-gray-800 group-hover:text-blue-800 transition-colors flex items-center gap-2">
                        <FlaskConical size={20} className="text-blue-700 shrink-0" />
                        Sessional (Lab) Courses
                      </h3>
                      <p className="text-gray-600 text-sm font-semibold truncate mt-0.5">
                        Laboratory experiments &amp; practical sessions
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2 text-xs text-gray-500 font-semibold border-t border-gray-50">
                      <div>
                        {categoryStats.sessional.batchCount > 1 ? `Batches (${categoryStats.sessional.batchCount}): ` : 'Batch: '}
                        <span className="font-bold text-gray-700">{categoryStats.sessional.batches}</span>
                      </div>
                      <div>Level &amp; Term: <span className="font-bold text-purple-800">{categoryStats.sessional.levelTerms}</span></div>
                      <div>Sections: <span className="font-bold text-gray-700">{categoryStats.sessional.totalSections} {categoryStats.sessional.totalSections === 1 ? 'Section' : 'Sections'}</span></div>
                      <div className="flex items-center gap-1">
                        <GraduationCap size={12} className="text-blue-600" />
                        Students: <span className="font-bold text-gray-700">{categoryStats.sessional.totalStudents}</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 pt-4 border-t border-gray-100 flex items-center justify-end text-sm font-bold text-blue-700">
                    <span className="flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                      <span>Open Sessional Courses</span>
                      <ChevronRight size={16} />
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* CATEGORY COURSES VIEW: Shows courses for selected category with Back button & Filters */
          <div className="space-y-6 animate-fadeIn">
            {/* Top Navigation */}
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory(null)
                    setSelectedCourseGroup(null)
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-green-50 text-gray-700 hover:text-green-800 rounded-xl border border-gray-200 hover:border-green-300 shadow-xs hover:shadow-sm font-bold text-xs transition-all cursor-pointer group"
                >
                  <ArrowLeft size={15} className="group-hover:-translate-x-1 transition-transform text-green-700" />
                  <span>Back to Course Categories</span>
                </button>

                {selectedCategory === 'sessional' ? (
                  <button
                    type="button"
                    onClick={handleSwitchToTheoryCourses}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-green-50 text-gray-700 hover:text-green-800 rounded-xl border border-gray-200 hover:border-green-300 shadow-xs hover:shadow-sm font-bold text-xs transition-all cursor-pointer group"
                  >
                    <BookOpen size={14} className="group-hover:scale-110 transition-transform text-green-700" />
                    <span>Back to Theory Courses</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSwitchToSessionalCourses}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-blue-50 text-gray-700 hover:text-blue-800 rounded-xl border border-gray-200 hover:border-blue-300 shadow-xs hover:shadow-sm font-bold text-xs transition-all cursor-pointer group"
                  >
                    <FlaskConical size={14} className="group-hover:scale-110 transition-transform text-blue-700" />
                    <span>Back to Sessional Courses</span>
                  </button>
                )}
              </div>

              <span className="text-xs font-semibold text-gray-500 bg-white px-3 py-1.5 rounded-lg border border-gray-200 shadow-2xs">
                Session: <strong className="text-gray-700">{activeTerm} ({activeYear})</strong>
              </span>
            </div>

            {/* Header Card with Filter Bar */}
            <div className="bg-gradient-to-br from-white via-white to-green-50/20 backdrop-blur-lg p-6 md:p-7 rounded-2xl shadow-xl border border-green-200/50 space-y-5">
              <div className="flex flex-row justify-between items-start gap-4">
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={`text-xs px-2.5 py-0.5 rounded-full font-extrabold uppercase ${
                      selectedCategory === 'theory' ? 'bg-green-100 text-green-800' : 'bg-blue-100 text-blue-800'
                    }`}>
                      {selectedCategory === 'theory' ? 'Theory Courses' : 'Sessional Courses'}
                    </span>
                  </div>
                  <h1 className="text-2xl md:text-3xl font-extrabold bg-gradient-to-r from-green-800 via-green-600 to-blue-700 bg-clip-text text-transparent pt-1">
                    {selectedCategory === 'theory' ? 'Theory Courses' : 'Sessional (Lab) Courses'}
                  </h1>
                  <p className="text-gray-600 text-sm md:text-base font-medium">
                    Select one of your assigned {selectedCategory === 'theory' ? 'theory' : 'sessional'} courses to manage assessments, marks entry, and CO-PO attainment.
                  </p>
                </div>

                <div className="shrink-0 flex items-center gap-2 pt-0.5">
                  <button
                    onClick={handleRefresh}
                    disabled={isRefreshing || loading}
                    title="Refresh Courses"
                    className="p-2 md:p-2.5 bg-white hover:bg-green-50 text-gray-600 hover:text-green-800 rounded-xl border border-gray-200 hover:border-green-300 shadow-xs hover:shadow-sm transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center cursor-pointer group"
                    aria-label="Refresh"
                  >
                    <RefreshCw size={16} className={`text-green-600 group-hover:rotate-180 transition-transform duration-500 ${isRefreshing ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {/* Shared Filter Row: Semesters, Term, Year */}
              {renderFilterBar(uniqueFilteredCoursesCount, totalUniqueCoursesCount)}
            </div>

            {/* Refresh Loading Badge */}
            {isRefreshing && (
              <div className="flex items-center justify-center animate-fadeIn py-1">
                <div className="inline-flex items-center gap-2.5 bg-white/90 backdrop-blur-md px-4 py-2 rounded-full border border-green-200 shadow-sm text-green-900 text-xs font-bold transition-all">
                  <Loader2 size={14} className="animate-spin text-green-600" />
                  <span>Refreshing courses...</span>
                  <span className="flex h-2 w-2 relative">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-green-600"></span>
                  </span>
                </div>
              </div>
            )}

            {/* Grouped Course Cards List */}
            <div className="space-y-12">
              {offerings.length === 0 ? (
                <div className="bg-white p-12 rounded-2xl border-2 border-dashed border-gray-300 text-center space-y-4 max-w-2xl mx-auto">
                  <Users size={48} className="mx-auto text-gray-400" />
                  <p className="text-gray-500 font-medium text-lg">
                    No courses have been assigned to you.
                  </p>
                  <p className="text-sm text-gray-400">
                    Please contact the Administrator to assign your courses.
                  </p>
                </div>
              ) : uniqueFilteredCoursesCount === 0 ? (
                <div className="bg-white p-10 md:p-12 rounded-2xl border border-emerald-100 text-center space-y-4 max-w-2xl mx-auto shadow-md animate-fadeIn">
                  <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-200/60 shadow-xs">
                    {selectedCategory === 'sessional' ? (
                      <FlaskConical size={32} className="text-emerald-700" />
                    ) : (
                      <BookOpen size={32} className="text-emerald-700" />
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="text-xl font-extrabold text-gray-800 tracking-tight">
                      {isCurrent
                        ? `No ${selectedCategory === 'theory' ? 'Theory' : 'Sessional (Lab)'} Courses Assigned for ${activeTerm} (${activeYear})`
                        : 'No Courses Match the Selected Filter'}
                    </h3>
                    <p className="text-sm text-gray-500 font-medium max-w-lg mx-auto leading-relaxed">
                      {isCurrent ? (
                        totalUniqueCoursesCount > 0 ? (
                          <>
                            You do not have any {selectedCategory === 'theory' ? 'theory' : 'sessional (lab)'} courses assigned for the active session. You can switch to <strong className="text-emerald-800 font-bold">&quot;Completed Semesters&quot;</strong> to view your past course offerings and records.
                          </>
                        ) : (
                          <>
                            There are no {selectedCategory === 'theory' ? 'theory' : 'sessional (lab)'} courses assigned to your account for the active session ({activeTerm} {activeYear}). Please contact the department coordinator or administrator if you require course allocation.
                          </>
                        )
                      ) : (
                        <>
                          No {selectedCategory === 'theory' ? 'theory' : 'sessional (lab)'} courses found matching your selected term or year criteria. Try resetting your filters to display all assigned courses.
                        </>
                      )}
                    </p>
                  </div>

                  <div className="pt-2 flex items-center justify-center gap-3 flex-wrap">
                    {isCurrent && totalUniqueCoursesCount > 0 ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setSemesterFilter('completed')
                            setSelectedTerm('ALL')
                            setSelectedYear('ALL')
                          }}
                          className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white text-xs font-extrabold rounded-xl transition-all shadow-md hover:shadow-lg cursor-pointer border border-emerald-800 group"
                        >
                          <Filter size={14} className="text-emerald-200 group-hover:scale-110 transition-transform" />
                          <span>View Completed Semesters</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setSemesterFilter('all')
                            setSelectedTerm('ALL')
                            setSelectedYear('ALL')
                          }}
                          className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-50 hover:bg-emerald-100 active:scale-95 text-emerald-800 border border-emerald-300 text-xs font-bold rounded-xl transition-all shadow-2xs cursor-pointer group"
                        >
                          <RefreshCw size={13} className="text-emerald-700 group-hover:rotate-180 transition-transform duration-500" />
                          <span>Reset Filters (Show All)</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setSemesterFilter('all')
                          setSelectedTerm('ALL')
                          setSelectedYear('ALL')
                        }}
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white text-xs font-extrabold rounded-xl transition-all shadow-md hover:shadow-lg cursor-pointer border border-emerald-800 group"
                      >
                        <RefreshCw size={14} className="text-emerald-200 group-hover:rotate-180 transition-transform duration-500" />
                        <span>Reset Filters</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                sessionOrder.map((sessionName) => {
                  const allCoursesInSession = groupedCoursesBySession[sessionName] || [];
                  const coursesInSession = allCoursesInSession.filter(cg => (cg.courseType || 'theory') === selectedCategory);
                  if (coursesInSession.length === 0) return null;

                  return (
                    <div key={sessionName} className="space-y-6">
                      <h2 className="text-2xl font-extrabold text-gray-800 flex items-center gap-3 border-b pb-3 border-gray-200">
                        <BookOpen size={24} className="text-green-700 font-semibold" />
                        {sessionName}
                        <span className="text-xs bg-green-100 text-green-800 px-3 py-1 rounded-full font-bold">
                          {coursesInSession.length} {coursesInSession.length === 1 ? 'Course' : 'Courses'}
                        </span>
                      </h2>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {coursesInSession.map((courseGroup) => (
                          <div
                            key={courseGroup.groupKey}
                            onClick={() => handleSelectCourseGroup(courseGroup)}
                            className="bg-white hover:bg-gradient-to-br hover:from-white hover:to-green-50/20 p-6 rounded-2xl shadow-md hover:shadow-xl border border-gray-200/60 hover:border-green-300 transition-all duration-300 cursor-pointer group flex flex-col justify-between"
                          >
                            <div className="space-y-4">
                              <div className="flex items-center justify-between">
                                <span className="bg-green-100 text-green-800 text-xs px-2.5 py-1 rounded-full font-extrabold uppercase">
                                  {courseGroup.semesterName}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  {courseGroup.courseType === 'sessional' && (
                                    <span className="bg-blue-100 text-blue-700 text-[10px] px-2 py-0.5 rounded-full font-bold">
                                      🔬 Lab
                                    </span>
                                  )}
                                  <span className="bg-blue-100 text-blue-800 text-xs px-2.5 py-1 rounded-full font-extrabold uppercase tracking-wide">
                                    {courseGroup.sections.length} {courseGroup.sections.length === 1 ? 'Section' : 'Sections'}
                                  </span>
                                </div>
                              </div>
                              <div>
                                <h3 className="text-xl font-bold text-gray-800 group-hover:text-green-800 transition-colors">
                                  {courseGroup.courseCode}
                                </h3>
                                <p className="text-gray-600 text-sm font-semibold truncate">
                                  {courseGroup.courseName}
                                </p>
                              </div>

                              <div className="grid grid-cols-2 gap-2 pt-2 text-xs text-gray-500 font-semibold border-t border-gray-50">
                                <div>Batch: <span className="font-bold text-gray-700">{courseGroup.batchName}</span></div>
                                <div>Level &amp; Term: <span className="font-bold text-purple-800">L-{courseGroup.level}, T-{courseGroup.term}</span></div>
                                <div>Credits: <span className="font-bold text-gray-700">{courseGroup.creditHours} Credits</span></div>
                                <div className="flex items-center gap-1">
                                  <GraduationCap size={12} className="text-green-600" />
                                  Students: <span className="font-bold text-gray-700">{courseGroup.totalStudents}</span>
                                </div>
                              </div>
                            </div>
                            
                            <div className="mt-6 pt-4 border-t border-gray-100 flex items-center justify-end text-sm font-bold text-green-700">
                              <span className="flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                                <span>Open Course</span>
                                <ChevronRight size={16} />
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Batch Selector Modal (in case a course has multiple batches) */}
      {showBatchSelectModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-100 text-emerald-800 rounded-xl">
                  <Award size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-gray-800">Select Batch for PO Recommendation</h3>
                  <p className="text-xs text-gray-500">Choose which batch you would like to view</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowBatchSelectModal(false)}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2.5">
              {uniqueBatchesInGroup.map((b) => (
                <button
                  key={b.batchName}
                  type="button"
                  onClick={() => handleSelectBatchForPoRec(b)}
                  className="w-full flex items-center justify-between p-3.5 rounded-xl border border-gray-200 hover:border-emerald-500 hover:bg-emerald-50/50 transition-all text-left cursor-pointer group"
                >
                  <div>
                    <div className="font-bold text-sm text-gray-800 group-hover:text-emerald-900">
                      Batch: {b.batchName}
                    </div>
                    <div className="text-xs text-gray-500">
                      {b.sectionsCount} {b.sectionsCount === 1 ? 'Section' : 'Sections'} • {b.studentCount} Students
                    </div>
                  </div>
                  <ChevronRight size={16} className="text-gray-400 group-hover:text-emerald-700 group-hover:translate-x-1 transition-all" />
                </button>
              ))}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setShowBatchSelectModal(false)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
