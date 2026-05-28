'use strict';

/**
 * Slots API Route
 * ─────────────────────────────────────────────────────────────────────────────
 * All slot-related API endpoints. Imports from the slot-generation-engine folder.
 *
 * Endpoints:
 *   GET  /slots/config/:doctorId        → fetch clinic schedule config
 *   PUT  /slots/config/:doctorId        → save/update clinic schedule config
 *   POST /slots/generate/:doctorId      → trigger slot generation
 *   POST /slots/cancel-day/:doctorId    → cancel all AVAILABLE slots for a date (OTP required)
 *   GET  /slots/:doctorId               → list generated slots (with date range filter)
 *   GET  /slots/logs/:doctorId          → fetch generation audit logs
 *   GET  /slots/preview/:doctorId       → preview slot count without writing
 */

const express      = require('express');
const router       = express.Router();
const prisma       = require('../lib/prisma');
const asyncHandler = require('../lib/async-handler');
const {
  generateAndPersistSlots,
  autoAdvanceIfTodayExhausted,
  cancelDaySlots,
  getConfig,
  upsertConfig,
  getLogs,
} = require('../slot-generation-engine');
const { generateSlotsForRange } = require('../slot-generation-engine/generator');
const { buildGenerationRange }  = require('../slot-generation-engine/validator');
const { SlotStatus }            = require('@prisma/client');

// ── Config ────────────────────────────────────────────────────────────────────

/**
 * GET /slots/config/:doctorId
 * Returns the current clinic schedule config. Returns a sensible default
 * if none exists yet (so the UI always has something to render).
 */
router.get('/config/:doctorId', asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  const config = await getConfig(prisma, doctorId);

  if (!config) {
    return res.json({
      doctorId,
      clinicOpenTime:    '09:00',
      clinicCloseTime:   '18:00',
      minutesPerPatient: 15,
      workingDays:       [1, 2, 3, 4, 5],
      breaks:            [{ label: 'Lunch Break', start: '13:00', end: '14:00' }],
      lookaheadDays:     7,
      isActive:          false,
      _isDefault:        true,
    });
  }

  res.json(config);
}));

/**
 * PUT /slots/config/:doctorId
 * Creates or fully replaces the clinic schedule config.
 * Body: { clinicOpenTime, clinicCloseTime, minutesPerPatient, workingDays, breaks, lookaheadDays }
 */
router.put('/config/:doctorId', asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  const { clinicOpenTime, clinicCloseTime, minutesPerPatient, workingDays, breaks, lookaheadDays } = req.body;

  if (!clinicOpenTime || !clinicCloseTime || !minutesPerPatient) {
    return res.status(400).json({
      error: 'clinicOpenTime, clinicCloseTime, and minutesPerPatient are required.'
    });
  }

  if (minutesPerPatient < 5 || minutesPerPatient > 120) {
    return res.status(400).json({ error: 'minutesPerPatient must be between 5 and 120.' });
  }

  const config = await upsertConfig(prisma, doctorId, {
    clinicOpenTime,
    clinicCloseTime,
    minutesPerPatient: Number(minutesPerPatient),
    workingDays:       workingDays || [1, 2, 3, 4, 5],
    breaks:            breaks || [],
    isActive:          true,
    lookaheadDays:     Number(lookaheadDays) || 7,
  });

  res.json(config);
}));

// ── Slot Generation ───────────────────────────────────────────────────────────

/**
 * POST /slots/generate/:doctorId
 * Triggers slot generation. lookaheadDays in body overrides config value.
 * Body (optional): { lookaheadDays: 7, triggeredBy: 'MANUAL' }
 */
router.post('/generate/:doctorId', asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  // Pass null to let the engine read from config unless explicitly overridden
  const lookaheadDays = req.body?.lookaheadDays != null ? Number(req.body.lookaheadDays) : null;
  const triggeredBy   = req.body?.triggeredBy === 'MANUAL' ? 'MANUAL' : 'SYSTEM';

  const doctor = await prisma.doctor.findUnique({ where: { id: doctorId }, select: { id: true } });
  if (!doctor) return res.status(404).json({ error: 'Doctor not found.' });

  const result = await generateAndPersistSlots(prisma, doctorId, triggeredBy, lookaheadDays);
  if (result.error) return res.status(422).json({ error: result.error });

  res.json({
    success:      true,
    slotsCreated: result.slotsCreated,
    slotsSkipped: result.slotsSkipped,
    lookaheadDays: result.lookaheadDays,
    rangeStart:   result.rangeStart,
    rangeEnd:     result.rangeEnd,
    triggeredBy,
  });
}));

// ── Cancel Day ────────────────────────────────────────────────────────────────

/**
 * POST /slots/cancel-day/:doctorId
 * Permanently cancels all AVAILABLE slots for a specific date.
 * Requires OTP verification. Cancelled slots cannot be regenerated.
 *
 * Body: { dateKey: "YYYY-MM-DD", otp: "1234" }
 */
