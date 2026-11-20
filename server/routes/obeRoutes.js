import express from "express";
import mongoose from "mongoose";
import { requireAuth } from "../middleware/auth.js";
import AcademicSession from "../models/AcademicSession.js";
import Course from "../models/Course.js";
import CourseOutcome from "../models/CourseOutcome.js";
import ProgramOutcome from "../models/ProgramOutcome.js";
import Batch from "../models/Batch.js";
import Section from "../models/Section.js";
import CourseOffering from "../models/CourseOffering.js";
import Student from "../models/Student.js";
import Enrollment from "../models/Enrollment.js";
import Assessment from "../models/Assessment.js";
import User from "../models/User.js";
import StudentMarks from "../models/StudentMarks.js";
import StudentLongitudinalPO from "../models/StudentLongitudinalPO.js";
import PORecommendation from "../models/PORecommendation.js";
import SurveyResponse from "../models/SurveyResponse.js";
import Response from "../models/Response.js";
import QuestionMetadata from "../models/QuestionMetadata.js";
import QuestionPaper from "../models/QuestionPaper.js";
import COAttainment from "../models/COAttainment.js";
import POAttainment from "../models/POAttainment.js";
import COPORequest from "../models/COPORequest.js";
import { syncAllStudentsLongitudinalPO } from "./poRecommendationRoutes.js";
import { logActivity } from "../utils/activityLogger.js";
import { buildSnapshotForOffering } from "../utils/coResolver.js";
import { recalculateAttainments, isStudentInSection } from "./teacherRoutes.js";
import multer from "multer";
import * as XLSX from "xlsx";

const router = express.Router();

// ==========================================
// INTELLIGENT EXCEL PARSER UTILITIES
// ==========================================

/**
 * Junk words to filter out from student name detection.
 * Any cell containing ONLY these words is ignored.
 */
const JUNK_NAME_WORDS = new Set([
  'name', 'student', 'studentname', 'roll', 'rollno', 'remarks', 'signature',
  'total', 'department', 'dept', 'baiust', 'passed', 'grade', 'result',
  'page', 'no', 'sl', 'serial', 'sno', 'id', 'studentid', 'reg', 'registration',
  'section', 'batch', 'course', 'semester', 'year', 'date', 'exam', 'marks',
  'subject', 'code', 'credit', 'gpa', 'cgpa', 'fail', 'pass', 'absent',
  'present', 'attendance', 'index', 'number', 'sr', 'sl.no', 'university',
  'college', 'faculty', 'instructor', 'teacher', 'professor', 'head', 'dean',
  'controller', 'prepared', 'checked', 'approved', 'signed', 'authority',
  'official', 'list', 'detail', 'information', 'record', 'data', 'sheet',
  'class', 'group', 'program', 'programme', 'engineering', 'photo',
  'guardian', 'father', 'mother', 'contact', 'phone', 'mobile', 'level',
  'term', 'status', 'admission', 'enrolled', 'action', 'actions'
]);

/**
 * Column header keywords that indicate the STUDENT ID column.
 * Ordered by priority — first match wins (Registration Number has top priority).
 */
const ID_HEADER_PATTERNS = [
  // Top priority: explicit Registration Number headers
  /registration\s*(number|no\.?|#)?/i,
  /reg\.?\s*no\.?/i,
  /reg\.?\s*number/i,
  // Student ID synonyms
  /student\s*id/i,
  /studentid/i,
  // Roll number
  /roll\s*no\.?/i,
  /roll\s*number/i,
  // ID / Serial
  /^id$/i,
  /^id\s*no\.?$/i,
  /^serial\s*no\.?$/i,
  /^sl\.?\s*no\.?$/i,
];

/**
 * Column header keywords that indicate the STUDENT NAME column.
 */
const NAME_HEADER_PATTERNS = [
  /full\s*name/i,
  /student\s*name/i,
  /^name$/i,
  /participant\s*name/i,
  /candidate\s*name/i,
];

/**
 * Column header keywords that indicate a PHONE / GUARDIAN column to SKIP.
 * Values from these columns will never be used as Student IDs.
 */
const PHONE_HEADER_PATTERNS = [
  /guardian/i,
  /father/i,
  /mother/i,
  /parent/i,
  /mobile/i,
  /phone/i,
  /contact/i,
  /cell/i,
  /tel/i,
];

/**
 * Converts Excel scientific-notation strings (e.g. "1.12E+06") to integer strings.
 * Also strips trailing ".0" from numeric strings.
 */
function normalizeNumericCell(val) {
  const s = String(val || '').trim();
  if (!s) return s;
  // Scientific notation
  if (/^\d[\d.]*[eE][+\-]?\d+$/.test(s)) {
    return String(Math.round(parseFloat(s)));
  }
  // Strip trailing ".0" or ".00"
  return s.replace(/\.0+$/, '');
}

/**
 * Returns true if a value looks like a phone / mobile number.
 * Phone numbers in Bangladesh: 01XXXXXXXXX (11 digits), or stored without
 * leading 0 as 1XXXXXXXXX (10 digits), or with country code 880XXXXXXXXXX.
 * Internationally: typically 10-13 all-digit strings starting with 0 or +.
 */
function looksLikePhoneNumber(val) {
  const clean = String(val || '').trim().replace(/[\s\-\(\)\.+]/g, '');
  if (!/^\d+$/.test(clean)) return false;

  const len = clean.length;

  // Bangladesh mobile: 01XXXXXXXXX (11 digits)
  if (len === 11 && clean.startsWith('01')) return true;
  // Stored without leading 0: 1XXXXXXXXX (10 digits, prefix 1[3-9])
  if (len === 10 && /^1[3-9]/.test(clean)) return true;
  // With country code: 880XXXXXXXXXX (13 digits) or 8801XXXXXXXXX (13 digits)
  if (len === 13 && clean.startsWith('880')) return true;
  // With +88: +8801XXXXXXXXX parsed to 8801XXXXXXXXX = 13 digits
  if (len === 12 && clean.startsWith('88')) return true;
  // Generic: any 10-digit number starting with 0
  if (len === 10 && clean.startsWith('0')) return true;

  return false;
}

/**
 * Checks if a string looks like a valid student name.
 * Must be alphabetical + spaces/dots/hyphens, length > 3, not a junk word.
 */
function looksLikeName(val) {
  if (!val || typeof val !== 'string') return false;
  const clean = val.trim();
  if (clean.length <= 3) return false;
  // Must be mostly alphabetical (allow spaces, dots, hyphens, apostrophes)
  if (!/^[A-Za-z][A-Za-z\s\.\-\']+$/.test(clean)) return false;
  // Must not be a junk word
  const lower = clean.toLowerCase().replace(/\s+/g, '');
  if (JUNK_NAME_WORDS.has(lower)) return false;
  // Must have at least 3 letter characters
  const letters = clean.replace(/[^A-Za-z]/g, '');
  if (letters.length < 3) return false;
  return true;
}

/**
 * Checks if a string looks like a valid Student ID in the heuristic fallback.
 * Accepts university-style IDs: 5-16 alphanumeric chars, possibly with dashes.
 * EXCLUDES phone numbers explicitly.
 */
function looksLikeStudentIdHeuristic(val) {
  if (!val || typeof val !== 'string') return false;
  const clean = val.trim().replace(/\s+/g, '');
  if (clean.length < 5 || clean.length > 20) return false;

  // Must be alphanumeric (with optional dashes/dots as separators)
  if (!/^[A-Z0-9][A-Z0-9\-\.]+$/i.test(clean)) return false;

  // Must contain at least 4 digits
  const digits = clean.replace(/[^0-9]/g, '');
  if (digits.length < 4) return false;

  // Reject if it looks like a phone number
  if (looksLikePhoneNumber(clean)) return false;

  return true;
}

/**
 * Scan the first ~15 rows of a sheet to find a header row.
 * Returns { headerRowIdx, idColIdx, nameColIdx, skipColIdxSet }
 * Returns null if no recognisable header found.
 */
function detectHeaderRow(rows) {
  for (let ri = 0; ri < Math.min(15, rows.length); ri++) {
    const row = rows[ri];
    if (!Array.isArray(row) || row.length === 0) continue;

    let idColIdx = -1;
    let idPriority = 999; // lower = higher priority
    let nameColIdx = -1;
    const skipColIdxSet = new Set();

    for (let ci = 0; ci < row.length; ci++) {
      const cell = String(row[ci] || '').trim();
      if (!cell) continue;

      // Check for phone/guardian columns to skip
      if (PHONE_HEADER_PATTERNS.some(p => p.test(cell))) {
        skipColIdxSet.add(ci);
        continue;
      }

      // Check for ID column (pick highest priority match)
      for (let pi = 0; pi < ID_HEADER_PATTERNS.length; pi++) {
        if (ID_HEADER_PATTERNS[pi].test(cell)) {
          if (pi < idPriority) {
            idPriority = pi;
            idColIdx = ci;
          }
          break;
        }
      }

      // Check for name column
      if (nameColIdx === -1 && NAME_HEADER_PATTERNS.some(p => p.test(cell))) {
        nameColIdx = ci;
      }
    }

    // Only accept this as a header row if we found at least an ID column
    if (idColIdx !== -1) {
      return { headerRowIdx: ri, idColIdx, nameColIdx, skipColIdxSet };
    }
  }

  return null; // No header found
}

/**
 * Core intelligent Excel parsing engine — two-pass strategy:
 *
 * PASS 1 (Header-guided): Find column headers first. If "Registration Number"
 *   or any ID-column header is found, extract IDs strictly from that column.
 *   Phone/guardian columns are identified and fully skipped.
 *
 * PASS 2 (Heuristic fallback): Used only when no recognisable header row
 *   exists. Applies per-cell heuristics but actively excludes phone numbers.
 */
function smartExcelParser(buffer) {
  const workbook = XLSX.read(buffer, { type: 'buffer', cellText: false, cellDates: false });
  const resultMap = new Map(); // keyed by normalised studentId to deduplicate
  const sheetResults = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: false });

    if (!rows || rows.length < 2) continue;

    let sheetCount = 0;
    const headerInfo = detectHeaderRow(rows);

    if (headerInfo) {
      // ── PASS 1: Header-guided extraction ───────────────────────────────
      const { headerRowIdx, idColIdx, nameColIdx, skipColIdxSet } = headerInfo;

      for (let ri = headerRowIdx + 1; ri < rows.length; ri++) {
        const row = rows[ri];
        if (!Array.isArray(row) || row.length === 0) continue;

        // Skip completely empty rows
        const nonEmpty = row.filter(c => String(c).trim() !== '');
        if (nonEmpty.length === 0) continue;

        // Extract ID from the designated column
        let rawId = normalizeNumericCell(row[idColIdx]);
        if (!rawId || rawId === '0' || rawId === '') continue;

        // Extra safety: skip if the designated column somehow has a phone number
        if (looksLikePhoneNumber(rawId)) continue;

        // Extract name from designated column if available
        let rawName = '';
        if (nameColIdx !== -1 && row[nameColIdx] !== undefined) {
          rawName = String(row[nameColIdx] || '').trim();
        }

        // Fallback: search other (non-skip) columns for a name
        if (!rawName || !looksLikeName(rawName)) {
          for (let ci = 0; ci < row.length; ci++) {
            if (ci === idColIdx || skipColIdxSet.has(ci)) continue;
            const s = String(row[ci] || '').trim();
            if (looksLikeName(s)) { rawName = s; break; }
          }
        }

        const normalizedId = rawId.toUpperCase();
        if (!resultMap.has(normalizedId)) {
          resultMap.set(normalizedId, {
            student_id: rawId,
            student_name: rawName || ''
          });
          sheetCount++;
        }
      }
    } else {
      // ── PASS 2: Heuristic fallback ──────────────────────────────────────
      // Used when no structured headers are found.
      for (const row of rows) {
        if (!Array.isArray(row) || row.length === 0) continue;
        const nonEmpty = row.filter(c => String(c).trim() !== '');
        if (nonEmpty.length === 0) continue;

        let detectedId = null;
        let detectedName = null;

        for (let ci = 0; ci < row.length; ci++) {
          const cellVal = normalizeNumericCell(row[ci]);
          if (!cellVal) continue;

          if (!detectedId && looksLikeStudentIdHeuristic(cellVal)) {
            detectedId = cellVal.replace(/\s+/g, '');
          } else if (!detectedName && looksLikeName(cellVal)) {
            detectedName = cellVal.trim();
          }

          if (detectedId && detectedName) break;
        }

        // Widen name search if ID found but name not
        if (detectedId && !detectedName) {
          for (const cellVal of row) {
            const s = String(cellVal || '').trim();
            if (s && looksLikeName(s)) { detectedName = s; break; }
          }
        }

        if (detectedId) {
          const normalizedId = detectedId.toUpperCase();
          if (!resultMap.has(normalizedId)) {
            resultMap.set(normalizedId, {
              student_id: detectedId,
              student_name: detectedName || ''
            });
            sheetCount++;
          }
        }
      }
    }

    if (sheetCount > 0) {
      sheetResults.push({ sheet: sheetName, count: sheetCount });
    }
  }

  return {
    students: Array.from(resultMap.values()),
    sheet_results: sheetResults,
    total_scanned: resultMap.size,
    valid_count: Array.from(resultMap.values()).filter(s => s.student_name).length
  };
}


