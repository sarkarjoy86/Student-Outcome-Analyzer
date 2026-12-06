# OBE Student Outcome Analyzer — Complete A-to-Z Project Context (for AI agents)

> Purpose: one file that lets any AI/agent understand the whole project: purpose, architecture, panels, ML/NLP, APIs, DB, calculations, visuals, run/deploy, and known caveats.
> Generated from the actual code (server/, src/, ml-service/, docs/, git history). Where this differs from the marketing `README.md`, THIS file reflects the code.

## 1. What it is
Outcome-Based Education (OBE) platform for a Bangladeshi university (BAIUST; BAETE / Washington Accord accreditation). Replaces Word/Excel for teachers:
- Admin governs sessions, batches, sections, students, courses, program outcomes (PO1–PO12), course offerings, teachers.
- Teachers run **Theory** and **Lab/Sessional/Project (IDP)** course workspaces: CO–PO matrix, assessments, marks, attainment, reports, surveys.
- AI-assisted Question Paper Editor (Bloom C1–C6 + CO tagging via fine-tuned SBERT, similarity check, reference-notes suggestions, Gemini tools, rubrics).
- Accreditation reports: CO/PO attainment, SAR, SWOT, course CQI, batch CQI + meeting minutes, longitudinal student PO recommendation.
- Students (no login) fill tokenized public Survey / Evaluation forms.
- Capstone by Joy Sarkar (GitHub `sarkarjoy86/Student-Outcome-Analyzer`). Proprietary license. Live: https://sarkarjoy86.github.io/Student-Outcome-Analyzer/

## 2. Architecture (3 tiers + cloud AI)
```
React 18 + Vite SPA (GitHub Pages / Vercel)  ──/api──►  Express 5 + MongoDB(Mongoose 9) (Render)
        │                                                   │  proxy /api/ai/*, /api/notes/*
        │                                                   ▼
        └─ Gemini (via server aiRoutes)             FastAPI ML service (Render) ──► HuggingFace Inference API
                                                      (SBERT fine-tuned + DistilBART zero-shot)
```
- Frontend dev: Vite on 127.0.0.1:3000, proxy `/api` → 127.0.0.1:5000. `npm run dev` runs server (nodemon), ML (`ml-service/venv/Scripts/python.exe main.py`), client together via `concurrently`.
- Backend: `server/index.js`, port 5000, CORS allowlist (localhost 3000/3001, 127.0.0.1:8080 via CLIENT_URL, `sarkarjoy86.github.io`, any `*.vercel.app`), JSON limit 10mb, cookie-parser, `/api/health`. Server keeps running even if DB connect fails.
- **IMPORTANT (code vs old README):** the ML service is now **serverless / HF-Inference-API based** (`ml-service/core/config.py`: APP_VERSION "2.0.0 (Serverless)", DEVICE "serverless-hf", no local torch/CUDA; requirements: fastapi, uvicorn, pydantic, httpx, numpy, python-multipart, python-docx, pypdf, python-pptx, tabulate, truststore, huggingface_hub, python-dotenv). The old local PyTorch/CUDA design is only used in `training/` scripts.
- Auth: JWT as Bearer header + localStorage (cross-domain), bcryptjs hashing. Roles: `admin`, teacher. Heartbeat updates `lastActiveAt`/`isLoggedIn` (admin sees live Online / "time ago").

## 3. Tech stack
React 18.2, Vite 5, Tailwind 3.3, Syncfusion RichTextEditor 33, KaTeX, Recharts, lucide-react, xlsx + xlsx-js-style, jsPDF, html2canvas, docx-preview, mammoth, pdfjs-dist; Express 5, Mongoose 9, jsonwebtoken, bcryptjs, dotenv, cors, cookie-parser; FastAPI, httpx, HF Inference; Gemini API; Cloudinary (image upload); gh-pages deploy; vercel.json.
Vite manualChunks: syncfusion, katex, html2canvas, mammoth, pdfjs, xlsx. `QuestionPaperEditor` bundle is prefetched 500 ms after teacher login. Auto-reload on dynamic-import chunk errors.

