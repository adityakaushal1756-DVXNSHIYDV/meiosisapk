'use strict';

/**
 * Slot Validity System
 * ─────────────────────────────────────────────────────────────────────────────
 * Enforces the rule: slot generation NEVER touches past-date slots.
 * Past slots (date < today midnight) are immutable regardless of config changes.
 *
 * A doctor can freely edit their clinic schedule; only TODAY and FUTURE
 * appointment slots are regenerated. Historical slots remain intact for audit.
 */

/**
 * Returns the earliest date from which generation is allowed.
 * Returns a UTC Date object representing midnight of the current IST date.
 */
function getValidFromDate() {
  const now = new Date();
  // Shift to IST (+5:30)
  const istDate = new Date(now.getTime() + 330 * 60 * 1000);
  
  // Construct a logical UTC date (e.g. 2026-05-28T00:00:00Z)
  const logicalDate = new Date(0);
  logicalDate.setUTCFullYear(istDate.getUTCFullYear());
  logicalDate.setUTCMonth(istDate.getUTCMonth());
  logicalDate.setUTCDate(istDate.getUTCDate());
  logicalDate.setUTCHours(0, 0, 0, 0);
  
  return logicalDate;
}

/**
 * Clamps a requested start date to the earliest valid date.
 * If requestedStart is in the past, returns today midnight instead.
 *
 * @param {Date|null} requestedStart - Optional override start date
 * @returns {Date} - The actual valid start date
 */
function clampRangeStart(requestedStart = null) {
  const validFrom = getValidFromDate();
  if (!requestedStart || requestedStart < validFrom) {
    return validFrom;
  }
  return requestedStart;
}

/**
 * Builds the generation date range for the next N days starting from today.
 *
 * @param {number} lookaheadDays - How many days forward to generate (default 7)
 * @param {Date|null} from - Optional override start
 * @returns {{ rangeStart: Date, rangeEnd: Date }}
 */
function buildGenerationRange(lookaheadDays = 7, from = null) {
  const rangeStart = clampRangeStart(from);
  const rangeEnd = new Date(rangeStart);
  rangeEnd.setDate(rangeEnd.getDate() + lookaheadDays);
  rangeEnd.setUTCHours(0, 0, 0, 0);
  return { rangeStart, rangeEnd };
}

/**
 * Checks whether a given date is in the valid (future) range.
 * Slots on dates before today are considered immutable.
 *
 * @param {Date} date
 * @returns {boolean}
 */
function isDateValid(date) {
  return date >= getValidFromDate();
}

module.exports = {
  getValidFromDate,
  clampRangeStart,
  buildGenerationRange,
  isDateValid,
};