// Multer setup for Excel files (memory storage)
const excelUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    const name = (file.originalname || '').toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();
    if (
      name.endsWith('.xlsx') || name.endsWith('.xls') || name.endsWith('.csv') ||
      mime.includes('spreadsheet') || mime.includes('excel') || mime.includes('csv') ||
      mime === 'application/octet-stream'
    ) {
      cb(null, true);
    } else {
      cb(new Error('Only Excel (.xlsx, .xls) and CSV files are allowed.'));
    }
  }
});

// ==========================================
// POST /api/admin/students/parse-excel
// Parses an uploaded Excel/CSV file and returns detected student records
// ==========================================
router.post('/admin/students/parse-excel', requireAuth, (req, res, next) => {
  excelUpload.single('file')(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ message: 'File too large. Maximum size is 10MB.' });
      }
      return res.status(400).json({ message: err.message || 'File upload error.' });
    }
    next();
  });
}, async (req, res) => {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ message: 'No file uploaded.' });
    }

    const result = smartExcelParser(req.file.buffer);

    if (!result.students || result.students.length === 0) {
      return res.status(422).json({
        message: 'Could not find valid Student ID/Name patterns in the file. Please check the uploaded file.',
        total_scanned: 0,
        valid_count: 0,
        students: []
      });
    }

    return res.status(200).json({
      message: `Successfully parsed ${result.students.length} student records.`,
      students: result.students,
      sheet_results: result.sheet_results,
      total_scanned: result.total_scanned,
      valid_count: result.valid_count
    });
  } catch (error) {
    console.error('[Excel Parse Error]:', error);
    res.status(500).json({ message: 'Failed to parse Excel file.', error: error.message });
  }
});

// ==========================================
// POST /api/admin/batches/:batchId/sections/:sectionId/students/bulk
// Bulk-inserts parsed students into the specified batch/section
// ==========================================
router.post('/admin/batches/:batchId/sections/:sectionId/students/bulk', requireAuth, async (req, res) => {
  try {
    const { batchId, sectionId } = req.params;
    const { students } = req.body;

    if (!Array.isArray(students) || students.length === 0) {
      return res.status(400).json({ message: 'No students provided for bulk import.' });
    }

    const batch = await Batch.findById(batchId);
    if (!batch) return res.status(404).json({ message: 'Batch not found.' });

    const section = await Section.findOne({ _id: sectionId, batchId });
    if (!section) return res.status(404).json({ message: 'Section not found in this batch.' });

    const inserted = [];
    const skipped = [];
    const updated = [];

    for (const s of students) {
      const rawId = String(s.student_id || '').trim();
      const rawName = String(s.student_name || '').trim();

      if (!rawId) {
        skipped.push({ student_id: rawId, student_name: rawName, reason: 'Missing student ID' });
        continue;
      }

      try {
        const existing = await Student.findOne({ studentId: rawId });
        if (existing) {
          // Check if already in THIS section
          if (
            existing.sectionId?.toString() === sectionId &&
            existing.batchId?.toString() === batchId
          ) {
            skipped.push({ student_id: rawId, student_name: rawName, reason: 'Already exists in this section' });
            continue;
          }
          // Update to this section if they're being reassigned
          existing.studentName = rawName || existing.studentName;
          existing.batchId = batch._id;
          existing.sectionId = section._id;
          await existing.save();
          updated.push({ student_id: rawId, student_name: rawName });
        } else {
          await Student.create({
            studentId: rawId,
            studentName: rawName || 'Unknown',
            batchId: batch._id,
            sectionId: section._id
          });
          inserted.push({ student_id: rawId, student_name: rawName });
        }
      } catch (rowErr) {
        skipped.push({ student_id: rawId, student_name: rawName, reason: rowErr.message });
      }
    }

    return res.status(200).json({
      message: `Bulk import complete. Inserted: ${inserted.length}, Updated: ${updated.length}, Skipped: ${skipped.length}.`,
      inserted_count: inserted.length,
      updated_count: updated.length,
      skipped_count: skipped.length,
      inserted,
      updated,
      skipped
    });
  } catch (error) {
    console.error('[Bulk Import Error]:', error);
    res.status(500).json({ message: 'Bulk import failed.', error: error.message });
  }
});

async function ensureSisterMidFinalInheritance(targetOfferingId) {
  try {
    const targetOffering = await CourseOffering.findById(targetOfferingId);
    if (!targetOffering) return;

    const existingMid = await Assessment.findOne({ courseOffering: targetOfferingId, type: 'midTerm' });
    const existingFinal = await Assessment.findOne({ courseOffering: targetOfferingId, type: 'final' });

    if (existingMid && existingFinal) return;

    const filter = {
      course: targetOffering.course,
      batch: targetOffering.batch,
      _id: { $ne: targetOffering._id }
    };
    if (targetOffering.semester) filter.semester = targetOffering.semester;

    const sisterOfferings = await CourseOffering.find(filter);
    if (sisterOfferings.length === 0) return;

    const typesToSync = [];
    if (!existingMid) typesToSync.push('midTerm');
    if (!existingFinal) typesToSync.push('final');

    for (const type of typesToSync) {
      for (const sister of sisterOfferings) {
        const sisterAsmt = await Assessment.findOne({ courseOffering: sister._id, type });
        if (sisterAsmt) {
          const newAsmt = await Assessment.create({
            courseOffering: targetOfferingId,
            type: sisterAsmt.type,
            name: sisterAsmt.name,
            maxMarks: sisterAsmt.maxMarks,
            co: sisterAsmt.co || '',
            numQuestions: sisterAsmt.numQuestions || 0,
            examDuration: sisterAsmt.examDuration || '',
            deadline: sisterAsmt.deadline || null,
            status: sisterAsmt.status || 'Draft',
            createdAt: sisterAsmt.createdAt || new Date()
          });

          const sisterMeta = await QuestionMetadata.findOne({ assessment: sisterAsmt._id });
          if (sisterMeta && sisterMeta.questions && sisterMeta.questions.length > 0) {
            await QuestionMetadata.create({
              assessment: newAsmt._id,
              courseOffering: targetOfferingId,
              questions: sisterMeta.questions.map(q => ({
                questionNumber: q.questionNumber,
                maxMarks: q.maxMarks,
                co: q.co,
                bloom: q.bloom || ''
              }))
            });
          }

          const sisterPaper = await QuestionPaper.findOne({ assessment: sisterAsmt._id });
          if (sisterPaper) {
            await QuestionPaper.create({
              assessment: newAsmt._id,
              courseOffering: targetOfferingId,
              content: sisterPaper.content || '',
              createdBy: sisterPaper.createdBy || null
            });
          }

          break;
        }
      }
    }
  } catch (err) {
    console.error('Error ensuring sister MID/FINAL inheritance:', err);
  }
}

// ==========================================
// ACADEMIC SESSION ROUTES
// ==========================================

// Get all academic sessions (including offeringCount usage)
router.get("/sessions", requireAuth, async (req, res) => {
  try {
    const sessions = await AcademicSession.find()
      .sort({
        academicYear: -1,
        semesterName: 1,
      })
      .lean();

    // Check course offerings count associated with each session
    const sessionsWithUsage = await Promise.all(
      sessions.map(async (s) => {
        const offeringCount = await CourseOffering.countDocuments({
          semester: s._id,
        });
        return {
          ...s,
          offeringCount,
        };
      })
    );

    res.status(200).json({ sessions: sessionsWithUsage });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error fetching sessions", error: error.message });
  }
});

// Create academic session
router.post("/sessions", requireAuth, async (req, res) => {
  try {
    const { semesterName, academicYear, status = "active" } = req.body;
    if (!semesterName || !academicYear) {
      return res
        .status(400)
        .json({ message: "Semester name and Academic Year are required." });
    }

    const trimmedSemester = semesterName.trim();
    const parsedYear = parseInt(academicYear, 10);

    // Consistency rule: Check for duplicate semester + academic year
    const existing = await AcademicSession.findOne({
      semesterName: { $regex: new RegExp(`^${trimmedSemester}$`, "i") },
      academicYear: parsedYear,
    });
    if (existing) {
      return res.status(400).json({
        message: `Academic session "${trimmedSemester} ${parsedYear}" already exists.`,
      });
    }

    // Consistency rule: Only ONE active session allowed.
    // If activating this new session, automatically mark all currently active sessions as completed.
    if (status === "active") {
      await AcademicSession.updateMany(
        { status: "active" },
        { $set: { status: "completed" } }
      );
    }

    const session = await AcademicSession.create({
      semesterName: trimmedSemester,
      academicYear: parsedYear,
      status,
    });

    res
      .status(201)
      .json({ message: "Academic session created successfully.", session });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error creating session", error: error.message });
  }
});

// Update academic session
router.put("/sessions/:id", requireAuth, async (req, res) => {
  try {
    const { semesterName, academicYear, status } = req.body;
    const updateData = {};

    // ── We always need currentSession for snapshot transition detection,
    //    so fetch it upfront (replaces the conditional fetch below).
    const currentSession = await AcademicSession.findById(req.params.id);
    if (!currentSession) {
      return res.status(404).json({ message: "Academic session not found." });
    }

    if (semesterName !== undefined || academicYear !== undefined) {
      const checkSemester = semesterName !== undefined ? semesterName.trim() : currentSession.semesterName;
      const checkYear = academicYear !== undefined ? parseInt(academicYear, 10) : currentSession.academicYear;

      // Ensure that updating semester or year doesn't collide with another session
      const duplicate = await AcademicSession.findOne({
        _id: { $ne: req.params.id },
        semesterName: { $regex: new RegExp(`^${checkSemester}$`, "i") },
        academicYear: checkYear,
      });
      if (duplicate) {
        return res.status(400).json({
          message: `Academic session "${checkSemester} ${checkYear}" already exists.`,
        });
      }

      if (semesterName !== undefined) updateData.semesterName = checkSemester;
      if (academicYear !== undefined) updateData.academicYear = checkYear;
    }

    if (status !== undefined) {
      updateData.status = status;

      const previousStatus = currentSession.status;
      const isCompletingNow = status === "completed" && previousStatus !== "completed";
      const isRevertingToActive = status === "active" && previousStatus === "completed";

      // ── Consistency rule: Only ONE active session allowed.
      //    If activating this session, auto-complete all other active sessions.
      if (status === "active") {
        await AcademicSession.updateMany(
          { _id: { $ne: req.params.id }, status: "active" },
          { $set: { status: "completed" } }
        );
      }

      // ── TRANSITION A: active/inactive → completed
      //    Take a CO snapshot for every offering in this session.
      if (isCompletingNow) {
        try {
          const offerings = await CourseOffering.find({ semester: req.params.id });

          if (offerings.length > 0) {
            // FIX 1 — N+1 prevention: collect all unique course IDs first,
            // then fetch ALL their CourseOutcomes in a single $in query.
            const uniqueCourseIds = [...new Set(
              offerings.map((o) => o.course.toString())
            )];

            const allCOs = await CourseOutcome.find({
              course: { $in: uniqueCourseIds },
            }).lean();

            // Build an in-memory map: courseId → [CO docs] for O(1) lookup in loop
            const cosByCourse = {};
            allCOs.forEach((co) => {
              const key = co.course.toString();
              if (!cosByCourse[key]) cosByCourse[key] = [];
              cosByCourse[key].push(co);
            });

            // Also pre-fetch course documents for coPoMapping (another $in — no N+1)
            const courseDocs = await Course.find({
              _id: { $in: uniqueCourseIds },
            }).lean();
            const courseById = {};
            courseDocs.forEach((c) => { courseById[c._id.toString()] = c; });

            // Now iterate offerings — all data is already in memory
            for (const offering of offerings) {
              // Idempotency guard: never overwrite an existing snapshot
              if (offering.coSnapshot && offering.coSnapshot.length > 0) continue;

              const courseId  = offering.course.toString();
              const course    = courseById[courseId];
              const courseCOs = cosByCourse[courseId] || [];

              if (!course) {
                console.warn(`[CO Snapshot] Course ${courseId} not found — skipping offering ${offering._id}`);
                continue;
              }

              // buildSnapshotForOffering mutates the offering doc in-place.
              // Fix 3 (markModified) is handled inside this utility function.
              buildSnapshotForOffering(offering, course, courseCOs);
              await offering.save();
            }

            console.log(
              `[CO Snapshot] ✅ Snapshot taken for ${offerings.length} offering(s) in session ${req.params.id}`
            );
          }
        } catch (snapshotErr) {
          console.error("[CO Snapshot] ❌ Snapshot failed — aborting session completion:", snapshotErr);
          return res.status(500).json({
            message: "Failed to take CO snapshot. Session status was NOT changed. Please retry.",
            error: snapshotErr.message,
          });
        }
      }

      // ── TRANSITION B: completed → active  (accidental completion revert)
      //    Clear the CO snapshot from all offerings so they return to live mode.
      if (isRevertingToActive) {
        try {
          const offerings = await CourseOffering.find({ semester: req.params.id });

          for (const offering of offerings) {
            // Only clear if a snapshot actually exists (avoid unnecessary saves)
            if (!offering.coSnapshot && !offering.coPoMappingSnapshot) continue;

            offering.coSnapshot           = undefined;
            offering.coPoMappingSnapshot  = undefined;
            offering.coSnapshotTakenAt    = null;
            offering.markModified("coSnapshot");
            offering.markModified("coPoMappingSnapshot");
            await offering.save();
          }

          console.log(
            `[CO Snapshot] ♻️  Snapshot cleared for ${offerings.length} offering(s) — session ${req.params.id} reverted to active`
          );
        } catch (revertErr) {
          // Revert failure is non-fatal for the session update itself,
          // but we log it prominently so it can be manually fixed if needed.
          console.error("[CO Snapshot] ⚠️  Snapshot clear failed (session will still be set to active):", revertErr);
        }
      }
    }

    const session = await AcademicSession.findByIdAndUpdate(
      req.params.id,
      updateData,
      { returnDocument: 'after' }
    );

    if (!session) {
      return res.status(404).json({ message: "Academic session not found." });
    }

    res.status(200).json({ message: "Academic session updated successfully.", session });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error updating session", error: error.message });
  }
});

