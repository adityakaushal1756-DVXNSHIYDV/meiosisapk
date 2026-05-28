'use strict';

/**
 * Slot Generation Engine — Barrel Export
 * ─────────────────────────────────────────────────────────────────────────────
 * Import everything from this file for clean usage in routes:
 *   const { generateAndPersistSlots, getConfig, ... } = require('../slot-generation-engine');
 */

const { generateSlotsForRange } = require('./generator');
const { buildGenerationRange }  = require('./validator');
const { getConfig, upsertConfig } = require('./config-service');
const { createLog, getLogs }    = require('./log-service');
const { SlotStatus }            = require('@prisma/client');

/**
 * The main orchestration function.
 * Generates slots for the next N days and persists them to the database.
 * - Skips past dates (validator enforces this)
 * - Never overwrites BOOKED or CANCELLED slots
 * - Upserts AVAILABLE slots (safe to re-run)
 * - Writes an audit log entry on completion
 *
 * @param {import('@prisma/client').PrismaClient} prisma
 * @param {string} doctorId
 * @param {'SYSTEM'|'MANUAL'} triggeredBy
 * @param {number} lookaheadDays
 * @returns {Promise<{ slotsCreated: number, slotsSkipped: number, rangeStart: Date, rangeEnd: Date }>}
 */
async function generateAndPersistSlots(prisma, doctorId, triggeredBy = 'SYSTEM', lookaheadDays = 7) {
  // 1. Load config
  const config = await getConfig(prisma, doctorId);
  if (!config || !config.isActive) {
    return { slotsCreated: 0, slotsSkipped: 0, error: 'No active schedule config found.' };
  }

  // 2. Build valid date range (clamped to today+)
  const { rangeStart, rangeEnd } = buildGenerationRange(lookaheadDays);

  // 3. Compute slot descriptors
  const slotDescriptors = generateSlotsForRange(doctorId, config, rangeStart, rangeEnd);

  if (slotDescriptors.length === 0) {
    return { slotsCreated: 0, slotsSkipped: 0, rangeStart, rangeEnd };
  }

  // 4. Persist each slot — upsert by slotKey, but protect BOOKED/CANCELLED
  let slotsCreated = 0;
  let slotsSkipped = 0;

  // Fetch existing slot keys for this doctor in range to check protection
  const existingSlots = await prisma.appointmentSlot.findMany({
    where: {
      doctorId,
      startAt: { gte: rangeStart, lt: rangeEnd },
      status:  { in: [SlotStatus.BOOKED, SlotStatus.CANCELLED] },
    },
    select: { slotKey: true, status: true },
  });

  const protectedKeys = new Set(existingSlots.map(s => s.slotKey).filter(Boolean));

  // Upsert in batches for efficiency
  const BATCH_SIZE = 50;
  for (let i = 0; i < slotDescriptors.length; i += BATCH_SIZE) {
    const batch = slotDescriptors.slice(i, i + BATCH_SIZE);
    for (const slot of batch) {
      if (protectedKeys.has(slot.slotKey)) {
        slotsSkipped++;
        continue;
      }
      await prisma.appointmentSlot.upsert({
        where:  { slotKey: slot.slotKey },
        create: {
          doctorId:     slot.doctorId,
          startAt:      slot.startAt,
          endAt:        slot.endAt,
          slotDuration: slot.slotDuration,
          slotKey:      slot.slotKey,
          available:    true,
          status:       SlotStatus.AVAILABLE,
        },
        update: {
          // On re-generation, only update timing/duration — never status if it was set
          startAt:      slot.startAt,
          endAt:        slot.endAt,
          slotDuration: slot.slotDuration,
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

  return { slotsCreated, slotsSkipped, rangeStart, rangeEnd };
}

module.exports = {
  // Core orchestrator
  generateAndPersistSlots,
  // Sub-services (re-exported for use in route handlers)
  getConfig,
  upsertConfig,
  getLogs,
};