router.post('/cancel-day/:doctorId', asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  const { dateKey, otp } = req.body;

  if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return res.status(400).json({ error: 'dateKey must be a valid YYYY-MM-DD string.' });
  }

  // OTP verification — hardcoded 1234 as specified
  if (String(otp) !== '1234') {
    return res.status(403).json({ error: 'Invalid OTP. Cancellation denied.' });
  }

  const doctor = await prisma.doctor.findUnique({ where: { id: doctorId }, select: { id: true } });
  if (!doctor) return res.status(404).json({ error: 'Doctor not found.' });

  const result = await cancelDaySlots(prisma, doctorId, dateKey);

  res.json({
    success:   true,
    dateKey,
    cancelled: result.cancelled,
    message:   `${result.cancelled} slot(s) permanently cancelled for ${dateKey}. This cannot be undone.`,
  });
}));

// ── Preview ───────────────────────────────────────────────────────────────────

/**
 * GET /slots/preview/:doctorId
 * Returns how many slots the current config WOULD generate for the configured
 * lookahead window, without writing anything to the database.
 * Query params: lookaheadDays (override), config (JSON inline override)
 */
router.get('/preview/:doctorId', asyncHandler(async (req, res) => {
  const { doctorId } = req.params;

  const configOverride = req.query.config ? JSON.parse(req.query.config) : null;
  let config = configOverride || await getConfig(prisma, doctorId);
  if (!config) return res.json({ totalSlots: 0, slotsPerDay: [], message: 'No config set.' });

  const lookaheadDays = Number(req.query.lookaheadDays) || config.lookaheadDays || 7;
  const { rangeStart, rangeEnd } = buildGenerationRange(lookaheadDays);
  const slots = generateSlotsForRange(doctorId, config, rangeStart, rangeEnd);

  const byDate = {};
  for (const slot of slots) {
    const dateKey = slot.startAt.toISOString().slice(0, 10);
    byDate[dateKey] = (byDate[dateKey] || 0) + 1;
  }

  res.json({
    totalSlots:   slots.length,
    slotsPerDay:  Object.entries(byDate).map(([date, count]) => ({ date, count })),
    lookaheadDays,
    rangeStart,
    rangeEnd,
  });
}));

// ── Slot Listing ──────────────────────────────────────────────────────────────

/**
 * GET /slots/:doctorId
 * Returns generated slots. Fetches for config.lookaheadDays + buffer for auto-advanced day.
 * Query params: from, to, status (AVAILABLE|BOOKED|CANCELLED|EXPIRED)
 */
router.get('/:doctorId', asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  const { from, to, status } = req.query;

  // Read config to know how many days to show
  const config    = await getConfig(prisma, doctorId);
  const lookahead = (config?.lookaheadDays || 7) + 2; // +2 buffer for auto-advanced days

  const { rangeStart, rangeEnd } = buildGenerationRange(lookahead);

  const where = {
    doctorId,
    startAt: {
      gte: from ? new Date(from) : rangeStart,
      lt:  to   ? new Date(to)   : rangeEnd,
    },
  };

  if (status && Object.values(SlotStatus).includes(status)) {
    where.status = status;
  }

  // Auto-expire AVAILABLE slots whose startAt has already passed
  const now = new Date();
  await prisma.appointmentSlot.updateMany({
    where: {
      doctorId,
      status:  SlotStatus.AVAILABLE,
      startAt: { lte: now },
    },
    data: { status: SlotStatus.EXPIRED, available: false },
  });

  // Auto-advance: if today is exhausted, generate the next working day beyond the lookahead window
  let autoAdvanced = false;
  try {
    autoAdvanced = await autoAdvanceIfTodayExhausted(prisma, doctorId);
  } catch (err) {
    console.error('[Slots] Auto-advance failed:', err.message);
  }

  const slots = await prisma.appointmentSlot.findMany({
    where,
    orderBy: { startAt: 'asc' },
    include: {
      appointments: {
        select: { id: true, patientId: true, status: true, patient: { select: { name: true } } }
      }
    }
  });

  const lastLog = await prisma.slotGenerationLog.findFirst({
    where:   { doctorId },
    orderBy: { createdAt: 'desc' },
  });

  res.json({
    slots,
    lastGeneration: lastLog,
    autoAdvanced,
    lookaheadDays:  config?.lookaheadDays || 7,
  });
}));

// ── Audit Logs ────────────────────────────────────────────────────────────────

/**
 * GET /slots/logs/:doctorId
 * Returns the slot generation audit log for a doctor.
 * Query params: limit (default 50)
 */
router.get('/logs/:doctorId', asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  const logs = await getLogs(prisma, doctorId, limit);
  res.json(logs);
}));

module.exports = router;