// Delete academic session (only permitted if no course offerings are associated)
router.delete("/sessions/:id", requireAuth, async (req, res) => {
  try {
    const session = await AcademicSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ message: "Academic session not found." });
    }

    // Safety check: ensure no course offerings reference this session
    const offeringCount = await CourseOffering.countDocuments({
      semester: req.params.id,
    });

    if (offeringCount > 0) {
      return res.status(400).json({
        message: `Cannot delete "${session.semesterName} ${session.academicYear}" because ${offeringCount} course offering(s) are associated with it. Only unused sessions can be deleted.`,
      });
    }

    await AcademicSession.findByIdAndDelete(req.params.id);
    res.status(200).json({
      message: `Academic session "${session.semesterName} ${session.academicYear}" deleted successfully.`,
    });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error deleting session", error: error.message });
  }
});

// ==========================================
// COURSE ROUTES
// ==========================================

// Get all courses
router.get("/courses", requireAuth, async (req, res) => {
  try {
    const courses = await Course.find().sort({ courseCode: 1 });
    res.status(200).json({ courses });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error fetching courses", error: error.message });
  }
});

// Create course
router.post("/courses", requireAuth, async (req, res) => {
  try {
    const {
      courseCode,
      courseName,
      creditHours = 3,
      department,
      numCOs = 4,
      level = "1",
      term = "I",
      courseType = "theory",
    } = req.body;
    if (!courseCode || !courseName || !department) {
      return res.status(400).json({
        message: "Course Code, Course Name, and Department are required.",
      });
    }

    const cleanCode = courseCode.trim().toUpperCase();
    let course = await Course.findOne({ courseCode: cleanCode });
    if (course) {
      return res
        .status(200)
        .json({ message: "Course already exists.", course });
    }

    course = await Course.create({
      courseCode: cleanCode,
      courseName: courseName.trim(),
      creditHours: parseFloat(creditHours),
      department: department.trim(),
      numCOs: parseInt(numCOs),
      level: String(level || "1").trim(),
      term: String(term || "I").trim(),
      courseType: ['theory', 'sessional'].includes(courseType) ? courseType : 'theory',
    });

    res.status(201).json({ message: "Course created successfully.", course });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error creating course", error: error.message });
  }
});

// Update course
router.put("/courses/:id", requireAuth, async (req, res) => {
  try {
    const { courseCode, courseName, creditHours, department, numCOs, level, term, courseType } =
      req.body;
    const updatedCourse = await Course.findByIdAndUpdate(
      req.params.id,
      {
        courseCode: courseCode?.trim().toUpperCase(),
        courseName: courseName?.trim(),
        creditHours: parseFloat(creditHours) || 3,
        department: department?.trim(),
        numCOs: parseInt(numCOs) || 4,
        ...(level !== undefined && { level: String(level).trim() }),
        ...(term !== undefined && { term: String(term).trim() }),
        ...(courseType !== undefined && { courseType: ['theory', 'sessional'].includes(courseType) ? courseType : 'theory' }),
      },
      { returnDocument: 'after' },
    );

    if (!updatedCourse) {
      return res.status(404).json({ message: "Course not found." });
    }

    res
      .status(200)
      .json({ message: "Course updated successfully.", course: updatedCourse });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error updating course", error: error.message });
  }
});

// Delete course
router.delete("/courses/:id", requireAuth, async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);
    if (!course) {
      return res.status(404).json({ message: "Course not found." });
    }

    const offerings = await CourseOffering.find({ course: course._id });
    const offeringIds = offerings.map(o => o._id);

    await Enrollment.deleteMany({ courseOffering: { $in: offeringIds } });
    await Assessment.deleteMany({ courseOffering: { $in: offeringIds } });
    await StudentMarks.deleteMany({ courseOffering: { $in: offeringIds } });
    await QuestionMetadata.deleteMany({ courseOffering: { $in: offeringIds } });
    await COAttainment.deleteMany({ courseOffering: { $in: offeringIds } });
    await POAttainment.deleteMany({ courseOffering: { $in: offeringIds } });

    await CourseOutcome.deleteMany({ course: course._id });
    await CourseOffering.deleteMany({ course: course._id });
    await Course.findByIdAndDelete(course._id);

    // Auto-recalculate student longitudinal PO attainments so deleted course contribution is subtracted
    syncAllStudentsLongitudinalPO(60).catch(err => console.error("PO sync after course delete error:", err));

    res.status(200).json({ message: "Course deleted successfully." });
  } catch (error) {
    console.error("Error in DELETE /courses/:id:", error);
    res.status(500).json({ message: "Error deleting course", error: error.message });
  }
});

// Course outcomes routes
router.get("/courses/:courseId/co", requireAuth, async (req, res) => {
  try {
    const outcomes = await CourseOutcome.find({
      course: req.params.courseId,
    });
    outcomes.sort((a, b) => {
      const aNum = parseInt(a.code.replace(/^\D+/g, ""), 10) || 0;
      const bNum = parseInt(b.code.replace(/^\D+/g, ""), 10) || 0;
      return aNum - bNum;
    });
    res.status(200).json({ outcomes });
  } catch (error) {
    res.status(500).json({
      message: "Error fetching course outcomes",
      error: error.message,
    });
  }
});

router.post("/courses/:courseId/co", requireAuth, async (req, res) => {
  try {
    const { code, description } = req.body;
    if (!code || !description) {
      return res
        .status(400)
        .json({ message: "CO code and description are required." });
    }

    const course = await Course.findById(req.params.courseId);
    if (!course) {
      return res.status(404).json({ message: "Course not found." });
    }

    const outcome = await CourseOutcome.create({
      course: course._id,
      code: code.trim(),
      description: description.trim(),
    });
    res.status(201).json({ message: "CO created successfully.", outcome });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error creating CO", error: error.message });
  }
});

router.put("/courses/:courseId/co/:id", requireAuth, async (req, res) => {
  try {
    const { code, description } = req.body;
    const outcome = await CourseOutcome.findOneAndUpdate(
      { _id: req.params.id, course: req.params.courseId },
      { code: code?.trim(), description: description?.trim() },
      { returnDocument: 'after' },
    );

    if (!outcome) {
      return res.status(404).json({ message: "CO not found." });
    }

    res.status(200).json({ message: "CO updated successfully.", outcome });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error updating CO", error: error.message });
  }
});

router.delete("/courses/:courseId/co/:id", requireAuth, async (req, res) => {
  try {
    await CourseOutcome.findOneAndDelete({
      _id: req.params.id,
      course: req.params.courseId,
    });
    res.status(200).json({ message: "CO deleted successfully." });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error deleting CO", error: error.message });
  }
});

// Program outcomes routes
router.get("/program-outcomes", requireAuth, async (req, res) => {
  try {
    const programOutcomes = await ProgramOutcome.find();
    programOutcomes.sort((a, b) => {
      const aNum = parseInt(a.code.replace(/^\D+/g, ""), 10) || 0;
      const bNum = parseInt(b.code.replace(/^\D+/g, ""), 10) || 0;
      return aNum - bNum;
    });
    res.status(200).json({ programOutcomes });
  } catch (error) {
    res.status(500).json({
      message: "Error fetching program outcomes",
      error: error.message,
    });
  }
});

router.post("/program-outcomes", requireAuth, async (req, res) => {
  try {
    const { code, description } = req.body;
    if (!code || !description) {
      return res
        .status(400)
        .json({ message: "PO code and description are required." });
    }

    const outcome = await ProgramOutcome.create({
      code: code.trim(),
      description: description.trim(),
    });
    res
      .status(201)
      .json({ message: "PO created successfully.", programOutcome: outcome });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error creating PO", error: error.message });
  }
});

router.put("/program-outcomes/:id", requireAuth, async (req, res) => {
  try {
    const { code, description } = req.body;
    const outcome = await ProgramOutcome.findByIdAndUpdate(
      req.params.id,
      { code: code?.trim(), description: description?.trim() },
      { returnDocument: 'after' },
    );

    if (!outcome) {
      return res.status(404).json({ message: "PO not found." });
    }

    res
      .status(200)
      .json({ message: "PO updated successfully.", programOutcome: outcome });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error updating PO", error: error.message });
  }
});

router.delete("/program-outcomes/:id", requireAuth, async (req, res) => {
  try {
    await ProgramOutcome.findByIdAndDelete(req.params.id);
    res.status(200).json({ message: "PO deleted successfully." });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error deleting PO", error: error.message });
  }
});

// CO-PO mapping routes
router.get(
  "/courses/:courseId/co-po-mapping",
  requireAuth,
  async (req, res) => {
    try {
      const course = await Course.findById(req.params.courseId);
      if (!course) {
        return res.status(404).json({ message: "Course not found." });
      }
      res.status(200).json({ coPoMapping: course.coPoMapping || {} });
    } catch (error) {
      res.status(500).json({
        message: "Error fetching CO-PO mapping",
        error: error.message,
      });
    }
  },
);

router.put(
  "/courses/:courseId/co-po-mapping",
  requireAuth,
  async (req, res) => {
    try {
      const { coPoMapping } = req.body;
      const course = await Course.findById(req.params.courseId);
      if (!course) {
        return res.status(404).json({ message: "Course not found." });
      }

      course.coPoMapping = coPoMapping || {};
      course.markModified("coPoMapping");
      await course.save();

      res.status(200).json({
        message: "CO-PO mapping updated successfully.",
        course,
      });
    } catch (error) {
      res.status(500).json({
        message: "Error updating CO-PO mapping",
        error: error.message,
      });
    }
  },
);

// Batch routes
router.get("/batches", requireAuth, async (req, res) => {
  try {
    const batches = await Batch.find().sort({ batchName: 1 });
    res.status(200).json({ batches });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error fetching batches", error: error.message });
  }
});

router.post("/batches", requireAuth, async (req, res) => {
  try {
    const { name, batchName } = req.body;
    const finalName = (name || batchName || "").trim();
    if (!finalName) {
      return res.status(400).json({ message: "Batch name is required." });
    }

    const batch = await Batch.create({ batchName: finalName });
    res.status(201).json({ message: "Batch created successfully.", batch });
  } catch (error) {
    console.error("Error creating batch:", error);
    if (error.code === 11000) {
      return res.status(400).json({ message: "A batch with this name already exists.", error: error.message });
    }
    res
      .status(500)
      .json({ message: "Error creating batch", error: error.message });
  }
});

router.put("/batches/:id", requireAuth, async (req, res) => {
  try {
    const { name } = req.body;
    const batch = await Batch.findByIdAndUpdate(
      req.params.id,
      { batchName: name?.trim() },
      { returnDocument: 'after' },
    );
    if (!batch) {
      return res.status(404).json({ message: "Batch not found." });
    }
    res.status(200).json({ message: "Batch updated successfully.", batch });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error updating batch", error: error.message });
  }
});

router.delete("/batches/:id", requireAuth, async (req, res) => {
  try {
    await Student.updateMany(
      { batchId: req.params.id },
      { $set: { batchId: null, sectionId: null } },
    );
    await Section.deleteMany({ batchId: req.params.id });
    await Batch.findByIdAndDelete(req.params.id);
    res.status(200).json({ message: "Batch deleted successfully." });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error deleting batch", error: error.message });
  }
});

// ==========================================
// SECTION ROUTES
// ==========================================

// Get sections of a batch
router.get("/batches/:batchId/sections", requireAuth, async (req, res) => {
  try {
    const sections = await Section.find({ batchId: req.params.batchId }).sort({ sectionName: 1 });
    res.status(200).json({ sections });
  } catch (error) {
    res.status(500).json({ message: "Error fetching sections", error: error.message });
  }
});

// Create a section for a batch
router.post("/batches/:batchId/sections", requireAuth, async (req, res) => {
  try {
    const { sectionName } = req.body;
    if (!sectionName) {
      return res.status(400).json({ message: "Section name is required." });
    }

    const batch = await Batch.findById(req.params.batchId);
    if (!batch) {
      return res.status(404).json({ message: "Batch not found." });
    }

    // Check if section already exists in this batch
    const existing = await Section.findOne({ batchId: req.params.batchId, sectionName: sectionName.trim() });
    if (existing) {
      return res.status(400).json({ message: "Section already exists in this batch." });
    }

    const section = await Section.create({
      batchId: req.params.batchId,
      sectionName: sectionName.trim()
    });

    res.status(201).json({ message: "Section created successfully.", section });
  } catch (error) {
    res.status(500).json({ message: "Error creating section", error: error.message });
  }
});

