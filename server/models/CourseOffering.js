import mongoose from "mongoose";

const courseOfferingSchema = new mongoose.Schema(
  {
    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      required: true,
    },
    batch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Batch",
      default: null,
    },
    teacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    semester: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AcademicSession",
      default: null,
    },
    section: {
      type: String,
      required: true,
      trim: true,
    },
    academicYear: {
      type: Number,
      default: null,
    },
    coPoMapping: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    targetPassMarks: {
      type: Number,
      default: 40,
    },
    kpiCO: {
      type: Number,
      default: 50,
    },
    kpiPO: {
      type: Number,
      default: 50,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },

    // ─── CO VERSIONING SNAPSHOT FIELDS ────────────────────────────────────────
    // Populated ONLY when semester status transitions to "completed".
    // Undefined/null = active semester — read live from CourseOutcome collection.
    // See: server/utils/coResolver.js for the conditional fetch helpers.

    // Field 1 — Human-readable CO details for the display layer.
    // Each entry mirrors a CourseOutcome document at the moment of completion.
    coSnapshot: {
      type: [
        {
          _id: false,
          code: { type: String, required: true },        // e.g. "CO1"
          description: { type: String, required: true }, // e.g. "Understand SDLC models"
          originalId: { type: String, default: null },   // source CourseOutcome._id (audit)
          mappedPOs: { type: [String], default: [] },    // e.g. ["PO1", "PO3", "PO5"]
        },
      ],
      default: undefined, // undefined = no snapshot yet (active state)
    },

    // Field 2 — Frozen CO-PO matrix for the calculation engine.
    // Shape: { "CO1": { "PO1": 1, "PO3": 1 }, "CO2": { "PO2": 1 } }
    // = deepMerge(course.coPoMapping, offering.coPoMapping) at time of completion.
    // Drop-in replacement for the live merge in poRecommendationRoutes.js.
    // IMPORTANT: Always call markModified('coPoMappingSnapshot') before save().
    coPoMappingSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: undefined, // undefined = not yet snapshotted
    },

    // Field 3 — Audit timestamp: when the snapshot was taken.
    coSnapshotTakenAt: {
      type: Date,
      default: null,
    },
    // ──────────────────────────────────────────────────────────────────────────
  },
  { versionKey: false },
);

export default mongoose.models.CourseOffering ||
  mongoose.model("CourseOffering", courseOfferingSchema);