## 4. Repo layout
```
server/   index.js, lib/db.js, middleware/auth.js, models/(31), routes/(11), utils/(activityLogger, auth, coResolver, courseMatcher, get_teacher, labScoring) + many ad-hoc test-*/check-* scripts
src/      App.jsx, main.jsx, index.css, context/AuthContext.jsx, hooks/(useMLServiceWakeup,useBodyScrollLock),
          components/{admin,auth,course,dashboard,evaluation,lab,layout,marks,reports,students,survey}, services/, utils/
ml-service/ main.py, core/(config,hf_client,models), routes/(ai,metadata_routes,notes_routes,similarity_routes), schemas/nlp_schemas.py,
          services/(bloom,co,metadata,notes,similarity), models/sbert-obe-csematch (fine-tuned, safetensors 90MB), dataset/(OBE_NLP_Dataset.xlsx, OBE_Augmented_Dataset.xlsx),
          training/(train_sbert, evaluate_model, benchmark_comparison, heldout_benchmark, perf_benchmark, hf_upload, results/), cache/notes/*.pkl, tests/
scripts/  backfillCOSnapshots, export_db_collections, makeLogo, seedBatch19SecA/B, seedQuestionArchives
data/     sample Excel marks, past-exam question workbooks (qs/), exported_collections/*.json, logos, landing images
docs/     system_architecture, database_er_diagram_and_schema, ml_nlp_pipeline_workflow, data_flow_diagram, sequence_diagrams, component_and_deployment_diagram, use_case_..., AGENT_PROMPT (original early spec), PROJECT_SPECIFICATION.json, department_cloud_budget_report
```
Root also: Showcase_Presentation_Guide.html/.doc (Bengali 12–14 min demo script for CSE 311 Batch 19 Sec A/B), git_history.txt (102 commits, 2026-05 → 2026-10).

## 5. Frontend structure & routing (`src/App.jsx`)
- No react-router. State + `window.history` (pushState/popstate) + query params: `?course=&batch=&offering=&tab=&paper=`. Selected offering persisted in `localStorage.selectedOffering`; `teacherActiveTab` / `adminActiveTab` persisted. Mouse back/forward buttons and Backspace (outside inputs) mapped to history.back/forward.
- Public student links: `?feedbackId=` / `?evaluationId=` or `/feedback/<id>` → renders `PublicSurveyForm` (no login).
- Flow: loading spinner → public form → `AuthCard` (if no user) → `AdminDashboard` (lazy, role admin) → teacher: `Dashboard` (course/offering picker with course→section drill-down) + `TeacherDashboard` for selected offering.
- Legacy (early 7-step Excel workflow, mostly unused now): `StudentManagement`, `course/{COPOMapping,AssessmentConfig,KPIConfig,CourseInfo,ConfigurationStepper}`, `marks/{ComprehensiveMarksEntry,ComprehensiveExcelUpload,MarksEntry,UploadComponent}`, `reports/Results`, `dashboard/ResultsDashboard`. `evaluation/*` components exist alongside survey ones (Evaluation = student feedback/QR system, backend `evaluationRoutes`).
- Client services: `apiService.js` (all REST calls + session GET cache for 0 ms tab switches, invalidated on writes; URL-encodes IDs), `notesApi.js` + `utils/notesStorage.js` (IndexedDB blobs of reference notes), `cqiAiService.js` (Gemini CQI/SWOT/SAR prompts), `cqiWordExportService.js`, `cqiPdfExportService.js`, `localStorageService.js`.
- Utils: `comprehensiveCalculations.js` (main attainment engine), `calculations.js` (old simple version), `excelParser.js`, `chartDownload.js`, `codeFormatter.js`, `rubricsHelper.js`, `copoWordExporter.js`, `courseOverviewExcelExporter.js`, `studentTableExcelExporter.js`, `labMarksheetExcelExporter.js`, `labStudentTableExcelExporter.js`, `timeAgo.js`.
- `useMLServiceWakeup`: JIT wake (`/api/ai/ml-wake`), 9-min keep-alive heartbeat only while user active (events throttled 15 s, pause after 5 min inactivity or hidden tab) because Render free tier sleeps; shows single dark-emerald "AI warming up 20–30 s" toast (threshold 5 s, retry up to ~150 s). On localhost it prefers local services.