// Update a section name
router.put("/batches/:batchId/sections/:sectionId", requireAuth, async (req, res) => {
  try {
    const { sectionName } = req.body;
    if (!sectionName) {
      return res.status(400).json({ message: "Section name is required." });
    }

    const existing = await Section.findOne({
      batchId: req.params.batchId,
      sectionName: sectionName.trim(),
      _id: { $ne: req.params.sectionId }
    });
    if (existing) {
      return res.status(400).json({ message: "Section name already exists in this batch." });
    }

    const section = await Section.findByIdAndUpdate(
      req.params.sectionId,
      { sectionName: sectionName.trim() },
      { returnDocument: 'after' }
    );

    if (!section) {
      return res.status(404).json({ message: "Section not found." });
    }

    res.status(200).json({ message: "Section updated successfully.", section });
  } catch (error) {
    res.status(500).json({ message: "Error updating section", error: error.message });
  }
});

// Delete a section
router.delete("/batches/:batchId/sections/:sectionId", requireAuth, async (req, res) => {
  try {
    // Clear sectionId in students under this section
    await Student.updateMany(
      { batchId: req.params.batchId, sectionId: req.params.sectionId },
      { $set: { sectionId: null } }
    );
    await Section.findByIdAndDelete(req.params.sectionId);
    res.status(200).json({ message: "Section deleted successfully." });
  } catch (error) {
    res.status(500).json({ message: "Error deleting section", error: error.message });
  }
});

// ==========================================
// SECTION STUDENTS ROUTES
// ==========================================

// Get students for a specific section
router.get("/batches/:batchId/sections/:sectionId/students", requireAuth, async (req, res) => {
  try {
    const students = await Student.find({
      batchId: req.params.batchId,
      sectionId: req.params.sectionId
    }).sort({ studentId: 1 });
    res.status(200).json({ students });
  } catch (error) {
    res.status(500).json({ message: "Error fetching section students", error: error.message });
  }
});

// Add student to a specific section
router.post("/batches/:batchId/sections/:sectionId/students", requireAuth, async (req, res) => {
  try {
    const { studentId, name } = req.body;
    if (!studentId || !name) {
      return res.status(400).json({ message: "Student ID and name are required." });
    }

    const batch = await Batch.findById(req.params.batchId);
    if (!batch) {
      return res.status(404).json({ message: "Batch not found." });
    }

    const section = await Section.findOne({ _id: req.params.sectionId, batchId: req.params.batchId });
    if (!section) {
      return res.status(404).json({ message: "Section not found in this batch." });
    }

    let student = await Student.findOne({ studentId: studentId.trim() });
    if (!student) {
      student = await Student.create({
        studentId: studentId.trim(),
        studentName: name.trim(),
        batchId: batch._id,
        sectionId: section._id
      });
    } else {
      student.studentName = name.trim();
      student.batchId = batch._id;
      student.sectionId = section._id;
      await student.save();
    }

    res.status(201).json({ message: "Student added to section successfully.", student });
  } catch (error) {
    res.status(500).json({ message: "Error adding student to section", error: error.message });
  }
});

// Update student in a specific section
router.put("/batches/:batchId/sections/:sectionId/students/:studentId", requireAuth, async (req, res) => {
  try {
    const { name, studentId } = req.body;

    if (studentId) {
      const tempId = studentId.trim();
      const existingStudent = await Student.findOne({ studentId: tempId });
      if (existingStudent && existingStudent._id.toString() !== req.params.studentId) {
        return res.status(400).json({ message: "Student ID is already taken by another student." });
      }
    }

    const updateData = {};
    if (name !== undefined) updateData.studentName = name.trim();
    if (studentId !== undefined) updateData.studentId = studentId.trim();

    const student = await Student.findOneAndUpdate(
      { _id: req.params.studentId, batchId: req.params.batchId, sectionId: req.params.sectionId },
      updateData,
      { returnDocument: 'after' }
    );

    if (!student) {
      return res.status(404).json({ message: "Student not found in this section." });
    }

    res.status(200).json({ message: "Student updated successfully.", student });
  } catch (error) {
    res.status(500).json({ message: "Error updating student", error: error.message });
  }
});

/**
 * Permanently delete a student and cascade delete all their related records
 * (Enrollments, StudentMarks, StudentLongitudinalPO, PORecommendation, SurveyResponses)
 * to prevent orphaned junk data in MongoDB.
 */
export async function permanentlyDeleteStudent(studentDocOrId) {
  if (!studentDocOrId) return null;
  let student;
  if (typeof studentDocOrId === "string" || studentDocOrId.constructor?.name === "ObjectId") {
    student = await Student.findById(studentDocOrId);
  } else {
    student = studentDocOrId;
  }
  if (!student) return null;

  const studentObjId = student._id;
  const studentCode = student.studentId;

  // Cascade clean-up to prevent any orphaned junk data in the database
  await Promise.allSettled([
    Enrollment.deleteMany({ student: studentObjId }),
    StudentMarks.deleteMany({ student: studentObjId }),
    StudentLongitudinalPO.deleteMany({
      $or: [
        { student: studentObjId },
        ...(studentCode ? [{ studentId: studentCode }] : []),
      ],
    }),
    PORecommendation.deleteMany({
      $or: [
        { student: studentObjId },
        ...(studentCode ? [{ studentIdStr: studentCode }] : []),
      ],
    }),
    SurveyResponse.deleteMany({ studentId: studentObjId }),
    Response.deleteMany({ studentId: studentObjId }),
  ]);

  // Permanently delete the student document itself from database
  await Student.findByIdAndDelete(studentObjId);
  return student;
}

/**
 * Permanently delete multiple students and cascade delete their related records in bulk.
 */
export async function permanentlyDeleteStudents(studentsListOrIds) {
  if (!Array.isArray(studentsListOrIds) || studentsListOrIds.length === 0) return 0;

  let students;
  if (typeof studentsListOrIds[0] === "string" || studentsListOrIds[0].constructor?.name === "ObjectId") {
    students = await Student.find({ _id: { $in: studentsListOrIds } });
  } else {
    students = studentsListOrIds;
  }

  if (!students || students.length === 0) return 0;

  const objIds = students.map((s) => s._id);
  const studentCodes = students.map((s) => s.studentId).filter(Boolean);

  await Promise.allSettled([
    Enrollment.deleteMany({ student: { $in: objIds } }),
    StudentMarks.deleteMany({ student: { $in: objIds } }),
    StudentLongitudinalPO.deleteMany({
      $or: [
        { student: { $in: objIds } },
        ...(studentCodes.length > 0 ? [{ studentId: { $in: studentCodes } }] : []),
      ],
    }),
    PORecommendation.deleteMany({
      $or: [
        { student: { $in: objIds } },
        ...(studentCodes.length > 0 ? [{ studentIdStr: { $in: studentCodes } }] : []),
      ],
    }),
    SurveyResponse.deleteMany({ studentId: { $in: objIds } }),
    Response.deleteMany({ studentId: { $in: objIds } }),
  ]);

  const result = await Student.deleteMany({ _id: { $in: objIds } });
  return result.deletedCount ?? students.length;
}

// Get student academic summary (marks, enrollments, migration history)
router.get("/students/:studentId/academic-summary", requireAuth, async (req, res) => {
  try {
    res.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    let student = await Student.findById(req.params.studentId);
    if (!student) {
      student = await Student.findOne({ studentId: req.params.studentId });
    }
    if (!student) {
      return res.status(404).json({ message: "Student not found." });
    }

    const [marksCount, enrollments] = await Promise.all([
      StudentMarks.countDocuments({ student: student._id }),
      Enrollment.find({ student: student._id })
        .populate({
          path: "courseOffering",
          populate: [
            { path: "course", select: "courseCode courseName courseTitle code title department level term creditHours" },
            { path: "batch", select: "batchName name" },
            { path: "semester", select: "semesterName academicYear name" },
          ],
        })
        .lean(),
    ]);

    const hasHistory = marksCount > 0 || enrollments.length > 0;

    const offeringIds = enrollments
      .map((e) => e.courseOffering?._id)
      .filter(Boolean);

    // Fetch marks and assessments across these offerings to evaluate pass/fail
    const [allStudentMarks, allAssessments] = await Promise.all([
      StudentMarks.find({ student: student._id, courseOffering: { $in: offeringIds } }).lean(),
      Assessment.find({ courseOffering: { $in: offeringIds } }).lean(),
    ]);

    const assessmentsByOffering = {};
    for (const a of allAssessments) {
      const offId = a.courseOffering?.toString();
      if (!offId) continue;
      assessmentsByOffering[offId] = assessmentsByOffering[offId] || [];
      assessmentsByOffering[offId].push(a);
    }

    const marksByOffering = {};
    for (const sm of allStudentMarks) {
      const offId = sm.courseOffering?.toString();
      if (!offId) continue;
      marksByOffering[offId] = marksByOffering[offId] || [];
      marksByOffering[offId].push(sm);
    }

    let failedCoursesCount = 0;

    const courseRecords = enrollments.map((e) => {
      const offId = e.courseOffering?._id?.toString();
      const offeringAssessments = (offId && assessmentsByOffering[offId]) || [];
      const offeringMarks = (offId && marksByOffering[offId]) || [];
      const targetPassMarks = e.courseOffering?.targetPassMarks || 40;

      const totalMaxMarks = offeringAssessments.reduce((sum, a) => sum + (Number(a.maxMarks) || 0), 0);
      const totalObtainedMarks = offeringMarks.reduce((sum, sm) => {
        return sum + (Number(sm.totalMark) || 0);
      }, 0);

      const hasMarks = offeringMarks.length > 0 && totalMaxMarks > 0;
      const percentage = hasMarks ? Math.round((totalObtainedMarks / totalMaxMarks) * 100) : null;

      const isRetakeType = e.enrollmentType === "retake";
      const isFailedByMarks = hasMarks && percentage !== null && percentage < targetPassMarks;
      const isFailed = isRetakeType || isFailedByMarks;

      if (isFailed) {
        failedCoursesCount++;
      }

      let performanceStatus = "In Progress";
      if (isRetakeType) {
        performanceStatus = "Retake Course";
      } else if (isFailedByMarks) {
        performanceStatus = `Failed (${percentage}%)`;
      } else if (hasMarks && percentage >= targetPassMarks) {
        performanceStatus = `Passed (${percentage}%)`;
      }

      const rawBatch = e.courseOffering?.batch?.batchName || e.courseOffering?.batch?.name || "";
      const rawSemester = e.courseOffering?.semester?.semesterName || e.courseOffering?.semester?.name || "";
      const academicYear = e.courseOffering?.semester?.academicYear || e.courseOffering?.academicYear || "";

      return {
        id: e._id,
        offeringId: offId,
        type: e.enrollmentType || "regular",
        courseCode: e.courseOffering?.course?.courseCode || e.courseOffering?.course?.code || "N/A",
        courseTitle: e.courseOffering?.course?.courseName || e.courseOffering?.course?.courseTitle || e.courseOffering?.course?.title || "Course",
        level: e.courseOffering?.course?.level || (e.courseOffering?.course?.courseCode ? e.courseOffering.course.courseCode.match(/\d/)?.[0] : "1") || "1",
        term: e.courseOffering?.course?.term || "I",
        creditHours: e.courseOffering?.course?.creditHours || 3,
        batchName: rawBatch ? `Batch ${rawBatch}` : "N/A",
        section: e.courseOffering?.section ? `Section ${e.courseOffering.section}` : "N/A",
        semesterName: rawSemester ? `${rawSemester}${academicYear ? ` ${academicYear}` : ""}` : "N/A",
        totalObtainedMarks: hasMarks ? Math.round(totalObtainedMarks * 10) / 10 : null,
        totalMaxMarks: hasMarks ? totalMaxMarks : null,
        percentage,
        isFailed,
        performanceStatus,
      };
    });

    res.status(200).json({
      studentId: student.studentId,
      studentName: student.studentName,
      status: student.status || "active",
      hasHistory,
      marksCount,
      enrollmentsCount: enrollments.length,
      failedCoursesCount,
      enrollments: courseRecords,
      migrationHistory: student.migrationHistory || [],
    });
  } catch (error) {
    res.status(500).json({ message: "Error fetching student academic summary", error: error.message });
  }
});

