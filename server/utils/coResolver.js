/**
 * coResolver.js — CO Versioning: Conditional Fetch Helpers
 *
 * This utility is the single source of truth for deciding whether to serve
 * live (global) Course Outcome data or frozen snapshot data, based on whether
 * a semester has been marked as "completed".
 *
 * Design contract:
 *   - coSnapshot present  → semester is completed  → serve FROZEN data
 *   - coSnapshot absent   → semester is active      → serve LIVE data
 *
 * Both paths return the SAME response shape (Fix 2: no frontend breakage).
 *
 * Usage:
 *   import { getEffectiveCOs, getEffectiveCoPoMapping, buildSnapshotForOffering }
 *     from '../utils/coResolver.js';
 */

import CourseOutcome from '../models/CourseOutcome.js';

// ─── Internal helper ──────────────────────────────────────────────────────────

/**
 * Deep-merges course-level and offering-level CO-PO mapping objects.
 * Both are Schema.Types.Mixed with shape: { "CO1": { "PO1": 1, "PO3": 1 }, ... }
 * Values of 1 or true indicate a mapping exists.
 * The offering-level map wins on conflict (it is the override).
 *
 * @param {Object} masterMap   - course.coPoMapping
 * @param {Object} offeringMap - offering.coPoMapping
 * @returns {Object} merged mapping
 */
function deepMergeCoPoMappings(masterMap = {}, offeringMap = {}) {
  const norm = (k) => String(k || '').replace(/\s+/g, '').toUpperCase();
  const merged = {};

  // Apply master map first
  Object.keys(masterMap).forEach((coKey) => {
    const normCo = norm(coKey);
    if (!merged[normCo]) merged[normCo] = {};
    const poMap = masterMap[coKey] || {};
    Object.keys(poMap).forEach((poKey) => {
      if (poMap[poKey] === 1 || poMap[poKey] === true) {
        merged[normCo][norm(poKey)] = 1;
      }
    });
  });

  // Override / extend with offering-level map
  Object.keys(offeringMap).forEach((coKey) => {
    const normCo = norm(coKey);
    if (!merged[normCo]) merged[normCo] = {};
    const poMap = offeringMap[coKey] || {};
    Object.keys(poMap).forEach((poKey) => {
      if (poMap[poKey] === 1 || poMap[poKey] === true) {
        merged[normCo][norm(poKey)] = 1;
      }
    });
  });

  return merged;
}

/**
 * Given a merged CO-PO mapping and a CO code, returns the list of mapped PO codes.
 * e.g. extractMappedPOs({ CO1: { PO1: 1, PO3: 1 } }, "CO1") → ["PO1", "PO3"]
 *
 * @param {Object} mergedMapping
 * @param {string} coCode - e.g. "CO1"
 * @returns {string[]}
 */
