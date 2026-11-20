import { useState, useEffect, useMemo, useRef } from "react";
import { useAuth } from "../../context/AuthContext";
import { apiService } from "../../services/apiService";
import { formatTimeAgo, formatDetailedDateTime } from "../../utils/timeAgo";
import AdminProfileAvatar from "../layout/AdminProfileAvatar";
import ExcelImportModal from "./ExcelImportModal";
import StudentBatchMigrationModal from "./StudentBatchMigrationModal";
import StudentDeleteModal from "./StudentDeleteModal";
import UndoMigrationModal from "./UndoMigrationModal";
import {
  Calendar,
  UserPlus,
  ShieldAlert,
  LogOut,
  Plus,
  CheckCircle,
  XCircle,
  AlertCircle,
  BookOpen,
  GraduationCap,
  Layers,
  Users,
  ClipboardList,
  Network,
  Trash2,
  Edit2,
  Save,
  X,
  Check,
  GitMerge,
  GitFork,
  RotateCcw,
  Sparkles,
  CheckSquare,
  ChevronUp,
  ChevronDown,
  Bell,
  Clock,
  FileText,
  Filter,
  History,
  MessageSquare,
  RefreshCw,
  AlertTriangle,
  ArrowLeftRight,
  ShieldCheck,
  UserCheck,
  User,
  Search,
  FileSpreadsheet,
} from "lucide-react";