// Student Batch Migration (Retake / Transfer to another Batch or Section)
router.post("/students/:studentId/migrate", requireAuth, async (req, res) => {
  try {
    const { targetBatchId, targetSectionId, reason } = req.body;
    if (!targetBatchId || !targetSectionId) {
      return res.status(400).json({ message: "Target batch and section are required." });
    }

    const student = await Student.findById(req.params.studentId);
    if (!student) {
      return res.status(404).json({ message: "Student not found." });
    }

    const [targetBatch, targetSection, currentBatch, currentSection] = await Promise.all([
      Batch.findById(targetBatchId),
      Section.findOne({ _id: targetSectionId, batchId: targetBatchId }),
      student.batchId ? Batch.findById(student.batchId) : null,
      student.sectionId ? Section.findById(student.sectionId) : null,
    ]);

    if (!targetBatch) {
      return res.status(404).json({ message: "Target batch not found." });
    }
    if (!targetSection) {
      return res.status(404).json({ message: "Target section not found in selected batch." });
    }

    if (
      student.batchId?.toString() === targetBatchId.toString() &&
      student.sectionId?.toString() === targetSectionId.toString()
    ) {
      return res.status(400).json({ message: "Student is already in this batch and section." });
    }

    // Academic Retake Policy: Students cannot migrate backward into senior/older batches
    if (currentBatch?.name && targetBatch?.name) {
      const extractNum = (str) => {
        const m = String(str).match(/\d+/);
        return m ? parseInt(m[0], 10) : null;
      };
      const curNum = extractNum(currentBatch.name);
      const tgtNum = extractNum(targetBatch.name);
      if (curNum !== null && tgtNum !== null && tgtNum < curNum) {
        return res.status(400).json({
          message: `Cannot migrate backward to senior Batch ${targetBatch.name}. Academic retakes only allow migration to junior/subsequent batches (Batch ${curNum} or later).`,
        });
      }
    }

    // Determine actor identity safely (supporting local admin string "admin-local" and ObjectId)
    const isLocalAdmin = req.user?._id === "admin-local";
    const isValidId = req.user?._id && mongoose.Types.ObjectId.isValid(req.user._id);
    const migratedById = isValidId ? req.user._id : (isLocalAdmin ? "admin-local" : (req.user?._id || null));
    const migratedByName =
      req.user?.fullName ||
      req.user?.name ||
      (isLocalAdmin ? "System Admin" : "Administrator");

    // Record migration history while preserving all existing course outcomes & grades
    student.migrationHistory = student.migrationHistory || [];
    student.migrationHistory.push({
      fromBatchId: student.batchId || null,
      fromSectionId: student.sectionId || null,
      toBatchId: targetBatch._id,
      toSectionId: targetSection._id,
      fromBatchName: currentBatch?.name || "Unassigned",
      fromSectionName: currentSection?.sectionName || "Unassigned",
      toBatchName: targetBatch.name,
      toSectionName: targetSection.sectionName,
      reason: reason || "Semester Retake / Batch Migration",
      migratedAt: new Date(),
      migratedBy: migratedById,
      migratedByName: migratedByName,
    });

    student.batchId = targetBatch._id;
    student.sectionId = targetSection._id;
    student.status = "active";
    await student.save();

    // Log Migration Activity
    try {
      console.log(
        `[Student Migration] Migrated student ${student.studentName} (${student.studentId}) from Batch ${currentBatch?.name || "N/A"} (Sec ${currentSection?.sectionName || "N/A"}) to Batch ${targetBatch.name} (Sec ${targetSection.sectionName}) by ${migratedByName}. Reason: ${reason || "N/A"}`
      );
    } catch (err) {
      console.warn("Could not log activity:", err.message);
    }

    res.status(200).json({
      message: `Student successfully migrated to Batch ${targetBatch.name} (Section ${targetSection.sectionName}). All past coursework and CO-PO attainment history remain fully preserved.`,
      student,
    });
  } catch (error) {
    res.status(500).json({ message: "Error migrating student", error: error.message });
  }
});

// Undo / Revert Last Student Batch Migration
router.post("/students/:studentId/undo-migration", requireAuth, async (req, res) => {
  try {
    let student = await Student.findById(req.params.studentId);
    if (!student) {
      student = await Student.findOne({ studentId: req.params.studentId });
    }
    if (!student) {
      return res.status(404).json({ message: "Student not found." });
    }

    if (!student.migrationHistory || student.migrationHistory.length === 0) {
      return res.status(400).json({ message: "No migration history found for this student to undo." });
    }

    // Retrieve the last migration record
    const lastMigration = student.migrationHistory[student.migrationHistory.length - 1];

    if (!lastMigration.fromBatchId || !lastMigration.fromSectionId) {
      return res.status(400).json({
        message: "Cannot undo migration: Previous batch or section information is incomplete."
      });
    }

    // Verify previous batch and section still exist
    const [previousBatch, previousSection] = await Promise.all([
      Batch.findById(lastMigration.fromBatchId),
      Section.findOne({ _id: lastMigration.fromSectionId, batchId: lastMigration.fromBatchId }),
    ]);

    if (!previousBatch) {
      return res.status(400).json({
        message: `Cannot undo migration: Original Batch (${lastMigration.fromBatchName || "N/A"}) no longer exists.`
      });
    }
    if (!previousSection) {
      return res.status(400).json({
        message: `Cannot undo migration: Original Section (${lastMigration.fromSectionName || "N/A"}) no longer exists in Batch ${previousBatch.name}.`
      });
    }

    const currentBatchName = lastMigration.toBatchName || "Current Batch";
    const currentSectionName = lastMigration.toSectionName || "Current Section";
    const originalBatchName = previousBatch.name;
    const originalSectionName = previousSection.sectionName;

    // Pop the most recent migration entry
    student.migrationHistory.pop();

    // Restore batch and section
    student.batchId = previousBatch._id;
    student.sectionId = previousSection._id;
    student.status = "active";
    await student.save();

    console.log(
      `[Student Migration Undo] Student ${student.studentName} (${student.studentId}) restored from Batch ${currentBatchName} (${currentSectionName}) back to Batch ${originalBatchName} (${originalSectionName}) by ${req.user?.fullName || req.user?.name || req.user?._id}.`
    );

    res.status(200).json({
      message: `Migration successfully undone! Student ${student.studentName} (${student.studentId}) has been restored back to Batch ${originalBatchName} (Section ${originalSectionName}). All academic history remains fully intact.`,
      student,
      restoredBatch: { _id: previousBatch._id, name: previousBatch.name },
      restoredSection: { _id: previousSection._id, name: previousSection.sectionName },
    });
  } catch (error) {
    res.status(500).json({ message: "Error undoing student migration", error: error.message });
  }
});

// Delete student from section with smart preservation mode:
// mode: 'auto' (default: archives if past marks exist, purges if fresh) | 'archive' | 'purge'
router.delete("/batches/:batchId/sections/:sectionId/students/:studentId", requireAuth, async (req, res) => {
  try {
    const student = await Student.findOne({
      _id: req.params.studentId,
      batchId: req.params.batchId,
      sectionId: req.params.sectionId,
    });
    if (!student) {
      return res.status(404).json({ message: "Student not found in this section." });
    }

    const mode = req.query.mode || req.body?.mode || "auto";

    if (mode === "purge") {
      // Force permanent purge (removes student and all cascade records)
      await permanentlyDeleteStudent(student);
      return res.status(200).json({
        message: "Student and all associated records permanently purged from database.",
        action: "purged",
      });
    }

    if (mode === "archive") {
      // Archive: remove from active section while protecting past marks & attainments
      student.batchId = null;
      student.sectionId = null;
      student.status = "archived";
      await student.save();
      return res.status(200).json({
        message: "Student removed from active section. Historical academic records and CO-PO attainments have been safely preserved.",
        action: "archived",
      });
    }

    // mode === 'auto'
    const hasMarks = await StudentMarks.exists({ student: student._id });
    if (hasMarks) {
      // Protect teacher CO-PO calculations: archive instead of corrupting historical data
      student.batchId = null;
      student.sectionId = null;
      student.status = "archived";
      await student.save();
      return res.status(200).json({
        message: "Student removed from active section. Historical course marks and CO-PO attainments are preserved.",
        action: "archived",
      });
    } else {
      // No academic history: safely purge to prevent junk accumulation
      await permanentlyDeleteStudent(student);
      return res.status(200).json({
        message: "Student permanently deleted from database (no historical coursework found).",
        action: "purged",
      });
    }
  } catch (error) {
    res.status(500).json({ message: "Error deleting student", error: error.message });
  }
});

// Bulk delete students from section with smart preservation mode
router.post("/batches/:batchId/sections/:sectionId/students/bulk-delete", requireAuth, async (req, res) => {
  try {
    const { studentIds, mode = "auto" } = req.body;
    if (!Array.isArray(studentIds) || studentIds.length === 0) {
      return res.status(400).json({ message: "No student IDs provided for deletion." });
    }

    const students = await Student.find({
      _id: { $in: studentIds },
      batchId: req.params.batchId,
      sectionId: req.params.sectionId,
    });

    if (students.length === 0) {
      return res.status(404).json({ message: "No matching students found in this section." });
    }

    let archivedCount = 0;
    let purgedCount = 0;

    if (mode === "purge") {
      purgedCount = await permanentlyDeleteStudents(students);
    } else if (mode === "archive") {
      const objIds = students.map((s) => s._id);
      await Student.updateMany(
        { _id: { $in: objIds } },
        { $set: { batchId: null, sectionId: null, status: "archived" } }
      );
      archivedCount = students.length;
    } else {
      // Auto mode: partition into with marks vs without marks
      const studentObjIds = students.map((s) => s._id);
      const studentsWithMarksRaw = await StudentMarks.distinct("student", {
        student: { $in: studentObjIds },
      });
      const studentsWithMarksSet = new Set(studentsWithMarksRaw.map((id) => id.toString()));

      const toArchive = [];
      const toPurge = [];

      for (const st of students) {
        if (studentsWithMarksSet.has(st._id.toString())) {
          toArchive.push(st._id);
        } else {
          toPurge.push(st);
        }
      }

      if (toArchive.length > 0) {
        await Student.updateMany(
          { _id: { $in: toArchive } },
          { $set: { batchId: null, sectionId: null, status: "archived" } }
        );
        archivedCount = toArchive.length;
      }

      if (toPurge.length > 0) {
        purgedCount = await permanentlyDeleteStudents(toPurge);
      }
    }

    res.status(200).json({
      message: `Operation complete. ${purgedCount} student(s) purged, ${archivedCount} student(s) archived with historical marks preserved.`,
      purgedCount,
      archivedCount,
    });
  } catch (error) {
    res.status(500).json({ message: "Error bulk deleting students", error: error.message });
  }
});

// Clean up any orphaned students in the database
router.post("/students/cleanup-orphans", requireAuth, async (req, res) => {
  try {
    const orphans = await Student.find({
      $or: [
        { batchId: null },
        { batchId: { $exists: false } },
      ],
      status: { $ne: "archived" }, // Do not purge intentional archived students
    });
    const deletedCount = await permanentlyDeleteStudents(orphans);
    res.status(200).json({
      message: `Cleaned up ${deletedCount} orphaned junk student(s) from database.`,
      deletedCount,
    });
  } catch (error) {
    res.status(500).json({ message: "Error cleaning up orphan students", error: error.message });
  }
});

// Legacy Batch students routes (updated to query batchId field)
router.get("/batches/:batchId/students", requireAuth, async (req, res) => {
  try {
    const students = await Student.find({ batchId: req.params.batchId }).sort({
      studentId: 1,
    });
    res.status(200).json({ students });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error fetching batch students", error: error.message });
  }
});

router.post("/batches/:batchId/students", requireAuth, async (req, res) => {
  try {
    const { studentId, name } = req.body;
    if (!studentId || !name) {
      return res
        .status(400)
        .json({ message: "Student ID and name are required." });
    }

    const batch = await Batch.findById(req.params.batchId);
    if (!batch) {
      return res.status(404).json({ message: "Batch not found." });
    }

    let student = await Student.findOne({ studentId: studentId.trim() });
    if (!student) {
      student = await Student.create({
        studentId: studentId.trim(),
        studentName: name.trim(),
        batchId: batch._id,
      });
    } else {
      student.studentName = name.trim();
      student.batchId = batch._id;
      await student.save();
    }

    res
      .status(201)
      .json({ message: "Student added to batch successfully.", student });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error adding student to batch", error: error.message });
  }
});

router.put(
  "/batches/:batchId/students/:studentId",
  requireAuth,
  async (req, res) => {
    try {
      const { name, studentId } = req.body;

      if (studentId) {
        const tempId = studentId.trim();
        const existingStudent = await Student.findOne({ studentId: tempId });
        if (existingStudent && existingStudent._id.toString() !== req.params.studentId) {
          return res
            .status(400)
            .json({ message: "Student ID is already taken by another student." });
        }
      }

      const updateData = {};
      if (name !== undefined) updateData.studentName = name.trim();
      if (studentId !== undefined) updateData.studentId = studentId.trim();

      const student = await Student.findOneAndUpdate(
        { _id: req.params.studentId, batchId: req.params.batchId },
        updateData,
        { returnDocument: 'after' },
      );

      if (!student) {
        return res
          .status(404)
          .json({ message: "Student not found in this batch." });
      }

      res
        .status(200)
        .json({ message: "Student updated successfully.", student });
    } catch (error) {
      res
        .status(500)
        .json({ message: "Error updating student", error: error.message });
    }
  },
);

router.delete(
  "/batches/:batchId/students/:studentId",
  requireAuth,
  async (req, res) => {
    try {
      const student = await Student.findOne({
        _id: req.params.studentId,
        batchId: req.params.batchId,
      });
      if (!student) {
        return res
          .status(404)
          .json({ message: "Student not found in this batch." });
      }

      await permanentlyDeleteStudent(student);

      res
        .status(200)
        .json({ message: "Student deleted permanently from database." });
    } catch (error) {
      res.status(500).json({
        message: "Error deleting student from batch",
        error: error.message,
      });
    }
  },
);

router.post("/batches/:batchId/students/bulk-delete", requireAuth, async (req, res) => {
  try {
    const { studentIds } = req.body;
    if (!Array.isArray(studentIds) || studentIds.length === 0) {
      return res.status(400).json({ message: "No student IDs provided for deletion." });
    }

    const students = await Student.find({
      _id: { $in: studentIds },
      batchId: req.params.batchId,
    });

    if (students.length === 0) {
      return res.status(404).json({ message: "No matching students found in this batch." });
    }

    const deletedCount = await permanentlyDeleteStudents(students);
    res.status(200).json({
      message: `Successfully deleted ${deletedCount} student(s) permanently from database.`,
      deletedCount,
    });
  } catch (error) {
    res.status(500).json({ message: "Error bulk deleting batch students", error: error.message });
  }
});

// ==========================================
// COURSE OFFERING ROUTES
// ==========================================

