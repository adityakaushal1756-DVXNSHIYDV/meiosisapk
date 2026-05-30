'use strict';

/**
 * Slot Generation Engine — Barrel Export
 * ─────────────────────────────────────────────────────────────────────────────
 * Import everything from this file for clean usage in routes:
 *   const { generateAndPersistSlots, getConfig, ... } = require('../slot-generation-engine');
 */

const { generateSlotsForRange, generateSlotsForDay } = require('./generator');
const { buildGenerationRange, getValidFromDate }      = require('./validator');
const { getConfig, upsertConfig }                     = require('./config-service');
const { createLog, getLogs }                          = require('./log-service');
const { SlotStatus }                                  = require('@prisma/client');

/**
 * The main orchestration function.
 * Generates slots for the next N days and persists them to the database.
 * - Skips past dates (validator enforces this)
 * - Never overwrites BOOKED, CANCELLED, or EXPIRED slots
 * - Only AVAILABLE slots are cleared + recreated (safe to re-run)
 * - Writes an audit log entry on completion
 * - lookaheadDays defaults to config.lookaheadDays if not explicitly passed
 *
 * @param {import('@prisma/client').PrismaClient} prisma
 * @param {string} doctorId
 * @param {'SYSTEM'|'MANUAL'} triggeredBy
 * @param {number|null} lookaheadDays  — if null, reads from config.lookaheadDays
 * @returns {Promise<{ slotsCreated: number, slotsSkipped: number, rangeStart: Date, rangeEnd: Date, lookaheadDays: number }>}
 */
async function generateAndPersistSlots(prisma, doctorId, triggeredBy = 'SYSTEM', lookaheadDays = null) {
  // 1. Load config
  const config = await getConfig(prisma, doctorId);
  if (!config || !config.isActive) {
    return { slotsCreated: 0, slotsSkipped: 0, error: 'No active schedule config found.' };
  }

  // Use config.lookaheadDays as the canonical window when not explicitly passed
  const effectiveLookahead = lookaheadDays != null
    ? Math.min(90, Math.max(3, Number(lookaheadDays)))
    : (config.lookaheadDays || 7);

  // 2. Build valid date range (clamped to today+)
  const { rangeStart, rangeEnd } = buildGenerationRange(effectiveLookahead);

  // 3. Compute slot descriptors
  const slotDescriptors = generateSlotsForRange(doctorId, config, rangeStart, rangeEnd);

  if (slotDescriptors.length === 0) {
    return { slotsCreated: 0, slotsSkipped: 0, rangeStart, rangeEnd, lookaheadDays: effectiveLookahead };
  }

  // 4. Persist each slot.
  //    IMPORTANT: Only clear AVAILABLE slots — EXPIRED, BOOKED, CANCELLED are NEVER touched.
  //    This means if a doctor updates config, expired/cancelled slots remain as audit history.
  let slotsCreated = 0;
  let slotsSkipped = 0;

  // Delete only AVAILABLE slots from rangeStart onwards (leaves EXPIRED/BOOKED/CANCELLED intact)
  // This cleans up all future AVAILABLE slots, including those beyond the new generation window.
  await prisma.appointmentSlot.deleteMany({
    where: {
      doctorId,
      startAt: { gte: rangeStart },
      status: SlotStatus.AVAILABLE,
    },
  });

  // Fetch all protected slots (BOOKED / CANCELLED / EXPIRED) to avoid conflicts
  const existingProtected = await prisma.appointmentSlot.findMany({
    where: {
      doctorId,
      startAt: { gte: rangeStart, lt: rangeEnd },
      status: { in: [SlotStatus.BOOKED, SlotStatus.CANCELLED, SlotStatus.EXPIRED] },
    },
    select: { slotKey: true, startAt: true },
  });

  const protectedKeys       = new Set(existingProtected.map(s => s.slotKey).filter(Boolean));
  const protectedStartTimes = new Set(existingProtected.map(s => s.startAt.getTime()));

  // Insert in batches for efficiency
  const BATCH_SIZE = 50;
  for (let i = 0; i < slotDescriptors.length; i += BATCH_SIZE) {
    const batch = slotDescriptors.slice(i, i + BATCH_SIZE);
    for (const slot of batch) {
      // Skip if a protected slot already occupies this time/key
      if (protectedKeys.has(slot.slotKey) || protectedStartTimes.has(slot.startAt.getTime())) {
        slotsSkipped++;
        continue;
      }

      await prisma.appointmentSlot.create({
        data: {
          doctorId:     slot.doctorId,
          startAt:      slot.startAt,
          endAt:        slot.endAt,
          slotDuration: slot.slotDuration,
          slotKey:      slot.slotKey,
          calledAt:     slot.startAt,
          available:    true,
          status:       SlotStatus.AVAILABLE,
        },
      });
      slotsCreated++;
    }
  }

  // 5. Write audit log
  await createLog(prisma, {
    doctorId,
    rangeStart,
    rangeEnd,
    slotsCreated,
    slotsSkipped,
    triggeredBy,
  });

  return { slotsCreated, slotsSkipped, rangeStart, rangeEnd, lookaheadDays: effectiveLookahead };
}

