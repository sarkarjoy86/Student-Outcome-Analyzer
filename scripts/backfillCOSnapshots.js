/**
 * backfillCOSnapshots.js — One-time Migration Script
 *
 * Purpose:
 *   Backfills coSnapshot and coPoMappingSnapshot for CourseOfferings that belong
 *   to already-completed AcademicSessions, created before the CO Versioning
 *   feature was deployed.
 *
 * Safety:
 *   - Idempotent: skips any offering that already has a coSnapshot.
 *   - Read-only validation pass runs first; writes only happen in --run mode.
 *   - Logs full summary on completion.
 *
 * Usage:
 *   node --experimental-vm-modules scripts/backfillCOSnapshots.js          ← dry-run (safe)
 *   node --experimental-vm-modules scripts/backfillCOSnapshots.js --run    ← live write
 *
 * Note on data accuracy:
 *   For already-completed semesters, the snapshot will reflect TODAY's global
 *   CourseOutcome records, not what they were at time of original completion.
 *   This is an inherent limitation of retrofitting — there is no time-machine
 *   for past state. Going forward, all future completions capture the exact state.
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

// ── Models (inline to keep script self-contained) ────────────────────────────
import AcademicSession from '../server/models/AcademicSession.js';
import CourseOffering  from '../server/models/CourseOffering.js';
import CourseOutcome   from '../server/models/CourseOutcome.js';
import Course          from '../server/models/Course.js';
import { buildSnapshotForOffering } from '../server/utils/coResolver.js';

// ── Config ───────────────────────────────────────────────────────────────────
const IS_DRY_RUN = !process.argv.includes('--run');
const MONGO_URI  = process.env.MONGO_URI || process.env.MONGODB_URI;

if (!MONGO_URI) {
  console.error('❌  MONGO_URI / MONGODB_URI not set in .env — aborting.');
  process.exit(1);
}

// ── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  await mongoose.connect(MONGO_URI);
  console.log(`✅  Connected to MongoDB`);
  console.log(`🔧  Mode: ${IS_DRY_RUN ? 'DRY-RUN (no writes)' : 'LIVE WRITE'}\n`);

  // 1. Find all completed sessions
  const completedSessions = await AcademicSession.find({ status: 'completed' }).lean();
  console.log(`📋  Found ${completedSessions.length} completed session(s).`);

  if (completedSessions.length === 0) {
    console.log('Nothing to do.');
    await mongoose.disconnect();
    return;
  }

  const sessionIds = completedSessions.map((s) => s._id);

  // 2. Find all offerings for those sessions that LACK a snapshot
  const offerings = await CourseOffering.find({
    semester: { $in: sessionIds },
    coSnapshot: { $exists: false },   // only those without a snapshot
  });
  console.log(`📦  Offerings needing a snapshot: ${offerings.length}\n`);

  if (offerings.length === 0) {
    console.log('✅  All offerings already have snapshots. Nothing to do.');
    await mongoose.disconnect();
    return;
  }

  // 3. Pre-fetch all relevant courses and COs in bulk (Fix 1 — no N+1)
  const uniqueCourseIds = [...new Set(offerings.map((o) => o.course.toString()))];

  const [courseDocs, allCOs] = await Promise.all([
    Course.find({ _id: { $in: uniqueCourseIds } }).lean(),
    CourseOutcome.find({ course: { $in: uniqueCourseIds } }).lean(),
  ]);

  const courseById = {};
  courseDocs.forEach((c) => { courseById[c._id.toString()] = c; });

  const cosByCourse = {};
  allCOs.forEach((co) => {
    const key = co.course.toString();
    if (!cosByCourse[key]) cosByCourse[key] = [];
    cosByCourse[key].push(co);
  });

  // 4. Process each offering
  let skipped = 0, written = 0, warned = 0;

  for (const offering of offerings) {
    const courseId  = offering.course.toString();
    const course    = courseById[courseId];
    const courseCOs = cosByCourse[courseId] || [];

    if (!course) {
      console.warn(`  ⚠️   Offering ${offering._id}: course ${courseId} not found — skipping.`);
      warned++;
      continue;
    }

    if (courseCOs.length === 0) {
      console.warn(`  ⚠️   Offering ${offering._id} (course ${course.courseCode}): 0 COs found — skipping.`);
      warned++;
      continue;
    }

    const session = completedSessions.find(
      (s) => s._id.toString() === offering.semester.toString()
    );

    console.log(
      `  ${IS_DRY_RUN ? '[DRY]' : '[WRITE]'} ` +
      `Offering ${offering._id} | ` +
      `Course: ${course.courseCode} | ` +
      `Session: ${session?.semesterName ?? '?'} ${session?.academicYear ?? ''} | ` +
      `COs: ${courseCOs.length}`
    );

    if (!IS_DRY_RUN) {
      buildSnapshotForOffering(offering, course, courseCOs);
      // Best-effort timestamp: use session creation date as approximation
      offering.coSnapshotTakenAt = session?.createdAt ?? new Date();
      await offering.save();
      written++;
    } else {
      skipped++;
    }
  }

  // 5. Summary
  console.log('\n── Summary ──────────────────────────────────────────────');
  if (IS_DRY_RUN) {
    console.log(`  Would write snapshots: ${offerings.length - warned}`);
  } else {
    console.log(`  Snapshots written:     ${written}`);
  }
  console.log(`  Warnings (skipped):    ${warned}`);
  console.log(`  Mode:                  ${IS_DRY_RUN ? 'DRY-RUN — re-run with --run to write' : 'LIVE'}`);
  console.log('─────────────────────────────────────────────────────────\n');

  await mongoose.disconnect();
  console.log('✅  Disconnected. Done.');
}

main().catch((err) => {
  console.error('❌  Migration failed:', err);
  mongoose.disconnect();
  process.exit(1);
});