// Get offerings for logged in teacher or all for admin
router.get("/course-offerings", requireAuth, async (req, res) => {
  try {
    const filter = req.user.role === "admin" ? {} : { teacher: req.user._id };
    const offerings = await CourseOffering.find(filter)
      .populate("course")
      .populate("batch")
      .populate("semester")
      .populate("teacher", "fullName email designation")
      .sort({ createdAt: -1 });
    res.status(200).json({ offerings });
  } catch (error) {
    res.status(500).json({
      message: "Error fetching course offerings",
      error: error.message,
    });
  }
});

// Get offering detail
router.get("/course-offerings/:id", requireAuth, async (req, res) => {
  try {
    const offering = await CourseOffering.findById(req.params.id)
      .populate("course")
      .populate("batch")
      .populate("semester")
      .populate("teacher", "fullName email designation");
    if (!offering) {
      return res.status(404).json({ message: "Course offering not found." });
    }
    res.status(200).json({ offering });
  } catch (error) {
    res.status(500).json({
      message: "Error fetching course offering",
      error: error.message,
    });
  }
});

// Create course offering
router.post("/course-offerings", requireAuth, async (req, res) => {
  try {
    const payload = req.body || {};
    const {
      courseId,
      semesterId,
      section,
      batchId,
      teacherId,
      academicYear,
      course,
      batch,
      teacher,
      semester,
      year,
    } = payload;

    const selectedCourse = courseId || course;
    const selectedBatch = batchId || batch;
    const selectedTeacher =
      teacherId || teacher || (req.user.role === "admin" ? null : req.user._id);
    const selectedSemester = semesterId || semester;
    const selectedSection = section?.trim();
    let selectedAcademicYear = academicYear ?? year;

    if (!selectedCourse) {
      return res.status(400).json({ message: "Course is required." });
    }

    if (!selectedSemester) {
      return res.status(400).json({ message: "Session is required." });
    }

    if (!selectedSection) {
      return res.status(400).json({ message: "Section is required." });
    }

    const courseDoc = await Course.findById(selectedCourse);
    if (!courseDoc) {
      return res.status(404).json({ message: "Course not found." });
    }

    const semesterDoc = await AcademicSession.findById(selectedSemester);
    if (!semesterDoc) {
      return res.status(404).json({ message: "Academic session not found." });
    }

    if (!selectedAcademicYear && semesterDoc) {
      selectedAcademicYear = semesterDoc.academicYear;
    }

    if (!selectedAcademicYear) {
      return res.status(400).json({ message: "Academic year is required." });
    }

    const isAdminOffering = req.user.role === "admin";

    if (isAdminOffering) {
      if (!selectedBatch) {
        return res.status(400).json({ message: "Batch is required." });
      }

      if (!selectedTeacher) {
        return res.status(400).json({ message: "Teacher is required." });
      }

      const teacherDoc = await User.findById(selectedTeacher);
      if (!teacherDoc) {
        return res.status(404).json({ message: "Teacher not found." });
      }

      const batchDoc = await Batch.findById(selectedBatch);
      if (!batchDoc) {
        return res.status(404).json({ message: "Batch not found." });
      }

      const existing = await CourseOffering.findOne({
        course: selectedCourse,
        batch: selectedBatch,
        semester: selectedSemester,
        section: selectedSection,
      });

      if (existing) {
        return res.status(400).json({
          message: "A course offering for this course, batch, section, and session already exists.",
        });
      }

      const newOffering = await CourseOffering.create({
        course: selectedCourse,
        batch: selectedBatch,
        teacher: selectedTeacher,
        semester: selectedSemester,
        section: selectedSection,
        academicYear: parseInt(selectedAcademicYear, 10),
        coPoMapping: courseDoc.coPoMapping || {},
      });

      await ensureSisterMidFinalInheritance(newOffering._id);

      const populated = await CourseOffering.findById(newOffering._id)
        .populate("course")
        .populate("batch")
        .populate("semester")
        .populate("teacher", "fullName email designation");
      return res.status(201).json({
        message: "Course offering created successfully.",
        offering: populated,
      });
    }

    const existing = await CourseOffering.findOne({
      course: selectedCourse,
      semester: selectedSemester,
      section: selectedSection,
    });

    if (existing) {
      if (existing.teacher && existing.teacher.toString() !== req.user._id.toString()) {
        return res.status(400).json({
          message: "This course section is already assigned to another instructor for this session.",
        });
      }
      const populated = await CourseOffering.findById(existing._id)
        .populate("course")
        .populate("semester");
      return res.status(200).json({
        message: "Course offering already exists.",
        offering: populated,
      });
    }

    const newOffering = await CourseOffering.create({
      course: selectedCourse,
      semester: selectedSemester,
      section: selectedSection,
      teacher: req.user._id,
      academicYear: selectedAcademicYear ? parseInt(selectedAcademicYear, 10) : undefined,
      coPoMapping: courseDoc.coPoMapping || {},
    });

    const populated = await CourseOffering.findById(newOffering._id)
      .populate("course")
      .populate("semester");

    return res.status(201).json({
      message: "Course offering created successfully.",
      offering: populated,
    });
  } catch (error) {
    console.error("Error in POST /course-offerings:", error);
    res.status(500).json({
      message: "Error creating course offering",
      error: error.message,
    });
  }
});

// Update course offering
router.put("/course-offerings/:id", requireAuth, async (req, res) => {
  try {
    const offering = await CourseOffering.findById(req.params.id);
    if (!offering) {
      return res.status(404).json({ message: "Course offering not found." });
    }

    if (req.user.role !== "admin" && offering.teacher?.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Unauthorized to update this course offering." });
    }

    const payload = req.body || {};
    const {
      courseId,
      semesterId,
      section,
      batchId,
      teacherId,
      academicYear,
      course,
      batch,
      teacher,
      semester,
      year,
    } = payload;

    const selectedCourse = courseId || course || offering.course;
    const selectedSemester = semesterId || semester || offering.semester;
    const selectedSection = (section !== undefined ? section : offering.section)?.trim();
    let selectedAcademicYear = academicYear ?? year;

    if (!selectedCourse) {
      return res.status(400).json({ message: "Course is required." });
    }
    if (!selectedSemester) {
      return res.status(400).json({ message: "Session is required." });
    }
    if (!selectedSection) {
      return res.status(400).json({ message: "Section is required." });
    }

    const courseDoc = await Course.findById(selectedCourse);
    if (!courseDoc) {
      return res.status(404).json({ message: "Course not found." });
    }

    const semesterDoc = await AcademicSession.findById(selectedSemester);
    if (!semesterDoc) {
      return res.status(404).json({ message: "Academic session not found." });
    }

    if (!selectedAcademicYear) {
      selectedAcademicYear = semesterDoc.academicYear || offering.academicYear;
    }

    if (req.user.role === "admin") {
      const selectedBatch = batchId || batch || offering.batch;
      const selectedTeacher = teacherId || teacher;

      if (!selectedBatch) {
        return res.status(400).json({ message: "Batch is required." });
      }

      const batchDoc = await Batch.findById(selectedBatch);
      if (!batchDoc) {
        return res.status(404).json({ message: "Batch not found." });
      }

      // Check if trying to change the assigned instructor via general edit
      const currentTeacherId = (offering.teacher?._id || offering.teacher)?.toString();
      if (selectedTeacher && currentTeacherId && selectedTeacher.toString() !== currentTeacherId) {
        return res.status(400).json({
          message:
            "Changing the assigned instructor is not permitted via general edit. Please use the dedicated 'Replace Instructor' feature to safely transfer course ownership.",
        });
      }

      offering.batch = selectedBatch;
    }

    const duplicateCheck = await CourseOffering.findOne({
      _id: { $ne: req.params.id },
      course: selectedCourse,
      batch: offering.batch,
      semester: selectedSemester,
      section: selectedSection,
    });

    if (duplicateCheck) {
      return res.status(400).json({
        message: "Another course offering for this course, batch, section, and session already exists.",
      });
    }

    offering.course = selectedCourse;
    offering.semester = selectedSemester;
    offering.section = selectedSection;
    offering.academicYear = selectedAcademicYear ? parseInt(selectedAcademicYear, 10) : offering.academicYear;

    await offering.save();

    const populated = await CourseOffering.findById(offering._id)
      .populate("course")
      .populate("batch")
      .populate("semester")
      .populate("teacher", "fullName email designation");

    res.status(200).json({
      message: "Course offering updated successfully.",
      offering: populated,
    });
  } catch (error) {
    console.error("Error in PUT /course-offerings/:id:", error);
    res.status(500).json({
      message: "Error updating course offering",
      error: error.message,
    });
  }
});

// Replace / Reassign instructor for an existing course offering
router.put("/course-offerings/:id/replace-teacher", requireAuth, async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Only administrators can replace course offering instructors." });
    }

    const { newTeacherId, reason } = req.body || {};
    if (!newTeacherId) {
      return res.status(400).json({ message: "New instructor selection is required." });
    }

    const offering = await CourseOffering.findById(req.params.id)
      .populate("course")
      .populate("batch")
      .populate("semester")
      .populate("teacher", "fullName email designation");

    if (!offering) {
      return res.status(404).json({ message: "Course offering not found." });
    }

    if (offering.semester && offering.semester.status !== "active") {
      return res.status(400).json({
        message: "Cannot replace instructor for a course offering in a completed or inactive academic session.",
      });
    }

    const currentTeacherId = offering.teacher?._id?.toString() || offering.teacher?.toString();
    if (currentTeacherId && currentTeacherId === newTeacherId.toString()) {
      return res.status(400).json({
        message: "The selected instructor is already the assigned teacher for this course offering.",
      });
    }

    const newTeacherDoc = await User.findById(newTeacherId);
    if (!newTeacherDoc) {
      return res.status(404).json({ message: "Selected new instructor was not found in the system." });
    }

    const oldTeacherName = offering.teacher?.fullName || "Unassigned";
    const oldTeacherId = offering.teacher?._id;

    // Update the assigned teacher on the course offering
    offering.teacher = newTeacherId;
    await offering.save();

    // Log this important transfer event in RecentActivity
    try {
      await logActivity(
        offering._id,
        newTeacherId,
        "INSTRUCTOR_REPLACED",
        `Instructor reassigned from ${oldTeacherName} to ${newTeacherDoc.fullName}${reason ? ` (Reason: ${reason.trim()})` : ""}. All student marks and assessment records preserved.`
      );
    } catch (logErr) {
      console.warn("Failed to log activity for instructor replacement:", logErr);
    }

    // If there are pending CO-PO requests for this teacher & course, transfer ownership to new teacher
    if (oldTeacherId && offering.course?._id) {
      try {
        await COPORequest.updateMany(
          {
            course: offering.course._id,
            teacher: oldTeacherId,
            status: "pending",
          },
          {
            $set: { teacher: newTeacherId },
          }
        );
      } catch (reqErr) {
        console.warn("Failed to transfer pending CO-PO requests:", reqErr);
      }
    }

    const populated = await CourseOffering.findById(offering._id)
      .populate("course")
      .populate("batch")
      .populate("semester")
      .populate("teacher", "fullName email designation");

    res.status(200).json({
      message: `Course offering successfully transferred to ${newTeacherDoc.fullName}. All assessment records, marks, and student data are preserved.`,
      offering: populated,
    });
  } catch (error) {
    console.error("Error in PUT /course-offerings/:id/replace-teacher:", error);
    res.status(500).json({
      message: "Error replacing instructor for course offering",
      error: error.message,
    });
  }
});

// Delete course offering
router.delete("/course-offerings/:id", requireAuth, async (req, res) => {
  try {
    const offering = await CourseOffering.findById(req.params.id);
    if (!offering) {
      return res.status(404).json({ message: "Course offering not found." });
    }

    if (req.user.role !== "admin" && offering.teacher?.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Unauthorized to delete this course offering." });
    }

    await Enrollment.deleteMany({ courseOffering: offering._id });
    await Assessment.deleteMany({ courseOffering: offering._id });
    await StudentMarks.deleteMany({ courseOffering: offering._id });
    await QuestionMetadata.deleteMany({ courseOffering: offering._id });
    await COAttainment.deleteMany({ courseOffering: offering._id });
    await POAttainment.deleteMany({ courseOffering: offering._id });

    await CourseOffering.findByIdAndDelete(offering._id);

    // Auto-recalculate student longitudinal PO attainments so deleted course contribution is subtracted
    syncAllStudentsLongitudinalPO(60).catch(err => console.error("PO sync after course offering delete error:", err));

    res.status(200).json({ message: "Course offering deleted successfully." });
  } catch (error) {
    console.error("Error in DELETE /course-offerings/:id:", error);
    res.status(500).json({
      message: "Error deleting course offering",
      error: error.message,
    });
  }
});

// Update CO-PO Mapping
router.put(
  "/course-offerings/:id/copomapping",
  requireAuth,
  async (req, res) => {
    try {
      const { coPoMapping } = req.body;
      const offering = await CourseOffering.findOneAndUpdate(
        { _id: req.params.id, teacher: req.user._id },
        { coPoMapping },
        { returnDocument: 'after' },
      );
      if (!offering) {
        return res
          .status(404)
          .json({ message: "Course offering not found or unauthorized." });
      }
      await logActivity(req.params.id, req.user._id, 'CO-PO Mapping Updated', `Updated CO-PO mapping matrix`)
      res
        .status(200)
        .json({ message: "CO-PO Mapping updated successfully.", offering });
    } catch (error) {
      res.status(500).json({
        message: "Error updating CO-PO mapping",
        error: error.message,
      });
    }
  },
);

