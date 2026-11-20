import mongoose from 'mongoose'

// Per-criterion score within one rubric evaluation
const criterionScoreSchema = new mongoose.Schema({
  criterionName: { type: String, required: true },
  score:         { type: Number, default: 0, min: 0 }
}, { _id: false })

// One evaluation session's score (e.g. CPE Session 3)
const evaluationScoreSchema = new mongoose.Schema({
  evaluationNumber: { type: Number, required: true },
  totalScore:       { type: Number, default: 0, min: 0 }, // unified score OR sum of criterion scores
  criterionScores:  [criterionScoreSchema],                 // only filled in rubric mode
  isAbsent:         { type: Boolean, default: false },
  isCustomRubric:   { type: Boolean, default: false },
  // Scaled to the component's per-eval max (totalScore / maxPerEval × componentMax / numEvals)
  scaledScore:      { type: Number, default: 0 }
}, { _id: false })

// One component's full marks for a student
const componentScoreSchema = new mongoose.Schema({
  componentKey: {
    type: String,
    enum: [
      'cpe',
      'labReport',
      'labFinal',
      'midTerm',
      'quiz',
      'midQuiz',
      'viva',
      'presentation',
      'attendance',
      'assignment',
      'project',
      'projectReport'
    ],
    required: true
  },
  // For simple components (labFinal, viva, etc.): direct score out of maxMarks
  directScore:     { type: Number, default: null },
  isAbsent:        { type: Boolean, default: false },
  // For CPE / Lab Report: per-evaluation breakdown
  evaluationScores: [evaluationScoreSchema],
  // Final scaled score for this component (out of its maxMarks allocation)
  scaledScore:     { type: Number, default: 0 }
}, { _id: false })

const labStudentMarksSchema = new mongoose.Schema({
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Student',
    required: true
  },
  courseOffering: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CourseOffering',
    required: true
  },
  componentScores: [componentScoreSchema],
  // Sum of all scaledScores — computed automatically
  totalMark: { type: Number, default: 0 }
}, { timestamps: true })

// Unique: one marks doc per student per offering
labStudentMarksSchema.index(
  { student: 1, courseOffering: 1 },
  { unique: true }
)

export default mongoose.model('LabStudentMarks', labStudentMarksSchema)