/**
 * Auto-advance check: if ALL of today's slots are expired/booked/cancelled (none available),
 * generate ONE extra day into the future beyond the configured lookahead window.
 *
 * Example: Doctor generates for 60 days. On day 2, today's slots all expire →
 * system generates one slot-day for day 61 (first working day after the 60-day window).
 *
 * @param {import('@prisma/client').PrismaClient} prisma
 * @param {string} doctorId
 * @returns {Promise<boolean>} whether a new day was generated
 */
async function autoAdvanceIfTodayExhausted(prisma, doctorId) {
  const today    = getValidFromDate(); // midnight UTC of IST today
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  // Count available slots for today
  const availableToday = await prisma.appointmentSlot.count({
    where: {
      doctorId,
      startAt: { gte: today, lt: tomorrow },
      status:  SlotStatus.AVAILABLE,
    },
  });

  if (availableToday > 0) return false; // today still has free slots — nothing to do

  // Load config to know how far forward we should be generating
  const config = await getConfig(prisma, doctorId);
  if (!config || !config.isActive) return false;

  const lookaheadDays = config.lookaheadDays || 7;

  // The end of the doctor's intended generation window
  const { rangeEnd } = buildGenerationRange(lookaheadDays);

  const workingDays = Array.isArray(config.workingDays) ? config.workingDays : [1, 2, 3, 4, 5];

  // Find the first working day AFTER the current lookahead window
  let nextDay = new Date(rangeEnd); // exclusive end → this is the day AFTER the last generated day
  let found = false;
  for (let i = 0; i < 14; i++) {
    if (workingDays.includes(nextDay.getUTCDay())) { found = true; break; }
    nextDay.setDate(nextDay.getDate() + 1);
  }
  if (!found) return false;

  // Check if AVAILABLE slots already exist for that day
  const dayEnd = new Date(nextDay);
  dayEnd.setDate(dayEnd.getDate() + 1);

  const existing = await prisma.appointmentSlot.count({
    where: {
      doctorId,
      startAt: { gte: nextDay, lt: dayEnd },
      status:  SlotStatus.AVAILABLE,
    },
  });

  if (existing > 0) return false; // already generated

  // Generate and persist the new day
  const newSlots = generateSlotsForDay(doctorId, nextDay, config);
  let created = 0;
  for (const slot of newSlots) {
    try {
      await prisma.appointmentSlot.create({
        data: {
          doctorId:     slot.doctorId,
          startAt:      slot.startAt,
          endAt:        slot.endAt,
          slotDuration: slot.slotDuration,
          slotKey:      slot.slotKey,
          calledAt:     slot.startAt,
          available:    true,
          status:       SlotStatus.AVAILABLE,
        },
      });
      created++;
    } catch (_) {
      // Silently skip duplicates (unique constraint violations)
    }
  }

  if (created > 0) {
    await createLog(prisma, {
      doctorId,
      rangeStart:   nextDay,
      rangeEnd:     dayEnd,
      slotsCreated: created,
      slotsSkipped: 0,
      triggeredBy:  'SYSTEM',
    });
  }

  return created > 0;
}

/**
 * Cancel all AVAILABLE slots for a specific date (YYYY-MM-DD in IST).
 * Marks them as CANCELLED — permanent, cannot be regenerated.
 * Only AVAILABLE slots are cancelled; BOOKED/EXPIRED/already-CANCELLED are untouched.
 *
 * @param {import('@prisma/client').PrismaClient} prisma
 * @param {string} doctorId
 * @param {string} dateKey  — "YYYY-MM-DD" in IST
 * @returns {Promise<{ cancelled: number }>}
 */
async function cancelDaySlots(prisma, doctorId, dateKey) {
  const IST_OFFSET_MIN = 330;
  // Parse dateKey as IST midnight → UTC
  const [y, m, d] = dateKey.split('-').map(Number);
  const dayStartUTC = new Date(0);
  dayStartUTC.setUTCFullYear(y, m - 1, d);
  dayStartUTC.setUTCHours(0, 0, 0, 0);
  // Shift from IST midnight → UTC
  const dayStart = new Date(dayStartUTC.getTime() - IST_OFFSET_MIN * 60 * 1000);
  const dayEnd   = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);

  const result = await prisma.appointmentSlot.updateMany({
    where: {
      doctorId,
      startAt: { gte: dayStart, lt: dayEnd },
      status:  SlotStatus.AVAILABLE,
    },
    data: {
      status:    SlotStatus.CANCELLED,
      available: false,
    },
  });

  return { cancelled: result.count };
}

module.exports = {
  generateAndPersistSlots,
  autoAdvanceIfTodayExhausted,
  cancelDaySlots,
  getConfig,
  upsertConfig,
  getLogs,
};