// Update KPI
router.put("/course-offerings/:id/kpi", requireAuth, async (req, res) => {
  try {
    const { targetPassMarks, kpiCO, kpiPO } = req.body;
    let offering = await CourseOffering.findById(req.params.id);
    if (!offering) {
      return res
        .status(404)
        .json({ message: "Course offering not found." });
    }

    if (targetPassMarks !== undefined) offering.targetPassMarks = targetPassMarks;
    if (kpiCO !== undefined) offering.kpiCO = kpiCO;
    if (kpiPO !== undefined) offering.kpiPO = kpiPO;
    await offering.save();

    // Automatically recalculate CO and PO attainments with updated thresholds
    await recalculateAttainments(req.params.id);

    await logActivity(req.params.id, req.user._id, 'KPI Config Updated', `Updated KPI config targets: Pass Marks ${targetPassMarks}%, CO KPI ${kpiCO}%, PO KPI ${kpiPO}%`);
    res
      .status(200)
      .json({ message: "KPI configuration updated successfully.", offering });
  } catch (error) {
    res.status(500).json({
      message: "Error updating KPI configuration",
      error: error.message,
    });
  }
});

// ==========================================
// STUDENT & ENROLLMENT ROUTES
// ==========================================

// Get enrolled students
router.get("/course-offerings/:id/students", requireAuth, async (req, res) => {
  try {
    const offering = await CourseOffering.findById(req.params.id);
    const sectionDoc = offering && offering.batch
      ? await Section.findOne({ batchId: offering.batch._id || offering.batch, sectionName: offering.section })
      : null;
    const sectionId = sectionDoc ? sectionDoc._id : null;

    const enrollments = await Enrollment.find({
      courseOffering: req.params.id,
    }).populate({ path: 'student', populate: [{ path: 'batchId' }, { path: 'sectionId' }] });
    const students = enrollments
      .filter((e) => isStudentInSection(e, sectionId))
      .map((e) => ({
        _id: e.student._id,
        id: e.student.studentId,
        name: e.student.name,
        enrollmentType: e.enrollmentType || 'regular',
        originalBatch: e.enrollmentType === 'retake' ? (e.student.batchId?.name || '') : '',
      }));
    res.status(200).json({ students });
  } catch (error) {
    console.error("Error fetching enrolled students:", error.message);
    res.status(500).json({
      message: "Error fetching enrolled students",
      error: error.message,
    });
  }
});

// Add manual student and enroll
router.post("/course-offerings/:id/students", requireAuth, async (req, res) => {
  try {
    const { studentId, name } = req.body;
    if (!studentId || !name) {
      return res
        .status(400)
        .json({ message: "Student ID and Name are required." });
    }

    const offering = await CourseOffering.findById(req.params.id);
    if (!offering) {
      return res.status(404).json({ message: "Course offering not found." });
    }

    const sectionDoc = offering.batch
      ? await Section.findOne({ batchId: offering.batch, sectionName: offering.section })
      : null;

    const cleanId = studentId.trim();
    let student = await Student.findOne({ studentId: cleanId });
    if (!student) {
      student = await Student.create({
        studentId: cleanId,
        studentName: name.trim(),
        batchId: offering.batch,
        sectionId: sectionDoc ? sectionDoc._id : null
      });
    } else {
      // update name if changed
      student.studentName = name.trim();
      if (!student.batchId) student.batchId = offering.batch;
      if (!student.sectionId && sectionDoc) student.sectionId = sectionDoc._id;
      await student.save();
    }

    // Enroll
    let enrollment = await Enrollment.findOne({
      student: student._id,
      courseOffering: req.params.id,
    });
    if (!enrollment) {
      enrollment = await Enrollment.create({
        student: student._id,
        courseOffering: req.params.id,
      });
    }

    res.status(201).json({
      message: "Student enrolled successfully.",
      student: { _id: student._id, id: student.studentId, name: student.name },
    });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error enrolling student", error: error.message });
  }
});

// ======================== RETAKE STUDENT MANAGEMENT ========================

// List retake students for an offering
router.get("/offerings/:offeringId/retake-students", requireAuth, async (req, res) => {
  try {
    const enrollments = await Enrollment.find({
      courseOffering: req.params.offeringId,
      enrollmentType: 'retake'
    }).populate({ path: 'student', populate: [{ path: 'batchId' }, { path: 'sectionId' }] });

    const students = enrollments
      .filter(e => e.student)
      .map(e => ({
        _id: e.student._id,
        studentId: e.student.studentId,
        name: e.student.name,
        originalBatch: e.student.batchId?.name || '',
        originalSection: e.student.sectionId?.sectionName || '',
        enrolledAt: e.createdAt
      }))
      .sort((a, b) => {
        return String(a.studentId || '').localeCompare(String(b.studentId || ''));
      });

    res.status(200).json({ students });
  } catch (error) {
    console.error('Error fetching retake students:', error.message);
    res.status(500).json({ message: 'Error fetching retake students', error: error.message });
  }
});

// Enroll a student as retake
router.post("/offerings/:offeringId/retake-students", requireAuth, async (req, res) => {
  try {
    const { studentId } = req.body; // Student ObjectId
    if (!studentId) {
      return res.status(400).json({ message: 'Student ID is required.' });
    }

    const offering = await CourseOffering.findById(req.params.offeringId).populate('course').populate('batch');
    if (!offering) {
      return res.status(404).json({ message: 'Course offering not found.' });
    }

    const student = await Student.findById(studentId).populate('batchId');
    if (!student) {
      return res.status(404).json({ message: 'Student not found.' });
    }

    // Check if already enrolled
    const existing = await Enrollment.findOne({
      student: studentId,
      courseOffering: req.params.offeringId
    });
    if (existing) {
      return res.status(409).json({ message: 'Student is already enrolled in this course offering.' });
    }

    const enrollment = await Enrollment.create({
      student: studentId,
      courseOffering: req.params.offeringId,
      enrollmentType: 'retake'
    });

    // Log activity
    try {
      await logActivity({
        type: 'retake_enrollment',
        title: 'Retake Student Enrolled',
        description: `${student.studentId} (${student.studentName}) enrolled as retake in ${offering.course?.courseCode || 'N/A'}`,
        courseOffering: req.params.offeringId,
        user: req.user._id
      });
    } catch (logErr) {
      console.error('Activity log error:', logErr.message);
    }

    res.status(201).json({
      message: 'Retake student enrolled successfully.',
      enrollment: {
        _id: enrollment._id,
        studentId: student.studentId,
        name: student.studentName,
        originalBatch: student.batchId?.name || ''
      }
    });
  } catch (error) {
    console.error('Error enrolling retake student:', error.message);
    res.status(500).json({ message: 'Error enrolling retake student', error: error.message });
  }
});

// Remove a retake enrollment
router.delete("/offerings/:offeringId/retake-students/:studentId", requireAuth, async (req, res) => {
  try {
    const result = await Enrollment.deleteOne({
      student: req.params.studentId,
      courseOffering: req.params.offeringId,
      enrollmentType: 'retake'
    });

    if (result.deletedCount === 0) {
      return res.status(404).json({ message: 'Retake enrollment not found.' });
    }

    res.status(200).json({ message: 'Retake enrollment removed successfully.' });
  } catch (error) {
    console.error('Error removing retake student:', error.message);
    res.status(500).json({ message: 'Error removing retake student', error: error.message });
  }
});

// Get retake candidates (students from a batch/section NOT yet enrolled)
router.get("/offerings/:offeringId/retake-candidates", requireAuth, async (req, res) => {
  try {
    const { batchId, sectionId } = req.query;
    if (!batchId) {
      return res.status(400).json({ message: 'batchId query parameter is required.' });
    }

    const query = { batchId };
    if (sectionId) {
      query.sectionId = sectionId;
    }

    const studentsInBatch = await Student.find(query).sort({ studentId: 1 });

    // Get already enrolled student IDs
    const existingEnrollments = await Enrollment.find({ courseOffering: req.params.offeringId });
    const enrolledStudentIds = new Set(existingEnrollments.map(e => e.student.toString()));

    const candidates = studentsInBatch
      .filter(s => !enrolledStudentIds.has(s._id.toString()))
      .map(s => ({
        _id: s._id,
        studentId: s.studentId,
        name: s.studentName
      }));

    res.status(200).json({ candidates });
  } catch (error) {
    console.error('Error fetching retake candidates:', error.message);
    res.status(500).json({ message: 'Error fetching retake candidates', error: error.message });
  }
});

// Bulk import/enroll students
router.post(
  "/course-offerings/:id/students/import",
  requireAuth,
  async (req, res) => {
    try {
      const { students } = req.body; // array of { id, name }
      if (!Array.isArray(students) || students.length === 0) {
        return res.status(400).json({ message: "Students list is required." });
      }

      const offering = await CourseOffering.findById(req.params.id);
      if (!offering) {
        return res.status(404).json({ message: "Course offering not found." });
      }
      const sectionDoc = offering.batch
        ? await Section.findOne({ batchId: offering.batch, sectionName: offering.section })
        : null;

      const enrolledStudents = [];
      const errors = [];

      for (const item of students) {
        try {
          if (!item.id || !item.name) {
            errors.push(`Skipped: Student must have both id and name`);
            continue;
          }
          const cleanId = String(item.id).trim();
          const cleanName = String(item.name).trim();

          let student = await Student.findOne({ studentId: cleanId });
          if (!student) {
            student = await Student.create({
              studentId: cleanId,
              studentName: cleanName,
              batchId: offering.batch,
              sectionId: sectionDoc ? sectionDoc._id : null
            });
          } else {
            student.studentName = cleanName;
            if (!student.batchId) student.batchId = offering.batch;
            if (!student.sectionId && sectionDoc) student.sectionId = sectionDoc._id;
            await student.save();
          }

          let enrollment = await Enrollment.findOne({
            student: student._id,
            courseOffering: req.params.id,
          });
          if (!enrollment) {
            await Enrollment.create({
              student: student._id,
              courseOffering: req.params.id,
            });
          }

          enrolledStudents.push({
            _id: student._id,
            id: student.studentId,
            name: student.name,
          });
        } catch (itemError) {
          console.error(
            "Error importing individual student:",
            itemError.message,
          );
          errors.push(`Student ${item.id}: ${itemError.message}`);
        }
      }

      if (enrolledStudents.length === 0) {
        return res
          .status(400)
          .json({ message: "No students could be imported.", errors });
      }

      res.status(200).json({
        message: `${enrolledStudents.length} students enrolled successfully.`,
        students: enrolledStudents,
        ...(errors.length > 0 && { warnings: errors }),
      });
    } catch (error) {
      console.error("Error importing students:", error.message);
      res
        .status(500)
        .json({ message: "Error importing students", error: error.message });
    }
  },
);

// ==========================================
// ASSESSMENT ROUTES
// ==========================================

// Get assessments grouped by type
router.get(
  "/course-offerings/:id/assessments",
  requireAuth,
  async (req, res) => {
    try {
      await ensureSisterMidFinalInheritance(req.params.id);

      const dbAssessments = await Assessment.find({
        courseOffering: req.params.id,
      });

      // Group assessments by type
      const assessments = {
        cts: [],
        midTerm: [],
        final: [],
        assignments: [],
        attendance: null,
        performance: null,
        presentation: null,
        participation: null,
        projectReport: null,
      };

      dbAssessments.forEach((a) => {
        const isExtra = Boolean(a.isExtraCT || (a.name && a.name.toLowerCase().startsWith('extra ct')));
        let parentName = a.parentCTName || '';
        if (isExtra && !parentName && a.name) {
          const match = a.name.match(/\(([^)]+)\)/);
          if (match && match[1]) {
            parentName = match[1].replace(/^for\s+/i, '');
          }
        }

        const item = {
          _id: a._id,
          name: a.name,
          maxMarks: a.maxMarks,
          co: a.co,
          type: a.type,
          numQuestions: a.numQuestions,
          examDuration: a.examDuration,
          status: a.status,
          deadline: a.deadline,
          isExtraCT: isExtra,
          parentCTName: parentName,
          parentCTId: a.parentCTId,
          createdAt: a.createdAt || (a._id && typeof a._id.getTimestamp === 'function' ? a._id.getTimestamp() : new Date())
        };
        if (["cts", "midTerm", "final", "assignments"].includes(a.type)) {
          assessments[a.type].push(item);
        } else {
          assessments[a.type] = item;
        }
      });

      // If special assessments don't exist, we send defaults (or frontend can handle it)
      if (!assessments.attendance)
        assessments.attendance = { maxMarks: 10, co: "" };
      if (!assessments.performance)
        assessments.performance = { maxMarks: 10, co: "" };
      if (!assessments.presentation)
        assessments.presentation = { maxMarks: 10, co: "" };
      if (!assessments.participation)
        assessments.participation = { maxMarks: 10, co: "" };
      if (!assessments.projectReport)
        assessments.projectReport = { maxMarks: 10, co: "" };

      res.status(200).json({ assessments });
    } catch (error) {
      res
        .status(500)
        .json({ message: "Error fetching assessments", error: error.message });
    }
  },
);