## 6. Visual design system
- Brand: **emerald/green** institutional theme (headers `#064e3b`, accents `#047857/#059669/#10b981`, light bg `#f0fdf4`, green-50→blue-50→green-100 gradient). Font **Inter**. Icons lucide.
- Buttons: linear gradient `#047857 → #065f46 → #042f2e`, hover brighter, lift 1px. CO–PO matrix active cells dark green. Status badges: green Attained / red Not Attained; assessment Assigned/Evaluated; heatmap soft green/yellow/red; distribution bands red <40, orange 40–79, green ≥80.
- Global `body{zoom:.85}` with `min-h-screen` forced to 117.65vh (compensation); print media resets zoom. Tailwind utility-heavy, custom scrollbar, hidden number spinners, profile avatar floating top-right (dropdown with designation, change password, logout), animated gradient (`animated-bg`) for loading.
- Auth page: split layout — illustration left (system logo, landing image), form right with Login/Signup toggle (active tab indigo `#6366f1`), green submit button.
- Document exports use BAIUST logo (`components/marks/baiustLogo.js` base64), dark green banners, signature blocks, running footers "Page X of Y".

## 7. Admin panel (`admin/AdminDashboard.jsx`, ~270KB)
Tabs: **users** (teachers: create/edit/delete, reset password, live Online badge / "Active 12m ago", search+sort, avatar), **sessions** (academic sessions, active toggle, past-session lock), **batches** (batch→sections→students; add/edit/delete; bulk Excel import via `ExcelImportModal` with auto header mapping and row statuses Valid/Duplicate/Already Exists/Incomplete, inline fix, template download), **courses** (master course catalog: code, name, credits, department, level/term, courseType theory/lab, numCOs, master COs with descriptions; stepper UI), **programOutcomes** (PO1–PO12), **courseOfferings** (course+batch+section+teacher+session; filters; replace teacher; retake students), **requests** (teacher CO–PO change requests: diff view, Pending/In Review/Approved/Rejected + note).
Student lifecycle: `StudentBatchMigrationModal` (multi-student demote/transfer with presets: semester retake, course retake, level adjustment, section transfer, unfair-means disciplinary, EDC penalty, misconduct, readmission; writes `Student.migrationHistory{fromBatch,toBatch,reason,migratedBy,date}`), `UndoMigrationModal`, `StudentDeleteModal` (+bulk delete, orphan cleanup).

