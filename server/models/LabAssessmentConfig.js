import mongoose from 'mongoose'

// Rubric criterion (e.g. "Problem Analysis" 40%, "Pseudo-code" 30%, "Implementation" 30%)
const rubricCriterionSchema = new mongoose.Schema({
  name:     { type: String, required: true, trim: true },
  weight:   { type: Number, required: true, min: 0, max: 100 }, // percentage weight, must sum to 100
  maxScore: { type: Number, required: true, min: 0 },           // derived: (weight/100) * componentMax
  co:       { type: String, trim: true, default: '' }           // optional criterion-level CO mapping (e.g. 'CO1')
}, { _id: false })

// One component (CPE, Lab Report, Lab Final, Mid/Quiz, Viva, Attendance, etc.)
const componentSchema = new mongoose.Schema({
  key: {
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
  name:          { type: String, required: true, trim: true }, // display name, e.g. "CPE", "Lab Report"
  maxMarks:      { type: Number, required: true, min: 0 },     // out of 100 total
  isEnabled:     { type: Boolean, default: true },

  // For CPE and Lab Report: how many evaluation sessions (e.g. 10 lab classes)
  numEvaluations: { type: Number, default: 1, min: 1 },

  // 'unified'  → teacher enters one total score per evaluation
  // 'rubric'   → teacher enters per-criterion scores (rubricCriteria defines breakdown)
  scoringMode: {
    type: String,
    enum: ['unified', 'rubric'],
    default: 'unified'
  },

  // Only relevant when scoringMode === 'rubric'
  rubricCriteria: [rubricCriterionSchema],

  // CO mapping for simple components (labFinal, midQuiz, viva, attendance, assignment, project)
  co: { type: String, trim: true, default: '' },

  // Completion status: marked by teacher when multi-session evaluation is fully concluded
  isCompleted: { type: Boolean, default: false },

  // When this component was first enabled/created
  createdAt: { type: Date, default: null },

  // Optional date for component (e.g. exam date)
  date: { type: String, trim: true, default: '' }
}, { _id: false })

const labAssessmentConfigSchema = new mongoose.Schema({
  courseOffering: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CourseOffering',
    required: true,
    unique: true   // ONE config per offering
  },
  components:  [componentSchema],
  totalMarks:  { type: Number, default: 100 }, // always 100; components must sum to this
  isFinalized: { type: Boolean, default: false } // lock once marks entry has started
}, { timestamps: true })

export default mongoose.model('LabAssessmentConfig', labAssessmentConfigSchema)