// Save assessments (bulk update)
router.post(
  "/course-offerings/:id/assessments",
  requireAuth,
  async (req, res) => {
    try {
      const { assessments } = req.body; // structured assessments object
      if (!assessments) {
        return res
          .status(400)
          .json({ message: "Assessments configuration is required." });
      }

      const courseOfferingId = req.params.id;

      // We will save all assessments into the Assessment collection.
      // To do this reliably, we can delete the current assessments and recreate them,
      // but wait! If we delete assessments, we need to map old assessment IDs or names to preserve marks.
      // Let's write a reconciliation logic:
      // Fetch existing assessments first.
      const existingAssessments = await Assessment.find({
        courseOffering: courseOfferingId,
      });
      const existingMap = new Map(
        existingAssessments.map((a) => [`${a.type}_${a.name}`, a]),
      );

      const newAssessmentsToSave = [];

      // Parse arrays
      const types = ["cts", "midTerm", "final", "assignments"];
      types.forEach((t) => {
        if (Array.isArray(assessments[t])) {
          assessments[t].forEach((a) => {
            if (a.name) {
              newAssessmentsToSave.push({
                type: t,
                name: a.name.trim(),
                maxMarks: parseFloat(a.maxMarks) || 0,
                co: a.co ? a.co.trim() : "",
                deadline: a.deadline || ""
              });
            }
          });
        }
      });

      // Parse singular special assessments
      const specials = ["attendance", "performance", "presentation"];
      specials.forEach((s) => {
        if (assessments[s]) {
          newAssessmentsToSave.push({
            type: s,
            name: s.charAt(0).toUpperCase() + s.slice(1), // e.g. Attendance, Performance, Presentation
            maxMarks: parseFloat(assessments[s].maxMarks) || 0,
            co: assessments[s].co ? assessments[s].co.trim() : "",
            deadline: assessments[s].deadline || ""
          });
        }
      });

      const savedAssessments = [];
      const keepKeys = new Set();

      for (const item of newAssessmentsToSave) {
        const key = `${item.type}_${item.name}`;
        keepKeys.add(key);

        const existing = existingMap.get(key);
        if (existing) {
          // Update
          existing.maxMarks = item.maxMarks;
          existing.co = item.co;
          existing.deadline = item.deadline;
          await existing.save();
          savedAssessments.push(existing);
        } else {
          // Create
          const created = await Assessment.create({
            courseOffering: courseOfferingId,
            type: item.type,
            name: item.name,
            maxMarks: item.maxMarks,
            co: item.co,
            deadline: item.deadline
          });
          savedAssessments.push(created);
        }
      }

      // Delete assessments that were removed
      for (const [key, existing] of existingMap.entries()) {
        if (!keepKeys.has(key)) {
          // Remove associated marks first
          await Marks.deleteMany({ assessment: existing._id });
          // Delete assessment
          await Assessment.deleteOne({ _id: existing._id });
        }
      }

      // Respond with reconstructed object
      const finalAssessments = {
        cts: [],
        midTerm: [],
        final: [],
        assignments: [],
        attendance: null,
        performance: null,
        presentation: null,
        participation: null,
        projectReport: null,
      };

      savedAssessments.forEach((a) => {
        const item = {
          _id: a._id,
          name: a.name,
          maxMarks: a.maxMarks,
          co: a.co,
          deadline: a.deadline
        };
        if (types.includes(a.type)) {
          finalAssessments[a.type].push(item);
        } else {
          finalAssessments[a.type] = item;
        }
      });

      res.status(200).json({
        message: "Assessments updated successfully.",
        assessments: finalAssessments,
      });
    } catch (error) {
      res
        .status(500)
        .json({ message: "Error saving assessments", error: error.message });
    }
  },
);

// Get marks for offering
router.get("/course-offerings/:id/marks", requireAuth, async (req, res) => {
  try {
    const courseOfferingId = req.params.id;

    const offering = await CourseOffering.findById(courseOfferingId);
    const sectionDoc = offering && offering.batch
      ? await Section.findOne({ batchId: offering.batch._id || offering.batch, sectionName: offering.section })
      : null;
    const sectionId = sectionDoc ? sectionDoc._id : null;

    // Fetch all enrollments to get student list
    const enrollments = await Enrollment.find({
      courseOffering: courseOfferingId,
    }).populate({ path: 'student', populate: [{ path: 'batchId' }, { path: 'sectionId' }] });
    const validEnrollments = enrollments.filter(
      (e) => isStudentInSection(e, sectionId)
    );

    const studentMap = new Map(
      validEnrollments.map((e) => [e.student._id.toString(), e.student.studentId]),
    );

    // Fetch all assessments for this offering
    const assessments = await Assessment.find({
      courseOffering: courseOfferingId,
    });
    const assessmentMap = new Map(
      assessments.map((a) => [a._id.toString(), a]),
    );

    // Fetch all marks
    const dbMarks = await Marks.find({ courseOffering: courseOfferingId });

    // Reconstruct marks: { [studentId]: { [assessmentType_assessmentName]: mark } }
    const marks = {};

    // Initialize structure for all enrolled students
    validEnrollments.forEach((e) => {
      marks[e.student.studentId] = {};
    });

    dbMarks.forEach((m) => {
      const studentId = studentMap.get(m.student.toString());
      const assessment = assessmentMap.get(m.assessment.toString());

      if (studentId && assessment) {
        const key = `${assessment.type}_${assessment.name}`;
        marks[studentId][key] = m.mark;
      }
    });

    res.status(200).json({ marks });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error fetching marks", error: error.message });
  }
});

// Save marks (bulk update)
router.post("/course-offerings/:id/marks", requireAuth, async (req, res) => {
  try {
    const courseOfferingId = req.params.id;
    const { marks } = req.body; // payload is { [studentId]: { [assessmentType_assessmentName]: mark } }

    if (
      !marks ||
      typeof marks !== "object" ||
      Object.keys(marks).length === 0
    ) {
      return res
        .status(400)
        .json({ message: "Marks payload is required and must not be empty." });
    }

    // Fetch assessments and students to map keys back to ObjectIds
    const assessments = await Assessment.find({
      courseOffering: courseOfferingId,
    });
    if (assessments.length === 0) {
      return res
        .status(400)
        .json({ message: "No assessments found for this course offering." });
    }

    const assessmentKeyMap = new Map(
      assessments.map((a) => [`${a.type}_${a.name}`, a]),
    );

    const offering = await CourseOffering.findById(courseOfferingId);
    const sectionDoc = offering && offering.batch
      ? await Section.findOne({ batchId: offering.batch._id || offering.batch, sectionName: offering.section })
      : null;
    const sectionId = sectionDoc ? sectionDoc._id : null;

    const enrollments = await Enrollment.find({
      courseOffering: courseOfferingId,
    }).populate({ path: 'student', populate: [{ path: 'batchId' }, { path: 'sectionId' }] });

    // Filter out null student references
    const validEnrollments = enrollments.filter(
      (e) => isStudentInSection(e, sectionId)
    );
    if (validEnrollments.length === 0) {
      return res
        .status(400)
        .json({ message: "No students enrolled in this course offering." });
    }

    const studentIdMap = new Map(
      validEnrollments.map((e) => [e.student.studentId, e.student]),
    );

    console.log("StudentIdMap keys:", Array.from(studentIdMap.keys()));
    console.log("Marks keys:", Object.keys(marks));

    const bulkOps = [];
    let processedCount = 0;
    let skippedCount = 0;

    for (const [studentId, studentMarks] of Object.entries(marks)) {
      const student = studentIdMap.get(studentId);
      if (!student) {
        console.warn(`Student ${studentId} not found in enrollment map`);
        skippedCount++;
        continue; // Skip if student not enrolled in this offering
      }

      if (!studentMarks || typeof studentMarks !== "object") {
        console.warn(`Invalid marks for student ${studentId}`);
        skippedCount++;
        continue;
      }

      for (const [key, markValue] of Object.entries(studentMarks)) {
        const assessment = assessmentKeyMap.get(key);
        if (!assessment) {
          console.warn(`Assessment ${key} not found for student ${studentId}`);
          continue; // Skip if assessment doesn't exist
        }

        const mark = markValue === "" ? 0 : parseFloat(markValue);
        if (isNaN(mark)) {
          console.warn(`Invalid mark value ${markValue} for assessment ${key}`);
          continue;
        }

        // Use updateOne with upsert to save or update marks
        bulkOps.push({
          updateOne: {
            filter: {
              student: student._id,
              assessment: assessment._id,
              courseOffering: courseOfferingId,
            },
            update: {
              $set: { mark },
            },
            upsert: true,
          },
        });
        processedCount++;
      }
    }

    if (bulkOps.length === 0) {
      return res.status(400).json({
        message:
          "No valid marks to save. Check student IDs and assessment names.",
        debug: { totalMarksRecords: Object.keys(marks).length, skippedCount },
      });
    }

    await Marks.bulkWrite(bulkOps);
    res.status(200).json({
      message: "Marks saved successfully.",
      saved: processedCount,
      skipped: skippedCount,
    });
  } catch (error) {
    console.error("Error saving marks:", error);
    res
      .status(500)
      .json({ message: "Error saving marks", error: error.message });
  }
});

// ==========================================
// REPORTS & DATA SUMMARY ROUTE
// ==========================================

// Get complete report data (combined payload)
router.get(
  "/course-offerings/:id/report-data",
  requireAuth,
  async (req, res) => {
    try {
      const courseOfferingId = req.params.id;

      // 1. Fetch offering details
      const offering = await CourseOffering.findById(courseOfferingId)
        .populate("course")
        .populate("semester")
        .populate("batch")
        .populate("teacher", "fullName email designation");
      if (!offering) {
        return res.status(404).json({ message: "Course offering not found." });
      }

      // 2. Format courseInfo
      const courseInfo = {
        _id: offering.course._id,
        id: offering.course._id,
        courseCode: offering.course.courseCode,
        courseTitle: offering.course.courseName,
        department: offering.course.department,
        academicYear: offering.academicYear || offering.semester?.academicYear,
        semesterName: offering.semester?.semesterName,
        sectionName: offering.section,
        batchName: offering.batch?.batchName || offering.batch?.name,
        teacherName: offering.teacher?.fullName,
        teacherEmail: offering.teacher?.email,
        teacherDesignation: offering.teacher?.designation || "Lecturer",
      };

      const sectionDoc = offering.batch
        ? await Section.findOne({ batchId: offering.batch._id || offering.batch, sectionName: offering.section })
        : null;
      const sectionId = sectionDoc ? sectionDoc._id : null;

      // 3. Fetch students
      const enrollments = await Enrollment.find({
        courseOffering: courseOfferingId,
      }).populate({ path: 'student', populate: [{ path: 'batchId' }, { path: 'sectionId' }] });
      const students = enrollments
        .filter((e) => isStudentInSection(e, sectionId))
        .map((e) => ({
          _id: e.student._id,
          id: e.student.studentId,
          name: e.student.name,
        }));

      // 4. Fetch assessments
      const dbAssessments = await Assessment.find({
        courseOffering: courseOfferingId,
      });
      const assessments = {
        cts: [],
        midTerm: [],
        final: [],
        assignments: [],
        attendance: null,
        performance: null,
        presentation: null,
        participation: null,
        projectReport: null,
      };

      dbAssessments.forEach((a) => {
        const item = {
          _id: a._id,
          name: a.name,
          maxMarks: a.maxMarks,
          co: a.co,
        };
        if (["cts", "midTerm", "final", "assignments"].includes(a.type)) {
          assessments[a.type].push(item);
        } else {
          assessments[a.type] = item;
        }
      });

      if (!assessments.attendance)
        assessments.attendance = { maxMarks: 10, co: "" };
      if (!assessments.performance)
        assessments.performance = { maxMarks: 10, co: "" };
      if (!assessments.presentation)
        assessments.presentation = { maxMarks: 10, co: "" };
      if (!assessments.participation)
        assessments.participation = { maxMarks: 10, co: "" };
      if (!assessments.projectReport)
        assessments.projectReport = { maxMarks: 10, co: "" };

      // 5. Fetch marks
      const dbMarks = await Marks.find({ courseOffering: courseOfferingId });
      const studentMap = new Map(students.map((s) => [s._id.toString(), s.id]));
      const assessmentMap = new Map(
        dbAssessments.map((a) => [a._id.toString(), a]),
      );

      const marks = {};
      students.forEach((s) => {
        marks[s.id] = {};
      });

      dbMarks.forEach((m) => {
        const studentId = studentMap.get(m.student.toString());
        const assessment = assessmentMap.get(m.assessment.toString());
        if (studentId && assessment) {
          const key = `${assessment.type}_${assessment.name}`;
          marks[studentId][key] = m.mark;
        }
      });

      const rawMapping = offering.course?.coPoMapping || {};
      const normalizedCoMapping = {};
      Object.keys(rawMapping).forEach((coKey) => {
        const normCo = coKey.replace(/\s+/g, "").toUpperCase();
        normalizedCoMapping[normCo] = {};
        if (rawMapping[coKey] && typeof rawMapping[coKey] === "object") {
          Object.keys(rawMapping[coKey]).forEach((poKey) => {
            const normPo = poKey.replace(/\s+/g, "").toUpperCase();
            normalizedCoMapping[normCo][normPo] = rawMapping[coKey][poKey];
          });
        }
      });

      res.status(200).json({
        courseInfo,
        students,
        assessments,
        marks,
        coMapping: normalizedCoMapping,
        kpiConfig: {
          targetPassMarks: offering.targetPassMarks || 40,
          kpiCO: offering.kpiCO || 50,
          kpiPO: offering.kpiPO || 50,
        },
      });
    } catch (error) {
      res
        .status(500)
        .json({ message: "Error fetching report data", error: error.message });
    }
  },
);

export default router;
