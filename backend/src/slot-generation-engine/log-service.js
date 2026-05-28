'use strict';

/**
 * Log Service — SlotGenerationLog DB operations.
 * Records every slot generation run for audit/compliance purposes.
 */

/**
 * Creates a new generation log entry.
 *
 * @param {import('@prisma/client').PrismaClient} prisma
 * @param {object} data
 * @param {string} data.doctorId
 * @param {Date}   data.rangeStart
 * @param {Date}   data.rangeEnd
 * @param {number} data.slotsCreated
 * @param {number} data.slotsSkipped
 * @param {'SYSTEM'|'MANUAL'} data.triggeredBy
 * @returns {Promise<import('@prisma/client').SlotGenerationLog>}
 */
async function createLog(prisma, data) {
  return prisma.slotGenerationLog.create({
    data: {
      doctorId:     data.doctorId,
      rangeStart:   data.rangeStart,
      rangeEnd:     data.rangeEnd,
      slotsCreated: data.slotsCreated ?? 0,
      slotsSkipped: data.slotsSkipped ?? 0,
      triggeredBy:  data.triggeredBy  ?? 'SYSTEM',
    },
  });
}

/**
 * Fetches the generation log history for a doctor.
 *
 * @param {import('@prisma/client').PrismaClient} prisma
 * @param {string} doctorId
 * @param {number} limit - Max records to return (default 50)
 * @returns {Promise<import('@prisma/client').SlotGenerationLog[]>}
 */
async function getLogs(prisma, doctorId, limit = 50) {
  return prisma.slotGenerationLog.findMany({
    where:   { doctorId },
    orderBy: { createdAt: 'desc' },
    take:    limit,
  });
}

module.exports = { createLog, getLogs };
