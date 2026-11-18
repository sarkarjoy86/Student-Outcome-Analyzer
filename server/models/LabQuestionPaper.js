import mongoose from 'mongoose'

const QuestionSchema = new mongoose.Schema({
  id:    { type: Number },
  text:  { type: String, default: '' },
  marks: { type: Number, default: 0 },
  co:    { type: String, default: '' },
  note:  { type: String, default: '' },   // for viva question bank notes
}, { _id: false })

const MetaSchema = new mongoose.Schema({
  title:       { type: String, default: '' },
  duration:    { type: String, default: '' },
  totalMarks:  { type: String, default: '' },
  date:        { type: String, default: '' },
}, { _id: false })

const LabQuestionPaperSchema = new mongoose.Schema({
  courseOffering: { type: mongoose.Schema.Types.ObjectId, ref: 'CourseOffering', required: true },
  componentKey:   { type: String, required: true }, // 'cpe', 'labReport', 'labFinal', 'midQuiz', 'viva', 'assignment', 'project'
  evaluationNumber: { type: Number, default: null }, // null = component-level, N = specific eval session
  content:   { type: String, default: '' },          // Syncfusion HTML rich-text content
  meta:      { type: mongoose.Schema.Types.Mixed, default: () => ({}) },  // flexible: title, duration, examDuration, deadline, etc.
  questions: { type: [QuestionSchema], default: [] },
}, {
  timestamps: true
})

LabQuestionPaperSchema.index({ courseOffering: 1, componentKey: 1, evaluationNumber: 1 }, { unique: true })

export default mongoose.model('LabQuestionPaper', LabQuestionPaperSchema)
