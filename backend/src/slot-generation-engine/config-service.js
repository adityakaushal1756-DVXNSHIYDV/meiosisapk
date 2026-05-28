'use strict';

/**
 * Config Service — ClinicScheduleConfig DB operations.
 */

/**
 * Fetches the clinic schedule config for a doctor.
 * Returns null if no config exists yet.
 *
 * @param {import('@prisma/client').PrismaClient} prisma
 * @param {string} doctorId
 * @returns {Promise<import('@prisma/client').ClinicScheduleConfig | null>}
 */
async function getConfig(prisma, doctorId) {
  return prisma.clinicScheduleConfig.findUnique({ where: { doctorId } });
}

/**
 * Creates or fully replaces the clinic schedule config for a doctor.
 *
 * @param {import('@prisma/client').PrismaClient} prisma
 * @param {string} doctorId
 * @param {object} data
 * @param {string} data.clinicOpenTime   - "HH:mm" (24h)
 * @param {string} data.clinicCloseTime  - "HH:mm" (24h)
 * @param {number} data.minutesPerPatient
 * @param {number[]} data.workingDays    - e.g. [1,2,3,4,5]
 * @param {Array<{label:string,start:string,end:string}>} data.breaks
 * @param {number} [data.lookaheadDays]  - How many days of slots to generate (3–90)
 * @returns {Promise<import('@prisma/client').ClinicScheduleConfig>}
 */
async function upsertConfig(prisma, doctorId, data) {
  const payload = {
    clinicOpenTime:    data.clinicOpenTime,
    clinicCloseTime:   data.clinicCloseTime,
    minutesPerPatient: Number(data.minutesPerPatient),
    workingDays:       Array.isArray(data.workingDays) ? data.workingDays : [1, 2, 3, 4, 5],
    breaks:            Array.isArray(data.breaks) ? data.breaks : [],
    isActive:          data.isActive !== undefined ? data.isActive : true,
    lookaheadDays:     Math.min(90, Math.max(3, Number(data.lookaheadDays) || 7)),
  };

  return prisma.clinicScheduleConfig.upsert({
    where:  { doctorId },
    create: { doctorId, ...payload },
    update: payload,
  });
}

module.exports = { getConfig, upsertConfig };