## 8. Teacher panel — Theory (`dashboard/TeacherDashboard.jsx`, ~400KB)
Tab keys: `overview, coMapping, students, assessments, questionBank, marksEntry, attainment, reports, poRecommendation, evaluation` (+ lab-only keys below). Phases:
1. **Overview**: course spec, Course Reminders (missing marks, deadlines, approved/rejected CO–PO requests, dismissals persisted in DB), assessment summary table + status legend, Recent Activity feed (filters, collapsible timelines, reset).
2. **CO–PO matrix** (12×12, dark green cells, proposal modal → `COPORequest`), course outcomes editable via proposal.
3. **Student Table**: continuous assessment grid (CT-1..3, Extra CT-4, Assignment, Attendance, Class Performance, Presentation, Mid, Final); **Best 3 of 4 CT** (max 30); stylized Excel export; fullscreen; section filter; retake students.
4. **Assessments**: cards with max marks, duration, question count, mapped CO inline dropdown (direct-marks types), status badge; **Extra CT** replaces a chosen CT (`isExtraCT`, `parentCTName/Id`; best-of used).
5. **Question Bank / Archives**: past papers by category (Assignment, CT, Mid, Final, Presentation), search, duplicate/reuse (`/teacher/question-bank/:id/duplicate`); seeded from `data/qs/*.xlsx` into `ArchivedQuestionBank`.
6. **Marks Entry spreadsheet**: keyboard nav, modes *Total Marks (Single Entry, default)* vs *Question-by-Question*, per-question CO selectors, vertical CO/PO headers, max validation, Absent flag, unfair-means 0%, localStorage draft recovery ("Restored draft marks"), auto-save on navigation, 30-min idle timeout; combined-batch spreadsheet for multi-section.
7. **Attainment**: sliders Pass % (default 40), CO KPI % (50), PO KPI % (50) saved on offering; Attained/Not Attained; chart mini-toggles.
8. **Reports** (`reports/ComprehensiveReports.jsx`, ~300KB): tabs Course Overview (CO/PO bars, CO distribution stacked, PO contribution, heatmaps with sticky headers, embedded course CQI) · SAR (AI + Word) · SWOT (AI + Word) · CO/PO Attainment (Section vs Combined Batch, grade spread, 16 metrics, gauge, top-10/at-risk, teacher reflection) · Student Analysis · Comparative Analysis (line/area) · Mapping Details. Exports: Word (`copoWordExporter`, 1-page with embedded chart images and ■ legends), Excel multi-sheet (`courseOverviewExcelExporter`: overview + student CO heatmap), PDF.
9. **Course-level CQI** (`CourseLevelCQIReport`) BAETE Criterion 9.2: finds deficient COs/POs, Gemini remedial actions, next-term targets, Word/PDF.
10. **PO Recommendation** (`reports/PORecommendationMatrix.jsx`, ~140KB): *Individual* track (cumulative CGPA, 12-PO longitudinal attainment, threshold slider default 60, eligibility = CGPA ≥ 3.50 AND all 12 PO ≥ threshold, gap alerts, radar/bar, career guidance, PDF transcript) and *Whole-Batch* track (WA clusters: Technical PO1–4, Modern/Society PO5–8, Professional PO9–12; regular vs retake cohort isolation; tiers Exemplary ≥75 / Competent 50–74 / Developing 40–49 / At-risk <40; course on/off simulation; `BatchCQIFacultyMeetingModal` Gemini root-cause + minutes Word).
11. **Surveys/Evaluation** (`survey/*`): SurveyManagement (26-question Likert-5 bank + custom questions, tokenized public link/QR, Draft/Published/Closed, deadline, same-teacher shared surveys), SurveyAnalysis (distribution, mean, indirect CO attainment), StudentFeedbackReport (AI synthesis), CourseEvaluationByTeacher (AI-assisted PDF). `PublicSurveyForm` verifies student ID/email (`/public/surveys/:id/verify-student`) then submits.

## 9. Teacher panel — Lab / Sessional / Project (`components/lab/*`, `labRoutes`)
Lab offerings (`Course.courseType` lab) switch TeacherDashboard to lab tabs: `labSetup, labCPE, labReport, labOtherMarks, labMarksheet, projectGroups` (+ students, coMapping, attainment, reports, poRecommendation). 
- **LabAssessmentSetup** (`LabAssessmentConfig`): enable/disable components, maxMarks, numEvaluations, scoringMode `unified` (single score) or `rubric` (criteria). Standard lab defaults: CPE 20 ×10 evals, Lab Report 10 ×10, Lab Final 30, Mid 20 (opt), Quiz 20 (opt), Viva 10, Attendance 10, Presentation/Assignment/Project/Project Report 10 (opt). **IDP/Project mode**: Project Proposal 50 (rubric), Term Final Presentation 50 (rubric) with predefined criteria sets. Per-evaluation CO mapping (`LabEvaluationCO`, optional custom rubric criteria).
- **LabCPEEntry / LabReportEntry / LabOtherMarksEntry**: per-student per-evaluation scoring (`LabStudentMarks.criterionScores`, `isAbsent`, scaledScore). **ProjectGroupManagement**: groups (`ProjectGroup`), manual and `groups/auto-partition`. **LabMarksheet / LabStudentTable**: totals, Excel export (`labMarksheetExcelExporter`, `labStudentTableExcelExporter`). **LabQuestionPaper(Editor)** (~1MB, variant of theory editor) saved in `LabQuestionPaper`. Utilities: `server/utils/labScoring.js`, `/recalculate`, `transfer-marks`, `student-co-data` for lab CO attainment.