function extractMappedPOs(mergedMapping, coCode) {
  const norm = (k) => String(k || '').replace(/\s+/g, '').toUpperCase();
  const poMap = mergedMapping[norm(coCode)] || {};
  return Object.keys(poMap).filter((poKey) => poMap[poKey] === 1);
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Returns the effective list of Course Outcomes for a given offering.
 *
 * FROZEN path  (semester completed):
 *   Returns offering.coSnapshot — the array embedded at completion time.
 *   Shape: [{ code, description, originalId, mappedPOs: ["PO1", ...] }]
 *
 * LIVE path (semester active):
 *   Fetches current CourseOutcome documents from the DB and computes
 *   mappedPOs on-the-fly from the live merged coPoMapping.
 *   Returns the SAME shape as the frozen path (Fix 2 — consistent API shape).
 *
 * @param {Object} offering - A Mongoose CourseOffering document (or lean object).
 *   Must have: offering.coSnapshot, offering.coPoMapping, offering.course._id or offering.course
 * @param {Object|null} course - The populated Course document.
 *   Must have: course._id, course.coPoMapping
 *   Pass null only if you're certain offering.coSnapshot exists (completed semester).
 * @returns {Promise<Array<{ code, description, originalId, mappedPOs }>>}
 */
export async function getEffectiveCOs(offering, course = null) {
  // ── FROZEN path ──────────────────────────────────────────────────────────
  if (offering.coSnapshot && offering.coSnapshot.length > 0) {
    // Return the snapshot as-is — already has mappedPOs embedded.
    return offering.coSnapshot;
  }

  // ── LIVE path ─────────────────────────────────────────────────────────────
  const courseId = course?._id ?? offering.course?._id ?? offering.course;
  if (!courseId) {
    console.warn('[coResolver] getEffectiveCOs: could not resolve courseId — returning []');
    return [];
  }

  const liveCOs = await CourseOutcome.find({ course: courseId }).lean();

  // Sort by numeric suffix: CO1, CO2, ... CO12
  liveCOs.sort((a, b) => {
    const aNum = parseInt(a.code.replace(/^\D+/g, ''), 10) || 0;
    const bNum = parseInt(b.code.replace(/^\D+/g, ''), 10) || 0;
    return aNum - bNum;
  });

  // Compute live merged mapping once, then derive mappedPOs per CO (Fix 2)
  const mergedMapping = deepMergeCoPoMappings(
    course?.coPoMapping ?? {},
    offering.coPoMapping ?? {},
  );

  return liveCOs.map((co) => ({
    code:        co.code,
    description: co.description,
    originalId:  co._id.toString(),
    mappedPOs:   extractMappedPOs(mergedMapping, co.code), // Fix 2: not []
  }));
}

/**
 * Returns the effective CO-PO mapping matrix for a given offering.
 *
 * FROZEN path  (semester completed):
 *   Returns offering.coPoMappingSnapshot — the pre-merged matrix frozen at
 *   completion time. Drop-in replacement for the live merge block.
 *
 * LIVE path (semester active):
 *   Replicates the existing deep-merge logic from poRecommendationRoutes.js
 *   (lines 206–230) exactly, so math is unchanged.
 *
 * Shape (both paths): { "CO1": { "PO1": 1, "PO3": 1 }, "CO2": { "PO2": 1 } }
 *
 * @param {Object} offering - CourseOffering document/lean object.
 * @param {Object|null} course  - Populated Course document with coPoMapping.
 * @returns {Object} merged CO-PO mapping
 */
export function getEffectiveCoPoMapping(offering, course = null) {
  // ── FROZEN path ──────────────────────────────────────────────────────────
  if (offering.coPoMappingSnapshot && Object.keys(offering.coPoMappingSnapshot).length > 0) {
    return offering.coPoMappingSnapshot;
  }

  // ── LIVE path ─────────────────────────────────────────────────────────────
  return deepMergeCoPoMappings(
    course?.coPoMapping ?? {},
    offering.coPoMapping ?? {},
  );
}

/**
 * Builds the snapshot payload for a single CourseOffering at completion time.
 *
 * Called by the snapshot trigger in obeRoutes.js (PUT /sessions/:id).
 * Separated here so the trigger stays readable and this logic is testable.
 *
 * FIX 1 (N+1 prevention): This function does NOT fetch CourseOutcomes itself.
 * The caller (the session completion handler) pre-fetches ALL CourseOutcomes
 * for all relevant courses in one $in query and passes the matching slice here.
 *
 * @param {Object} offering     - The CourseOffering Mongoose document (mutable).
 * @param {Object} course       - The populated Course document (with coPoMapping).
 * @param {Array}  courseCOs    - Pre-fetched CourseOutcome docs for this course.
 *                                (Caller resolves from the bulk-fetch map — Fix 1)
 * @returns {void} Mutates the offering document in place. Caller must save().
 */
export function buildSnapshotForOffering(offering, course, courseCOs) {
  const mergedMapping = deepMergeCoPoMappings(
    course.coPoMapping ?? {},
    offering.coPoMapping ?? {},
  );

  // Sort COs by numeric suffix for consistent ordering in the snapshot
  const sorted = [...courseCOs].sort((a, b) => {
    const aNum = parseInt(a.code.replace(/^\D+/g, ''), 10) || 0;
    const bNum = parseInt(b.code.replace(/^\D+/g, ''), 10) || 0;
    return aNum - bNum;
  });

  // Mutate offering in-place
  offering.coSnapshot = sorted.map((co) => ({
    code:        co.code,
    description: co.description,
    originalId:  co._id.toString(),
    mappedPOs:   extractMappedPOs(mergedMapping, co.code),
  }));

  offering.coPoMappingSnapshot = mergedMapping;
  offering.coSnapshotTakenAt   = new Date();

  // Fix 3: Mongoose Mixed type requires explicit markModified to persist changes.
  offering.markModified('coPoMappingSnapshot');
}

