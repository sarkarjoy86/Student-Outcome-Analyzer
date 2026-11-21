import mongoose from 'mongoose'

const projectGroupSchema = new mongoose.Schema(
  {
    courseOffering: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CourseOffering',
      required: true,
      index: true
    },
    groupNumber: {
      type: Number,
      required: true
    },
    groupName: {
      type: String,
      required: true,
      trim: true // e.g. "G1", "G2"
    },
    projectTitle: {
      type: String,
      trim: true,
      default: ''
    },
    students: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Student'
      }
    ]
  },
  { timestamps: true }
)

projectGroupSchema.index({ courseOffering: 1, groupNumber: 1 }, { unique: true })

export default mongoose.model('ProjectGroup', projectGroupSchema)
