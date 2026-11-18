import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import dotenv from "dotenv";
import { connectDB } from "./lib/db.js";
import authRoutes from "./routes/authRoutes.js";
import obeRoutes from "./routes/obeRoutes.js";
import teacherRoutes from "./routes/teacherRoutes.js";
import uploadRoutes from "./routes/uploadRoutes.js";
import surveyRoutes from "./routes/surveyRoutes.js";
import poRecommendationRoutes from "./routes/poRecommendationRoutes.js";
import copoRequestRoutes from "./routes/copoRequestRoutes.js";
import aiRoutes from "./routes/aiRoutes.js";
import notesRoutes from "./routes/notesRoutes.js";
import evaluationRoutes from "./routes/evaluationRoutes.js";
import labRoutes from "./routes/labRoutes.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Allow multiple origins: local dev + GitHub Pages
const ALLOWED_ORIGINS = [
  process.env.CLIENT_URL || "http://127.0.0.1:8080",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:3001",
  "http://localhost:3000",
  "http://localhost:3001",
  "https://sarkarjoy86.github.io",
];

app.use(
  cors({
    origin: function (origin, callback) {
      // Allow requests with no origin (like mobile apps or curl)
      if (!origin) return callback(null, true);
      if (ALLOWED_ORIGINS.includes(origin) || origin.endsWith('.vercel.app')) {
        return callback(null, true);
      }
      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
  }),
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

app.get("/api/health", (_req, res) => {
  res.status(200).json({ ok: true });
});

app.use("/api/auth", authRoutes);
app.use("/api", obeRoutes);
app.use("/api", teacherRoutes);
app.use("/api", uploadRoutes);
app.use("/api", surveyRoutes);
app.use("/api", poRecommendationRoutes);
app.use("/api", copoRequestRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/notes", notesRoutes);
app.use("/api", evaluationRoutes); // Student Feedback / QR Evaluation System
app.use("/api", labRoutes);        // Lab / Sessional Module


app.use((_req, res) => {
  res.status(404).json({ message: "Not Found" });
});

// Global error handler — catches body parsing errors, uncaught route errors, etc.
app.use((err, _req, res, _next) => {
  console.error('[Global Error Handler]:', err.type || '', err.message);
  const status = err.status || err.statusCode || 500;
  res.status(status).json({ success: false, message: err.message || 'Internal Server Error' });
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

async function bootstrapDatabase() {
  try {
    await connectDB();
    console.log("MongoDB connected.");
  } catch (error) {
    console.error("Failed to connect DB:", error.message);
    console.error(
      "Backend will keep running. Fix Atlas access and save a file to retry.",
    );
  }
}

bootstrapDatabase();