## 10. AI Question Paper Editor (`marks/QuestionPaperEditor.jsx`, ~1MB)
Syncfusion RTE + KaTeX math; editable BAIUST exam header; paper-structure presets (Mid/Final/CT/Assignment), OR-question blocks, mark validation; `TableDesignModal`; AI Assistant drawer ("OBE Tools"): **CS Diagram Studio** (trees, graphs, DFA/NFA state diagrams, flowcharts, B&W vector SVG), **Code snippet editor** (C/C++/Java/Python/pseudocode, preserved indentation, `codeFormatter`, Smart Output Analyzer → `/api/ai/smart-code-output`), question generator, data/truth table, matrix equation generator. Text refinement via Gemini (`/api/ai/rte-assist`): improve, shorten, elaborate, summarize, grammar, tone, style, translate. **AI Verify tag**: `/api/ai/suggest-metadata` → Bloom level + CO, inserts `[COx→Cy]` badge. **Similarity check** modal (vs current drafts & archived papers). **Live reference suggestions**: teacher uploads notes (PDF/DOCX/PPTX) per course (`/api/notes`), 300 ms debounce, instant local search + background vector search, IndexedDB re-sync if ML cache lost. **Rubrics Studio**: `/api/ai/rubrics-generate`, parallel batching + JSON-quote repair, 4-tier (Exemplary 80–100 / Proficient 60–79 / Developing 40–59 / Beginning 0–39) 5-column tables, Word export with running footer. Images uploaded to Cloudinary (`/api/upload/image`), auto-deleted 30 s after removal (undo supported). Export Word/PDF.

## 11. ML / NLP service (FastAPI, `ml-service/`)
Endpoints (`main.py` + routers): `GET /`, `GET /health`; `POST /suggest-metadata` (alias `/api/ai/suggest-metadata`); `POST /similarity-check`; `POST /upload`, `POST /suggest`, `GET /status/{courseId}`, `GET /file/{courseId}/{fileName}`, `GET /slides/{courseId}/{fileName}` (notes). Server proxies these through `/api/ai/*` and `/api/notes/*` (`ML_SERVICE_URL`, wake/heartbeat endpoints).
- `core/hf_client.py`: calls HF router with fallbacks — SBERT primary `obe-ai-system/sbert-obe-csematch` → fallback api-inference URL → backup `sentence-transformers/all-MiniLM-L6-v2`; zero-shot `valhalla/distilbart-mnli-12-3` (primary + fallback). Needs `HF_TOKEN`.
- `bloom_service.py`: `sanitize_question_text` (strip HTML, `[CO1-C2]` tags, numbering, code includes, fix split words) → `detect_action_verb` (regex verb/phrase rules with position priority, comparison/structural-artifact/define-code special cases) → if no confident verb, DistilBART zero-shot with hypothesis "This university exam question requires students to {label}" over C1–C6 labels; verb-established results get calibrated confidence 0.78–0.94, otherwise 0.68–0.92 (margin-based); default fallback C2/0.50. Levels: C1 Remember, C2 Understand, C3 Apply, C4 Analyze, C5 Evaluate, C6 Create.
- `co_service.py`/`metadata_service.py`: embed question + syllabus CO descriptions, cosine ranking → best CO + Bloom, returns combined tag. `similarity_service.py`: pairwise/archived semantic similarity with match %. `notes_service.py` (~41KB): extract text (pdf/docx/pptx), chunk to candidate questions, embed, pickle cache `cache/notes/<course>.pkl` + stored originals, semantic search for live suggestions.
- Model `sbert-obe-csematch` (base all-MiniLM-L6-v2, 384-d, mean pooling + normalize). Trained (`train_sbert.py`) on 2,260 real exam questions (CSE 443, 315, 313, 327, 317, …) augmented to 7,006 pairs, 212 Course+CO groups. Reported results: Top-1 82.4% (base 54.6%), Top-3 95.4%, macro-F1 79.6%; held-out unseen course groups (10%, seed 42, 622 rows): Top-1 63.2% vs 57.9% base, MRR 0.791; latency /health 76 ms, suggest-metadata ~1.75 s, similarity ~4.08 s; RAM ~85–110 MB (these numbers come from docs/README + `training/results/*`; verify there for exact values). Bloom rule engine: ~69.5% coverage, 55.9% standalone accuracy.

