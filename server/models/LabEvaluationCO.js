import mongoose from 'mongoose'

// Maps each evaluation session (1..N) of CPE or Lab Report to a CO
// Teachers can mark evaluations as inactive (doesn't count toward attainment)
const labEvaluationCOSchema = new mongoose.Schema({
  courseOffering: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CourseOffering',
    required: true
  },
  // Which component: 'cpe' or 'labReport'
  componentKey: {
    type: String,
    enum: ['cpe', 'labReport'],
    required: true
  },
  evaluationNumber: {
    type: Number,
    required: true,
    min: 1
  },
  co:       { type: String, trim: true, default: '' }, // e.g. 'CO1', 'CO2'
  isActive: { type: Boolean, default: true },          // inactive = excluded from attainment
  date:     { type: Date, default: null },             // optional: date of that lab class
  // Per-evaluation rubric criteria (overrides component-level default when useCustomCriteria=true)
  useCustomCriteria: { type: Boolean, default: false },
  rubricCriteria: [{
    name:     { type: String, default: '' },
    weight:   { type: Number, default: 0 },  // percentage, must sum to 100
    maxScore: { type: Number, default: 0 },
    co:       { type: String, trim: true, default: '' }
  }]
}, { timestamps: true })

// Unique: one CO mapping per (offering, componentKey, evaluationNumber)
labEvaluationCOSchema.index(
  { courseOffering: 1, componentKey: 1, evaluationNumber: 1 },
  { unique: true }
)

export default mongoose.model('LabEvaluationCO', labEvaluationCOSchema)
