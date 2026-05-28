'use strict';

/**
 * Slots API Route
 * ─────────────────────────────────────────────────────────────────────────────
 * All slot-related API endpoints. Imports from the slot-generation-engine folder.
 *
 * Endpoints:
 *   GET  /slots/config/:doctorId        → fetch clinic schedule config
 *   PUT  /slots/config/:doctorId        → save/update clinic schedule config
 *   POST /slots/generate/:doctorId      → trigger slot generation for next 7 days
 *   GET  /slots/:doctorId               → list generated slots (with date range filter)
 *   GET  /slots/logs/:doctorId          → fetch generation audit logs
 *   GET  /slots/preview/:doctorId       → preview how many slots a config would generate (no DB write)
 */

const express = require('express');
const router  = express.Router();
const prisma  = require('../lib/prisma');
const asyncHandler = require('../lib/async-handler');
const {
  generateAndPersistSlots,
  getConfig,
  upsertConfig,
  getLogs,
} = require('../slot-generation-engine');
const { generateSlotsForRange } = require('../slot-generation-engine/generator');
const { buildGenerationRange }  = require('../slot-generation-engine/validator');
const { SlotStatus } = require('@prisma/client');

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
    // Return default config shape for fresh clinics
    return res.json({
      doctorId,
      clinicOpenTime:    '09:00',
      clinicCloseTime:   '18:00',
      minutesPerPatient: 15,
      workingDays:       [1, 2, 3, 4, 5],
      breaks:            [{ label: 'Lunch Break', start: '13:00', end: '14:00' }],
      isActive:          false,
      _isDefault:        true,
    });
  }

  res.json(config);
}));

/**
 * PUT /slots/config/:doctorId
 * Creates or fully replaces the clinic schedule config.
 * Body: { clinicOpenTime, clinicCloseTime, minutesPerPatient, workingDays, breaks }
 */
router.put('/config/:doctorId', asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  const { clinicOpenTime, clinicCloseTime, minutesPerPatient, workingDays, breaks } = req.body;

  if (!clinicOpenTime || !clinicCloseTime || !minutesPerPatient) {
    return res.status(400).json({
      error: 'clinicOpenTime, clinicCloseTime, and minutesPerPatient are required.'
    });
  }

  if (minutesPerPatient < 5 || minutesPerPatient > 120) {
    return res.status(400).json({
      error: 'minutesPerPatient must be between 5 and 120.'
    });
  }

  const config = await upsertConfig(prisma, doctorId, {
    clinicOpenTime,
    clinicCloseTime,
    minutesPerPatient: Number(minutesPerPatient),
    workingDays:       workingDays || [1, 2, 3, 4, 5],
    breaks:            breaks || [],
    isActive:          true,
  });

  res.json(config);
}));

// ── Slot Generation ───────────────────────────────────────────────────────────

/**
 * POST /slots/generate/:doctorId
 * Triggers slot generation for the next 7 days.
 * Idempotent — safe to call multiple times.
 * Body (optional): { lookaheadDays: 7, triggeredBy: 'MANUAL' }
 */
router.post('/generate/:doctorId', asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  const lookaheadDays = Number(req.body?.lookaheadDays) || 7;
  const triggeredBy   = req.body?.triggeredBy === 'MANUAL' ? 'MANUAL' : 'SYSTEM';

  // Verify doctor exists
  const doctor = await prisma.doctor.findUnique({ where: { id: doctorId }, select: { id: true } });
  if (!doctor) {
    return res.status(404).json({ error: 'Doctor not found.' });
  }

  const result = await generateAndPersistSlots(prisma, doctorId, triggeredBy, lookaheadDays);

  if (result.error) {
    return res.status(422).json({ error: result.error });
  }

  res.json({
    success:      true,
    slotsCreated: result.slotsCreated,
    slotsSkipped: result.slotsSkipped,
    rangeStart:   result.rangeStart,
    rangeEnd:     result.rangeEnd,
    triggeredBy,
  });
}));

/**
 * GET /slots/preview/:doctorId
 * Returns how many slots the current config WOULD generate for the next 7 days,
 * without writing anything to the database.
 * Used by the live preview card in the settings UI.
 */
router.get('/preview/:doctorId', asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  const lookaheadDays = Number(req.query.lookaheadDays) || 7;

  // Accept inline config overrides from query params for live preview
  const configOverride = req.query.config ? JSON.parse(req.query.config) : null;

  let config = configOverride || await getConfig(prisma, doctorId);
  if (!config) {
    return res.json({ totalSlots: 0, slotsPerDay: [], message: 'No config set.' });
  }

  const { rangeStart, rangeEnd } = buildGenerationRange(lookaheadDays);
  const slots = generateSlotsForRange(doctorId, config, rangeStart, rangeEnd);

  // Group by date
  const byDate = {};
  for (const slot of slots) {
    const dateKey = slot.startAt.toISOString().slice(0, 10);
    byDate[dateKey] = (byDate[dateKey] || 0) + 1;
  }

  res.json({
    totalSlots:  slots.length,
    slotsPerDay: Object.entries(byDate).map(([date, count]) => ({ date, count })),
    rangeStart,
    rangeEnd,
  });
}));

// ── Slot Listing ──────────────────────────────────────────────────────────────

/**
 * GET /slots/:doctorId
 * Returns generated slots with optional date range and status filters.
 * Query params: from, to, status (AVAILABLE|BOOKED|CANCELLED)
 */
router.get('/:doctorId', asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  const { from, to, status } = req.query;

  // Default: next 7 days
  const { rangeStart, rangeEnd } = buildGenerationRange(7);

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

  const slots = await prisma.appointmentSlot.findMany({
    where,
    orderBy: { startAt: 'asc' },
    include: {
      appointments: {
        select: { id: true, patientId: true, status: true, patient: { select: { name: true } } }
      }
    }
  });

  // Also return the latest generation log for context
  const lastLog = await prisma.slotGenerationLog.findFirst({
    where:   { doctorId },
    orderBy: { createdAt: 'desc' },
  });

  res.json({ slots, lastGeneration: lastLog });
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