## 12. Backend API (all under `/api`)
Auth `/api/auth`: POST signup, login, heartbeat, logout, change-password; GET status, me; admin: GET/POST `/admin/users`, PUT/DELETE `/admin/users/:id`, POST `/admin/users/reset-password`.
**obeRoutes** (admin/core): sessions CRUD; courses CRUD + `/courses/:id/co` CRUD; program-outcomes CRUD; batches CRUD, sections CRUD, students CRUD per section, bulk add/delete, `POST /admin/students/parse-excel`, `POST /admin/batches/:b/sections/:s/students/bulk`, `GET /students/:id/academic-summary`, `POST /students/:id/migrate`, `/undo-migration`, `/students/cleanup-orphans`; course-offerings CRUD, `/:id/replace-teacher`, `/:id/kpi`, `/:id/students`, `/:id/marks`; retake: `/offerings/:id/retake-students` (GET/POST/DELETE), `/retake-candidates`.
**teacherRoutes**: `/teacher/course-offerings` (+`/:id/students`, `/assessments` POST), `/teacher/assessments/:id` PUT/DELETE, `/assessments/transfer-marks`, `/assessments/:id/question-paper` GET/POST, `/teacher/question-bank` (+duplicate), `/course-offerings/:id/marks-spreadsheet` GET/POST, `/combined-batch-spreadsheet`, `/attainment-data`, `/activities` GET/DELETE.
**labRoutes** `/lab/:offeringId/...`: config, evaluation-co, marks (+`:componentKey`), marksheet, recalculate, question-paper/:componentKey, student-co-data, groups CRUD + auto-partition, component transfer-marks / delete marks / delete session.
**aiRoutes** `/api/ai`: ml-status, ml-wake, ml-heartbeat, rte-assist, swot-generate, rubrics-generate, suggest-metadata, similarity-check, smart-code-output. Gemini via `GEMINI_API_KEY` with multi-model fallback loop on rate limits (flash/flash-lite/latest aliases; header `x-goog-api-key`).
**notesRoutes** `/api/notes`: upload, suggest, status/:courseId, DELETE /:courseId, file/:courseId/:fileName. **uploadRoutes**: upload/image, upload/delete-image (Cloudinary).
**copoRequestRoutes**: `/copo-requests` POST/GET, `/my`, `/count`, `/history`, `/:id/status`, `/:id/dismiss`.
**surveyRoutes**: `/surveys/offering/:id`, CRUD, publish, reset-defaults, `/surveys/:id/analytics`, public: GET `/public/surveys/:id`, POST `verify-student`, `submit`. **evaluationRoutes**: same pattern under `/evaluations` & `/public/evaluations`.
**poRecommendationRoutes**: GET `/po-recommendation/students`, `/student/:id`, POST `/sync-all`, `/save`.

