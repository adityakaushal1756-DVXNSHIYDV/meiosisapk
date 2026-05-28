'use strict';

/**
 * Core Slot Generation Algorithm
 * ─────────────────────────────────────────────────────────────────────────────
 * Generates appointment slots based on ClinicScheduleConfig.
 *
 * Rules:
 * - Slots span from clinicOpenTime to clinicCloseTime
 * - Each slot is exactly minutesPerPatient long
 * - Breaks are fully respected: no slot may overlap a break window
 * - When a break is encountered, cursor advances to break end and continues
 * - Remainder time (leftover < minutesPerPatient) is silently ignored
 * - Slot key format: {doctorId}-{YYYY-MM-DD}-{HH:mm} (canonical, unique)
 * - Generation is idempotent: existing AVAILABLE slots are updated (safe),
 *   existing BOOKED/CANCELLED slots are NEVER overwritten
 */

const { buildGenerationRange } = require('./validator');

/**
 * Parses a "HH:mm" time string into total minutes from midnight.
 * @param {string} timeStr
 * @returns {number}
 */
function parseMinutes(timeStr) {
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Formats total minutes from midnight as "HH:mm".
 * @param {number} totalMinutes
 * @returns {string}
 */
function formatTime(totalMinutes) {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Formats a Date as a local YYYY-MM-DD string (in the system/UTC timezone).
 * @param {Date} date
 * @returns {string}
 */
function formatDateLocal(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Builds a canonical slot key.
 * Format: {doctorId}-{YYYY-MM-DD}-{HH:mm}
 *
 * @param {string} doctorId
 * @param {Date} dateUTC - midnight UTC date of the slot day
 * @param {number} startMinutes - minutes from midnight
 * @returns {string}
 */
function buildSlotKey(doctorId, dateUTC, startMinutes) {
  return `${doctorId}-${formatDateLocal(dateUTC)}-${formatTime(startMinutes)}`;
}

/**
 * Given a config's break array, returns them parsed and sorted by start time.
 * @param {Array<{label:string, start:string, end:string}>} breaks
 * @returns {Array<{label:string, startMin:number, endMin:number}>}
 */
function parseBreaks(breaks) {
  return (breaks || [])
    .map(b => ({
      label: b.label || 'Break',
      startMin: parseMinutes(b.start),
      endMin: parseMinutes(b.end),
    }))
    .filter(b => b.endMin > b.startMin) // guard: ignore malformed breaks
    .sort((a, b) => a.startMin - b.startMin);
}

/**
 * Generates slot descriptors for a single clinic day.
 * Returns an array of plain objects (NOT DB records).
 *
 * @param {string} doctorId
 * @param {Date} dayDate - midnight UTC of the target date
 * @param {object} config - ClinicScheduleConfig record
 * @returns {Array<{slotKey, startAt, endAt, slotDuration, doctorId}>}
 */
function generateSlotsForDay(doctorId, dayDate, config) {
  const openMin  = parseMinutes(config.clinicOpenTime);
  const closeMin = parseMinutes(config.clinicCloseTime);
  const duration = config.minutesPerPatient;
  const breaks   = parseBreaks(config.breaks || []);

  const slots = [];
  let cursor = openMin;

  while (cursor + duration <= closeMin) {
    const slotStart = cursor;
    const slotEnd   = cursor + duration;

    // Check if this slot overlaps any break
    let hitBreak = null;
    for (const br of breaks) {
      // Overlap condition: slot starts before break ends AND slot ends after break starts
      if (slotStart < br.endMin && slotEnd > br.startMin) {
        hitBreak = br;
        break;
      }
    }

    if (hitBreak) {
      // Advance cursor to the end of the break and retry
      cursor = hitBreak.endMin;
      continue;
    }

    // Valid slot — build the descriptor.
    // We treat slotStart as minutes from IST midnight.
    // IST is UTC+5:30 (330 minutes).
    const IST_OFFSET_MIN = 330;
    const startAt = new Date(dayDate.getTime() + (slotStart - IST_OFFSET_MIN) * 60 * 1000);
    const endAt   = new Date(dayDate.getTime() + (slotEnd - IST_OFFSET_MIN) * 60 * 1000);

    slots.push({
      slotKey:      buildSlotKey(doctorId, dayDate, slotStart),
      startAt,
      endAt,
      slotDuration: duration,
      doctorId,
    });

    cursor = slotEnd;
  }

  // Remainder time (< duration before close or next break) is silently dropped.
  return slots;
}

/**
 * Generates all slots for the given date range based on config.
 * Returns an array of slot descriptors for all qualifying days.
 *
 * @param {string} doctorId
 * @param {object} config - ClinicScheduleConfig (includes workingDays, breaks, etc.)
 * @param {Date} rangeStart - inclusive start date (already clamped to today+)
 * @param {Date} rangeEnd - exclusive end date
 * @returns {Array<{slotKey, startAt, endAt, slotDuration, doctorId}>}
 */
function generateSlotsForRange(doctorId, config, rangeStart, rangeEnd) {
  const workingDays = Array.isArray(config.workingDays) ? config.workingDays : [1, 2, 3, 4, 5];
  const allSlots = [];

  const current = new Date(rangeStart);
  while (current < rangeEnd) {
    const dayOfWeek = current.getUTCDay(); // 0=Sun, 6=Sat
    if (workingDays.includes(dayOfWeek)) {
      const daySlots = generateSlotsForDay(doctorId, new Date(current), config);
      allSlots.push(...daySlots);
    }
    current.setDate(current.getDate() + 1);
  }

  return allSlots;
}

module.exports = {
  generateSlotsForRange,
  generateSlotsForDay,
  parseMinutes,
  formatTime,
  buildSlotKey,
};