export default function AdminDashboard() {
  const {
    users,
    createUser,
    updateUser,
    deleteUser,
    adminResetPassword,
    logout,
    actionLoading,
    message,
    loadAdminUsers,
  } = useAuth();

  const [activeTab, setActiveTab] = useState(() => {
    return localStorage.getItem("adminActiveTab") || "users";
  });

  useEffect(() => {
    if (activeTab) {
      localStorage.setItem("adminActiveTab", activeTab);
    }
    if (activeTab === "users" && loadAdminUsers) {
      loadAdminUsers();
      const interval = setInterval(() => {
        loadAdminUsers();
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [activeTab]);

  const [newUserForm, setNewUserForm] = useState({
    fullName: "",
    email: "",
    password: "",
    designation: "Lecturer",
  });
  const [resetForm, setResetForm] = useState({
    email: "",
    newPassword: "",
  });

  const [editingTeacher, setEditingTeacher] = useState(null);
  const [editTeacherForm, setEditTeacherForm] = useState({ fullName: "", emailPrefix: "", designation: "Lecturer" });

  const [facultySearchQuery, setFacultySearchQuery] = useState("");
  const [facultySortBy, setFacultySortBy] = useState(() => {
    return localStorage.getItem("adminFacultySort") || "recent";
  });

  const handleFacultySortChange = (newSort) => {
    setFacultySortBy(newSort);
    localStorage.setItem("adminFacultySort", newSort);
  };

  const [sessions, setSessions] = useState([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [newSessionForm, setNewSessionForm] = useState({
    semesterName: "Spring",
    academicYear: new Date().getFullYear(),
    status: "active",
  });
  const [sessionError, setSessionError] = useState("");
  const [sessionSuccess, setSessionSuccess] = useState("");
  const [editingSessionId, setEditingSessionId] = useState(null);
  const [editingSessionForm, setEditingSessionForm] = useState({
    semesterName: "Spring",
    academicYear: new Date().getFullYear(),
    status: "active",
  });

  const [courses, setCourses] = useState([]);
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [courseForm, setCourseForm] = useState({
    codePrefix: "CSE",
    codeNumber: "",
    courseCode: "",
    courseName: "",
    creditHours: "3",
    department: "CSE",
    numCOs: "4",
    level: "1",
    term: "I",
    courseType: "theory",
  });
  const [editingCourseId, setEditingCourseId] = useState(null);
  const [courseFilterType, setCourseFilterType] = useState("ALL");
  const [courseFilterLevel, setCourseFilterLevel] = useState("ALL");
  const [courseFilterTerm, setCourseFilterTerm] = useState("ALL");
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [courseOutcomes, setCourseOutcomes] = useState([]);
  const [courseOutcomeForm, setCourseOutcomeForm] = useState({
    code: "",
    description: "",
  });
  const [editingCourseOutcomeId, setEditingCourseOutcomeId] = useState(null);
  const [courseMapping, setCourseMapping] = useState({});

  const [programOutcomes, setProgramOutcomes] = useState([]);
  const [programOutcomeForm, setProgramOutcomeForm] = useState({
    code: "",
    description: "",
  });
  const [editingProgramOutcomeId, setEditingProgramOutcomeId] = useState(null);

  const [batches, setBatches] = useState([]);
  const [batchesLoading, setBatchesLoading] = useState(false);
  const [batchForm, setBatchForm] = useState({ name: "" });
  const [editingBatchId, setEditingBatchId] = useState(null);
  const [selectedBatchId, setSelectedBatchId] = useState(null);
  const [batchStudents, setBatchStudents] = useState([]);
  const [studentForm, setStudentForm] = useState({ studentId: "", name: "" });
  const [editingStudentId, setEditingStudentId] = useState(null);
  const [editStudentForm, setEditStudentForm] = useState({ studentId: "", name: "" });
  const [showExcelImportModal, setShowExcelImportModal] = useState(false);
  const [selectedStudentIds, setSelectedStudentIds] = useState(new Set());
  const [migratingStudent, setMigratingStudent] = useState(null);
  const [undoingStudent, setUndoingStudent] = useState(null);
  const [deletingStudent, setDeletingStudent] = useState(null);
  const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);

  const [sections, setSections] = useState([]);
  const [sectionsLoading, setSectionsLoading] = useState(false);
  const [selectedSectionId, setSelectedSectionId] = useState(null);
  const [sectionForm, setSectionForm] = useState({ sectionName: "" });
  const [editingSectionId, setEditingSectionId] = useState(null);
  const [offeringSections, setOfferingSections] = useState([]);

  const batchLeftColRef = useRef(null);
  const [batchLeftColHeight, setBatchLeftColHeight] = useState(null);
  const [isDesktop, setIsDesktop] = useState(
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true
  );

  useEffect(() => {
    const handleResize = () => {
      const desktop = window.innerWidth >= 1024;
      setIsDesktop(desktop);
      if (batchLeftColRef.current) {
        const h = batchLeftColRef.current.offsetHeight;
        if (h > 0) setBatchLeftColHeight(h);
      }
    };
    handleResize();

    let observer = null;
    if (batchLeftColRef.current && typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => {
        if (batchLeftColRef.current) {
          const h = batchLeftColRef.current.offsetHeight;
          if (h > 0) setBatchLeftColHeight(h);
        }
      });
      observer.observe(batchLeftColRef.current);
    }

    window.addEventListener("resize", handleResize);
    return () => {
      if (observer) observer.disconnect();
      window.removeEventListener("resize", handleResize);
    };
  }, [activeTab, batches, sections, selectedBatchId, selectedSectionId]);

  const [offerings, setOfferings] = useState([]);
  const [offeringsLoading, setOfferingsLoading] = useState(false);
  const [offeringForm, setOfferingForm] = useState({
    courseId: "",
    batchId: "",
    teacherId: "",
    semesterId: "",
    section: "",
    academicYear: new Date().getFullYear(),
  });
  const [editingOfferingId, setEditingOfferingId] = useState(null);
  const [offeringFilterSemester, setOfferingFilterSemester] = useState("current");
  const [offeringFilterSemesterName, setOfferingFilterSemesterName] = useState("ALL");
  const [offeringFilterYear, setOfferingFilterYear] = useState("ALL");
  const [offeringFilterCourseType, setOfferingFilterCourseType] = useState("ALL");
  const [offeringFilterLevel, setOfferingFilterLevel] = useState("ALL");
  const [offeringFilterCourseTerm, setOfferingFilterCourseTerm] = useState("ALL");
  const [offeringCourseTypeFilter, setOfferingCourseTypeFilter] = useState("ALL");
  const [offeringCourseLevelFilter, setOfferingCourseLevelFilter] = useState("ALL");
  const [offeringCourseTermFilter, setOfferingCourseTermFilter] = useState("ALL");
  const [offeringMode, setOfferingMode] = useState("create"); // 'create' | 'replace'
  const [replaceOfferingForm, setReplaceOfferingForm] = useState({
    offeringId: "",
    newTeacherId: "",
    reason: "",
  });
  const [replacingInstructor, setReplacingInstructor] = useState(false);

  // Retake Student Modal States
  const [retakeModalOffering, setRetakeModalOffering] = useState(null);
  const [retakeStudents, setRetakeStudents] = useState([]);
  const [retakeLoading, setRetakeLoading] = useState(false);
  const [retakeCandidates, setRetakeCandidates] = useState([]);
  const [retakeCandidatesLoading, setRetakeCandidatesLoading] = useState(false);
  const [selectedRetakeBatch, setSelectedRetakeBatch] = useState('');
  const [selectedRetakeSection, setSelectedRetakeSection] = useState('');
  const [retakeSections, setRetakeSections] = useState([]);
  const [retakeSearchQuery, setRetakeSearchQuery] = useState('');
  const [retakeEnrolling, setRetakeEnrolling] = useState(false);

  // CO-PO Request Panel States
  const [pendingRequestCount, setPendingRequestCount] = useState(0);
  const [copoRequests, setCopoRequests] = useState([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [requestFilterStatus, setRequestFilterStatus] = useState("all");
  const [adminNotes, setAdminNotes] = useState({});
  const [expandedRequestId, setExpandedRequestId] = useState(null);
  const [processingRequestId, setProcessingRequestId] = useState(null);

  const fetchPendingCount = async () => {
    try {
      const data = await apiService.getCOPORequestCount();
      setPendingRequestCount(data.pending || 0);
    } catch (err) {
      console.error("Failed to fetch CO-PO request count:", err);
    }
  };

  const fetchCOPORequests = async () => {
    setRequestsLoading(true);
    try {
      const filters = {};
      if (requestFilterStatus !== "all") {
        filters.status = requestFilterStatus;
      }
      const data = await apiService.getAllCOPORequests(filters);
      setCopoRequests(data.requests || []);
      fetchPendingCount();
    } catch (err) {
      console.error("Failed to fetch CO-PO requests:", err);
    } finally {
      setRequestsLoading(false);
    }
  };

  const handleUpdateRequestStatus = async (requestId, status) => {
    const note = adminNotes[requestId] || "";
    if (status === "rejected" && !note.trim()) {
      alert("Please provide an explanation/admin note before rejecting a request.");
      return;
    }
    setProcessingRequestId(requestId);
    try {
      const res = await apiService.updateCOPORequestStatus(requestId, status, note);
      alert(res.message || "Request status updated.");
      fetchCOPORequests();
      if (status === "approved") {
        fetchCourses();
        if (selectedCourse) {
          loadCourseDetails(selectedCourse);
        }
      }
    } catch (err) {
      alert(err.message || "Failed to update request status.");
    } finally {
      setProcessingRequestId(null);
    }
  };

  useEffect(() => {
    fetchPendingCount();
    const interval = setInterval(() => {
      fetchPendingCount();
    }, 8000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (activeTab === "sessions") {
      fetchSessions();
      fetchOfferings();
    }
    if (activeTab === "courses") {
      fetchCourses();
      fetchProgramOutcomes();
    }
    if (activeTab === "programOutcomes") {
      fetchProgramOutcomes();
    }
    if (activeTab === "batches") {
      fetchBatches();
    }
    if (activeTab === "courseOfferings") {
      fetchOfferings();
      fetchSessions();
      fetchCourses();
      fetchBatches();
    }
    if (activeTab === "requests") {
      fetchCOPORequests();
    }
  }, [activeTab, requestFilterStatus]);

  // Keep offeringForm synced with the active session when not in edit mode
  useEffect(() => {
    if (!editingOfferingId && sessions.length > 0) {
      const activeSes = sessions.find((s) => s.status === "active");
      if (activeSes) {
        setOfferingForm((prev) => {
          if (prev.semesterId !== activeSes._id || prev.academicYear !== String(activeSes.academicYear)) {
            return {
              ...prev,
              semesterId: activeSes._id,
              academicYear: String(activeSes.academicYear),
            };
          }
          return prev;
        });
      }
    }
  }, [sessions, editingOfferingId]);

  useEffect(() => {
    if (selectedCourse) {
      loadCourseDetails(selectedCourse);
      if (programOutcomes.length === 0) {
        fetchProgramOutcomes();
      }
    }
  }, [selectedCourse]);

  const fetchSessions = async () => {
    setSessionsLoading(true);
    setSessionError("");
    try {
      const data = await apiService.getSessions();
      const sList = data.sessions || [];
      setSessions(sList);
      // Automatically keep offeringForm aligned with the single active session
      const activeSes = sList.find((s) => s.status === "active");
      if (activeSes) {
        setOfferingForm((prev) => {
          if (!prev.semesterId || !sList.some((s) => s._id === prev.semesterId && s.status === "active")) {
            return {
              ...prev,
              semesterId: activeSes._id,
              academicYear: String(activeSes.academicYear),
            };
          }
          return prev;
        });
      }
    } catch (err) {
      setSessionError(err.message || "Failed to load academic sessions.");
    } finally {
      setSessionsLoading(false);
    }
  };

  const fetchCourses = async () => {
    setCoursesLoading(true);
    try {
      const data = await apiService.getCourses();
      setCourses(data.courses || []);
      if (!selectedCourse && (data.courses || []).length > 0) {
        setSelectedCourse(data.courses[0]);
      }
    } catch (err) {
      console.error("Failed to load courses:", err);
    } finally {
      setCoursesLoading(false);
    }
  };

  const loadCourseDetails = async (course) => {
    try {
      const [outcomesRes, mappingRes] = await Promise.all([
        apiService.getCourseOutcomes(course._id),
        apiService.getCourseCoPoMapping(course._id),
      ]);
      setCourseOutcomes(outcomesRes.outcomes || []);
      setCourseMapping(mappingRes.coPoMapping || {});
    } catch (err) {
      console.error("Failed to load course details:", err);
    }
  };

  const fetchProgramOutcomes = async () => {
    try {
      const data = await apiService.getProgramOutcomes();
      setProgramOutcomes(data.programOutcomes || []);
    } catch (err) {
      console.error("Failed to load program outcomes:", err);
    }
  };

  const fetchBatches = async () => {
    if (typeof apiService.clearCache === 'function') apiService.clearCache();
    setBatchesLoading(true);
    try {
      const data = await apiService.getBatches();
      const fetchedBatches = data.batches || [];
      setBatches(fetchedBatches);

      let targetBatchId = selectedBatchId;
      if (!targetBatchId && fetchedBatches.length > 0) {
        targetBatchId = fetchedBatches[0]._id;
        setSelectedBatchId(targetBatchId);
      }

      if (targetBatchId) {
        await fetchSections(targetBatchId);
      } else {
        setSections([]);
        setSelectedSectionId(null);
        setBatchStudents([]);
      }
    } catch (err) {
      console.error("Failed to load batches:", err);
    } finally {
      setBatchesLoading(false);
    }
  };

  const fetchSections = async (batchId) => {
    setSectionsLoading(true);
    try {
      const data = await apiService.getSections(batchId);
      const fetchedSections = data.sections || [];
      setSections(fetchedSections);

      let targetSectionId = selectedSectionId;
      if (!fetchedSections.some(s => s._id === targetSectionId)) {
        targetSectionId = fetchedSections.length > 0 ? fetchedSections[0]._id : null;
      }
      setSelectedSectionId(targetSectionId);

      if (targetSectionId) {
        await fetchSectionStudents(batchId, targetSectionId);
      } else {
        setBatchStudents([]);
      }
    } catch (err) {
      console.error("Failed to load sections:", err);
    } finally {
      setSectionsLoading(false);
    }
  };

  const fetchSectionStudents = async (batchId, sectionId) => {
    try {
      const data = await apiService.getSectionStudents(batchId, sectionId);
      setBatchStudents(data.students || []);
      setSelectedStudentIds(new Set()); // clear selection on section change
    } catch (err) {
      console.error("Failed to load section students:", err);
    }
  };


  // ======================== RETAKE STUDENT HANDLERS ========================
  const openRetakeModal = async (offering) => {
    setRetakeModalOffering(offering);
    setRetakeStudents([]);
    setRetakeCandidates([]);
    setSelectedRetakeBatch('');
    setSelectedRetakeSection('');
    setRetakeSections([]);
    setRetakeSearchQuery('');
    setRetakeLoading(true);
    try {
      const res = await apiService.getRetakeStudents(offering._id);
      setRetakeStudents(res.students || []);
    } catch (err) {
      console.error('Failed to load retake students:', err);
    } finally {
      setRetakeLoading(false);
    }
  };

  const closeRetakeModal = () => {
    setRetakeModalOffering(null);
    setRetakeStudents([]);
    setRetakeCandidates([]);
    setSelectedRetakeBatch('');
    setSelectedRetakeSection('');
    setRetakeSections([]);
    setRetakeSearchQuery('');
  };

  const handleRetakeBatchChange = async (batchId) => {
    setSelectedRetakeBatch(batchId);
    setSelectedRetakeSection('');
    setRetakeCandidates([]);
    setRetakeSearchQuery('');
    if (!batchId) { setRetakeSections([]); return; }
    try {
      const res = await apiService.getSections(batchId);
      setRetakeSections(res.sections || []);
    } catch (err) {
      console.error('Failed to load sections:', err);
      setRetakeSections([]);
    }
  };

  const handleRetakeSectionChange = async (sectionId) => {
    setSelectedRetakeSection(sectionId);
    setRetakeSearchQuery('');
    if (!selectedRetakeBatch) return;
    setRetakeCandidatesLoading(true);
    try {
      const res = await apiService.getRetakeCandidates(retakeModalOffering._id, selectedRetakeBatch, sectionId || '');
      setRetakeCandidates(res.candidates || []);
    } catch (err) {
      console.error('Failed to load candidates:', err);
      setRetakeCandidates([]);
    } finally {
      setRetakeCandidatesLoading(false);
    }
  };

  const handleEnrollRetake = async (studentObjId) => {
    if (!retakeModalOffering) return;
    setRetakeEnrolling(true);
    try {
      await apiService.addRetakeStudent(retakeModalOffering._id, studentObjId);
      // Refresh both lists
      const [retakeRes, candRes] = await Promise.all([
        apiService.getRetakeStudents(retakeModalOffering._id),
        selectedRetakeBatch
          ? apiService.getRetakeCandidates(retakeModalOffering._id, selectedRetakeBatch, selectedRetakeSection || '')
          : Promise.resolve({ candidates: [] })
      ]);
      setRetakeStudents(retakeRes.students || []);
      setRetakeCandidates(candRes.candidates || []);
    } catch (err) {
      alert('Failed to enroll retake student: ' + (err.message || 'Unknown error'));
    } finally {
      setRetakeEnrolling(false);
    }
  };

  const handleRemoveRetake = async (studentObjId) => {
    if (!retakeModalOffering) return;
    if (!confirm('Remove this retake enrollment?')) return;
    try {
      await apiService.removeRetakeStudent(retakeModalOffering._id, studentObjId);
      const res = await apiService.getRetakeStudents(retakeModalOffering._id);
      setRetakeStudents(res.students || []);
      // Refresh candidates if batch is selected
      if (selectedRetakeBatch) {
        const candRes = await apiService.getRetakeCandidates(retakeModalOffering._id, selectedRetakeBatch, selectedRetakeSection || '');
        setRetakeCandidates(candRes.candidates || []);
      }
    } catch (err) {
      alert('Failed to remove retake student: ' + (err.message || 'Unknown error'));
    }
  };


  const fetchOfferings = async () => {
    setOfferingsLoading(true);
    try {
      const [offeringsData, coursesData, batchesData, sessionsData] =
        await Promise.all([
          apiService.getCourseOfferings(),
          apiService.getCourses(),
          apiService.getBatches(),
          apiService.getSessions(),
        ]);
      setOfferings(offeringsData.offerings || []);
      if (courses.length === 0) {
        setCourses(coursesData.courses || []);
      }
      if (batches.length === 0) {
        setBatches(batchesData.batches || []);
      }
      setSessions(sessionsData.sessions || []);
    } catch (err) {
      console.error("Failed to load course offerings:", err);
    } finally {
      setOfferingsLoading(false);
    }
  };

  const handleCreateSession = async (e) => {
    e.preventDefault();
    if (!newSessionForm.semesterName.trim() || !newSessionForm.academicYear) {
      alert("Please fill all academic session fields.");
      return;
    }
    const enteredSemester = newSessionForm.semesterName.trim();
    const enteredYear = parseInt(newSessionForm.academicYear, 10);
    const isDuplicate = sessions.some(
      (s) =>
        s.semesterName.toLowerCase() === enteredSemester.toLowerCase() &&
        Number(s.academicYear) === enteredYear
    );
    if (isDuplicate) {
      setSessionError(`Academic session "${enteredSemester} ${enteredYear}" already exists.`);
      return;
    }

    setSessionError("");
    setSessionSuccess("");
    try {
      await apiService.createSession({
        semesterName: enteredSemester,
        academicYear: enteredYear,
        status: newSessionForm.status,
      });
      setNewSessionForm({
        semesterName: "Spring",
        academicYear: new Date().getFullYear(),
        status: "active",
      });
      const successMsg = newSessionForm.status === "active"
        ? "Academic session created as Active! Any previous active session was automatically completed."
        : "Academic session created successfully!";
      setSessionSuccess(successMsg);
      fetchSessions();
      fetchOfferings();
    } catch (err) {
      setSessionError(err.message || "Failed to create academic session.");
    }
  };

  const handleUpdateSession = async (sessionId) => {
    try {
      setSessionError("");
      setSessionSuccess("");
      await apiService.updateSession(sessionId, {
        status: editingSessionForm.status,
      });
      setEditingSessionId(null);
      const successMsg = editingSessionForm.status === "active"
        ? "Academic session set to Active! Any previous active session was automatically completed."
        : "Academic session status updated successfully!";
      setSessionSuccess(successMsg);
      fetchSessions();
      fetchOfferings();
    } catch (err) {
      setSessionError(err.message || "Failed to update academic session.");
    }
  };

  const handleDeleteSession = async (session) => {
    const sessionLabel = `${session.semesterName} ${session.academicYear}`;
    const hasOfferings =
      (session.offeringCount > 0) ||
      offerings.some((o) => (o.semester?._id || o.semester) === session._id);
    if (hasOfferings) {
      alert(
        `Cannot delete "${sessionLabel}" because course offerings are assigned to it. Only unused sessions can be deleted.`
      );
      return;
    }

    if (
      !window.confirm(
        `Are you sure you want to delete "${sessionLabel}"? This action cannot be undone.`
      )
    ) {
      return;
    }

    try {
      setSessionError("");
      setSessionSuccess("");
      await apiService.deleteSession(session._id);
      setSessionSuccess(`Academic session "${sessionLabel}" deleted successfully.`);
      fetchSessions();
      fetchOfferings();
    } catch (err) {
      setSessionError(err.message || "Failed to delete academic session.");
    }
  };

  const isCreateFormValid = () => {
    const fullName = newUserForm.fullName.trim();
    const prefix = (
      newUserForm.emailPrefix !== undefined
        ? newUserForm.emailPrefix
        : (newUserForm.email ? newUserForm.email.replace(/@baiust\.ac\.bd$/i, "") : "")
    ).trim();
    const password = newUserForm.password.trim();

    return fullName && prefix && password.length >= 6;
  };

  const isResetFormValid = () =>
    resetForm.email && resetForm.newPassword.trim();

  const handleCreateUser = async (event) => {
    event.preventDefault();
    if (!isCreateFormValid()) {
      alert(
        "Please fill all fields correctly. Password must be at least 6 characters.",
      );
      return;
    }

    try {
      const { fullName, password } = newUserForm;
      const prefix = (
        newUserForm.emailPrefix !== undefined
          ? newUserForm.emailPrefix
          : (newUserForm.email ? newUserForm.email.replace(/@baiust\.ac\.bd$/i, "") : "")
      ).trim();
      const finalEmail = `${prefix.toLowerCase()}@baiust.ac.bd`;
      await createUser({
        fullName: fullName.trim(),
        email: finalEmail,
        password: password.trim(),
        designation: (newUserForm.designation || "Lecturer").trim(),
      });
      setNewUserForm({ fullName: "", email: "", emailPrefix: "", password: "", designation: "Lecturer" });
    } catch (error) {
      console.error("Failed to create user");
    }
  };

  const handleResetPassword = async (event) => {
    event.preventDefault();
    if (!resetForm.email || !resetForm.newPassword.trim()) {
      alert("Please select a user and enter a new password.");
      return;
    }
    try {
      await adminResetPassword(resetForm);
      setResetForm({ email: "", newPassword: "" });
    } catch (error) {
      console.error(error);
    }
  };

  const handleDeleteTeacher = async (userId, fullName) => {
    if (
      !window.confirm(
        `Are you sure you want to delete teacher "${fullName}"? This action cannot be undone.`
      )
    ) {
      return;
    }
    try {
      await deleteUser(userId);
    } catch (error) {
      console.error("Failed to delete teacher:", error);
    }
  };

  const handleStartEditTeacher = (teacher) => {
    const rawEmail = teacher.email || "";
    const prefix = rawEmail.replace(/@baiust\.ac\.bd$/i, "");
    setEditingTeacher(teacher);
    setEditTeacherForm({
      fullName: teacher.fullName || "",
      emailPrefix: prefix,
      designation: teacher.designation || "Lecturer",
    });
  };

  const handleCancelEditTeacher = () => {
    setEditingTeacher(null);
    setEditTeacherForm({ fullName: "", emailPrefix: "", designation: "Lecturer" });
  };

  const handleSaveTeacher = async (e) => {
    e.preventDefault();
    if (!editingTeacher) return;
    const name = (editTeacherForm.fullName || "").trim();
    const prefix = (editTeacherForm.emailPrefix || "").trim().replace(/@baiust\.ac\.bd$/i, "");
    if (!name) {
      alert("Faculty full name is required.");
      return;
    }
    if (!prefix) {
      alert("Faculty email prefix is required.");
      return;
    }
    const finalEmail = `${prefix.toLowerCase()}@baiust.ac.bd`;
    try {
      await updateUser(editingTeacher.id || editingTeacher._id, {
        fullName: name,
        email: finalEmail,
        designation: (editTeacherForm.designation || "Lecturer").trim(),
      });
      setEditingTeacher(null);
      setEditTeacherForm({ fullName: "", emailPrefix: "", designation: "Lecturer" });
      alert("Faculty member details updated successfully.");
    } catch (error) {
      console.error("Failed to update teacher:", error);
      alert(error.message || "Failed to update faculty member.");
    }
  };

  const handleCreateCourse = async (e) => {
    e.preventDefault();
    const cleanNum = (courseForm.codeNumber || "").replace(/\D/g, "");
    if (cleanNum.length !== 3) {
      alert("Course number must be a 3-digit number (e.g. 213).");
      return;
    }
    const finalCourseCode = `${courseForm.codePrefix || "CSE"} ${cleanNum}`;
    if (!courseForm.courseName.trim() || !courseForm.department.trim()) {
      alert("Please fill all required course fields.");
      return;
    }

    try {
      await apiService.createCourse({
        courseCode: finalCourseCode,
        courseName: courseForm.courseName.trim(),
        creditHours: parseFloat(courseForm.creditHours) || 3,
        department: courseForm.department.trim(),
        numCOs: parseInt(courseForm.numCOs) || 4,
        level: courseForm.level || "1",
        term: courseForm.term || "I",
        courseType: courseForm.courseType || "theory",
      });
      setCourseForm({
        codePrefix: "CSE",
        codeNumber: "",
        courseCode: "",
        courseName: "",
        creditHours: "3",
        department: "CSE",
        numCOs: "4",
        level: "1",
        term: "I",
        courseType: "theory",
      });
      fetchCourses();
      alert("Course created successfully.");
    } catch (err) {
      alert(err.message || "Failed to create course.");
    }
  };

  const handleUpdateCourse = async (e) => {
    e.preventDefault();
    if (!editingCourseId) return;
    const cleanNum = (courseForm.codeNumber || "").replace(/\D/g, "");
    if (cleanNum.length !== 3) {
      alert("Course number must be a 3-digit number (e.g. 213).");
      return;
    }
    const finalCourseCode = `${courseForm.codePrefix || "CSE"} ${cleanNum}`;

    try {
      const updatedNumCOs = parseInt(courseForm.numCOs) || 4;
      await apiService.updateCourse(editingCourseId, {
        courseCode: finalCourseCode,
        courseName: courseForm.courseName.trim(),
        creditHours: parseFloat(courseForm.creditHours) || 3,
        department: courseForm.department.trim(),
        numCOs: updatedNumCOs,
        level: courseForm.level || "1",
        term: courseForm.term || "I",
        courseType: courseForm.courseType || "theory",
      });
      if (selectedCourse?._id === editingCourseId) {
        setSelectedCourse((prev) =>
          prev
            ? {
                ...prev,
                courseCode: finalCourseCode,
                courseName: courseForm.courseName.trim(),
                creditHours: parseFloat(courseForm.creditHours) || 3,
                department: courseForm.department.trim(),
                numCOs: updatedNumCOs,
                level: courseForm.level || "1",
                term: courseForm.term || "I",
                courseType: courseForm.courseType || "theory",
              }
            : prev,
        );
      }
      setEditingCourseId(null);
      setCourseForm({
        codePrefix: "CSE",
        codeNumber: "",
        courseCode: "",
        courseName: "",
        creditHours: "3",
        department: "CSE",
        numCOs: "4",
        level: "1",
        term: "I",
        courseType: "theory",
      });
      fetchCourses();
      alert("Course updated successfully.");
    } catch (err) {
      alert(err.message || "Failed to update course.");
    }
  };

  const startEditCourse = (course) => {
    setEditingCourseId(course._id);
    const rawCode = (course.courseCode || "").trim();
    const parts = rawCode.split(/\s+/);
    let prefix = "CSE";
    let num = "";
    if (parts.length > 1) {
      prefix = parts[0].toUpperCase();
      num = parts.slice(1).join("").replace(/\D/g, "").slice(0, 3);
    } else {
      num = rawCode.replace(/\D/g, "").slice(0, 3);
    }
    setCourseForm({
      codePrefix: prefix,
      codeNumber: num,
      courseCode: course.courseCode,
      courseName: course.courseName,
      creditHours: String(course.creditHours || 3),
      department: course.department || "CSE",
      numCOs: String(course.numCOs || 4),
      level: String(course.level || "1"),
      term: String(course.term || "I"),
      courseType: course.courseType || "theory",
    });
  };

  const handleDeleteCourse = async (courseId) => {
    if (!window.confirm("Delete this course and all associated COs?")) return;
    try {
      await apiService.deleteCourse(courseId);
      if (selectedCourse?._id === courseId) {
        setSelectedCourse(null);
        setCourseOutcomes([]);
      }
      fetchCourses();
    } catch (err) {
      alert(err.message || "Failed to delete course.");
    }
  };

  const handleCreateCourseOutcome = async (e) => {
    e.preventDefault();
    if (!selectedCourse) return;

    const maxAllowedCOs = Number(selectedCourse.numCOs) || 4;
    if (!editingCourseOutcomeId && courseOutcomes.length >= maxAllowedCOs) {
      alert(
        `Maximum CO limit reached (${maxAllowedCOs} COs configured for this course). Please update "NO. OF COS" under Edit Master Course to add more outcomes.`
      );
      return;
    }

    try {
      const defaultCode =
        courseOutcomeForm.code ||
        `CO${Math.min(maxAllowedCOs, courseOutcomes.length + 1)}`;
      const payload = {
        ...courseOutcomeForm,
        code: defaultCode,
      };
      if (editingCourseOutcomeId) {
        await apiService.updateCourseOutcome(
          selectedCourse._id,
          editingCourseOutcomeId,
          payload,
        );
      } else {
        await apiService.createCourseOutcome(
          selectedCourse._id,
          payload,
        );
      }
      setCourseOutcomeForm({ code: "", description: "" });
      setEditingCourseOutcomeId(null);
      loadCourseDetails(selectedCourse);
    } catch (err) {
      alert(err.message || "Failed to save CO.");
    }
  };

  const startEditOutcome = (outcome) => {
    setEditingCourseOutcomeId(outcome._id);
    setCourseOutcomeForm({
      code: outcome.code,
      description: outcome.description,
    });
  };

  const handleDeleteOutcome = async (outcomeId) => {
    if (!selectedCourse) return;
    try {
      await apiService.deleteCourseOutcome(selectedCourse._id, outcomeId);
      loadCourseDetails(selectedCourse);
    } catch (err) {
      alert(err.message || "Failed to delete CO.");
    }
  };

  const handleSaveCourseMapping = async () => {
    if (!selectedCourse) return;
    try {
      await apiService.updateCourseCoPoMapping(
        selectedCourse._id,
        courseMapping,
      );
      alert("CO-PO mapping saved successfully.");
    } catch (err) {
      alert(err.message || "Failed to save mapping.");
    }
  };

  const handleCreateProgramOutcome = async (e) => {
    e.preventDefault();
    try {
      if (editingProgramOutcomeId) {
        await apiService.updateProgramOutcome(
          editingProgramOutcomeId,
          programOutcomeForm,
        );
      } else {
        await apiService.createProgramOutcome(programOutcomeForm);
      }
      setProgramOutcomeForm({ code: "", description: "" });
      setEditingProgramOutcomeId(null);
      fetchProgramOutcomes();
    } catch (err) {
      alert(err.message || "Failed to save program outcome.");
    }
  };

  const startEditProgramOutcome = (po) => {
    setEditingProgramOutcomeId(po._id);
    setProgramOutcomeForm({ code: po.code, description: po.description });
  };

  const handleDeleteProgramOutcome = async (poId) => {
    try {
      await apiService.deleteProgramOutcome(poId);
      fetchProgramOutcomes();
    } catch (err) {
      alert(err.message || "Failed to delete program outcome.");
    }
  };

  const handleCreateBatch = async (e) => {
    e.preventDefault();
    if (!batchForm.name.trim()) {
      alert("Batch name is required.");
      return;
    }
    try {
      if (editingBatchId) {
        await apiService.updateBatch(editingBatchId, {
          name: batchForm.name.trim(),
        });
      } else {
        await apiService.createBatch({ name: batchForm.name.trim() });
      }
      setBatchForm({ name: "" });
      setEditingBatchId(null);
      fetchBatches();
    } catch (err) {
      alert(err.message || "Failed to save batch.");
    }
  };

  const startEditBatch = (batch) => {
    setEditingBatchId(batch._id);
    setBatchForm({ name: batch.name });
  };

  const handleDeleteBatch = async (batchId) => {
    if (!window.confirm("Delete this batch?")) return;
    try {
      await apiService.deleteBatch(batchId);
      if (selectedBatchId === batchId) {
        setSelectedBatchId(null);
        setBatchStudents([]);
      }
      fetchBatches();
    } catch (err) {
      alert(err.message || "Failed to delete batch.");
    }
  };

  const handleSelectBatch = async (batchId) => {
    setSelectedBatchId(batchId);
    await fetchSections(batchId);
  };

  const handleSelectSection = async (sectionId) => {
    setSelectedSectionId(sectionId);
    await fetchSectionStudents(selectedBatchId, sectionId);
  };

  const handleCreateSection = async (e) => {
    e.preventDefault();
    if (!selectedBatchId || !sectionForm.sectionName.trim()) {
      alert("Section name is required.");
      return;
    }
    try {
      await apiService.createSection(selectedBatchId, {
        sectionName: sectionForm.sectionName.trim(),
      });
      setSectionForm({ sectionName: "" });
      await fetchSections(selectedBatchId);
    } catch (err) {
      alert(err.message || "Failed to create section.");
    }
  };

  const handleDeleteSection = async (sectionId) => {
    if (!window.confirm("Are you sure you want to delete this section? All students in this section will be cleared of their section assignment.")) return;
    try {
      await apiService.deleteSection(selectedBatchId, sectionId);
      await fetchSections(selectedBatchId);
    } catch (err) {
      alert(err.message || "Failed to delete section.");
    }
  };

  const handleAddStudentToBatch = async (e) => {
    e.preventDefault();
    if (
      !selectedBatchId ||
      !selectedSectionId ||
      !studentForm.studentId.trim() ||
      !studentForm.name.trim()
    ) {
      alert("Please select a section and fill both student ID and name.");
      return;
    }
    try {
      await apiService.addSectionStudent(selectedBatchId, selectedSectionId, {
        studentId: studentForm.studentId.trim(),
        name: studentForm.name.trim(),
      });
      setStudentForm({ studentId: "", name: "" });
      await fetchSectionStudents(selectedBatchId, selectedSectionId);
    } catch (err) {
      alert(err.message || "Failed to add student.");
    }
  };

  const handleDeleteBatchStudent = (student) => {
    setDeletingStudent(student);
  };

  const handleBulkDeleteStudents = () => {
    if (selectedStudentIds.size === 0) return;
    setIsBulkDeleteModalOpen(true);
  };

  const startEditStudent = (student) => {
    setEditingStudentId(student._id);
    setEditStudentForm({ studentId: student.studentId, name: student.name });
  };

  const handleUpdateBatchStudent = async (studentId) => {
    if (!selectedBatchId || !selectedSectionId || !editStudentForm.studentId.trim() || !editStudentForm.name.trim()) {
      alert("Please fill both student ID and name.");
      return;
    }
    try {
      await apiService.updateSectionStudent(selectedBatchId, selectedSectionId, studentId, {
        studentId: editStudentForm.studentId.trim(),
        name: editStudentForm.name.trim(),
      });
      setEditingStudentId(null);
      setEditStudentForm({ studentId: "", name: "" });
      await fetchSectionStudents(selectedBatchId, selectedSectionId);
    } catch (err) {
      alert(err.message || "Failed to update student.");
    }
  };

  const handleBatchChangeInOffering = async (batchId) => {
    setOfferingForm((prev) => ({
      ...prev,
      batchId: batchId,
      section: "",
    }));
    if (batchId) {
      try {
        const data = await apiService.getSections(batchId);
        setOfferingSections(data.sections || []);
      } catch (err) {
        console.error("Failed to load sections for batch:", err);
        setOfferingSections([]);
      }
    } else {
      setOfferingSections([]);
    }
  };

  const isSectionAlreadyOffered = (secName) => {
    if (!offeringForm.courseId || !offeringForm.batchId || !secName) return false;
    const targetNorm = String(secName || "").trim().toLowerCase().replace(/^section\s+/i, "");
    return offerings.some((o) => {
      if (editingOfferingId && (o._id === editingOfferingId || String(o._id) === String(editingOfferingId))) {
        return false;
      }
      const courseMatch = String(o.course?._id || o.course || "") === String(offeringForm.courseId);
      const batchMatch = String(o.batch?._id || o.batch || "") === String(offeringForm.batchId);
      const semesterMatch = !offeringForm.semesterId || String(o.semester?._id || o.semester || "") === String(offeringForm.semesterId);
      const sectionMatch = String(o.section || "").trim().toLowerCase().replace(/^section\s+/i, "") === targetNorm;
      return courseMatch && batchMatch && semesterMatch && sectionMatch;
    });
  };

  const getExistingOfferingForForm = () => {
    if (!offeringForm.courseId || !offeringForm.batchId || !offeringForm.section) return null;
    const targetNorm = String(offeringForm.section || "").trim().toLowerCase().replace(/^section\s+/i, "");
    return offerings.find((o) => {
      if (editingOfferingId && (o._id === editingOfferingId || String(o._id) === String(editingOfferingId))) {
        return false;
      }
      const courseMatch = String(o.course?._id || o.course || "") === String(offeringForm.courseId);
      const batchMatch = String(o.batch?._id || o.batch || "") === String(offeringForm.batchId);
      const semesterMatch = !offeringForm.semesterId || String(o.semester?._id || o.semester || "") === String(offeringForm.semesterId);
      const sectionMatch = String(o.section || "").trim().toLowerCase().replace(/^section\s+/i, "") === targetNorm;
      return courseMatch && batchMatch && semesterMatch && sectionMatch;
    });
  };

  const handleReplaceOfferingInstructor = async (e) => {
    if (e) e.preventDefault();
    if (!replaceOfferingForm.offeringId) {
      alert("Please select a course offering to replace instructor for.");
      return;
    }
    if (!replaceOfferingForm.newTeacherId) {
      alert("Please select the new instructor.");
      return;
    }

    const targetOffering = offerings.find((o) => o._id === replaceOfferingForm.offeringId);
    const newTeacherDoc = users.find(
      (u) => (u.id || u._id || "").toString() === replaceOfferingForm.newTeacherId.toString()
    );

    const oldTeacherName = targetOffering?.teacher?.fullName || "Current Instructor";
    const newTeacherName = newTeacherDoc?.fullName || "New Instructor";
    const courseTitle = `${targetOffering?.course?.courseCode || "Course"} (Batch ${targetOffering?.batch?.name || "N/A"} - Sec ${targetOffering?.section || ""})`;

    const confirmed = window.confirm(
      `Are you sure you want to transfer ${courseTitle} from ${oldTeacherName} to ${newTeacherName}?\n\n` +
      `✓ All student enrollments & attendance will be preserved.\n` +
      `✓ All created assessments (CTs, Midterm, Final) and question papers remain intact.\n` +
      `✓ All entered marks and CO-PO attainment calculations will automatically move to ${newTeacherName}'s dashboard.`
    );

    if (!confirmed) return;

    setReplacingInstructor(true);
    try {
      const response = await apiService.replaceCourseOfferingTeacher(replaceOfferingForm.offeringId, {
        newTeacherId: replaceOfferingForm.newTeacherId,
        reason: (replaceOfferingForm.reason || "").trim(),
      });

      alert(response.message || `Course offering successfully transferred to ${newTeacherName}!`);
      setReplaceOfferingForm({
        offeringId: "",
        newTeacherId: "",
        reason: "",
      });
      setOfferingMode("create");
      fetchOfferings();
    } catch (err) {
      alert(err.message || "Failed to replace course offering instructor.");
    } finally {
      setReplacingInstructor(false);
    }
  };

  const handleCreateOffering = async (e) => {
    e.preventDefault();
    const activeSes = sessions.find((s) => s.status === "active");
    const semesterIdToUse = offeringForm.semesterId || (activeSes ? activeSes._id : "");
    const academicYearToUse = offeringForm.academicYear || (activeSes ? String(activeSes.academicYear) : "");

    if (
      !offeringForm.courseId ||
      !offeringForm.batchId ||
      !offeringForm.teacherId ||
      !semesterIdToUse ||
      !offeringForm.section.trim() ||
      !academicYearToUse
    ) {
      alert("Please fill all course offering fields.");
      return;
    }

    if (isSectionAlreadyOffered(offeringForm.section)) {
      alert(`Section ${offeringForm.section} is already assigned for the selected course, batch, and session.`);
      return;
    }

    try {
      const payload = {
        courseId: offeringForm.courseId,
        batchId: offeringForm.batchId,
        teacherId: offeringForm.teacherId,
        semesterId: semesterIdToUse,
        section: offeringForm.section.trim(),
        academicYear: parseInt(academicYearToUse, 10),
      };

      if (
        !payload.courseId ||
        !payload.batchId ||
        !payload.teacherId ||
        !payload.semesterId
      ) {
        alert("Please select a course, batch, teacher, and session.");
        return;
      }

      if (editingOfferingId) {
        await apiService.updateCourseOffering(editingOfferingId, payload);
        alert("Course offering updated successfully.");
        setEditingOfferingId(null);
      } else {
        await apiService.createCourseOffering(payload);
        alert("Course offering created successfully.");
      }

      setOfferingForm({
        courseId: "",
        batchId: "",
        teacherId: "",
        semesterId: activeSes ? activeSes._id : "",
        section: "",
        academicYear: activeSes ? String(activeSes.academicYear) : new Date().getFullYear(),
      });
      setOfferingSections([]);
      fetchOfferings();
    } catch (err) {
      alert(err.message || "Failed to save course offering.");
    }
  };

  const startEditOffering = async (offering) => {
    setOfferingMode("create");
    setEditingOfferingId(offering._id);
    const semId = offering.semester?._id || offering.semester || "";
    const foundSem = sessions.find((s) => s._id === semId);
    setOfferingForm({
      courseId: offering.course?._id || offering.course || "",
      batchId: offering.batch?._id || offering.batch || "",
      teacherId: offering.teacher?._id || offering.teacher || "",
      semesterId: semId,
      section: offering.section || "",
      academicYear: foundSem ? String(foundSem.academicYear) : String(offering.academicYear || ""),
    });
    if (offering.batch?._id) {
      try {
        const data = await apiService.getSections(offering.batch._id);
        setOfferingSections(data.sections || []);
      } catch (err) {
        console.error("Failed to load sections for batch:", err);
        setOfferingSections([]);
      }
    } else {
      setOfferingSections([]);
    }
  };

  const handleDeleteOffering = async (offeringId) => {
    if (
      !window.confirm(
        "Are you sure you want to delete this course offering? This will also delete all associated enrollments, assessments, and marks."
      )
    ) {
      return;
    }
    try {
      await apiService.deleteCourseOffering(offeringId);
      fetchOfferings();
      alert("Course offering deleted successfully.");
    } catch (err) {
      alert(err.message || "Failed to delete course offering.");
    }
  };

  // Extract offerings matching the primary admin filter state (Current vs Completed vs All)
  const relevantAdminOfferings = offerings.filter((o) => {
    const isSemActive = o.semester?.status === 'active';
    if (offeringFilterSemester === 'completed') return !isSemActive;
    if (offeringFilterSemester === 'current') return isSemActive;
    return true; // 'all'
  });

  // Dynamically extract available years and semesters strictly from relevant offerings!
  const availableAdminYears = Array.from(
    new Set(
      relevantAdminOfferings
        .map((o) => o.academicYear || o.semester?.academicYear)
        .filter(Boolean)
    )
  ).sort((a, b) => b - a);

  const availableAdminSemesters = Array.from(
    new Set(
      relevantAdminOfferings
        .map((o) => {
          const raw = o.semester?.semesterName;
          if (!raw) return null;
          return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
        })
        .filter(Boolean)
    )
  ).sort();

  // Extract available course levels and terms from offerings
  const availableOfferingLevels = Array.from(
    new Set(
      relevantAdminOfferings
        .map((o) => {
          const c = o.course?._id ? o.course : courses.find((crs) => String(crs._id) === String(o.course));
          return c?.level ? String(c.level) : null;
        })
        .filter(Boolean)
    )
  ).sort((a, b) => Number(a) - Number(b));

  const availableOfferingCourseTerms = Array.from(
    new Set(
      relevantAdminOfferings
        .map((o) => {
          const c = o.course?._id ? o.course : courses.find((crs) => String(crs._id) === String(o.course));
          return c?.term ? String(c.term).toUpperCase() : null;
        })
        .filter(Boolean)
    )
  ).sort();

  // Final filtered list of offerings for Admin Dashboard directory view
  const filteredAdminOfferings = relevantAdminOfferings.filter((offering) => {
    // 1. Semester Name Filter (Spring, Fall, Summer, etc.) - only active for Completed or All Semesters
    if (offeringFilterSemester !== 'current' && offeringFilterSemesterName !== 'ALL') {
      const sName = (offering.semester?.semesterName || '').toLowerCase();
      if (sName !== offeringFilterSemesterName.toLowerCase()) return false;
    }

    // 2. Year Filter (2026, 2025, etc.) - only active for Completed or All Semesters
    if (offeringFilterSemester !== 'current' && offeringFilterYear !== 'ALL') {
      const yr = String(offering.academicYear || offering.semester?.academicYear || '');
      if (yr !== String(offeringFilterYear)) return false;
    }

    // Resolve course
    const c = offering.course?._id ? offering.course : courses.find((crs) => String(crs._id) === String(offering.course));

    // 3. Course Type Filter (theory, sessional) - active in ALL modes
    if (offeringFilterCourseType !== 'ALL') {
      const type = c?.courseType || 'theory';
      if (type !== offeringFilterCourseType) return false;
    }

    // 4. Level Filter (1, 2, 3, 4) - active in ALL modes
    if (offeringFilterLevel !== 'ALL') {
      const lvl = String(c?.level || '');
      if (lvl !== String(offeringFilterLevel)) return false;
    }

    // 5. Course Term Filter (I, II) - active in ALL modes
    if (offeringFilterCourseTerm !== 'ALL') {
      const trm = String(c?.term || '').toUpperCase();
      if (trm !== String(offeringFilterCourseTerm).toUpperCase()) return false;
    }

    return true;
  });

  // Filter courses by Type, Level and Term in Master Course Directory
  const filteredCourses = courses.filter((c) => {
    if (courseFilterType !== 'ALL') {
      const type = c.courseType || 'theory';
      if (type !== courseFilterType) return false;
    }
    if (courseFilterLevel !== 'ALL') {
      const lvl = String(c.level || '1');
      if (lvl !== String(courseFilterLevel)) return false;
    }
    if (courseFilterTerm !== 'ALL') {
      const trm = String(c.term || 'I').toUpperCase();
      if (trm !== String(courseFilterTerm).toUpperCase()) return false;
    }
    return true;
  });

  // Filtered and sorted faculty list for Registered Faculty Accounts table
  const processedFacultyList = useMemo(() => {
    let list = [...users];

    if (facultySearchQuery.trim()) {
      const q = facultySearchQuery.trim().toLowerCase();
      list = list.filter(
        (u) =>
          (u.fullName || "").toLowerCase().includes(q) ||
          (u.email || "").toLowerCase().includes(q)
      );
    }

    if (facultySortBy === "name_asc") {
      list.sort((a, b) => (a.fullName || "").localeCompare(b.fullName || ""));
    } else if (facultySortBy === "name_desc") {
      list.sort((a, b) => (b.fullName || "").localeCompare(a.fullName || ""));
    } else if (facultySortBy === "newest") {
      list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    } else {
      // "recent": Currently online first, then by lastActiveAt descending
      list.sort((a, b) => {
        if (a.isLoggedIn && !b.isLoggedIn) return -1;
        if (!a.isLoggedIn && b.isLoggedIn) return 1;
        const timeA = a.lastActiveAt ? new Date(a.lastActiveAt).getTime() : 0;
        const timeB = b.lastActiveAt ? new Date(b.lastActiveAt).getTime() : 0;
        return timeB - timeA;
      });
    }

    return list;
  }, [users, facultySearchQuery, facultySortBy]);

  // Master courses filtered by Type, Level & Term for Create Course Offering form
  const selectableMasterCourses = courses.filter((c) => {
    if (offeringCourseTypeFilter !== "ALL" && (c.courseType || "theory") !== offeringCourseTypeFilter) return false;
    if (offeringCourseLevelFilter !== "ALL" && String(c.level || "1") !== String(offeringCourseLevelFilter)) return false;
    if (offeringCourseTermFilter !== "ALL" && String(c.term || "I").toUpperCase() !== String(offeringCourseTermFilter).toUpperCase()) return false;
    return true;
  });

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-blue-50/20 p-8">
      <div className="max-w-7xl mx-auto">
        <div className="relative z-30 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white/80 backdrop-blur-md p-6 rounded-2xl shadow-lg border border-gray-200/50 mb-8">
          <div>
            <h1 className="text-3xl font-extrabold bg-gradient-to-r from-blue-700 via-indigo-600 to-purple-600 bg-clip-text text-transparent">
              OBE Admin Panel
            </h1>
            <p className="text-gray-500 text-sm mt-1">
              Manage master data, course offerings, and teacher accounts
            </p>
          </div>
          <AdminProfileAvatar />
        </div>

        <div className="flex items-center justify-between gap-1 mb-8 bg-gray-200/50 p-1.5 rounded-xl border border-gray-300/30 overflow-x-auto">
          <button
            onClick={() => setActiveTab("users")}
            className={`flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg font-bold text-xs whitespace-nowrap transition-all duration-200 ${activeTab === "users" ? "bg-white text-blue-700 shadow-md" : "text-gray-600 hover:text-gray-800"}`}
          >
            <UserPlus size={15} />
            Manage Teachers
          </button>
          <button
            onClick={() => setActiveTab("sessions")}
            className={`flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg font-bold text-xs whitespace-nowrap transition-all duration-200 ${activeTab === "sessions" ? "bg-white text-blue-700 shadow-md" : "text-gray-600 hover:text-gray-800"}`}
          >
            <Calendar size={15} />
            Sessions
          </button>
          <button
            onClick={() => setActiveTab("courses")}
            className={`flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg font-bold text-xs whitespace-nowrap transition-all duration-200 ${activeTab === "courses" ? "bg-white text-blue-700 shadow-md" : "text-gray-600 hover:text-gray-800"}`}
          >
            <BookOpen size={15} />
            Course Management
          </button>
          <button
            onClick={() => setActiveTab("programOutcomes")}
            className={`flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg font-bold text-xs whitespace-nowrap transition-all duration-200 ${activeTab === "programOutcomes" ? "bg-white text-blue-700 shadow-md" : "text-gray-600 hover:text-gray-800"}`}
          >
            <Layers size={15} />
            PO Management
          </button>
          <button
            onClick={() => setActiveTab("batches")}
            className={`flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg font-bold text-xs whitespace-nowrap transition-all duration-200 ${activeTab === "batches" ? "bg-white text-blue-700 shadow-md" : "text-gray-600 hover:text-gray-800"}`}
          >
            <Users size={15} />
            Batch Management
          </button>
          <button
            onClick={() => setActiveTab("courseOfferings")}
            className={`flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg font-bold text-xs whitespace-nowrap transition-all duration-200 ${activeTab === "courseOfferings" ? "bg-white text-blue-700 shadow-md" : "text-gray-600 hover:text-gray-800"}`}
          >
            <ClipboardList size={15} />
            Course Offering
          </button>
          <button
            onClick={() => setActiveTab("requests")}
            className={`relative flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-bold text-xs whitespace-nowrap transition-all duration-200 ${activeTab === "requests" ? "bg-white text-blue-700 shadow-md" : "text-gray-600 hover:text-gray-800"}`}
          >
            <Bell size={15} />
            Requests
            {pendingRequestCount > 0 && (
              <span className="relative inline-flex items-center justify-center ml-0.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                <span className="relative inline-flex items-center justify-center bg-red-600 text-white font-extrabold text-[11px] px-2 py-0.5 rounded-full min-w-[20px] shadow-xs">
                  {pendingRequestCount}
                </span>
              </span>
            )}
          </button>
        </div>

        {activeTab === "users" && (
          <div className="space-y-8">
            {/* Quick Stats Bar */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Total Teacher Accounts</p>
                  <p className="text-2xl font-black text-gray-900 mt-1">{users.filter((u) => u.role !== "admin").length}</p>
                </div>
                <div className="p-3 bg-blue-50 text-blue-700 rounded-xl">
                  <Users size={20} />
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Currently Online</p>
                  <p className="text-2xl font-black text-emerald-600 mt-1">
                    {users.filter((u) => u.role !== "admin" && u.isLoggedIn).length}
                  </p>
                </div>
                <div className="p-3 bg-emerald-50 text-emerald-700 rounded-xl">
                  <span className="relative flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                  </span>
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Offline Accounts</p>
                  <p className="text-2xl font-black text-slate-500 mt-1">
                    {users.filter((u) => u.role !== "admin" && !u.isLoggedIn).length}
                  </p>
                </div>
                <div className="p-3 bg-gray-100 text-gray-500 rounded-xl">
                  <UserPlus size={20} />
                </div>
              </div>
            </div>

            {/* Forms Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {/* Create Teacher Form Card */}
              <div className="bg-white p-7 rounded-2xl shadow-sm border border-gray-200">
                <div className="flex items-center gap-3 border-b border-gray-150 pb-4 mb-6">
                  <div className="p-2.5 bg-blue-100/80 text-blue-800 rounded-xl">
                    <UserPlus size={20} />
                  </div>
                  <div>
                    <h2 className="text-lg font-extrabold text-gray-900">
                      Create Teacher Account
                    </h2>
                    <p className="text-xs text-gray-500 font-medium">Provision new faculty credentials</p>
                  </div>
                </div>

                <form onSubmit={handleCreateUser} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={newUserForm.fullName}
                      onChange={(e) =>
                        setNewUserForm({
                          ...newUserForm,
                          fullName: e.target.value,
                        })
                      }
                      className="w-full border border-gray-300 px-4 py-2.5 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none text-xs font-semibold bg-gray-50/30"
                      placeholder="e.g. Joy Sarkar"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">
                      Designation
                    </label>
                    <input
                      type="text"
                      list="designation-list-new"
                      value={newUserForm.designation}
                      onChange={(e) =>
                        setNewUserForm({
                          ...newUserForm,
                          designation: e.target.value,
                        })
                      }
                      className="w-full border border-gray-300 px-4 py-2.5 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none text-xs font-semibold bg-gray-50/30"
                      placeholder="e.g. Lecturer, Assistant Professor"
                    />
                    <datalist id="designation-list-new">
                      <option value="Lecturer" />
                      <option value="Assistant Professor" />
                      <option value="Associate Professor" />
                      <option value="Professor" />
                      <option value="Senior Lecturer" />
                      <option value="Adjunct Faculty" />
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">
                      Email Address
                    </label>
                    <div className="flex items-center rounded-xl border border-gray-300 focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:border-blue-600 bg-gray-50/30 overflow-hidden transition">
                      <input
                        type="text"
                        value={
                          newUserForm.emailPrefix !== undefined
                            ? newUserForm.emailPrefix
                            : (newUserForm.email ? newUserForm.email.replace(/@baiust\.ac\.bd$/i, "") : "")
                        }
                        onChange={(e) => {
                          const val = e.target.value.trim().replace(/@baiust\.ac\.bd$/i, "");
                          setNewUserForm({
                            ...newUserForm,
                            emailPrefix: val,
                            email: val ? `${val}@baiust.ac.bd` : "",
                          });
                        }}
                        className="flex-1 px-4 py-2.5 outline-none text-xs font-semibold bg-transparent text-gray-800 placeholder:text-gray-400"
                        placeholder="e.g. joy.cse"
                        required
                      />
                      <span className="px-3.5 py-2.5 bg-gray-100/90 border-l border-gray-200 text-gray-600 text-xs font-bold select-none whitespace-nowrap">
                        @baiust.ac.bd
                      </span>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">
                      Initial Password
                    </label>
                    <input
                      type="password"
                      value={newUserForm.password}
                      onChange={(e) =>
                        setNewUserForm({
                          ...newUserForm,
                          password: e.target.value,
                        })
                      }
                      className="w-full border border-gray-300 px-4 py-2.5 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none text-xs font-semibold bg-gray-50/30"
                      placeholder="Min 6 characters"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!isCreateFormValid() || actionLoading}
                    className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white py-3 rounded-xl font-bold text-xs shadow-md transition-all disabled:opacity-50 mt-2 flex items-center justify-center gap-1.5"
                  >
                    <UserPlus size={15} />
                    {actionLoading ? "Creating..." : "Create Teacher Account"}
                  </button>
                </form>
              </div>

              {/* Reset Password Form Card */}
              <div className="bg-white p-7 rounded-2xl shadow-sm border border-gray-200">
                <div className="flex items-center gap-3 border-b border-gray-150 pb-4 mb-6">
                  <div className="p-2.5 bg-amber-100/80 text-amber-800 rounded-xl">
                    <ShieldAlert size={20} />
                  </div>
                  <div>
                    <h2 className="text-lg font-extrabold text-gray-900">
                      Reset Teacher Password
                    </h2>
                    <p className="text-xs text-gray-500 font-medium">Update credentials for an existing account</p>
                  </div>
                </div>

                <form onSubmit={handleResetPassword} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">
                      Select Teacher Account
                    </label>
                    <select
                      value={resetForm.email}
                      onChange={(e) =>
                        setResetForm({ ...resetForm, email: e.target.value })
                      }
                      className="w-full border border-gray-300 px-4 py-2.5 rounded-xl focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 outline-none text-xs font-semibold bg-gray-50/30"
                    >
                      <option value="">Select a teacher account</option>
                      {users
                        .filter((u) => u.role !== "admin")
                        .map((u) => (
                          <option key={u.email} value={u.email}>
                            {u.fullName} ({u.email})
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">
                      New Password
                    </label>
                    <input
                      type="password"
                      value={resetForm.newPassword}
                      onChange={(e) =>
                        setResetForm({
                          ...resetForm,
                          newPassword: e.target.value,
                        })
                      }
                      className="w-full border border-gray-300 px-4 py-2.5 rounded-xl focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 outline-none text-xs font-semibold bg-gray-50/30"
                      placeholder="Min 6 characters"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!isResetFormValid() || actionLoading}
                    className="w-full bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white py-3 rounded-xl font-bold text-xs shadow-md transition-all disabled:opacity-50 mt-2 flex items-center justify-center gap-1.5"
                  >
                    <ShieldAlert size={15} />
                    {actionLoading ? "Updating..." : "Update Password"}
                  </button>
                </form>
              </div>
            </div>

            {/* Registered Teachers Table */}
            <div className="bg-white p-7 rounded-2xl shadow-sm border border-gray-200 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-gray-150 pb-4 gap-3">
                <div>
                  <h2 className="text-lg font-extrabold text-gray-900">
                    Registered Faculty Accounts
                  </h2>
                  <p className="text-xs text-gray-500 font-medium">Live login status updates automatically every 5 seconds</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Search Input Box */}
                  <div className="relative">
                    <Search
                      size={13}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
                    />
                    <input
                      type="text"
                      value={facultySearchQuery}
                      onChange={(e) => setFacultySearchQuery(e.target.value)}
                      placeholder="Search by name or email..."
                      className="pl-8 pr-7 py-1.5 bg-gray-50/80 border border-gray-200 rounded-xl text-xs font-semibold text-gray-800 placeholder-gray-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-400 transition w-44 sm:w-56"
                    />
                    {facultySearchQuery && (
                      <button
                        type="button"
                        onClick={() => setFacultySearchQuery("")}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                        title="Clear search"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>

                  {/* Sort Dropdown */}
                  <div className="flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded-xl border border-gray-200 shadow-2xs">
                    <span className="text-[11px] font-bold text-gray-500">Sort:</span>
                    <select
                      value={facultySortBy}
                      onChange={(e) => handleFacultySortChange(e.target.value)}
                      className="bg-transparent text-xs font-bold text-gray-800 focus:outline-none cursor-pointer"
                    >
                      <option value="recent">Recently Active</option>
                      <option value="name_asc">Name (A — Z)</option>
                      <option value="name_desc">Name (Z — A)</option>
                      <option value="newest">Newest First</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto max-h-[385px] overflow-y-auto rounded-xl border border-gray-200 shadow-2xs">
                <table className="w-full text-xs font-semibold text-gray-700">
                  <thead className="sticky top-0 bg-gray-100/95 backdrop-blur-xs z-10 shadow-2xs">
                    <tr className="border-b border-gray-200 text-gray-600 font-bold uppercase tracking-wider">
                      <th className="text-left py-3 px-4">Faculty Member</th>
                      <th className="text-left py-3 px-4">Email Address</th>
                      <th className="text-center py-3 px-4">Live Status</th>
                      <th className="text-center py-3 px-4">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {processedFacultyList.length === 0 ? (
                      <tr>
                        <td
                          colSpan="4"
                          className="text-center py-8 text-gray-400 italic"
                        >
                          {facultySearchQuery ? "No faculty members match your search." : "No teacher accounts registered yet."}
                        </td>
                      </tr>
                    ) : (
                      processedFacultyList.map((u) => (
                        <tr
                          key={u.email}
                          className="hover:bg-gray-50/50 transition-colors"
                        >
                          <td className="py-3.5 px-4 font-bold text-gray-900">
                            <div>{u.fullName}</div>
                            <div className="text-[11px] font-semibold text-emerald-700">{u.designation || 'Lecturer'}</div>
                          </td>
                          <td className="py-3.5 px-4 font-medium text-gray-600">{u.email}</td>
                          <td className="py-3.5 px-4 text-center">
                            {u.role === "admin" ? (
                              <span className="bg-purple-100 text-purple-800 text-[11px] px-3 py-1 rounded-full font-black inline-flex items-center gap-1 border border-purple-200">
                                Admin
                              </span>
                            ) : u.isLoggedIn ? (
                              <span
                                className="bg-emerald-100 text-emerald-800 text-[11px] px-3 py-1 rounded-full font-black inline-flex items-center gap-1.5 border border-emerald-300 shadow-xs"
                                title="Active right now"
                              >
                                <span className="relative flex h-2 w-2">
                                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                                </span>
                                Online
                              </span>
                            ) : (
                              <span
                                className="bg-gray-100 text-gray-600 text-[11px] px-3 py-1 rounded-full font-semibold inline-flex items-center gap-1.5 border border-gray-200"
                                title={u.lastActiveAt ? `Last active: ${formatDetailedDateTime(u.lastActiveAt)}` : "No activity recorded yet"}
                              >
                                <span className="h-2 w-2 rounded-full bg-gray-400"></span>
                                <span>Offline</span>
                                {u.lastActiveAt ? (
                                  <>
                                    <span className="text-gray-300 font-bold">·</span>
                                    <span className="text-gray-500 font-medium">
                                      {formatTimeAgo(u.lastActiveAt)}
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <span className="text-gray-300 font-bold">·</span>
                                    <span className="text-gray-400 font-normal italic">
                                      Never
                                    </span>
                                  </>
                                )}
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            {u.role !== "admin" && (
                              <div className="inline-flex items-center justify-center gap-2">
                                <button
                                  onClick={() => handleStartEditTeacher(u)}
                                  disabled={actionLoading}
                                  className="inline-flex items-center gap-1 bg-amber-50 hover:bg-amber-100 text-amber-700 px-3 py-1.5 rounded-lg text-xs font-bold transition-all border border-amber-200 cursor-pointer"
                                  title={`Edit ${u.fullName}`}
                                >
                                  <Edit2 size={13} />
                                  Edit
                                </button>
                                <button
                                  onClick={() =>
                                    handleDeleteTeacher(u.id, u.fullName)
                                  }
                                  disabled={actionLoading}
                                  className="inline-flex items-center gap-1 bg-red-50 hover:bg-red-100 text-red-600 px-3 py-1.5 rounded-lg text-xs font-bold transition-all border border-red-200 cursor-pointer"
                                  title={`Delete ${u.fullName}`}
                                >
                                  <Trash2 size={13} />
                                  Delete
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === "sessions" && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="bg-white p-8 rounded-2xl shadow-xl border border-gray-150 md:col-span-1">
                <h2 className="text-xl font-bold text-gray-800 mb-6 flex items-center gap-2 border-b pb-4">
                  <Calendar className="text-blue-600" />
                  Add Academic Session
                </h2>
                <form onSubmit={handleCreateSession} className="space-y-4">
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1">
                      Semester
                    </label>
                    <select
                      value={newSessionForm.semesterName}
                      onChange={(e) =>
                        setNewSessionForm({
                          ...newSessionForm,
                          semesterName: e.target.value,
                        })
                      }
                      className="w-full border border-gray-300 px-4 py-2.5 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none bg-gray-50/50 font-medium"
                      required
                    >
                      <option value="Spring">Spring</option>
                      <option value="Fall">Fall</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1">
                      Academic Year
                    </label>
                    <div className="flex rounded-xl overflow-hidden border border-gray-300 focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-transparent bg-gray-50/50">
                      <span className="inline-flex items-center px-4 bg-gray-200/80 text-gray-800 font-extrabold text-sm border-r border-gray-300 select-none tracking-wider">
                        20
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={2}
                        value={String(newSessionForm.academicYear || "").replace(/^20/, "")}
                        onChange={(e) => {
                          const suffix = e.target.value.replace(/\D/g, "").slice(0, 2);
                          setNewSessionForm({
                            ...newSessionForm,
                            academicYear: suffix ? Number(`20${suffix}`) : "",
                          });
                        }}
                        placeholder="26"
                        className="w-full px-4 py-2.5 outline-none font-semibold text-gray-800 text-sm bg-transparent"
                        required
                      />
                    </div>
                    <p className="text-[11px] text-gray-400 mt-1 font-medium">
                      Fixed prefix <span className="font-bold text-gray-600">20</span> — enter last 2 digits (e.g. <span className="font-bold text-blue-600">26</span> for 2026, <span className="font-bold text-blue-600">27</span> for 2027)
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1">
                      Status
                    </label>
                    <select
                      value={newSessionForm.status}
                      onChange={(e) =>
                        setNewSessionForm({
                          ...newSessionForm,
                          status: e.target.value,
                        })
                      }
                      className="w-full border border-gray-300 px-4 py-2.5 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none bg-gray-50/50 font-medium"
                    >
                      <option value="active">Active</option>
                      <option value="completed">Completed</option>
                      <option value="inactive">Inactive</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={actionLoading}
                    className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white py-3 rounded-xl font-semibold shadow-lg hover:shadow-xl transition-all duration-200 disabled:opacity-50"
                  >
                    {actionLoading ? "Saving..." : "Add Session"}
                  </button>
                </form>
              </div>
              <div className="bg-white p-8 rounded-2xl shadow-xl border border-gray-150 md:col-span-2">
                <h2 className="text-xl font-bold text-gray-800 mb-6 border-b pb-4">
                  Academic Sessions List
                </h2>
                {sessionsLoading ? (
                  <div className="flex justify-center items-center py-12">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-600 border-t-transparent" />
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full table-auto">
                      <thead>
                        <tr className="border-b bg-gray-50 text-gray-600 text-sm font-semibold">
                          <th className="text-left py-3 px-4">Semester</th>
                          <th className="text-left py-3 px-4">Academic Year</th>
                          <th className="text-center py-3 px-4">Status</th>
                          <th className="text-right py-3 px-4">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {sessions.length === 0 ? (
                          <tr>
                            <td
                              colSpan="4"
                              className="text-center py-6 text-gray-500 italic"
                            >
                              No academic sessions configured yet.
                            </td>
                          </tr>
                        ) : (
                          sessions.map((session) => {
                            const isEditing = editingSessionId === session._id;
                            return (
                              <tr
                                key={session._id}
                                className="hover:bg-gray-50/50 text-gray-700"
                              >
                                <td className="py-3.5 px-4 font-semibold text-indigo-900">
                                  {session.semesterName}
                                </td>
                                <td className="py-3.5 px-4 font-medium text-gray-800">
                                  {session.academicYear}
                                </td>
                                <td className="py-3.5 px-4 text-center">
                                  {isEditing ? (
                                    <select
                                      value={editingSessionForm.status}
                                      onChange={(e) =>
                                        setEditingSessionForm({
                                          ...editingSessionForm,
                                          status: e.target.value,
                                        })
                                      }
                                      className="border border-blue-400 px-2.5 py-1 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none bg-white text-xs font-semibold shadow-sm"
                                    >
                                      <option value="active">Active</option>
                                      <option value="completed">Completed</option>
                                      <option value="inactive">Inactive</option>
                                    </select>
                                  ) : session.status === "active" ? (
                                    <span className="bg-green-100 text-green-700 text-xs px-3 py-1 rounded-full font-bold inline-flex items-center gap-1">
                                      <CheckCircle size={12} /> Active
                                    </span>
                                  ) : session.status === "completed" ? (
                                    <span className="bg-blue-100 text-blue-700 text-xs px-3 py-1 rounded-full font-bold inline-flex items-center gap-1">
                                      <CheckCircle size={12} /> Completed
                                    </span>
                                  ) : (
                                    <span className="bg-red-100 text-red-700 text-xs px-3 py-1 rounded-full font-bold inline-flex items-center gap-1">
                                      <XCircle size={12} /> Inactive
                                    </span>
                                  )}
                                </td>
                                <td className="py-3.5 px-4 text-right">
                                  {isEditing ? (
                                    <div className="flex justify-end gap-2">
                                      <button
                                        onClick={() => handleUpdateSession(session._id)}
                                        className="text-green-600 hover:text-green-800 p-1.5 hover:bg-green-50 rounded-lg transition-colors"
                                        title="Save status"
                                      >
                                        <Save size={16} />
                                      </button>
                                      <button
                                        onClick={() => setEditingSessionId(null)}
                                        className="text-gray-400 hover:text-gray-600 p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
                                        title="Cancel"
                                      >
                                        <X size={16} />
                                      </button>
                                    </div>
                                  ) : (
                                    (() => {
                                      const hasOfferings =
                                        (session.offeringCount > 0) ||
                                        offerings.some(
                                          (o) => (o.semester?._id || o.semester) === session._id
                                        );
                                      return (
                                        <div className="flex justify-end items-center gap-1.5">
                                          <button
                                            onClick={() => {
                                              setEditingSessionId(session._id);
                                              setEditingSessionForm({
                                                status: session.status,
                                              });
                                            }}
                                            className="text-blue-600 hover:text-blue-800 p-1.5 hover:bg-blue-50 rounded-lg transition-colors"
                                            title="Change session status"
                                          >
                                            <Edit2 size={16} />
                                          </button>
                                          {!hasOfferings && (
                                            <button
                                              onClick={() => handleDeleteSession(session)}
                                              className="text-red-500 hover:text-red-700 hover:bg-red-50 p-1.5 rounded-lg transition-colors"
                                              title="Delete unused session"
                                            >
                                              <Trash2 size={16} />
                                            </button>
                                          )}
                                        </div>
                                      );
                                    })()
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === "courses" && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              {/* Form Card */}
              <div className="lg:col-span-5 bg-white p-7 rounded-2xl shadow-sm border border-gray-200">
                <div className="flex items-center gap-3 border-b border-gray-150 pb-4 mb-6">
                  <div className="p-2.5 bg-emerald-100/80 text-emerald-800 rounded-xl">
                    <BookOpen size={20} />
                  </div>
                  <div>
                    <h2 className="text-lg font-extrabold text-gray-900">
                      {editingCourseId ? "Edit Master Course" : "Create Master Course"}
                    </h2>
                    <p className="text-xs text-gray-500 font-medium">Configure course metadata and credit hours</p>
                  </div>
                </div>

                <form
                  onSubmit={
                    editingCourseId ? handleUpdateCourse : handleCreateCourse
                  }
                  className="space-y-4"
                >
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">
                      Course Code
                    </label>
                    <div className="flex items-center gap-2">
                      {/* Department Prefix Dropdown */}
                      <select
                        value={courseForm.codePrefix || "CSE"}
                        onChange={(e) => {
                          const newPrefix = e.target.value;
                          const num = courseForm.codeNumber || "";
                          setCourseForm({
                            ...courseForm,
                            codePrefix: newPrefix,
                            courseCode: num ? `${newPrefix} ${num}` : newPrefix,
                          });
                        }}
                        className="w-1/3 border border-gray-300 px-3 py-2.5 rounded-xl focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none text-xs font-black bg-gray-50/50 cursor-pointer text-gray-800"
                      >
                        <option value="CSE">CSE</option>
                        <option value="GED">GED</option>
                        <option value="EEE">EEE</option>
                        <option value="CE">CE</option>
                        <option value="MATH">MATH</option>
                        <option value="ENG">ENG</option>
                        <option value="PHY">PHY</option>
                        <option value="CHEM">CHEM</option>
                      </select>

                      {/* 3-Digit Number Input */}
                      <div className="relative flex-1">
                        <input
                          type="text"
                          maxLength={3}
                          value={courseForm.codeNumber || ""}
                          onChange={(e) => {
                            const cleanNum = e.target.value.replace(/\D/g, "").slice(0, 3);
                            const prefix = courseForm.codePrefix || "CSE";
                            setCourseForm({
                              ...courseForm,
                              codeNumber: cleanNum,
                              courseCode: cleanNum ? `${prefix} ${cleanNum}` : prefix,
                            });
                          }}
                          className="w-full border border-gray-300 px-4 py-2.5 rounded-xl focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none text-xs font-bold bg-gray-50/30 text-gray-900"
                          placeholder="e.g. 213 (3 Digits)"
                          required
                        />
                        <span className="absolute right-3 top-2.5 text-[10px] font-extrabold text-gray-400 select-none">
                          {(courseForm.codeNumber || "").length}/3
                        </span>
                      </div>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">
                      Course Title
                    </label>
                    <input
                      type="text"
                      value={courseForm.courseName}
                      onChange={(e) =>
                        setCourseForm({
                          ...courseForm,
                          courseName: e.target.value,
                        })
                      }
                      className="w-full border border-gray-300 px-4 py-2.5 rounded-xl focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none text-xs font-semibold bg-gray-50/30"
                      placeholder="e.g. Object Oriented Programming Language"
                    />
                  </div>
                  {/* Course Type: Theory vs Sessional */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">
                      Course Type
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const currentCredit = courseForm.creditHours;
                          const nextCredit = (currentCredit === "1" || currentCredit === "1.5") ? "3" : currentCredit;
                          setCourseForm({ ...courseForm, courseType: "theory", creditHours: nextCredit });
                        }}
                        className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold border-2 transition-all ${
                          (courseForm.courseType || "theory") === "theory"
                            ? "bg-emerald-600 text-white border-emerald-600 shadow-md"
                            : "bg-white text-gray-600 border-gray-300 hover:border-emerald-400"
                        }`}
                      >
                        <span>📖</span> Theory
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const currentCredit = courseForm.creditHours;
                          const nextCredit = currentCredit === "3" ? "1.5" : currentCredit;
                          setCourseForm({ ...courseForm, courseType: "sessional", creditHours: nextCredit });
                        }}
                        className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold border-2 transition-all ${
                          courseForm.courseType === "sessional"
                            ? "bg-blue-600 text-white border-blue-600 shadow-md"
                            : "bg-white text-gray-600 border-gray-300 hover:border-blue-400"
                        }`}
                      >
                        <span>🔬</span> Sessional
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">
                        Credit Hours
                      </label>
                      <select
                        value={courseForm.creditHours}
                        onChange={(e) =>
                          setCourseForm({
                            ...courseForm,
                            creditHours: e.target.value,
                          })
                        }
                        className="w-full border border-gray-300 px-3.5 py-2.5 rounded-xl focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none text-xs font-extrabold bg-white shadow-2xs"
                      >
                        {courseForm.courseType === "sessional" ? (
                          <>
                            <option value="1">1.0 Credit</option>
                            <option value="1.5">1.5 Credits</option>
                            <option value="2">2.0 Credits</option>
                          </>
                        ) : (
                          <>
                            <option value="2">2.0 Credits</option>
                            <option value="3">3.0 Credits</option>
                          </>
                        )}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">
                        No. of COs
                      </label>
                      <div className="relative flex items-center">
                        <input
                          type="number"
                          min={1}
                          max={12}
                          value={courseForm.numCOs}
                          onChange={(e) => {
                            const val = Math.max(1, Math.min(12, parseInt(e.target.value) || 1));
                            setCourseForm({
                              ...courseForm,
                              numCOs: String(val),
                            });
                          }}
                          className="w-full border border-gray-300 pl-3.5 pr-8 py-2.5 rounded-xl focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none text-xs font-extrabold bg-white shadow-2xs [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <div className="absolute right-1 flex flex-col border-l border-gray-200 pl-0.5 pr-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              const curr = parseInt(courseForm.numCOs) || 4;
                              setCourseForm({
                                ...courseForm,
                                numCOs: String(Math.min(12, curr + 1)),
                              });
                            }}
                            className="p-0.5 text-gray-500 hover:text-emerald-700 hover:bg-emerald-50 rounded transition active:scale-90"
                            title="Increase CO count (+1)"
                          >
                            <ChevronUp size={13} strokeWidth={3} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const curr = parseInt(courseForm.numCOs) || 4;
                              setCourseForm({
                                ...courseForm,
                                numCOs: String(Math.max(1, curr - 1)),
                              });
                            }}
                            className="p-0.5 text-gray-500 hover:text-emerald-700 hover:bg-emerald-50 rounded transition active:scale-90"
                            title="Decrease CO count (-1)"
                          >
                            <ChevronDown size={13} strokeWidth={3} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Level & Term Dropdowns */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">
                        Level
                      </label>                      <select
                        value={courseForm.level || "1"}
                        onChange={(e) =>
                          setCourseForm({
                            ...courseForm,
                            level: e.target.value,
                          })
                        }
                        className="w-full border border-gray-300 px-3.5 py-2.5 rounded-xl focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none text-xs font-extrabold bg-white shadow-2xs"
                      >
                        <option value="1">Level 1</option>
                        <option value="2">Level 2</option>
                        <option value="3">Level 3</option>
                        <option value="4">Level 4</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">
                        Term
                      </label>
                      <select
                        value={courseForm.term || "I"}
                        onChange={(e) =>
                          setCourseForm({
                            ...courseForm,
                            term: e.target.value,
                          })
                        }
                        className="w-full border border-gray-300 px-3.5 py-2.5 rounded-xl focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none text-xs font-extrabold bg-white shadow-2xs"
                      >
                        <option value="I">Term I</option>
                        <option value="II">Term II</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">
                      Department / Offering Body
                    </label>
                    <select
                      value={courseForm.department || "CSE"}
                      onChange={(e) =>
                        setCourseForm({
                          ...courseForm,
                          department: e.target.value,
                        })
                      }
                      className="w-full border border-gray-300 px-3.5 py-2.5 rounded-xl focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none text-xs font-extrabold bg-white shadow-2xs"
                    >
                      <option value="CSE">CSE (Computer Science & Engineering)</option>
                      <option value="EEE">EEE (Electrical & Electronic Engineering)</option>
                      <option value="CE">CE (Civil Engineering)</option>
                    </select>
                  </div>

                  <div className="flex gap-2 pt-2">
                    <button
                      type="submit"
                      className="flex-1 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white py-3 rounded-xl font-bold text-xs shadow-md transition-all flex items-center justify-center gap-1.5"
                    >
                      {editingCourseId ? <Save size={15} /> : <Plus size={15} />}
                      {editingCourseId ? "Update Course" : "Create Course"}
                    </button>
                    {editingCourseId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCourseId(null);
                          setCourseForm({ courseCode: "", courseName: "", creditHours: 3, numCOs: 4, department: "CSE" });
                        }}
                        className="px-4 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-xl font-bold text-xs transition"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </form>
              </div>

              {/* Course List */}
              <div className="lg:col-span-7 bg-white p-7 rounded-2xl shadow-sm border border-gray-200 space-y-4">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-gray-150 pb-4">
                  <div>
                    <h2 className="text-lg font-extrabold text-gray-900">
                      Master Course Directory
                    </h2>
                    <p className="text-xs text-gray-500 font-medium">Select a course below to manage its COs and CO-PO allocation matrix</p>
                  </div>

                  <div className="flex items-center justify-end gap-2 flex-wrap">
                    {/* Course Type Filter Dropdown */}
                    <div className="flex items-center gap-1 bg-emerald-50/80 px-2.5 py-1.5 rounded-xl border border-emerald-200 text-emerald-950 text-xs font-bold shadow-xs">
                      <span className="text-emerald-700 font-bold">Type:</span>
                      <select
                        value={courseFilterType}
                        onChange={(e) => setCourseFilterType(e.target.value)}
                        className="bg-transparent text-xs font-extrabold text-emerald-950 focus:outline-none cursor-pointer"
                      >
                        <option value="ALL">All Types</option>
                        <option value="theory">Theory</option>
                        <option value="sessional">Sessional</option>
                      </select>
                    </div>

                    {/* Level Filter Dropdown */}
                    <div className="flex items-center gap-1 bg-emerald-50/80 px-2.5 py-1.5 rounded-xl border border-emerald-200 text-emerald-950 text-xs font-bold shadow-xs">
                      <span className="text-emerald-700 font-bold">Level:</span>
                      <select
                        value={courseFilterLevel}
                        onChange={(e) => setCourseFilterLevel(e.target.value)}
                        className="bg-transparent text-xs font-extrabold text-emerald-950 focus:outline-none cursor-pointer"
                      >
                        <option value="ALL">All Levels</option>
                        <option value="1">Level 1</option>
                        <option value="2">Level 2</option>
                        <option value="3">Level 3</option>
                        <option value="4">Level 4</option>
                      </select>
                    </div>

                    {/* Term Filter Dropdown */}
                    <div className="flex items-center gap-1 bg-emerald-50/80 px-2.5 py-1.5 rounded-xl border border-emerald-200 text-emerald-950 text-xs font-bold shadow-xs">
                      <span className="text-emerald-700 font-bold">Term:</span>
                      <select
                        value={courseFilterTerm}
                        onChange={(e) => setCourseFilterTerm(e.target.value)}
                        className="bg-transparent text-xs font-extrabold text-emerald-950 focus:outline-none cursor-pointer"
                      >
                        <option value="ALL">All Terms</option>
                        <option value="I">Term I</option>
                        <option value="II">Term II</option>
                      </select>
                    </div>

                    <span className="bg-emerald-50 text-emerald-800 text-xs font-bold px-3 py-1.5 rounded-full border border-emerald-200 whitespace-nowrap">
                      {filteredCourses.length} Courses
                    </span>
                  </div>
                </div>

                {coursesLoading ? (
                  <div className="flex justify-center items-center py-12">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent" />
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
                    {filteredCourses.length === 0 ? (
                      <div className="p-8 text-center bg-gray-50/50 rounded-2xl border border-dashed border-gray-200 space-y-2">
                        <p className="text-gray-500 font-bold text-sm">No master courses match the selected Type / Level / Term filter.</p>
                        <p className="text-gray-400 text-xs">Try switching Type, Level or Term filter to "All".</p>
                      </div>
                    ) : (
                      filteredCourses.map((course) => {
                        const isSelected = selectedCourse?._id === course._id;
                        return (
                          <div
                            key={course._id}
                            onClick={() => {
                              setSelectedCourse(course);
                              loadCourseDetails(course);
                            }}
                            className={`p-4 rounded-xl transition-all border cursor-pointer select-none ${
                              isSelected
                                ? "bg-emerald-50/60 border-emerald-400 ring-2 ring-emerald-500/20 shadow-sm"
                                : "bg-white border-gray-200 hover:border-emerald-300 hover:shadow-xs"
                            }`}
                          >
                            {/* Row 1: Course Code, Badges on Left, Manage COs & Map CO-PO on Right */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-black text-gray-900 text-base tracking-tight">{course.courseCode}</span>
                                {course.courseType === 'sessional' ? (
                                  <span className="bg-blue-50 text-blue-700 text-[10px] font-bold px-2 py-0.5 rounded border border-blue-200">
                                    🔬 Sessional
                                  </span>
                                ) : (
                                  <span className="bg-emerald-50 text-emerald-700 text-[10px] font-bold px-2 py-0.5 rounded border border-emerald-200">
                                    📖 Theory
                                  </span>
                                )}
                                <span className="bg-gray-100 text-gray-600 text-[10px] font-bold px-2 py-0.5 rounded border border-gray-200">
                                  {course.department || 'CSE'}
                                </span>
                                <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded">
                                  {course.creditHours} Credits
                                </span>
                                <span className="bg-purple-100 text-purple-800 text-[10px] font-bold px-2 py-0.5 rounded">
                                  L-{course.level || '1'} T-{course.term || 'I'}
                                </span>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedCourse(course);
                                    loadCourseDetails(course);
                                  }}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition flex items-center gap-1 border ${
                                    isSelected
                                      ? "bg-emerald-600 text-white border-emerald-700 shadow-xs"
                                      : "bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border-emerald-200"
                                  }`}
                                >
                                  <Layers size={13} />
                                  Manage COs
                                </button>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedCourse(course);
                                    loadCourseDetails(course);
                                  }}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition flex items-center gap-1 border ${
                                    isSelected
                                      ? "bg-indigo-600 text-white border-indigo-700 shadow-xs"
                                      : "bg-indigo-50 text-indigo-800 hover:bg-indigo-100 border-indigo-200"
                                  }`}
                                >
                                  <Network size={13} />
                                  Map CO-PO
                                </button>
                              </div>
                            </div>

                            {/* Row 2: COs count + Course Name on Left, Edit & Delete Buttons on Bottom-Right */}
                            <div className="flex items-center justify-between gap-3 mt-2.5 pt-1.5 border-t border-gray-100/80">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="bg-indigo-100 text-indigo-800 text-[10px] font-bold px-2 py-0.5 rounded">
                                  {course.numCOs || 4} COs
                                </span>
                                <p className="text-xs font-semibold text-gray-700">
                                  {course.courseName}
                                </p>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    startEditCourse(course);
                                  }}
                                  className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition border border-blue-200 bg-white"
                                  title="Edit Course"
                                >
                                  <Edit2 size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteCourse(course._id);
                                  }}
                                  className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition border border-red-200 bg-white"
                                  title="Delete Course"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Selected Course CO & CO-PO Allocation Matrix */}
            {selectedCourse && (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 pt-4 border-t border-gray-200">
                {/* CO Management Card */}
                <div className="xl:col-span-5 bg-white p-7 rounded-2xl shadow-sm border border-gray-200 flex flex-col justify-between space-y-6">
                  <div className="space-y-6 flex-1 flex flex-col">
                    <div className="flex items-center justify-between border-b border-gray-150 pb-4 shrink-0">
                      <div>
                        <h3 className="text-base font-black text-gray-900 flex items-center gap-2">
                          <Layers className="text-emerald-700" size={18} />
                          Course Outcomes (COs)
                        </h3>
                        <p className="text-xs text-gray-500 font-medium">For <span className="font-bold text-gray-800">{selectedCourse.courseCode} — {selectedCourse.courseName}</span></p>
                      </div>
                    </div>

                    {(() => {
                      const maxAllowedCOs = Number(selectedCourse.numCOs) || 4;
                      const isMaxCOsReached = !editingCourseOutcomeId && courseOutcomes.length >= maxAllowedCOs;
                      const totalOptions = Math.max(maxAllowedCOs, 12);
                      const availableOptions = Array.from({ length: totalOptions }, (_, i) => `CO${i + 1}`);

                      return (
                        <form
                          onSubmit={handleCreateCourseOutcome}
                          className="bg-gray-50/70 p-4 rounded-xl border border-gray-200 space-y-3 shrink-0"
                        >
                          <div className="flex flex-col sm:flex-row gap-3 items-start">
                            <div className="w-full sm:w-1/3">
                              <label className="block text-[10px] font-extrabold uppercase tracking-wider text-gray-500 mb-1">
                                CO SELECTION
                              </label>
                              <select
                                value={
                                  courseOutcomeForm.code ||
                                  `CO${Math.min(maxAllowedCOs, courseOutcomes.length + 1)}`
                                }
                                onChange={(e) =>
                                  setCourseOutcomeForm({
                                    ...courseOutcomeForm,
                                    code: e.target.value,
                                  })
                                }
                                disabled={isMaxCOsReached}
                                className="w-full border border-gray-300 px-3 py-2.5 rounded-xl focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none text-xs font-extrabold bg-white shadow-xs disabled:opacity-50 disabled:bg-gray-100 disabled:cursor-not-allowed"
                              >
                                {availableOptions.map((coCode) => (
                                  <option key={coCode} value={coCode}>
                                    {coCode}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="w-full sm:w-2/3">
                              <label className="block text-[10px] font-extrabold uppercase tracking-wider text-gray-500 mb-1">
                                DESCRIPTION
                              </label>
                              <textarea
                                rows={3}
                                value={courseOutcomeForm.description}
                                onChange={(e) =>
                                  setCourseOutcomeForm({
                                    ...courseOutcomeForm,
                                    description: e.target.value,
                                  })
                                }
                                disabled={isMaxCOsReached}
                                className="w-full border border-gray-300 px-3 py-2 rounded-xl focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none text-xs font-semibold bg-white resize-y min-h-[75px] disabled:opacity-50 disabled:bg-gray-100 disabled:cursor-not-allowed"
                                placeholder={
                                  isMaxCOsReached
                                    ? `Limit reached (${courseOutcomes.length}/${maxAllowedCOs} COs). Update "NO. OF COS" above to add more.`
                                    : "Outcome description"
                                }
                              />
                            </div>
                          </div>

                          {isMaxCOsReached && (
                            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-2 text-amber-900 text-xs font-bold shadow-xs">
                              <AlertCircle size={16} className="text-amber-600 shrink-0" />
                              <span>
                                Maximum limit reached ({courseOutcomes.length}/{maxAllowedCOs} COs). Please update <strong>"NO. OF COS"</strong> under Edit Master Course to add more outcomes.
                              </span>
                            </div>
                          )}

                          <div className="flex gap-2">
                            <button
                              type="submit"
                              disabled={isMaxCOsReached || actionLoading}
                              className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 rounded-xl font-bold text-xs shadow-xs transition flex items-center justify-center gap-1.5 disabled:bg-gray-300 disabled:text-gray-500 disabled:cursor-not-allowed"
                            >
                              {editingCourseOutcomeId ? <Save size={14} /> : <Plus size={14} />}
                              {editingCourseOutcomeId ? "Update Outcome" : "Add Outcome"}
                            </button>
                            {editingCourseOutcomeId && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCourseOutcomeId(null);
                                  setCourseOutcomeForm({ code: "", description: "" });
                                }}
                                className="px-4 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-xl font-bold text-xs transition"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </form>
                      );
                    })()}

                    <div className="space-y-2.5 flex-1 min-h-[300px] max-h-[580px] overflow-y-auto pr-1">
                      {courseOutcomes.length === 0 ? (
                        <p className="text-gray-400 italic text-xs py-4 text-center">No outcomes defined for this course yet.</p>
                      ) : (
                        courseOutcomes.map((outcome) => (
                          <div
                            key={outcome._id}
                            className="flex items-center justify-between border border-gray-200 rounded-xl p-3.5 hover:bg-gray-50/80 transition"
                          >
                            <div className="flex items-center gap-3">
                              <span className="bg-emerald-100 text-emerald-800 font-extrabold text-xs px-2.5 py-1 rounded-lg border border-emerald-200">
                                {outcome.code}
                              </span>
                              <p className="text-xs font-medium text-gray-800">
                                {outcome.description}
                              </p>
                            </div>
                            <div className="flex gap-1.5">
                              <button
                                onClick={() => startEditOutcome(outcome)}
                                className="p-1 text-blue-600 hover:bg-blue-50 rounded transition"
                                title="Edit CO"
                              >
                                <Edit2 size={14} />
                              </button>
                              <button
                                onClick={() => handleDeleteOutcome(outcome._id)}
                                className="p-1 text-red-600 hover:bg-red-50 rounded transition"
                                title="Delete CO"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                {/* CO-PO Allocation Matrix Card */}
                {(() => {
                  const DEFAULT_PO_NAMES = {
                    PO1: "Engineering knowledge",
                    PO2: "Problem analysis",
                    PO3: "Design/development of solutions",
                    PO4: "Investigation",
                    PO5: "Modern tool usage",
                    PO6: "The engineer and society",
                    PO7: "Environment & sustainability",
                    PO8: "Ethics",
                    PO9: "Individual work and teamwork",
                    PO10: "Communication",
                    PO11: "Project management and finance",
                    PO12: "Life-long learning",
                  };

                  const displayPOs =
                    programOutcomes.length > 0
                      ? programOutcomes
                      : Array.from({ length: 12 }, (_, i) => {
                          const code = `PO${i + 1}`;
                          return {
                            _id: `po-fallback-${i + 1}`,
                            code,
                            description: DEFAULT_PO_NAMES[code] || `Program Outcome ${i + 1}`,
                          };
                        });

                  return (
                    <div className="xl:col-span-7 bg-white p-7 rounded-2xl shadow-sm border border-gray-200 space-y-6">
                      <div className="flex items-center justify-between border-b border-gray-150 pb-4">
                        <div>
                          <h3 className="text-base font-black text-gray-900 flex items-center gap-2">
                            <Network className="text-indigo-600" size={18} />
                            CO-PO Allocation Matrix
                          </h3>
                          <p className="text-xs text-gray-500 font-medium">Click cells to toggle alignment between COs and POs for <span className="font-bold text-gray-800">{selectedCourse.courseCode}</span></p>
                        </div>
                      </div>

                      <div className="overflow-x-auto rounded-xl border border-gray-200">
                        <table className="w-full text-xs font-semibold">
                          <thead>
                            <tr className="bg-gray-100/80 border-b border-gray-200 text-gray-700 font-extrabold uppercase">
                              <th className="py-3 px-3 text-left bg-gray-200/50">CO Code</th>
                              {displayPOs.map((po) => (
                                <th key={po._id} className="py-3 px-2 text-center" title={po.description}>
                                  {po.code}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {courseOutcomes.map((co) => (
                              <tr key={co._id} className="hover:bg-gray-50/50">
                                <td className="py-3 px-3 font-extrabold text-emerald-800 bg-emerald-50/30 border-r border-gray-200">
                                  {co.code}
                                </td>
                                {displayPOs.map((po) => {
                                  const normalizedCo = co.code ? co.code.replace(/\s+/g, '').toUpperCase() : '';
                                  const mappingKey = Object.keys(courseMapping || {}).find(
                                    k => k.replace(/\s+/g, '').toUpperCase() === normalizedCo
                                  ) || co.code;

                                  const poKey = po.code ? po.code.replace(/\s+/g, '').toUpperCase() : '';
                                  const poMappingKey = Object.keys(courseMapping[mappingKey] || {}).find(
                                    pk => pk.replace(/\s+/g, '').toUpperCase() === poKey
                                  ) || po.code;

                                  const val = courseMapping[mappingKey]?.[poMappingKey];
                                  const isMapped = val === 1 || val === "1" || val === true;

                                  return (
                                    <td
                                      key={`${co._id}-${po._id}`}
                                      className="py-2 px-1.5 text-center"
                                    >
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const next = { ...courseMapping };
                                          const targetCoKey = mappingKey || co.code.trim();
                                          const row = { ...(next[targetCoKey] || {}) };
                                          const targetPoCode = po.code.trim();
                                          const nextVal = isMapped ? 0 : 1;

                                          // Update ALL matching PO key variants in row so no stale key stays 1
                                          Object.keys(row).forEach(k => {
                                            if (k.replace(/\s+/g, '').toUpperCase() === targetPoCode.replace(/\s+/g, '').toUpperCase()) {
                                              row[k] = nextVal;
                                            }
                                          });
                                          row[targetPoCode] = nextVal;

                                          next[targetCoKey] = row;
                                          setCourseMapping(next);
                                        }}
                                        className={`w-full py-1.5 rounded-lg text-xs font-black transition-all flex items-center justify-center gap-0.5 ${
                                          isMapped
                                            ? "bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs ring-1 ring-emerald-800/30"
                                            : "bg-slate-100 hover:bg-slate-200 text-slate-400 border border-slate-200/60"
                                        }`}
                                        title={`${co.code} -> ${po.code}: ${isMapped ? 'Mapped (1)' : 'Unmapped (0)'}`}
                                      >
                                        {isMapped ? (
                                          <>
                                            <Check size={12} strokeWidth={3} />
                                            <span>1</span>
                                          </>
                                        ) : (
                                          <span>0</span>
                                        )}
                                      </button>
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                            {courseOutcomes.length === 0 && (
                              <tr>
                                <td colSpan={displayPOs.length + 1} className="py-6 text-center text-gray-400 italic text-xs">
                                  Please add Course Outcomes (COs) on the left first to enable mapping matrix.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>

                      <div className="flex justify-end pt-2">
                        <button
                          onClick={handleSaveCourseMapping}
                          disabled={actionLoading}
                          className="bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white py-2.5 px-6 rounded-xl font-extrabold text-xs shadow-md transition-all flex items-center gap-2 disabled:opacity-50"
                        >
                          <Save size={15} />
                          Save CO-PO Allocation Matrix
                        </button>
                      </div>

                      {/* Program Outcomes (POs) Reference & Details Section */}
                      <div className="pt-6 border-t border-gray-200 space-y-4">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <div className="p-2 bg-indigo-50 text-indigo-700 rounded-xl border border-indigo-100">
                              <BookOpen size={18} />
                            </div>
                            <div>
                              <h4 className="text-sm font-extrabold text-gray-900 flex items-center gap-2">
                                Program Outcomes (POs) Details & Reference
                              </h4>
                              <p className="text-xs text-gray-500 font-medium">
                                Quick description guide for mapping COs to POs
                              </p>
                            </div>
                          </div>
                          <span className="text-xs font-extrabold text-indigo-700 bg-indigo-50 px-3 py-1 rounded-full border border-indigo-200">
                            {displayPOs.length} POs Available
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-72 overflow-y-auto pr-1">
                          {displayPOs.map((po) => (
                            <div
                              key={po._id || po.code}
                              className="p-3 bg-gradient-to-br from-slate-50 to-indigo-50/20 hover:to-indigo-50/40 border border-gray-200 hover:border-indigo-300 rounded-xl transition-all shadow-xs group flex items-start gap-2.5"
                            >
                              <span className="bg-indigo-600 text-white font-black text-xs px-2.5 py-1 rounded-lg shrink-0 shadow-2xs group-hover:bg-indigo-700 transition-colors">
                                {po.code}
                              </span>
                              <div className="space-y-0.5">
                                <p className="text-xs font-bold text-gray-800 group-hover:text-indigo-950 leading-snug">
                                  {po.description || `Program Outcome ${po.code}`}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        )}

        {activeTab === "programOutcomes" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Create PO Form */}
            <div className="lg:col-span-5 bg-white p-7 rounded-2xl shadow-sm border border-gray-200 space-y-6">
              <div className="flex items-center gap-3 border-b border-gray-150 pb-4">
                <div className="p-2.5 bg-indigo-100/80 text-indigo-800 rounded-xl">
                  <Layers size={20} />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-gray-900">
                    {editingProgramOutcomeId ? "Edit Program Outcome" : "Create Program Outcome"}
                  </h2>
                  <p className="text-xs text-gray-500 font-medium">Define program outcome standards (PO1–PO12)</p>
                </div>
              </div>

              <form onSubmit={handleCreateProgramOutcome} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">
                    PO Code
                  </label>
                  <input
                    type="text"
                    value={programOutcomeForm.code}
                    onChange={(e) =>
                      setProgramOutcomeForm({
                        ...programOutcomeForm,
                        code: e.target.value,
                      })
                    }
                    className="w-full border border-gray-300 px-4 py-2.5 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 outline-none text-xs font-extrabold bg-gray-50/30"
                    placeholder="e.g. PO1"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">
                    Description
                  </label>
                  <input
                    type="text"
                    value={programOutcomeForm.description}
                    onChange={(e) =>
                      setProgramOutcomeForm({
                        ...programOutcomeForm,
                        description: e.target.value,
                      })
                    }
                    className="w-full border border-gray-300 px-4 py-2.5 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 outline-none text-xs font-semibold bg-gray-50/30"
                    placeholder="e.g. Engineering Knowledge"
                  />
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    type="submit"
                    className="flex-1 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white py-3 rounded-xl font-bold text-xs shadow-md transition-all flex items-center justify-center gap-1.5"
                  >
                    {editingProgramOutcomeId ? <Save size={15} /> : <Plus size={15} />}
                    {editingProgramOutcomeId ? "Update Program Outcome" : "Create Program Outcome"}
                  </button>
                  {editingProgramOutcomeId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProgramOutcomeId(null);
                        setProgramOutcomeForm({ code: "", description: "" });
                      }}
                      className="px-4 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-xl font-bold text-xs transition"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>
            </div>

            {/* PO List */}
            <div className="lg:col-span-7 bg-white p-7 rounded-2xl shadow-sm border border-gray-200 space-y-4">
              <div className="flex items-center justify-between border-b border-gray-150 pb-4">
                <div>
                  <h2 className="text-lg font-extrabold text-gray-900">
                    Program Outcomes (PO1–PO12) Directory
                  </h2>
                  <p className="text-xs text-gray-500 font-medium">Master list of degree program attainment metrics</p>
                </div>
                <span className="bg-indigo-50 text-indigo-800 text-xs font-bold px-3 py-1 rounded-full border border-indigo-200">
                  {programOutcomes.length} POs Defined
                </span>
              </div>

              <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
                {programOutcomes.length === 0 ? (
                  <p className="text-gray-400 italic text-xs py-6 text-center">No Program Outcomes created yet.</p>
                ) : (
                  programOutcomes.map((po) => (
                    <div
                      key={po._id}
                      className="flex items-center justify-between border border-gray-200 rounded-xl p-4 hover:border-indigo-300 hover:shadow-xs transition"
                    >
                      <div className="flex items-center gap-3">
                        <span className="bg-indigo-100 text-indigo-900 font-black text-xs px-3 py-1.5 rounded-lg border border-indigo-200 min-w-[50px] text-center">
                          {po.code}
                        </span>
                        <p className="text-xs font-bold text-gray-800">
                          {po.description}
                        </p>
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => startEditProgramOutcome(po)}
                          className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition border border-blue-200"
                          title="Edit PO"
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          onClick={() => handleDeleteProgramOutcome(po._id)}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition border border-red-200"
                          title="Delete PO"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === "batches" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
            {/* Left Column - Batch List & Add Batch */}
            <div ref={batchLeftColRef} className="lg:col-span-1 space-y-6">
              <div className="bg-white p-6 rounded-2xl shadow-xl border border-gray-150">
                <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center gap-2 border-b pb-3">
                  <Users className="text-purple-600" />
                  {editingBatchId ? "Edit Batch" : "Create Batch"}
                </h2>
                <form onSubmit={handleCreateBatch} className="space-y-4">
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1">
                      Batch Name
                    </label>
                    <input
                      type="text"
                      value={batchForm.name}
                      onChange={(e) => setBatchForm({ name: e.target.value })}
                      className="w-full border border-gray-300 px-4 py-2 rounded-xl focus:ring-2 focus:ring-purple-500 outline-none bg-gray-50/50 font-medium"
                      placeholder="16"
                      required
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="flex-1 bg-gradient-to-r from-purple-600 to-fuchsia-600 hover:from-purple-700 hover:to-fuchsia-700 text-white py-2.5 rounded-xl font-semibold shadow-md active:scale-[0.98] transition-all"
                    >
                      {editingBatchId ? "Update" : "Create"}
                    </button>
                    {editingBatchId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingBatchId(null);
                          setBatchForm({ name: "" });
                        }}
                        className="px-4 text-sm font-semibold text-gray-500 hover:text-gray-750 bg-gray-100 hover:bg-gray-200 py-2.5 rounded-xl border transition-all"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </form>
              </div>

              {/* Batches List */}
              <div className="bg-white p-6 rounded-2xl shadow-xl border border-gray-150">
                <div className="flex justify-between items-center mb-4 border-b pb-3">
                  <h3 className="font-bold text-gray-800 text-lg">
                    Batches ({batches.length})
                  </h3>
                </div>
                <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
                  {batches.length === 0 ? (
                    <p className="text-gray-500 italic py-4 text-center">No batches created yet.</p>
                  ) : (
                    batches.map((batch) => {
                      const isSelected = selectedBatchId === batch._id;
                      return (
                        <div
                          key={batch._id}
                          onClick={() => handleSelectBatch(batch._id)}
                          className={`flex items-center justify-between border rounded-xl p-3 cursor-pointer transition-all duration-200 ${isSelected
                            ? "bg-gradient-to-r from-purple-600 to-indigo-600 text-white border-transparent shadow-md shadow-purple-100"
                            : "bg-white hover:bg-purple-50/50 border-gray-200 text-gray-700"
                            }`}
                        >
                          <span className="font-semibold">{batch.name}</span>
                          <div className="flex gap-1.5 onClick-prevent" onClick={(e) => e.stopPropagation()}>
                            <button
                              onClick={() => startEditBatch(batch)}
                              className={`p-1.5 rounded-lg transition-colors ${isSelected
                                ? "hover:bg-white/20 text-purple-100 hover:text-white"
                                : "hover:bg-blue-50 text-gray-400 hover:text-blue-600 border border-transparent hover:border-blue-100"
                                }`}
                              title="Edit Batch Name"
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              onClick={() => handleDeleteBatch(batch._id)}
                              className={`p-1.5 rounded-lg transition-colors ${isSelected
                                ? "hover:bg-white/20 text-purple-100 hover:text-white"
                                : "hover:bg-red-50 text-gray-400 hover:text-red-650 border border-transparent hover:border-red-100"
                                }`}
                              title="Delete Batch"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Sections for Selected Batch */}
              {selectedBatchId && (
                <div className="bg-white p-6 rounded-2xl shadow-xl border border-gray-150">
                  <div className="flex justify-between items-center mb-4 border-b pb-3">
                    <h3 className="font-bold text-gray-800 text-lg">
                      Sections ({sections.length})
                    </h3>
                  </div>

                  {/* Add Section inline form */}
                  <form onSubmit={handleCreateSection} className="flex gap-2 mb-4">
                    <select
                      value={sectionForm.sectionName}
                      onChange={(e) => setSectionForm({ sectionName: e.target.value })}
                      className="flex-1 border border-gray-300 px-3 py-2 rounded-xl text-sm bg-white text-gray-800 outline-none focus:ring-2 focus:ring-purple-500 cursor-pointer"
                      required
                    >
                      <option value="">Select Section (A, B, C)</option>
                      {['A', 'B', 'C'].map((sec) => {
                        const alreadyExists = sections.some(
                          (s) => s.sectionName?.toUpperCase() === sec
                        );
                        return (
                          <option key={sec} value={sec} disabled={alreadyExists}>
                            Section {sec} {alreadyExists ? '(Already Added)' : ''}
                          </option>
                        );
                      })}
                    </select>
                    <button
                      type="submit"
                      disabled={!sectionForm.sectionName}
                      className="bg-purple-600 hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-4 py-2 rounded-xl text-sm font-semibold shadow-md transition-all active:scale-[0.98] cursor-pointer"
                    >
                      + Add
                    </button>
                  </form>

                  {/* Sections List */}
                  <div className="space-y-2 max-h-[250px] overflow-y-auto pr-1">
                    {sectionsLoading ? (
                      <p className="text-gray-500 italic py-2 text-center text-sm">Loading sections...</p>
                    ) : sections.length === 0 ? (
                      <p className="text-gray-500 italic py-2 text-center text-sm">No sections created yet.</p>
                    ) : (
                      sections.map((section) => {
                        const isSelected = selectedSectionId === section._id;
                        return (
                          <div
                            key={section._id}
                            onClick={() => handleSelectSection(section._id)}
                            className={`flex items-center justify-between border rounded-xl p-2.5 cursor-pointer transition-all duration-200 ${
                              isSelected
                                ? "bg-purple-50 border-purple-300 text-purple-700 shadow-sm font-medium"
                                : "bg-white hover:bg-gray-50 border-gray-200 text-gray-700"
                            }`}
                          >
                            <span className="font-semibold text-sm">Section {section.sectionName}</span>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteSection(section._id);
                              }}
                              className="p-1 rounded-lg text-gray-400 hover:text-red-650 hover:bg-red-50 transition-colors"
                              title="Delete Section"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Right Column - Student List & Add Student */}
            <div className="lg:col-span-2">
              {selectedBatchId && selectedSectionId ? (
                <div
                  className="bg-white p-6 lg:p-7 rounded-2xl shadow-xl border border-gray-150 flex flex-col gap-4 overflow-hidden"
                  style={
                    isDesktop && batchLeftColHeight
                      ? { height: `${batchLeftColHeight}px` }
                      : { minHeight: "480px" }
                  }
                >
                  <div className="flex-shrink-0">
                    <h2 className="text-2xl font-bold text-gray-800">
                      Manage Students
                    </h2>
                    <div className="flex flex-wrap gap-4 mt-1">
                      <p className="text-purple-600 font-semibold text-sm">
                        Batch: {batches.find((b) => b._id === selectedBatchId)?.name || "Loading..."}
                      </p>
                      <p className="text-indigo-600 font-semibold text-sm">
                        Section: {sections.find((s) => s._id === selectedSectionId)?.sectionName || ""}
                      </p>
                      <p className="text-indigo-600 font-semibold text-sm">
                        Total Students: {batchStudents.length}
                      </p>
                    </div>
                  </div>

                  {/* Add Student inline form */}
                  <form
                    onSubmit={handleAddStudentToBatch}
                    className="flex-shrink-0 bg-gray-50/70 p-3.5 lg:p-4 rounded-xl border border-gray-200/60"
                  >
                    <div className="flex items-center justify-between mb-2.5">
                      <h3 className="font-semibold text-gray-700 text-sm">Add Student to Section</h3>
                      <button
                        type="button"
                        onClick={() => setShowExcelImportModal(true)}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-emerald-600 to-green-700 text-white rounded-lg text-xs font-bold shadow-sm hover:from-emerald-700 hover:to-green-800 active:scale-95 transition-all cursor-pointer border border-emerald-600/30"
                        title="Bulk import students from Excel/CSV file"
                      >
                        <FileSpreadsheet size={13} className="text-emerald-100" />
                        Import Excel
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
                      <div className="md:col-span-2">
                        <label className="block text-xs font-semibold text-gray-600 mb-1">
                          Student ID
                        </label>
                        <input
                          type="text"
                          value={studentForm.studentId}
                          onChange={(e) =>
                            setStudentForm({
                              ...studentForm,
                              studentId: e.target.value,
                            })
                          }
                          className="w-full border border-gray-300 px-3 py-2 rounded-lg text-sm bg-white focus:ring-2 focus:ring-purple-500 outline-none"
                          placeholder="e.g. 0822220105101086"
                          required
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-xs font-semibold text-gray-600 mb-1">
                          Student Name
                        </label>
                        <input
                          type="text"
                          value={studentForm.name}
                          onChange={(e) =>
                            setStudentForm({ ...studentForm, name: e.target.value })
                          }
                          className="w-full border border-gray-300 px-3 py-2 rounded-lg text-sm bg-white focus:ring-2 focus:ring-purple-500 outline-none"
                          placeholder="e.g. Joy Sarkar"
                          required
                        />
                      </div>
                      <button
                        type="submit"
                        className="md:col-span-1 w-full bg-purple-600 hover:bg-purple-700 text-white py-2 rounded-lg text-sm font-semibold shadow-md transition-all active:scale-[0.98] cursor-pointer"
                      >
                        Add Student
                      </button>
                    </div>
                  </form>

                  {/* Students Table */}
                  <div className="flex-1 min-h-0 flex flex-col border border-gray-150 rounded-xl overflow-hidden bg-white shadow-xs">
                    {/* Bulk-selection action bar */}
                    {selectedStudentIds.size > 0 && (
                      <div className="flex-shrink-0 flex items-center justify-between px-4 py-2 bg-red-50 border-b border-red-200">
                        <span className="text-sm font-semibold text-red-700">
                          {selectedStudentIds.size} student{selectedStudentIds.size !== 1 ? "s" : ""} selected
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedStudentIds(new Set())}
                            className="text-xs text-gray-500 hover:text-gray-700 font-medium px-2 py-1 rounded hover:bg-gray-100 transition-all cursor-pointer"
                          >
                            Deselect All
                          </button>
                          <button
                            type="button"
                            onClick={handleBulkDeleteStudents}
                            className="inline-flex items-center gap-1.5 bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold shadow-sm transition-all cursor-pointer"
                          >
                            <Trash2 size={12} />
                            Delete Selected ({selectedStudentIds.size})
                          </button>
                        </div>
                      </div>
                    )}
                    <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto custom-scrollbar">
                      <table className="w-full table-auto min-w-[500px]">
                        <thead className="sticky top-0 z-10 bg-gray-50 border-b border-gray-200 shadow-2xs">
                          <tr className="text-gray-600 text-xs font-semibold uppercase tracking-wider">
                            <th className="py-3 px-3 w-10 bg-gray-50">
                              <input
                                type="checkbox"
                                className="w-4 h-4 rounded border-gray-300 text-purple-600 cursor-pointer"
                                checked={
                                  batchStudents.length > 0 &&
                                  batchStudents.every((s) => selectedStudentIds.has(s._id))
                                }
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedStudentIds(new Set(batchStudents.map((s) => s._id)));
                                  } else {
                                    setSelectedStudentIds(new Set());
                                  }
                                }}
                                title="Select all students"
                              />
                            </th>
                            <th className="text-left py-3 px-4 w-3/12 bg-gray-50">Student ID</th>
                            <th className="text-left py-3 px-4 w-4/12 bg-gray-50">Student Name</th>
                            <th className="text-center py-3 px-4 w-5/12 min-w-[210px] bg-gray-50">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-150 text-sm">
                          {batchStudents.length === 0 ? (
                            <tr>
                              <td
                                colSpan="4"
                                className="text-center py-12 text-gray-500 italic"
                              >
                                No students registered in this section yet.
                              </td>
                            </tr>
                          ) : (
                            batchStudents.map((student) => {
                              const isEditing = editingStudentId === student._id;
                              const isSelected = selectedStudentIds.has(student._id);
                              return (
                                <tr
                                  key={student._id}
                                  className={`transition-colors ${
                                    isSelected
                                      ? "bg-red-50/60 hover:bg-red-50"
                                      : "hover:bg-gray-50/30"
                                  }`}
                                >
                                  <td className="py-3 px-3">
                                    <input
                                      type="checkbox"
                                      className="w-4 h-4 rounded border-gray-300 text-purple-600 cursor-pointer"
                                      checked={isSelected}
                                      onChange={(e) => {
                                        setSelectedStudentIds((prev) => {
                                          const next = new Set(prev);
                                          if (e.target.checked) next.add(student._id);
                                          else next.delete(student._id);
                                          return next;
                                        });
                                      }}
                                    />
                                  </td>
                                  <td className="py-3 px-4">
                                    {isEditing ? (
                                      <input
                                        type="text"
                                        value={editStudentForm.studentId}
                                        onChange={(e) =>
                                          setEditStudentForm({
                                            ...editStudentForm,
                                            studentId: e.target.value,
                                          })
                                        }
                                        className="w-full border border-purple-300 focus:border-purple-500 px-2 py-1 rounded text-sm outline-none focus:ring-1 focus:ring-purple-500"
                                        required
                                      />
                                    ) : (
                                      <span className="font-semibold text-gray-800">
                                        {student.studentId}
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-3 px-4">
                                    {isEditing ? (
                                      <input
                                        type="text"
                                        value={editStudentForm.name}
                                        onChange={(e) =>
                                          setEditStudentForm({
                                            ...editStudentForm,
                                            name: e.target.value,
                                          })
                                        }
                                        className="w-full border border-purple-300 focus:border-purple-500 px-2 py-1 rounded text-sm outline-none focus:ring-1 focus:ring-purple-500"
                                        required
                                      />
                                    ) : (
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="text-gray-700">{student.name}</span>
                                        {student.migrationHistory && student.migrationHistory.length > 0 && (
                                          <span
                                            className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-md"
                                            title={`Migrated from Batch ${student.migrationHistory[student.migrationHistory.length - 1].fromBatchName} (${student.migrationHistory[student.migrationHistory.length - 1].fromSectionName})`}
                                          >
                                            <GitFork size={10} />
                                            Migrated
                                          </span>
                                        )}
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-3 px-4 text-center">
                                    {isEditing ? (
                                      <div className="flex justify-center gap-1.5">
                                        <button
                                          onClick={() => handleUpdateBatchStudent(student._id)}
                                          className="inline-flex items-center gap-1 bg-green-50 hover:bg-green-100 text-green-700 px-2.5 py-1 rounded-lg text-xs font-semibold border border-green-200 transition-all shadow-sm cursor-pointer"
                                          title="Save Student Details"
                                        >
                                          <Save size={12} />
                                          Save
                                        </button>
                                        <button
                                          onClick={() => setEditingStudentId(null)}
                                          className="inline-flex items-center gap-1 bg-gray-50 hover:bg-gray-100 text-gray-600 px-2.5 py-1 rounded-lg text-xs font-semibold border border-gray-200 transition-all shadow-sm cursor-pointer"
                                          title="Cancel editing"
                                        >
                                          <X size={12} />
                                          Cancel
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="flex justify-center gap-1.5 flex-wrap">
                                        <button
                                          onClick={() => startEditStudent(student)}
                                          className="inline-flex items-center gap-1 bg-blue-50 hover:bg-blue-100 text-blue-600 px-2.5 py-1 rounded-lg text-xs font-semibold border border-blue-200 transition-all shadow-sm cursor-pointer"
                                          title="Edit Student Details"
                                        >
                                          <Edit2 size={12} />
                                          Edit
                                        </button>
                                        <button
                                          onClick={() => setMigratingStudent(student)}
                                          className="inline-flex items-center gap-1 bg-purple-50 hover:bg-purple-100 text-purple-700 px-2.5 py-1 rounded-lg text-xs font-semibold border border-purple-200 transition-all shadow-sm cursor-pointer"
                                          title="Migrate Student to another Batch (Academic Retake / Demotion)"
                                        >
                                          <GitFork size={12} />
                                          Migrate
                                        </button>
                                        <button
                                          onClick={() => handleDeleteBatchStudent(student)}
                                          className="inline-flex items-center gap-1 bg-red-55/70 hover:bg-red-100 text-red-650 px-2.5 py-1 rounded-lg text-xs font-semibold border border-red-200 transition-all shadow-sm cursor-pointer"
                                          title="Remove or Delete Student"
                                        >
                                          <Trash2 size={12} />
                                          Delete
                                        </button>
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              ) : selectedBatchId ? (
                <div
                  className="flex flex-col items-center justify-center text-center p-12 bg-white rounded-2xl shadow-xl border border-gray-150 min-h-[300px]"
                  style={
                    isDesktop && batchLeftColHeight
                      ? { height: `${batchLeftColHeight}px` }
                      : undefined
                  }
                >
                  <Users className="text-gray-300 mb-4" size={48} />
                  <h3 className="text-lg font-bold text-gray-700">No Section Selected</h3>
                  <p className="text-gray-400 text-sm mt-1 max-w-sm">
                    Create and select a section under this batch in the left panel to manage its students.
                  </p>
                </div>
              ) : (
                <div
                  className="flex flex-col items-center justify-center text-center p-12 bg-white rounded-2xl shadow-xl border border-gray-150 min-h-[300px]"
                  style={
                    isDesktop && batchLeftColHeight
                      ? { height: `${batchLeftColHeight}px` }
                      : undefined
                  }
                >
                  <Users className="text-gray-300 mb-4" size={48} />
                  <h3 className="text-lg font-bold text-gray-700">No Batch Selected</h3>
                  <p className="text-gray-400 text-sm mt-1 max-w-sm">
                    Select a batch from the list on the left to manage the registered sections and students.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "courseOfferings" && (
          <div className="space-y-8">
            {/* Create / Replace Course Offering Card */}
            <div className="bg-white p-7 rounded-2xl shadow-sm border border-gray-200 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-gray-150 pb-4 gap-4">
                <div className="flex items-center gap-3">
                  <div className={`p-2.5 rounded-xl ${offeringMode === 'replace' ? 'bg-amber-100/80 text-amber-800' : 'bg-orange-100/80 text-orange-800'}`}>
                    {offeringMode === 'replace' ? <ArrowLeftRight size={20} /> : <ClipboardList size={20} />}
                  </div>
                  <div>
                    <h2 className="text-lg font-extrabold text-gray-900">
                      {offeringMode === 'replace'
                        ? "Replace Course Offering (Instructor Transfer)"
                        : editingOfferingId
                        ? "Edit Course Offering"
                        : "Create Course Offering"}
                    </h2>
                    <p className="text-xs text-gray-500 font-medium">
                      {offeringMode === 'replace'
                        ? "Reassign an existing course offering and its academic progress (CT/Mid/Final marks, question papers) to a new instructor"
                        : "Assign a master course to a batch, section, and instructor for a specific session"}
                    </p>
                  </div>
                </div>

                {/* Mode Selector Tabs */}
                <div className="flex items-center bg-gray-100/90 p-1 rounded-xl border border-gray-200 self-start sm:self-center">
                  <button
                    type="button"
                    onClick={() => {
                      setOfferingMode("create");
                      setReplaceOfferingForm({ offeringId: "", newTeacherId: "", reason: "" });
                    }}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                      offeringMode === "create"
                        ? "bg-white text-orange-700 shadow-xs"
                        : "text-gray-600 hover:text-gray-900"
                    }`}
                  >
                    <Plus size={14} />
                    Create Offering
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOfferingMode("replace");
                      setEditingOfferingId(null);
                    }}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                      offeringMode === "replace"
                        ? "bg-gradient-to-r from-amber-600 to-orange-600 text-white shadow-xs"
                        : "text-gray-600 hover:text-gray-900"
                    }`}
                  >
                    <ArrowLeftRight size={14} />
                    Replace Instructor
                  </button>
                </div>
              </div>

              {offeringMode === "replace" ? (
                /* ============================================================ */
                /* REPLACE COURSE OFFERING FORM                                 */
                /* ============================================================ */
                <div className="space-y-6">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-bold uppercase tracking-wider text-gray-700">
                        Select Course Offering to Transfer <span className="text-red-500">*</span>
                      </label>
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                        Active Semesters Only
                      </span>
                    </div>
                    {(() => {
                      const activeOfferingsForReplace = offerings.filter(
                        (o) => o.semester?.status === "active"
                      );
                      return (
                        <>
                          <select
                            value={replaceOfferingForm.offeringId}
                            onChange={(e) => {
                              const selectedId = e.target.value;
                              setReplaceOfferingForm({
                                ...replaceOfferingForm,
                                offeringId: selectedId,
                                newTeacherId: "",
                              });
                            }}
                            className="w-full border border-gray-300 px-4 py-3 rounded-xl focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 outline-none text-xs font-bold bg-white shadow-2xs"
                          >
                            <option value="">-- Choose an active course offering to reassign --</option>
                            {activeOfferingsForReplace.map((o) => (
                              <option key={o._id} value={o._id}>
                                {o.course?.courseType === "sessional" ? "🔬 [Sessional]" : "📖 [Theory]"} {o.course?.courseCode} — {o.course?.courseName} | Batch {o.batch?.name || 'N/A'} • Sec {o.section} | Current: {o.teacher?.fullName || "Unassigned"} ({o.semester?.semesterName || 'Session'} {o.academicYear})
                              </option>
                            ))}
                          </select>
                          {activeOfferingsForReplace.length === 0 && (
                            <p className="text-[11px] text-amber-700 mt-1.5 font-semibold">
                              ⚠️ No active course offerings found. Course replacement is only applicable for currently active semesters.
                            </p>
                          )}
                        </>
                      );
                    })()}
                  </div>

                  {(() => {
                    const selectedOffering = offerings.find((o) => o._id === replaceOfferingForm.offeringId);
                    if (!selectedOffering) {
                      return (
                        <div className="p-8 text-center bg-amber-50/40 rounded-2xl border border-dashed border-amber-200 space-y-2">
                          <UserCheck size={28} className="text-amber-500 mx-auto opacity-75" />
                          <p className="text-amber-900 font-bold text-sm">Please choose a course offering from the dropdown above</p>
                          <p className="text-gray-500 text-xs max-w-md mx-auto">
                            Selecting an offering will display its current instructor, student batch details, and allow you to safely reassign it to another teacher.
                          </p>
                        </div>
                      );
                    }

                    return (
                      <div className="bg-amber-50/50 border border-amber-200/80 rounded-2xl p-5 space-y-5">
                        {/* Course Overview Cards */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                          <div className="p-3.5 bg-white rounded-xl border border-amber-200/60 shadow-2xs">
                            <span className="text-[10px] uppercase font-bold text-gray-400 block mb-1">Target Course</span>
                            <span className="font-extrabold text-gray-900 text-sm">{selectedOffering.course?.courseCode}</span>
                            <p className="text-gray-600 truncate font-medium">{selectedOffering.course?.courseName}</p>
                          </div>
                          <div className="p-3.5 bg-white rounded-xl border border-amber-200/60 shadow-2xs">
                            <span className="text-[10px] uppercase font-bold text-gray-400 block mb-1">Batch & Section</span>
                            <span className="font-extrabold text-purple-900 text-sm">Batch {selectedOffering.batch?.name || 'N/A'} • Sec {selectedOffering.section}</span>
                            <p className="text-gray-600 font-medium">{selectedOffering.semester?.semesterName} ({selectedOffering.academicYear})</p>
                          </div>
                          <div className="p-3.5 bg-white rounded-xl border border-amber-200/60 shadow-2xs">
                            <span className="text-[10px] uppercase font-bold text-gray-400 block mb-1">Current Assigned Instructor</span>
                            <span className="font-extrabold text-blue-900 text-sm flex items-center gap-1.5">
                              <User size={14} className="text-blue-600 shrink-0" />
                              {selectedOffering.teacher?.fullName || "Unassigned"}
                            </span>
                            <p className="text-gray-500 text-[11px] truncate font-medium">{selectedOffering.teacher?.email || "No email"}</p>
                          </div>
                        </div>

                        {/* Replacement Fields */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                          <div>
                            <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                              New Assigned Instructor <span className="text-red-500">*</span>
                            </label>
                            <select
                              value={replaceOfferingForm.newTeacherId}
                              onChange={(e) =>
                                setReplaceOfferingForm({
                                  ...replaceOfferingForm,
                                  newTeacherId: e.target.value,
                                })
                              }
                              className="w-full border border-amber-300 bg-white px-4 py-2.5 rounded-xl focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 outline-none text-xs font-bold shadow-2xs"
                              required
                            >
                              <option value="">Select new instructor</option>
                              {users
                                .filter((u) => u.role !== "admin")
                                .map((user) => {
                                  const userId = user.id || user._id;
                                  const currentTeacherId = selectedOffering.teacher?._id || selectedOffering.teacher;
                                  const isCurrent = String(userId) === String(currentTeacherId);
                                  return (
                                    <option key={userId} value={userId} disabled={isCurrent}>
                                      {user.fullName} ({user.email}) {isCurrent ? "— (Current Instructor)" : ""}
                                    </option>
                                  );
                                })}
                            </select>
                          </div>

                          <div>
                            <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                              Reason for Reassignment (Optional)
                            </label>
                            <input
                              type="text"
                              value={replaceOfferingForm.reason}
                              onChange={(e) =>
                                setReplaceOfferingForm({
                                  ...replaceOfferingForm,
                                  reason: e.target.value,
                                })
                              }
                              placeholder="e.g. Instructor on leave / Faculty department adjustment"
                              className="w-full border border-amber-300 bg-white px-4 py-2.5 rounded-xl focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 outline-none text-xs font-semibold shadow-2xs"
                            />
                          </div>
                        </div>

                        {/* Seamless Academic Continuity Banner */}
                        <div className="flex items-start gap-3 p-4 bg-emerald-50/90 border border-emerald-200 rounded-xl text-emerald-900 text-xs shadow-2xs">
                          <ShieldCheck size={20} className="text-emerald-600 mt-0.5 shrink-0" />
                          <div className="space-y-1">
                            <span className="font-extrabold text-sm text-emerald-950 block">
                              Safe Data Continuity & Academic Progress Guarantee:
                            </span>
                            <p className="text-[11px] text-emerald-800 leading-relaxed font-medium">
                              All student enrollments, attendance records, created assessments (Class Tests, Midterm, Final exams), entered student marks, and question paper drafts will remain fully intact. The course offering will immediately appear on the new instructor's dashboard with all existing data ready to continue.
                            </p>
                          </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex gap-3 pt-2">
                          <button
                            type="button"
                            onClick={handleReplaceOfferingInstructor}
                            disabled={replacingInstructor || !replaceOfferingForm.newTeacherId}
                            className="flex-1 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white py-3 rounded-xl font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                          >
                            {replacingInstructor ? (
                              <RefreshCw size={15} className="animate-spin" />
                            ) : (
                              <ArrowLeftRight size={15} />
                            )}
                            {replacingInstructor ? "Transferring Course Offering..." : "Confirm & Replace Instructor"}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOfferingMode("create");
                              setReplaceOfferingForm({ offeringId: "", newTeacherId: "", reason: "" });
                            }}
                            className="px-6 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-xl font-bold text-xs transition cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              ) : (
                /* ============================================================ */
                /* CREATE / EDIT COURSE OFFERING FORM                           */
                /* ============================================================ */
                <form
                  onSubmit={handleCreateOffering}
                  className="space-y-4"
                >
                  {/* Master Course Quick Filter Toolbar */}
                  <div className="bg-gradient-to-r from-slate-50 to-orange-50/40 p-3 rounded-xl border border-gray-200/90 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-lg bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
                        <Filter size={12} />
                      </div>
                      <span className="text-xs font-bold text-gray-800">
                        Filter Master Courses:
                      </span>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {/* Course Type Filter */}
                      <div className="flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs font-bold shadow-2xs">
                        <span className="text-gray-500 text-[11px]">Type:</span>
                        <select
                          value={offeringCourseTypeFilter}
                          onChange={(e) => setOfferingCourseTypeFilter(e.target.value)}
                          className="bg-transparent text-xs font-extrabold text-blue-900 focus:outline-none cursor-pointer"
                        >
                          <option value="ALL">All Types</option>
                          <option value="theory">📖 Theory</option>
                          <option value="sessional">🔬 Sessional</option>
                        </select>
                      </div>

                      {/* Level Filter */}
                      <div className="flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs font-bold shadow-2xs">
                        <span className="text-gray-500 text-[11px]">Level:</span>
                        <select
                          value={offeringCourseLevelFilter}
                          onChange={(e) => setOfferingCourseLevelFilter(e.target.value)}
                          className="bg-transparent text-xs font-extrabold text-emerald-950 focus:outline-none cursor-pointer"
                        >
                          <option value="ALL">All Levels</option>
                          <option value="1">Level 1</option>
                          <option value="2">Level 2</option>
                          <option value="3">Level 3</option>
                          <option value="4">Level 4</option>
                        </select>
                      </div>

                      {/* Term Filter */}
                      <div className="flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs font-bold shadow-2xs">
                        <span className="text-gray-500 text-[11px]">Term:</span>
                        <select
                          value={offeringCourseTermFilter}
                          onChange={(e) => setOfferingCourseTermFilter(e.target.value)}
                          className="bg-transparent text-xs font-extrabold text-emerald-950 focus:outline-none cursor-pointer"
                        >
                          <option value="ALL">All Terms</option>
                          <option value="I">Term I</option>
                          <option value="II">Term II</option>
                        </select>
                      </div>

                      <span className="text-[11px] font-bold text-gray-600 bg-white px-2.5 py-1.5 rounded-lg border border-gray-200 shadow-2xs">
                        {selectableMasterCourses.length} Courses available
                      </span>
                    </div>
                  </div>

                  {/* Form Grid: 2 Rows x 3 Columns */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {/* Row 1, Col 1: Master Course */}
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                        Master Course <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={offeringForm.courseId}
                        onChange={(e) =>
                          setOfferingForm({
                            ...offeringForm,
                            courseId: e.target.value,
                            section: "", // reset section to prevent assigning an offered section
                          })
                        }
                        className="w-full border border-gray-300 px-4 py-2.5 rounded-xl focus:ring-2 focus:ring-orange-500/20 focus:border-orange-600 outline-none text-xs font-semibold bg-white shadow-2xs transition-all"
                        required
                      >
                        <option value="">
                          Select course ({selectableMasterCourses.length} available)
                        </option>
                        {offeringCourseTypeFilter === "ALL" ? (
                          <>
                            {selectableMasterCourses.some((c) => (c.courseType || "theory") === "theory") && (
                              <optgroup label="📖 Theory Courses">
                                {selectableMasterCourses
                                  .filter((c) => (c.courseType || "theory") === "theory")
                                  .map((course) => (
                                    <option key={course._id} value={course._id}>
                                      📖 {course.courseCode} — {course.courseName} ({course.creditHours || 3} Cr, L-{course.level || 1} T-{course.term || "I"})
                                    </option>
                                  ))}
                              </optgroup>
                            )}
                            {selectableMasterCourses.some((c) => c.courseType === "sessional") && (
                              <optgroup label="🔬 Sessional Courses">
                                {selectableMasterCourses
                                  .filter((c) => c.courseType === "sessional")
                                  .map((course) => (
                                    <option key={course._id} value={course._id}>
                                      🔬 {course.courseCode} — {course.courseName} ({course.creditHours || 1.5} Cr, L-{course.level || 1} T-{course.term || "I"})
                                    </option>
                                  ))}
                              </optgroup>
                            )}
                          </>
                        ) : (
                          selectableMasterCourses.map((course) => (
                            <option key={course._id} value={course._id}>
                              {course.courseType === "sessional" ? "🔬" : "📖"} {course.courseCode} — {course.courseName} ({course.creditHours} Cr, L-{course.level || 1} T-{course.term || "I"})
                            </option>
                          ))
                        )}
                        {offeringForm.courseId && !selectableMasterCourses.some((c) => String(c._id) === String(offeringForm.courseId)) && (
                          (() => {
                            const currentSelected = courses.find((c) => String(c._id) === String(offeringForm.courseId));
                            return currentSelected ? (
                              <option key={currentSelected._id} value={currentSelected._id}>
                                {currentSelected.courseType === "sessional" ? "🔬" : "📖"} {currentSelected.courseCode} — {currentSelected.courseName} (L-{currentSelected.level || 1} T-{currentSelected.term || "I"})
                              </option>
                            ) : null;
                          })()
                        )}
                      </select>
                    </div>

                    {/* Row 1, Col 2: Batch */}
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                        Batch <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={offeringForm.batchId}
                        onChange={(e) => handleBatchChangeInOffering(e.target.value)}
                        className="w-full border border-gray-300 px-4 py-2.5 rounded-xl focus:ring-2 focus:ring-orange-500/20 focus:border-orange-600 outline-none text-xs font-semibold bg-white shadow-2xs transition-all"
                        required
                      >
                        <option value="">Select batch</option>
                        {batches.map((batch) => (
                          <option key={batch._id} value={batch._id}>
                            {batch.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Row 1, Col 3: Section */}
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                        Section <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={offeringForm.section}
                        onChange={(e) =>
                          setOfferingForm({
                            ...offeringForm,
                            section: e.target.value,
                          })
                        }
                        className="w-full border border-gray-300 px-4 py-2.5 rounded-xl focus:ring-2 focus:ring-orange-500/20 focus:border-orange-600 outline-none text-xs font-semibold bg-white shadow-2xs transition-all"
                        required
                      >
                        <option value="">Select section</option>
                        {offeringSections.map((sec) => {
                          const offered = isSectionAlreadyOffered(sec.sectionName);
                          return (
                            <option key={sec._id} value={sec.sectionName} disabled={offered}>
                              Section {sec.sectionName} {offered ? "(Already Offered)" : ""}
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    {/* Row 2, Col 1: Assigned Instructor */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-bold uppercase tracking-wider text-gray-700">
                          Assigned Instructor <span className="text-red-500">*</span>
                        </label>
                        {editingOfferingId && (
                          <span className="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                            🔒 Locked in Edit
                          </span>
                        )}
                      </div>
                      {editingOfferingId ? (
                        <div className="space-y-1.5">
                          <div className="w-full border border-gray-200 px-3.5 py-2 rounded-xl text-xs font-bold text-gray-700 bg-gray-100 flex items-center justify-between cursor-not-allowed select-none shadow-2xs">
                            <span className="flex items-center gap-1.5 truncate text-[11px]">
                              <User size={13} className="text-gray-500 shrink-0" />
                              {users.find((u) => String(u.id || u._id) === String(offeringForm.teacherId))?.fullName || "Assigned Teacher"}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const targetId = editingOfferingId;
                                setEditingOfferingId(null);
                                setOfferingMode("replace");
                                setReplaceOfferingForm({
                                  offeringId: targetId,
                                  newTeacherId: "",
                                  reason: "",
                                });
                              }}
                              className="ml-2 px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-[10px] font-extrabold transition shrink-0 cursor-pointer flex items-center gap-1 shadow-2xs"
                              title="Switch to Replace Instructor mode"
                            >
                              <ArrowLeftRight size={11} />
                              Replace
                            </button>
                          </div>
                          <p className="text-[10px] text-gray-400 font-medium leading-tight">
                            Instructor cannot be changed during Edit. Use <strong className="text-amber-700">Replace Instructor</strong> to safely transfer ownership.
                          </p>
                        </div>
                      ) : (
                        <select
                          value={offeringForm.teacherId}
                          onChange={(e) =>
                            setOfferingForm({
                              ...offeringForm,
                              teacherId: e.target.value,
                            })
                          }
                          className="w-full border border-gray-300 px-4 py-2.5 rounded-xl focus:ring-2 focus:ring-orange-500/20 focus:border-orange-600 outline-none text-xs font-semibold bg-white shadow-2xs transition-all"
                          required
                        >
                          <option value="">Select teacher</option>
                          {users
                            .filter((u) => u.role !== "admin")
                            .map((user) => (
                              <option key={user.id || user._id || user.email} value={user.id || user._id}>
                                {user.fullName} ({user.email})
                              </option>
                            ))}
                        </select>
                      )}
                    </div>

                    {/* Row 2, Col 2: Academic Session */}
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                        Academic Session
                      </label>
                      <input
                        type="text"
                        value={
                          (() => {
                            const ses = sessions.find((s) => s._id === offeringForm.semesterId) || sessions.find((s) => s.status === "active");
                            return ses ? `${ses.semesterName} (${ses.academicYear})` : "No active session";
                          })()
                        }
                        readOnly
                        placeholder="Auto-assigned active session"
                        className="w-full border border-gray-200 px-4 py-2.5 rounded-xl text-xs font-bold text-gray-700 bg-gray-50/80 cursor-not-allowed select-none outline-none shadow-2xs"
                      />
                      {sessions.filter((s) => s.status === "active").length === 0 && (
                        <p className="text-[11px] text-amber-700 mt-1 font-semibold">
                          ⚠️ No active session found. Please activate a session in the Sessions tab.
                        </p>
                      )}
                    </div>

                    {/* Row 2, Col 3: Academic Year */}
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                        Academic Year
                      </label>
                      <input
                        type="text"
                        value={offeringForm.academicYear || ''}
                        readOnly
                        placeholder="Auto-assigned from session"
                        className="w-full border border-gray-200 px-4 py-2.5 rounded-xl text-xs font-bold text-gray-700 bg-gray-50/80 cursor-not-allowed select-none outline-none shadow-2xs"
                      />
                    </div>
                  </div>

                  {/* Smart Detection Banner: When selected offering already exists */}
                  {(() => {
                    const existingOffering = getExistingOfferingForForm();
                    if (!existingOffering || editingOfferingId) return null;
                    return (
                      <div className="md:col-span-2 lg:col-span-3 p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between flex-wrap gap-3 animate-fadeIn">
                        <div className="flex items-center gap-2.5 text-xs text-amber-900">
                          <AlertTriangle size={17} className="text-amber-600 shrink-0" />
                          <div>
                            <span className="font-bold">This section is already offered:</span>{" "}
                            <span>
                              {existingOffering.course?.courseCode} (Batch {existingOffering.batch?.name || 'N/A'} • Sec {existingOffering.section}) is currently assigned to <strong>{existingOffering.teacher?.fullName || "Another Teacher"}</strong>.
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setOfferingMode("replace");
                            setReplaceOfferingForm({
                              offeringId: existingOffering._id,
                              newTeacherId: offeringForm.teacherId || "",
                              reason: "",
                            });
                          }}
                          className="px-3.5 py-1.5 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                        >
                          <ArrowLeftRight size={13} />
                          Switch to Replace Mode
                        </button>
                      </div>
                    );
                  })()}

                  <div className="flex items-center justify-between pt-3 border-t border-gray-150 flex-wrap gap-3">
                    <div className="flex items-center gap-2 text-xs text-gray-500 font-medium">
                      <span className="h-2 w-2 rounded-full bg-emerald-500 inline-block"></span>
                      <span>Target session auto-synced with active semester</span>
                    </div>

                    <div className="flex items-center gap-3">
                      {editingOfferingId && (
                        <button
                          type="button"
                          onClick={() => {
                            const activeSes = sessions.find((s) => s.status === "active");
                            setEditingOfferingId(null);
                            setOfferingForm({
                              courseId: "",
                              batchId: "",
                              teacherId: "",
                              semesterId: activeSes ? activeSes._id : "",
                              section: "",
                              academicYear: activeSes ? String(activeSes.academicYear) : new Date().getFullYear(),
                            });
                            setOfferingSections([]);
                          }}
                          className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold text-xs transition cursor-pointer shadow-2xs"
                        >
                          Cancel
                        </button>
                      )}
                      <button
                        type="submit"
                        className="px-8 py-2.5 bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-700 hover:to-amber-700 text-white rounded-xl font-extrabold text-xs shadow-md hover:shadow-lg transition-all flex items-center gap-2 cursor-pointer"
                      >
                        {editingOfferingId ? <Save size={15} /> : <Plus size={15} />}
                        {editingOfferingId ? "Update Course Offering" : "Save Course Offering"}
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>

            {/* Existing Course Offerings Directory */}
            <div className="bg-white p-7 rounded-2xl shadow-sm border border-gray-200 space-y-4">
              <div className="border-b border-gray-150 pb-4 space-y-3">
                {/* Top Row: Title + Subtitle on Left, Refresh Icon Button in the Top Corner on Right */}
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-extrabold text-gray-900">
                      {offeringFilterSemester === 'current'
                        ? 'Active Course Offerings'
                        : offeringFilterSemester === 'completed'
                        ? 'Completed Course Offerings'
                        : 'All Course Offerings'}
                    </h2>
                    <p className="text-xs text-gray-500 font-semibold">Configured offerings for student enrollment and assessment</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      apiService.clearCache();
                      fetchOfferings();
                    }}
                    className="p-2 bg-gray-50 hover:bg-orange-50 text-gray-500 hover:text-orange-600 rounded-xl border border-gray-200 shadow-2xs transition cursor-pointer select-none"
                    title="Refresh Course Offerings from Database"
                  >
                    <RefreshCw size={14} className={offeringsLoading ? "animate-spin text-orange-600" : ""} />
                  </button>
                </div>

                {/* Filter Controls Row: Semester, Term, Year and Course Count Badge */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Primary Filter Selector */}
                    <div className="flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded-xl shadow-xs border border-gray-200 text-gray-700 font-semibold focus-within:border-orange-400 transition-all select-none">
                      <Filter className="text-orange-600" size={13} />
                      <select
                        value={offeringFilterSemester}
                        onChange={(e) => {
                          setOfferingFilterSemester(e.target.value);
                          setOfferingFilterSemesterName('ALL');
                          setOfferingFilterYear('ALL');
                          setOfferingFilterCourseType('ALL');
                          setOfferingFilterLevel('ALL');
                          setOfferingFilterCourseTerm('ALL');
                        }}
                        className="bg-transparent text-xs font-bold focus:outline-none cursor-pointer text-gray-800"
                      >
                        <option value="current">Current Semesters</option>
                        <option value="completed">Completed Semesters</option>
                        <option value="all">All Semesters</option>
                      </select>
                    </div>

                    {/* Sub-Filters: Semester & Year Dropdowns (Only shown when Completed or All Semesters is active) */}
                    {offeringFilterSemester !== 'current' && (
                      <>
                        <div className="flex items-center gap-1.5 bg-orange-50/80 px-2.5 py-1.5 rounded-xl border border-orange-200 text-orange-950 text-xs font-bold shadow-xs">
                          <span className="text-orange-700 font-bold">Semester:</span>
                          <select
                            value={offeringFilterSemesterName}
                            onChange={(e) => setOfferingFilterSemesterName(e.target.value)}
                            className="bg-transparent text-xs font-bold text-orange-950 focus:outline-none cursor-pointer"
                          >
                            <option value="ALL">All Semesters</option>
                            {(availableAdminSemesters.length > 0 ? availableAdminSemesters : ['Spring', 'Fall', 'Summer']).map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                        </div>

                        <div className="flex items-center gap-1.5 bg-orange-50/80 px-2.5 py-1.5 rounded-xl border border-orange-200 text-orange-950 text-xs font-bold shadow-xs">
                          <span className="text-orange-700 font-bold">Year:</span>
                          <select
                            value={offeringFilterYear}
                            onChange={(e) => setOfferingFilterYear(e.target.value)}
                            className="bg-transparent text-xs font-bold text-orange-950 focus:outline-none cursor-pointer"
                          >
                            <option value="ALL">All Years</option>
                            {(availableAdminYears.length > 0 ? availableAdminYears : [2026, 2025]).map((y) => (
                              <option key={y} value={y}>{y}</option>
                            ))}
                          </select>
                        </div>
                      </>
                    )}

                    {/* Sub-Filters: Type, Level & Term Dropdowns (Available for Current, Completed, and All Semesters) */}
                    <div className="flex items-center gap-1.5 bg-emerald-50/80 px-2.5 py-1.5 rounded-xl border border-emerald-200 text-emerald-950 text-xs font-bold shadow-xs">
                      <span className="text-emerald-700 font-bold">Type:</span>
                      <select
                        value={offeringFilterCourseType}
                        onChange={(e) => setOfferingFilterCourseType(e.target.value)}
                        className="bg-transparent text-xs font-bold text-emerald-950 focus:outline-none cursor-pointer"
                      >
                        <option value="ALL">All Types</option>
                        <option value="theory">Theory</option>
                        <option value="sessional">Sessional</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-1.5 bg-emerald-50/80 px-2.5 py-1.5 rounded-xl border border-emerald-200 text-emerald-950 text-xs font-bold shadow-xs">
                      <span className="text-emerald-700 font-bold">Level:</span>
                      <select
                        value={offeringFilterLevel}
                        onChange={(e) => setOfferingFilterLevel(e.target.value)}
                        className="bg-transparent text-xs font-bold text-emerald-950 focus:outline-none cursor-pointer"
                      >
                        <option value="ALL">All Levels</option>
                        {(availableOfferingLevels.length > 0 ? availableOfferingLevels : ['1', '2', '3', '4']).map((lvl) => (
                          <option key={lvl} value={lvl}>Level {lvl}</option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center gap-1.5 bg-emerald-50/80 px-2.5 py-1.5 rounded-xl border border-emerald-200 text-emerald-950 text-xs font-bold shadow-xs">
                      <span className="text-emerald-700 font-bold">Term:</span>
                      <select
                        value={offeringFilterCourseTerm}
                        onChange={(e) => setOfferingFilterCourseTerm(e.target.value)}
                        className="bg-transparent text-xs font-bold text-emerald-950 focus:outline-none cursor-pointer"
                      >
                        <option value="ALL">All Terms</option>
                        {(availableOfferingCourseTerms.length > 0 ? availableOfferingCourseTerms : ['I', 'II']).map((trm) => (
                          <option key={trm} value={trm}>Term {trm}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Course Count Badge */}
                  <span className="bg-orange-50 text-orange-800 text-xs font-bold px-3 py-1.5 rounded-full border border-orange-200 shadow-2xs whitespace-nowrap">
                    {filteredAdminOfferings.length} Courses
                  </span>
                </div>
              </div>

              {offeringsLoading ? (
                <div className="flex justify-center py-12">
                  <div className="h-8 w-8 animate-spin rounded-full border-4 border-orange-600 border-t-transparent" />
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredAdminOfferings.length === 0 ? (
                    <div className="p-8 text-center bg-gray-50/50 rounded-2xl border border-dashed border-gray-200 space-y-2">
                      <p className="text-gray-500 font-bold text-sm">No course offerings match the selected filter.</p>
                      <p className="text-gray-400 text-xs">Try switching Term / Year or choosing <span className="font-bold text-orange-700">"Current Semesters"</span>.</p>
                    </div>
                  ) : (
                    filteredAdminOfferings.map((offering) => (
                      <div
                        key={offering._id}
                        className="p-4 rounded-xl border border-gray-200 hover:border-orange-300 hover:shadow-xs transition flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-extrabold text-gray-900 text-sm">
                              {offering.course?.courseCode}
                            </span>
                            {offering.course?.courseType === 'sessional' ? (
                              <span className="bg-blue-50 text-blue-700 text-[10px] font-bold px-2 py-0.5 rounded border border-blue-200">
                                🔬 Sessional
                              </span>
                            ) : (
                              <span className="bg-emerald-50 text-emerald-700 text-[10px] font-bold px-2 py-0.5 rounded border border-emerald-200">
                                📖 Theory
                              </span>
                            )}
                            <span className="text-xs font-semibold text-gray-700">
                              — {offering.course?.courseName}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="bg-purple-100 text-purple-900 text-xs font-black px-3 py-1 rounded-lg border border-purple-200 shadow-2xs">
                              Batch: {offering.batch?.name || 'N/A'} • Sec {offering.section}
                            </span>
                            <span className="bg-blue-100 text-blue-900 text-xs font-black px-3 py-1 rounded-lg border border-blue-200 shadow-2xs">
                              Teacher: {offering.teacher?.fullName || "Unassigned"}
                            </span>
                            <span className="bg-emerald-100 text-emerald-900 text-xs font-black px-3 py-1 rounded-lg border border-emerald-200 shadow-2xs">
                              {offering.semester?.semesterName || 'Session'} ({offering.academicYear})
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 self-end md:self-center flex-wrap">
                          {offering.semester?.status === 'active' && (
                            <button
                              onClick={() => {
                                setOfferingMode("replace");
                                setEditingOfferingId(null);
                                setReplaceOfferingForm({
                                  offeringId: offering._id,
                                  newTeacherId: "",
                                  reason: "",
                                });
                                window.scrollTo({ top: 320, behavior: "smooth" });
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 text-amber-900 hover:bg-amber-100 rounded-lg text-xs font-bold border border-amber-200 transition shadow-2xs cursor-pointer"
                              title="Replace Instructor / Transfer Course"
                            >
                              <ArrowLeftRight size={13} className="text-amber-700" />
                              <span>Replace Teacher</span>
                            </button>
                          )}
                          <button
                            onClick={() => openRetakeModal(offering)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 text-indigo-900 hover:bg-indigo-100 rounded-lg text-xs font-bold border border-indigo-200 transition shadow-2xs cursor-pointer"
                            title="Manage Retake / Irregular Students"
                          >
                            <Users size={13} className="text-indigo-700" />
                            <span>Retake Students</span>
                          </button>
                          <button
                            onClick={() => startEditOffering(offering)}
                            className="p-2 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-lg text-xs font-bold border border-blue-200 transition cursor-pointer"
                            title="Edit Offering"
                          >
                            <Edit2 size={14} />
                          </button>
                          <button
                            onClick={() => handleDeleteOffering(offering._id)}
                            className="p-2 bg-red-50 text-red-700 hover:bg-red-100 rounded-lg text-xs font-bold border border-red-200 transition cursor-pointer"
                            title="Delete Offering"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "requests" && (
          <div className="space-y-8">
            {/* Quick Stats Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Pending Requests</p>
                  <p className="text-2xl font-black text-amber-600 mt-1">
                    {copoRequests.filter(r => r.status === 'pending').length}
                  </p>
                </div>
                <div className="p-3 bg-amber-100 text-amber-700 rounded-xl">
                  <Clock size={22} />
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">In Review</p>
                  <p className="text-2xl font-black text-blue-600 mt-1">
                    {copoRequests.filter(r => r.status === 'in_review').length}
                  </p>
                </div>
                <div className="p-3 bg-blue-100 text-blue-700 rounded-xl">
                  <MessageSquare size={22} />
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Approved</p>
                  <p className="text-2xl font-black text-emerald-600 mt-1">
                    {copoRequests.filter(r => r.status === 'approved').length}
                  </p>
                </div>
                <div className="p-3 bg-emerald-100 text-emerald-700 rounded-xl">
                  <CheckCircle size={22} />
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Rejected</p>
                  <p className="text-2xl font-black text-red-600 mt-1">
                    {copoRequests.filter(r => r.status === 'rejected').length}
                  </p>
                </div>
                <div className="p-3 bg-red-100 text-red-700 rounded-xl">
                  <XCircle size={22} />
                </div>
              </div>
            </div>

            {/* Filter and Header Card */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-150 pb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-blue-100/80 text-blue-800 rounded-xl">
                    <Bell size={20} />
                  </div>
                  <div>
                    <h2 className="text-lg font-extrabold text-gray-900">
                      Teacher Requests Panel
                    </h2>
                    <p className="text-xs text-gray-500 font-medium">Review and approve faculty requests for CO-PO matrix & Course Outcome modifications</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                  <div className="flex items-center gap-1.5 bg-gray-100 p-1 rounded-xl border border-gray-200">
                    {['all', 'pending', 'in_review', 'approved', 'rejected'].map((st) => (
                      <button
                        key={st}
                        onClick={() => setRequestFilterStatus(st)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-all ${
                          requestFilterStatus === st
                            ? 'bg-white text-blue-700 shadow-xs'
                            : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        {st.replace('_', ' ')}
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={fetchCOPORequests}
                    className="p-2 bg-gray-100 text-gray-700 hover:bg-gray-200 rounded-xl border border-gray-200 transition"
                    title="Refresh Requests"
                  >
                    <RefreshCw size={16} className={requestsLoading ? "animate-spin" : ""} />
                  </button>
                </div>
              </div>

              {/* Requests Directory */}
              {requestsLoading ? (
                <div className="flex justify-center py-12">
                  <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-600 border-t-transparent" />
                </div>
              ) : copoRequests.length === 0 ? (
                <div className="text-center py-12 text-gray-400">
                  <FileText size={40} className="mx-auto mb-3 text-gray-300" />
                  <p className="font-semibold text-sm">No teacher requests found for the selected filter.</p>
                </div>
              ) : (
                <div className="space-y-6">
                  {copoRequests.map((reqItem) => {
                    const isExpanded = expandedRequestId === reqItem._id;
                    return (
                      <div
                        key={reqItem._id}
                        className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden transition-all duration-200 hover:border-blue-300"
                      >
                        {/* Request Header Bar */}
                        <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gray-50/50 border-b border-gray-150">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-black text-gray-900 text-base">
                                {reqItem.courseCode}
                              </span>
                              <span className="text-xs font-semibold text-gray-700">
                                — {reqItem.courseName}
                              </span>
                              <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-blue-100 text-blue-800 border border-blue-200">
                                Instructor: {reqItem.teacherName} ({reqItem.teacherEmail})
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500 font-medium">
                              <span>📅 Submitted: {reqItem.submittedAt ? new Date(reqItem.submittedAt).toLocaleString() : 'N/A'}</span>
                              {reqItem.reviewedAt && (
                                <>
                                  <span>•</span>
                                  <span className="font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200">
                                    ✓ {reqItem.status === 'approved' ? 'Approved Date' : reqItem.status === 'rejected' ? 'Rejected Date' : 'Decision Date'}: {new Date(reqItem.reviewedAt).toLocaleString()} ({reqItem.reviewedBy || 'Admin'})
                                  </span>
                                </>
                              )}
                              <span>•</span>
                              <span className="font-bold text-gray-700">
                                Type: {reqItem.requestType === 'edit_mapping' ? 'CO-PO Mapping Edit' : reqItem.requestType === 'add_co' ? 'New CO Creation' : 'New CO & Mapping Edit'}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-3">
                            {/* Status Badge */}
                            {reqItem.status === 'pending' && (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-amber-100 text-amber-800 border border-amber-300 animate-pulse">
                                <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                                Pending Review
                              </span>
                            )}
                            {reqItem.status === 'in_review' && (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-blue-100 text-blue-800 border border-blue-300">
                                <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                                In Review (Dean/HOD)
                              </span>
                            )}
                            {reqItem.status === 'approved' && (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                                <CheckCircle size={12} />
                                Approved
                              </span>
                            )}
                            {reqItem.status === 'rejected' && (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-red-100 text-red-800 border border-red-300">
                                <XCircle size={12} />
                                Rejected
                              </span>
                            )}

                            <button
                              onClick={() => setExpandedRequestId(isExpanded ? null : reqItem._id)}
                              className="px-3 py-1.5 bg-white text-gray-700 border border-gray-300 rounded-lg text-xs font-bold hover:bg-gray-100 flex items-center gap-1 transition"
                            >
                              {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                              {isExpanded ? 'Hide Details' : 'View Changes Diff'}
                            </button>
                          </div>
                        </div>

                        {/* Changes Summary Banner */}
                        {reqItem.changesSummary && (
                          <div className="px-5 py-2.5 bg-amber-50/60 border-b border-amber-100 text-xs font-semibold text-amber-900 flex items-center gap-2">
                            <AlertTriangle size={14} className="text-amber-600 shrink-0" />
                            <span>Summary of requested changes: {reqItem.changesSummary}</span>
                          </div>
                        )}

                        {/* Expanded Details & Diff Matrix */}
                        {isExpanded && (
                          <div className="p-6 space-y-6 bg-white">
                            {/* Proposed New COs Section if any */}
                            {reqItem.proposedCOs && reqItem.proposedCOs.length > 0 && (
                              <div className="p-4 bg-purple-50/50 border border-purple-200 rounded-xl space-y-3">
                                <h4 className="text-xs font-black uppercase tracking-wider text-purple-900 flex items-center gap-1.5">
                                  <Plus size={14} />
                                  Proposed New Course Outcomes (COs)
                                </h4>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                  {reqItem.proposedCOs.map((co, idx) => (
                                    <div key={idx} className="bg-white p-3 rounded-lg border border-purple-200 text-xs shadow-2xs">
                                      <span className="font-black text-purple-700 bg-purple-100 px-2 py-0.5 rounded-md mr-2">
                                        {co.code}
                                      </span>
                                      <span className="font-semibold text-gray-800">{co.description}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Edited CO Descriptions Section if any */}
                            {reqItem.editedCOs && reqItem.editedCOs.length > 0 && (
                              <div className="p-4 bg-amber-50/50 border border-amber-200 rounded-xl space-y-3">
                                <h4 className="text-xs font-black uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                                  <Edit2 size={14} />
                                  Updated Course Outcome Descriptions
                                </h4>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                  {reqItem.editedCOs.map((co, idx) => (
                                    <div key={idx} className="bg-white p-3 rounded-lg border border-amber-200 text-xs shadow-2xs">
                                      <span className="font-black text-amber-800 bg-amber-100 px-2 py-0.5 rounded-md mr-2">
                                        {co.code}
                                      </span>
                                      <span className="font-semibold text-gray-800">{co.description}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Deleted COs Section if any */}
                            {reqItem.deletedCOs && reqItem.deletedCOs.length > 0 && (
                              <div className="p-4 bg-red-50/50 border border-red-200 rounded-xl space-y-3">
                                <h4 className="text-xs font-black uppercase tracking-wider text-red-900 flex items-center gap-1.5">
                                  <Trash2 size={14} />
                                  Course Outcomes Requested for Deletion
                                </h4>
                                <div className="flex flex-wrap gap-2">
                                  {reqItem.deletedCOs.map((delCode, idx) => (
                                    <span key={idx} className="bg-white text-red-700 font-black px-3 py-1 rounded-lg border border-red-200 text-xs shadow-2xs flex items-center gap-1">
                                      <X size={12} />
                                      {delCode}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* CO-PO Visual Matrix Diff */}
                            {reqItem.proposedMapping && (
                              <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                  <h4 className="text-xs font-black uppercase tracking-wider text-gray-700 flex items-center gap-1.5">
                                    <GitMerge size={14} className="text-blue-600" />
                                    Visual Diff: Current vs Proposed CO-PO Mapping
                                  </h4>
                                  <div className="flex items-center gap-4 text-[11px] font-bold">
                                    <span className="flex items-center gap-1 text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                      <span className="w-2.5 h-2.5 bg-emerald-500 rounded-xs"></span> + Added Mapping
                                    </span>
                                    <span className="flex items-center gap-1 text-red-700 bg-red-50 px-2 py-0.5 rounded border border-red-200">
                                      <span className="w-2.5 h-2.5 bg-red-500 rounded-xs"></span> - Removed Mapping
                                    </span>
                                    <span className="flex items-center gap-1 text-gray-600 bg-gray-100 px-2 py-0.5 rounded">
                                      <span className="w-2.5 h-2.5 bg-green-500 rounded-xs"></span> Unchanged Mapped
                                    </span>
                                  </div>
                                </div>

                                <div className="overflow-x-auto border border-gray-200 rounded-xl">
                                  <table className="w-full text-xs text-center border-collapse">
                                    <thead>
                                      <tr className="bg-gray-100 text-gray-700 font-extrabold border-b">
                                        <th className="p-2 border-r bg-gray-200 w-16">CO \ PO</th>
                                        {Array.from({ length: 12 }, (_, i) => (
                                          <th key={i} className="p-2 border-r w-12">{`PO${i + 1}`}</th>
                                        ))}
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {Array.from({ length: 12 }, (_, cIdx) => {
                                        const coKey = `CO${cIdx + 1}`;
                                        return (
                                          <tr key={coKey} className="border-b hover:bg-gray-50">
                                            <td className="p-2 font-black text-blue-700 border-r bg-blue-50/50">{coKey}</td>
                                            {Array.from({ length: 12 }, (_, pIdx) => {
                                              const poKey = `PO${pIdx + 1}`;
                                              const origVal = reqItem.originalMapping?.[coKey]?.[poKey] === 1;
                                              const propVal = reqItem.proposedMapping?.[coKey]?.[poKey] === 1;

                                              let cellClass = "bg-white text-gray-300";
                                              let content = "";

                                              if (origVal && propVal) {
                                                cellClass = "bg-emerald-100 text-emerald-800 font-extrabold";
                                                content = "✓";
                                              } else if (!origVal && propVal) {
                                                cellClass = "bg-emerald-500 text-white font-black animate-pulse shadow-inner";
                                                content = "+ ✓";
                                              } else if (origVal && !propVal) {
                                                cellClass = "bg-red-500 text-white font-black shadow-inner";
                                                content = "- ✗";
                                              }

                                              return (
                                                <td key={poKey} className={`p-2 border-r transition-all ${cellClass}`}>
                                                  {content}
                                                </td>
                                              );
                                            })}
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            )}

                            {/* Admin Action & Notes Controls */}
                            <div className="p-5 bg-gray-50 border border-gray-200 rounded-xl space-y-4">
                              <h4 className="text-xs font-black uppercase tracking-wider text-gray-800">
                                Admin Action & HOD/Dean Approval Decision
                              </h4>

                              <div className="space-y-2">
                                <label className="block text-xs font-bold text-gray-700">
                                  Admin Note / Rejection Reason / Remarks (Visible to Teacher):
                                </label>
                                <textarea
                                  rows={2}
                                  placeholder="e.g., Discussed with HOD. Mappings approved as per course syllabus guidelines."
                                  value={adminNotes[reqItem._id] !== undefined ? adminNotes[reqItem._id] : (reqItem.adminNote || "")}
                                  onChange={(e) => setAdminNotes({ ...adminNotes, [reqItem._id]: e.target.value })}
                                  className="w-full p-3 text-xs border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none bg-white font-medium"
                                  disabled={processingRequestId === reqItem._id}
                                />
                              </div>

                              {reqItem.reviewedAt && (
                                <div className="text-xs text-gray-500 font-semibold italic flex items-center gap-2">
                                  <Clock size={12} />
                                  Reviewed by {reqItem.reviewedBy || 'Admin'} on {new Date(reqItem.reviewedAt).toLocaleString()}
                                </div>
                              )}

                              <div className="flex items-center gap-3 pt-2 flex-wrap">
                                {reqItem.status === 'pending' && (
                                  <button
                                    onClick={() => handleUpdateRequestStatus(reqItem._id, 'in_review')}
                                    disabled={processingRequestId === reqItem._id}
                                    className="px-4 py-2 bg-blue-100 hover:bg-blue-200 text-blue-800 rounded-xl font-bold text-xs border border-blue-300 transition flex items-center gap-1.5"
                                  >
                                    <MessageSquare size={14} />
                                    Mark Pending as 'In Review'
                                  </button>
                                )}

                                {(reqItem.status === 'pending' || reqItem.status === 'in_review') && (
                                  <>
                                    <button
                                      onClick={() => handleUpdateRequestStatus(reqItem._id, 'approved')}
                                      disabled={processingRequestId === reqItem._id}
                                      className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-extrabold text-xs shadow-md transition flex items-center gap-1.5"
                                    >
                                      <CheckCircle size={14} />
                                      Approve & Apply to Course DB
                                    </button>

                                    <button
                                      onClick={() => handleUpdateRequestStatus(reqItem._id, 'rejected')}
                                      disabled={processingRequestId === reqItem._id}
                                      className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl font-extrabold text-xs shadow-md transition flex items-center gap-1.5"
                                    >
                                      <XCircle size={14} />
                                      Reject Request
                                    </button>
                                  </>
                                )}

                                {(reqItem.status === 'approved' || reqItem.status === 'rejected') && (
                                  <button
                                    onClick={() => handleUpdateRequestStatus(reqItem._id, 'in_review')}
                                    disabled={processingRequestId === reqItem._id}
                                    className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 rounded-xl font-bold text-xs transition flex items-center gap-1.5"
                                  >
                                    <RefreshCw size={14} />
                                    Re-open Request for Review
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {message.text && (
          <div
            className={`mt-6 p-4 rounded-xl flex items-center gap-3 shadow-md font-medium border ${message.type === "error" ? "bg-red-50 text-red-700 border-red-200" : "bg-green-50 text-green-700 border-green-200"}`}
          >
            {message.type === "error" ? (
              <AlertCircle size={20} />
            ) : (
              <CheckCircle size={20} />
            )}
            {message.text}
          </div>
        )}
        {sessionError && (
          <div className="mt-6 p-4 rounded-xl flex items-center gap-3 bg-red-50 text-red-700 border border-red-200 shadow-md font-medium">
            <AlertCircle size={20} />
            {sessionError}
          </div>
        )}
        {sessionSuccess && (
          <div className="mt-6 p-4 rounded-xl flex items-center gap-3 bg-green-50 text-green-700 border border-green-200 shadow-md font-medium">
            <CheckCircle size={20} />
            {sessionSuccess}
          </div>
        )}
      </div>

      {/* ======================== RETAKE STUDENT MODAL ======================== */}
      {retakeModalOffering && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={closeRetakeModal}>
          <div
            className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-3xl max-h-[85vh] overflow-hidden flex flex-col animate-in fade-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="bg-white px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-indigo-50 text-indigo-700 rounded-xl border border-indigo-200 shadow-2xs">
                  <Users size={20} />
                </div>
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h2 className="text-gray-900 font-bold text-base">
                      Manage Retake Students
                    </h2>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-indigo-50 text-indigo-900 border border-indigo-200">
                      Batch {retakeModalOffering.batch?.name || 'N/A'} • Sec {retakeModalOffering.section}
                    </span>
                  </div>
                  <p className="text-gray-500 text-xs mt-0.5">
                    {retakeModalOffering.course?.courseCode} — {retakeModalOffering.course?.courseName}
                  </p>
                </div>
              </div>
              <button
                onClick={closeRetakeModal}
                className="text-gray-400 hover:text-gray-700 p-2 rounded-xl hover:bg-gray-100 transition cursor-pointer"
                title="Close"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">

              {/* Currently Enrolled Retake Students */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-bold text-gray-800 text-xs uppercase tracking-wider flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-600"></span>
                    Enrolled Retake Students
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-900 border border-indigo-200">
                    {retakeStudents.length} {retakeStudents.length === 1 ? 'student' : 'students'}
                  </span>
                </div>

                {retakeLoading ? (
                  <div className="text-center py-6 text-gray-400 italic text-sm">Loading...</div>
                ) : retakeStudents.length === 0 ? (
                  <div className="text-center py-6 bg-gray-50/70 rounded-xl border border-dashed border-gray-200">
                    <p className="text-gray-500 text-sm font-medium">No retake students enrolled yet.</p>
                    <p className="text-gray-400 text-xs mt-1">Use the section below to add students from other batches.</p>
                  </div>
                ) : (
                  <div className="border border-gray-200 rounded-xl overflow-hidden shadow-2xs bg-white">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-gray-50/80 text-gray-600 uppercase tracking-wider font-bold border-b border-gray-200 text-[11px]">
                          <th className="px-4 py-2.5 text-left">Roll / ID</th>
                          <th className="px-4 py-2.5 text-left">Student Name</th>
                          <th className="px-4 py-2.5 text-left">Original Batch</th>
                          <th className="px-4 py-2.5 text-left">Section</th>
                          <th className="px-4 py-2.5 text-center">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {retakeStudents.map((s) => (
                          <tr key={s._id} className="hover:bg-indigo-50/20 transition">
                            <td className="px-4 py-2.5 font-bold text-gray-900 font-mono">{s.studentId}</td>
                            <td className="px-4 py-2.5 font-medium text-gray-700">{s.name}</td>
                            <td className="px-4 py-2.5">
                              <span className="inline-flex items-center px-2 py-0.5 bg-indigo-50 text-indigo-900 rounded-md text-[10px] font-bold border border-indigo-200">
                                Batch {s.originalBatch || 'N/A'}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-gray-600 font-medium">{s.originalSection || 'N/A'}</td>
                            <td className="px-4 py-2.5 text-center">
                              <button
                                onClick={() => handleRemoveRetake(s._id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-red-600 hover:text-red-700 hover:bg-red-50 rounded-lg text-xs font-semibold border border-transparent hover:border-red-200 transition cursor-pointer"
                              >
                                <Trash2 size={12} />
                                <span>Remove</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Add Retake Student Panel */}
              <div className="bg-slate-50/70 rounded-xl border border-gray-200 p-5 space-y-4">
                <h3 className="font-bold text-gray-800 text-xs uppercase tracking-wider flex items-center gap-2">
                  <UserPlus size={14} className="text-indigo-600" />
                  Add Retake Student
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {/* Batch Selector */}
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1.5">Select Batch</label>
                    <select
                      value={selectedRetakeBatch}
                      onChange={(e) => handleRetakeBatchChange(e.target.value)}
                      className="w-full border border-gray-300 px-3 py-2 rounded-xl text-xs font-medium bg-white text-gray-800 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 outline-none transition cursor-pointer"
                    >
                      <option value="">-- Choose Batch --</option>
                      {batches.map((b) => (
                        <option key={b._id} value={b._id}>{b.name}</option>
                      ))}
                    </select>
                  </div>

                  {/* Section Selector */}
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1.5">Select Section</label>
                    <select
                      value={selectedRetakeSection}
                      onChange={(e) => handleRetakeSectionChange(e.target.value)}
                      className="w-full border border-gray-300 px-3 py-2 rounded-xl text-xs font-medium bg-white text-gray-800 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 outline-none transition cursor-pointer disabled:bg-gray-100 disabled:cursor-not-allowed"
                      disabled={!selectedRetakeBatch}
                    >
                      <option value="">-- Choose Section --</option>
                      {retakeSections.map((sec) => (
                        <option key={sec._id} value={sec._id}>{sec.sectionName}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Search & Candidates */}
                {selectedRetakeBatch && (
                  <div className="pt-1">
                    <input
                      type="text"
                      placeholder="Search by ID or Student Name..."
                      value={retakeSearchQuery}
                      onChange={(e) => setRetakeSearchQuery(e.target.value)}
                      className="w-full border border-gray-300 px-3.5 py-2 rounded-xl text-xs bg-white text-gray-800 placeholder:text-gray-400 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 outline-none transition mb-3"
                    />

                    {retakeCandidatesLoading ? (
                      <p className="text-gray-400 text-xs italic text-center py-4">Loading candidate students...</p>
                    ) : retakeCandidates.length === 0 ? (
                      <p className="text-gray-400 text-xs italic text-center py-4 bg-white rounded-xl border border-gray-200">
                        {selectedRetakeSection ? 'No eligible students found in this section.' : 'Select a section to view students.'}
                      </p>
                    ) : (
                      <div className="max-h-[220px] overflow-y-auto border border-gray-200 rounded-xl bg-white shadow-2xs divide-y divide-gray-100">
                        {retakeCandidates
                          .filter(c => {
                            if (!retakeSearchQuery.trim()) return true;
                            const q = retakeSearchQuery.toLowerCase();
                            return (c.studentId || '').toLowerCase().includes(q) || (c.name || '').toLowerCase().includes(q);
                          })
                          .map((candidate) => (
                            <div
                              key={candidate._id}
                              className="flex items-center justify-between px-4 py-2.5 hover:bg-indigo-50/30 transition"
                            >
                              <div className="flex items-center gap-2.5">
                                <span className="font-bold text-gray-900 text-xs font-mono">{candidate.studentId}</span>
                                <span className="text-gray-600 text-xs font-medium">{candidate.name}</span>
                              </div>
                              <button
                                onClick={() => handleEnrollRetake(candidate._id)}
                                disabled={retakeEnrolling}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 text-indigo-900 hover:bg-indigo-100 rounded-lg text-xs font-bold border border-indigo-200 transition shadow-2xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                <UserPlus size={13} className="text-indigo-700" />
                                <span>Enroll</span>
                              </button>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="border-t border-gray-200 px-6 py-3 bg-gray-50 flex justify-end items-center">
              <button
                onClick={closeRetakeModal}
                className="px-4 py-2 bg-white hover:bg-gray-100 text-gray-700 rounded-xl text-xs font-bold transition border border-gray-200 shadow-2xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Faculty Member Modal */}
      {editingTeacher && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-sm"
          onClick={handleCancelEditTeacher}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-md overflow-hidden flex flex-col animate-in fade-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="bg-white px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-amber-50 text-amber-700 rounded-xl border border-amber-200">
                  <Edit2 size={18} />
                </div>
                <div>
                  <h2 className="text-gray-900 font-bold text-base">
                    Edit Faculty Account
                  </h2>
                  <p className="text-gray-500 text-xs mt-0.5">
                    Update faculty member details & university email
                  </p>
                </div>
              </div>
              <button
                onClick={handleCancelEditTeacher}
                className="text-gray-400 hover:text-gray-700 p-2 rounded-xl hover:bg-gray-100 transition cursor-pointer"
                title="Close"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveTeacher} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  value={editTeacherForm.fullName}
                  onChange={(e) =>
                    setEditTeacherForm({
                      ...editTeacherForm,
                      fullName: e.target.value,
                    })
                  }
                  className="w-full border border-gray-300 px-4 py-2.5 rounded-xl focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 outline-none text-xs font-semibold bg-gray-50/30"
                  placeholder="e.g. Joy Sarkar"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">
                  Designation
                </label>
                <input
                  type="text"
                  list="designation-list-edit"
                  value={editTeacherForm.designation}
                  onChange={(e) =>
                    setEditTeacherForm({
                      ...editTeacherForm,
                      designation: e.target.value,
                    })
                  }
                  className="w-full border border-gray-300 px-4 py-2.5 rounded-xl focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 outline-none text-xs font-semibold bg-gray-50/30"
                  placeholder="e.g. Lecturer, Assistant Professor"
                />
                <datalist id="designation-list-edit">
                  <option value="Lecturer" />
                  <option value="Assistant Professor" />
                  <option value="Associate Professor" />
                  <option value="Professor" />
                  <option value="Senior Lecturer" />
                  <option value="Adjunct Faculty" />
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">
                  Email Address
                </label>
                <div className="flex items-center rounded-xl border border-gray-300 focus-within:ring-2 focus-within:ring-amber-500/20 focus-within:border-amber-600 bg-gray-50/30 overflow-hidden transition">
                  <input
                    type="text"
                    value={editTeacherForm.emailPrefix}
                    onChange={(e) => {
                      const val = e.target.value.trim().replace(/@baiust\.ac\.bd$/i, "");
                      setEditTeacherForm({
                        ...editTeacherForm,
                        emailPrefix: val,
                      });
                    }}
                    className="flex-1 px-4 py-2.5 outline-none text-xs font-semibold bg-transparent text-gray-800 placeholder:text-gray-400"
                    placeholder="e.g. joy.cse"
                    required
                  />
                  <span className="px-3.5 py-2.5 bg-gray-100/90 border-l border-gray-200 text-gray-600 text-xs font-bold select-none whitespace-nowrap">
                    @baiust.ac.bd
                  </span>
                </div>
                <p className="text-[11px] text-gray-400 mt-1">
                  Fixed university domain: <b>@baiust.ac.bd</b>
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-gray-150">
                <button
                  type="button"
                  onClick={handleCancelEditTeacher}
                  disabled={actionLoading}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-gray-600 hover:bg-gray-100 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    actionLoading ||
                    !editTeacherForm.fullName.trim() ||
                    !editTeacherForm.emailPrefix.trim()
                  }
                  className="inline-flex items-center gap-1.5 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white px-5 py-2.5 rounded-xl font-bold text-xs shadow-md transition-all disabled:opacity-50 cursor-pointer"
                >
                  <Save size={14} />
                  {actionLoading ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Excel Import Modal ── */}
      {showExcelImportModal && selectedBatchId && selectedSectionId && (
        <ExcelImportModal
          batchId={selectedBatchId}
          sectionId={selectedSectionId}
          batchName={batches.find((b) => b._id === selectedBatchId)?.name || ""}
          sectionName={sections.find((s) => s._id === selectedSectionId)?.sectionName || ""}
          existingStudentIds={batchStudents.map((s) => s.studentId)}
          onSuccess={async () => {
            await fetchSectionStudents(selectedBatchId, selectedSectionId);
          }}
          onClose={() => setShowExcelImportModal(false)}
        />
      )}

      {/* ── Student Batch Migration Modal ── */}
      {migratingStudent && (
        <StudentBatchMigrationModal
          isOpen={!!migratingStudent}
          student={migratingStudent}
          currentBatch={batches.find((b) => b._id === selectedBatchId)}
          currentSection={sections.find((s) => s._id === selectedSectionId)}
          batches={batches}
          onSuccess={async (msg) => {
            alert(msg);
            await fetchSectionStudents(selectedBatchId, selectedSectionId);
          }}
          onClose={() => setMigratingStudent(null)}
        />
      )}

      {/* ── Student Batch Migration Undo Modal ── */}
      {undoingStudent && (
        <UndoMigrationModal
          isOpen={!!undoingStudent}
          student={undoingStudent}
          onSuccess={async (msg) => {
            alert(msg);
            await fetchSectionStudents(selectedBatchId, selectedSectionId);
          }}
          onClose={() => setUndoingStudent(null)}
        />
      )}

      {/* ── Student Smart Delete Modal (Single or Bulk) ── */}
      {(deletingStudent || isBulkDeleteModalOpen) && (
        <StudentDeleteModal
          isOpen={!!deletingStudent || isBulkDeleteModalOpen}
          student={deletingStudent}
          selectedStudentIds={isBulkDeleteModalOpen ? Array.from(selectedStudentIds) : []}
          currentBatch={batches.find((b) => b._id === selectedBatchId)}
          currentSection={sections.find((s) => s._id === selectedSectionId)}
          onSuccess={async (msg) => {
            alert(msg);
            setSelectedStudentIds(new Set());
            await fetchSectionStudents(selectedBatchId, selectedSectionId);
          }}
          onClose={() => {
            setDeletingStudent(null);
            setIsBulkDeleteModalOpen(false);
          }}
        />
      )}
    </div>
  );
}