## 13. Database (MongoDB, Mongoose) — models
User(fullName,email,hashedPassword,role,designation,isLoggedIn,lastLoginAt,lastActiveAt) · AcademicSession · Batch · Section · Student(studentId,studentName,batchId,sectionId,email,status,migrationHistory) · Course(courseCode,courseName,creditHours,department,numCOs,level,term,coPoMapping,courseType) · CourseOutcome · ProgramOutcome · CourseOffering(course,batch,teacher,semester,section,academicYear,coPoMapping,targetPassMarks,kpiCO,kpiPO,coSnapshot,coPoMappingSnapshot) · Enrollment(student,courseOffering,enrollmentType regular/retake) · Assessment(courseOffering,type,name,maxMarks,co,numQuestions,examDuration,deadline,status,isExtraCT,parentCT*) · QuestionPaper · QuestionMetadata(questions[number,maxMarks,co,bloom]) · StudentMarks(questionMarks,isAbsent,totalMark) · ArchivedQuestionBank · COAttainment/POAttainment (cached attained flags) · COPORequest · RecentActivity · Survey/SurveyCustomQuestion/SurveyResponse · Evaluation/Question/Response · PORecommendation · StudentLongitudinalPO (completedCourses, per-PO attainment, CGPA, status, gapPercentage) · Lab: LabAssessmentConfig, LabEvaluationCO, LabStudentMarks, LabQuestionPaper, ProjectGroup.
Exact schemas: `docs/database_er_diagram_and_schema.md` and `server/models/*.js`.

## 14. Core calculations
- Per-student **CO %** (`comprehensiveCalculations.calculateStudentCO`): sum of obtained marks on questions/assessments mapped to the CO ÷ their max × 100; question-level CO from `QuestionMetadata`, else assessment-level `co`; CTs: best 3 of CT set where each standard CT may be replaced by matching Extra CT via `max(std, extras)`; absent/zero handled without divide-by-zero.
- **PO %** per student (`src/utils/poAggregation.js` & `server/utils/poAggregation.js`): unified single source of truth across Theory, Lab/Sessional, Reports, and 4-year PO Recommendation — computes the **weighted mean** ($\sum w_c \cdot \text{CO}\%_c / \sum w_c$) of **measured** (marks-allocated) COs mapped to that PO. With the current binary 0/1 matrix ($w_c = 1$) this equals the arithmetic mean; supports 1/2/3 correlation weights seamlessly and ignores unassessed COs so they never silently drag a PO down or add ghost credits.
- **Class attainment**: % students with score ≥ pass mark (40) per CO/PO, compared with KPI (50): Attained if % ≥ KPI. Distribution bands <40 / 40–79 / ≥80.
- **Overall** = 80% direct + 20% indirect (survey) where used. Lab: weighted component marks mapped to evaluation COs (`labScoring.js`). PO recommendation: credit-weighted PO attainment across completed courses; CGPA from letter grades.

## 15. Config & run
Env (root `.env`): `PORT`, `CLIENT_URL`, `MONGODB_URI`, `MONGODB_DB_NAME`, `JWT_SECRET`, `GEMINI_API_KEY`, `ML_SERVICE_URL`, Cloudinary vars, `VITE_API_URL`. `ml-service/.env`: `HF_TOKEN`. Production env points to Render API; frontend falls back to Render URL on GitHub Pages.
Run: `npm install` → create `ml-service/venv`, `pip install -r requirements.txt` → `npm run dev` (client 3000, API 5000, ML 8000, Swagger /docs). Build `npm run build`; deploy `npm run deploy` (gh-pages, base `/`).
Utility scripts: `node scripts/seedBatch19SecA.js`, `seedQuestionArchives.js`, `backfillCOSnapshots.js`, `export_db_collections.js`.

## 16. Caveats / things to know
- ⚠ `.env.example` currently contains a real-looking MongoDB Atlas URI with password — rotate it and replace with placeholders.
- Marketing README claims local CUDA inference; actual ML runtime is HF-serverless.
- Many `server/test-*.js` / `check-*.js` files are ad-hoc debug scripts, not a test suite. `ml-service/tests/test_bloom_service.py` is the only formal test.
- Hugely monolithic components (TeacherDashboard, AdminDashboard, QuestionPaperEditor, ComprehensiveReports, LabQuestionPaperEditor ≥ 270KB each): use grep/targeted reads.
- Not exhaustively verified line-by-line (research was cut short by quota): exact formulas in `calculateStudentPO`, per-route business rules, and Gemini prompt texts — check source before modifying.
