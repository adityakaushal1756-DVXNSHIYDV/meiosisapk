const express = require('express');
const path = require('path');
const prisma = require('../lib/prisma');
const asyncHandler = require('../lib/async-handler');
const { ensureFutureAppointmentSlots } = require('../lib/appointment-slots');

const { parseDurationToDays } = require('../lib/parse-duration');

const { authMiddleware } = require('../middleware/auth-middleware');

const router = express.Router();

/**
 * Compute real-time isActive for a PrescriptionItem.
 * Priority:
 *   1. item.durationDays  (stored numeric — set by new emr.js)
 *   2. parseDurationToDays(item.timing)  (self-healing fallback: parse the raw text)
 *   3. rx.durationDays   (prescription-wide fallback)
 *   4. 30 days           (hard default)
 */
function computeItemIsActive(item, rxStartDate, rxDurationDays) {
  const now = new Date();
  const startDate = rxStartDate ? new Date(rxStartDate) : now;
  // Resolve the most accurate duration available
  const itemDays =
    item.durationDays ??
    parseDurationToDays(item.timing) ??
    rxDurationDays ??
    30;
  const expiryMs = startDate.getTime() + itemDays * 24 * 60 * 60 * 1000;
  return now.getTime() <= expiryMs;
}

/**
 * Enrich all prescriptions (and their items) with real-time isActive.
 */
function enrichPrescriptions(prescriptions) {
  return prescriptions.map(rx => {
    const enrichedItems = (rx.items || []).map(item => ({
      ...item,
      isActive: computeItemIsActive(item, rx.startDate, rx.durationDays),
    }));

    const rxIsActive = enrichedItems.length > 0
      ? enrichedItems.some(i => i.isActive)
      : computeItemIsActive({ durationDays: null }, rx.startDate, rx.durationDays);

    return { ...rx, items: enrichedItems, isActive: rxIsActive };
  });
}

// Get all patients
router.get('/', asyncHandler(async (req, res) => {
  const patients = await prisma.patient.findMany({
    orderBy: { name: 'asc' }
  });
  res.json(patients);
}));

// Search patients by query (name, ID, phone)
router.get('/search', authMiddleware, asyncHandler(async (req, res) => {
  const { q } = req.query;
  if (!q) return res.json([]);

  const patients = await prisma.patient.findMany({
    where: {
      OR: [
        { name: { contains: String(q), mode: 'insensitive' } },
        { meiosisId: { contains: String(q) } },
        { universalCode: { contains: String(q) } },
        { phone: { contains: String(q) } }
      ]
    },
    take: 10,
    orderBy: { name: 'asc' }
  });

  res.json(patients);
}));

// Check if a 10-digit code is available (not taken by any patient)
router.get('/check-code', asyncHandler(async (req, res) => {
  const { code } = req.query;
  if (!code || !/^\d{10}$/.test(String(code))) {
    return res.status(400).json({ error: 'code must be exactly 10 digits.' });
  }
  const existing = await prisma.patient.findUnique({ where: { universalCode: String(code) } });
  res.json({ available: !existing });
}));

// Set the patient's chosen Meiosis code
router.patch('/setup-code', asyncHandler(async (req, res) => {
  const { patientId, code } = req.body;
  if (!patientId || !code || !/^\d{10}$/.test(String(code))) {
    return res.status(400).json({ error: 'patientId and a 10-digit code are required.' });
  }
  const existing = await prisma.patient.findUnique({ where: { universalCode: String(code) } });
  if (existing && existing.id !== patientId) {
    return res.status(409).json({ error: 'This code is already taken. Please choose another.' });
  }
  const updated = await prisma.patient.update({
    where: { id: String(patientId) },
    data: { universalCode: String(code) }
  });
  res.json({ success: true, universalCode: updated.universalCode });
}));

router.get('/profile', asyncHandler(async (req, res) => {
  const { id } = req.query;
  if (!id) {
    return res.status(400).json({ error: 'id query parameter is required' });
  }
  const patient = await prisma.patient.findFirst({
    where: { OR: [{ id: String(id) }, { meiosisId: String(id) }, { universalCode: String(id) }] },
    include: {
      appointments: {
        include: {
          doctor: true,
          appointmentSlot: true,
          queueEntry: true,
          payment: true
        },
        orderBy: { scheduledDate: 'asc' }
      },
      prescriptions: {
        include: { doctor: true, items: true },
        orderBy: { startDate: 'desc' }
      },
      labReports: {
        include: { doctor: true },
        orderBy: { reportDate: 'desc' }
      },
      hpNotes: {
        include: { doctor: true },
        orderBy: { noteDate: 'desc' }
      },
      doctorLinks: {
        include: { doctor: true }
      },
      preferences: true
    }
  });

  if (!patient) {
    return res.status(404).json({ error: 'Patient not found' });
  }

  // Enrich prescriptions with real-time isActive per item and per prescription
  const enrichedPatient = {
    ...patient,
    prescriptions: enrichPrescriptions(patient.prescriptions || []),
  };

  console.log("--------------------------------------------------");
  console.log(`[DEBUG] PATIENT ROOT FIELDS for ${id}:`);
  console.log(`  - breakfastTime: ${enrichedPatient.breakfastTime}`);
  console.log(`  - allergens: ${enrichedPatient.allergens}`);
  console.log(`  - name: ${enrichedPatient.name}`);
  console.log("--------------------------------------------------");

  res.json(enrichedPatient);
}));



async function loadPatientWithRecords(id) {
  const now = new Date();
  
  // Lazily mark appointments as COMPLETED if the slot's calledAt or endAt is in the past, or if the slot is explicitly EXPIRED
  const expiredAppointments = await prisma.appointment.findMany({
    where: {
      status: 'CONFIRMED',
      patient: { OR: [{ id: String(id) }, { meiosisId: String(id) }, { universalCode: String(id) }] },
      appointmentSlot: {
        OR: [
          { status: 'EXPIRED' },
          { calledAt: { lte: now } },
          { endAt: { lte: now } }
        ]
      }
    },
    select: { id: true }
  });

  if (expiredAppointments.length > 0) {
    await prisma.appointment.updateMany({
      where: { id: { in: expiredAppointments.map(a => a.id) } },
      data: { status: 'COMPLETED' }
    });
  }

  return prisma.patient.findFirst({
    where: { OR: [{ id: String(id) }, { meiosisId: String(id) }, { universalCode: String(id) }] },
    include: {
      appointments: {
        include: {
          doctor: true,
          appointmentSlot: true,
          queueEntry: true,
          payment: true
        },
        orderBy: { scheduledDate: 'asc' }
      },
      prescriptions: {
        include: { doctor: true, items: true },
        orderBy: { startDate: 'desc' }
      },
      labReports: {
        include: { doctor: true },
        orderBy: { reportDate: 'desc' }
      },
      hpNotes: {
        include: { doctor: true },
        orderBy: { noteDate: 'desc' }
      },
      preferences: true
    }
  });
}



/* ─────────────────────────────────────────────────────────────
   GET /api/patients/:id/share-settings
   Returns patient's share settings { fullAccess, labOnly, summaryOnly }
   :id can be patient DB id, meiosisId, or universalCode
───────────────────────────────────────────────────────────── */
router.get('/:id/share-settings', asyncHandler(async (req, res) => {
  const patient = await prisma.patient.findFirst({
    where: { OR: [{ id: req.params.id }, { meiosisId: req.params.id }, { universalCode: req.params.id }] },
    select: { shareSettings: true }
  });
  if (!patient) return res.status(404).json({ error: 'Patient not found' });

  const defaults = { fullAccess: false, labOnly: false, summaryOnly: false };
  const settings = patient.shareSettings
    ? { ...defaults, ...(patient.shareSettings) }
    : defaults;

  res.json(settings);
}));

/* ─────────────────────────────────────────────────────────────
   PATCH /api/patients/:id/share-settings
   Body: { fullAccess?, labOnly?, summaryOnly? }
   Saves the patient's share control choices
───────────────────────────────────────────────────────────── */
router.patch('/:id/share-settings', asyncHandler(async (req, res) => {
  const { fullAccess, labOnly, summaryOnly } = req.body;

  const patient = await prisma.patient.findFirst({
    where: { OR: [{ id: req.params.id }, { meiosisId: req.params.id }, { universalCode: req.params.id }] }
  });
  if (!patient) return res.status(404).json({ error: 'Patient not found' });

  const current = (patient.shareSettings && typeof patient.shareSettings === 'object')
    ? patient.shareSettings
    : { fullAccess: false, labOnly: false, summaryOnly: false };

  const updated = {
    fullAccess:   typeof fullAccess   === 'boolean' ? fullAccess   : current.fullAccess,
    labOnly:      typeof labOnly      === 'boolean' ? labOnly      : current.labOnly,
    summaryOnly:  typeof summaryOnly  === 'boolean' ? summaryOnly  : current.summaryOnly,
  };

  await prisma.patient.update({
    where: { id: patient.id },
    data: { shareSettings: updated }
  });

  res.json(updated);
}));

/* ─────────────────────────────────────────────────────────────
   PATCH /api/patients/:id/admission
   Body: { medicalStatus, admissionWard, admissionBed }
   Updates the patient's current hospital admission status
───────────────────────────────────────────────────────────── */
router.patch('/:id/admission', asyncHandler(async (req, res) => {
  const { medicalStatus, admissionWard, admissionBed } = req.body;
  
  const patient = await prisma.patient.findFirst({
    where: { OR: [{ id: req.params.id }, { meiosisId: req.params.id }, { universalCode: req.params.id }] }
  });
  
  if (!patient) return res.status(404).json({ error: 'Patient not found' });
  
  const updated = await prisma.patient.update({
    where: { id: patient.id },
    data: {
      medicalStatus: medicalStatus || 'normal',
      admissionWard: medicalStatus && medicalStatus !== 'normal' ? admissionWard : null,
      admissionBed: medicalStatus && medicalStatus !== 'normal' ? admissionBed : null,
      admissionTime: medicalStatus && medicalStatus !== 'normal' ? new Date() : null
    }
  });
  
  res.json(updated);
}));

/* ─────────────────────────────────────────────────────────────
   PATCH /api/patients/:id/lifestyle
   Body: { breakfastTime, breakfastDetails, lunchTime, lunchDetails, 
           dinnerTime, dinnerDetails, snacksDetails, sleepTime, 
           wakeupTime, teaCoffeeDetails, lifestyleNotes }
───────────────────────────────────────────────────────────── */
router.patch('/:id/lifestyle', asyncHandler(async (req, res) => {
  console.log(`[Backend] PATCH Lifestyle for ${req.params.id}:`, req.body);
  const patient = await prisma.patient.findFirst({
    where: { OR: [{ id: req.params.id }, { meiosisId: req.params.id }, { universalCode: req.params.id }] }
  });
  if (!patient) return res.status(404).json({ error: 'Patient not found' });

  console.log(`[Backend] Attempting update for patient ID: ${patient.id}`);
  try {
    const updated = await prisma.patient.update({
      where: { id: patient.id },
      data: {
        breakfastTime:    req.body.breakfastTime,
        breakfastDetails: req.body.breakfastDetails,
        lunchTime:        req.body.lunchTime,
        lunchDetails:     req.body.lunchDetails,
        dinnerTime:       req.body.dinnerTime,
        dinnerDetails:    req.body.dinnerDetails,
        snacksTime:       req.body.snacksTime,
        snacksDetails:    req.body.snacksDetails,
        sleepTime:        req.body.sleepTime,
        wakeupTime:       req.body.wakeupTime,
        teaCoffeeDetails: req.body.teaCoffeeDetails,
        exerciseHabits:   req.body.exerciseHabits,
        smokingStatus:    req.body.smokingStatus,
        alcoholConsumption: req.body.alcoholConsumption,
        allergens:        req.body.allergens,
        lifestyleNotes:   req.body.lifestyleNotes,
      }
    });

    console.log(`[Backend] Update successful for ${updated.id}. New breakfastTime: ${updated.breakfastTime}`);

    // Re-fetch full profile to ensure consistency
    const fullProfile = await prisma.patient.findFirst({
      where: { id: updated.id },
      include: {
        appointments: { include: { doctor: true, appointmentSlot: true, queueEntry: true, payment: true } },
        prescriptions: { include: { doctor: true, items: true } },
        labReports: { include: { doctor: true } },
        hpNotes: { include: { doctor: true } },
        doctorLinks: { include: { doctor: true } },
        preferences: true
      }
    });

    res.json({
      ...fullProfile,
      prescriptions: enrichPrescriptions(fullProfile.prescriptions || [])
    });
  } catch (err) {
    console.error("[Backend] Prisma Update Error:", err);
    res.status(500).json({ error: 'Database update failed', details: err.message });
  }
}));

/* ─────────────────────────────────────────────────────────────
   GET /api/patients/admissions/all
   Fetches all currently admitted patients (hospitalised or observation)
───────────────────────────────────────────────────────────── */
router.get('/admissions/all', asyncHandler(async (req, res) => {
  const patients = await prisma.patient.findMany({
    where: {
      medicalStatus: { in: ['observation', 'hospitalisation'] }
    },
    select: {
      id: true,
      meiosisId: true,
      name: true,
      medicalStatus: true,
      admissionWard: true,
      admissionBed: true,
      admissionTime: true
    }
  });
  res.json(patients);
}));

/* ─────────────────────────────────────────────────────────────
   GET /api/patient/:id/preferences
   Returns patient's UI preferences (theme, font, etc)
───────────────────────────────────────────────────────────── */
router.get('/:id/preferences', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const prefs = await prisma.patientPreferences.findUnique({
    where: { patientId: id }
  });
  
  if (!prefs) {
    // Return defaults if none exist
    return res.json({ 
      theme: 'super-dark',
      font: 'plex',
      timelineEngine: 'modern'
    });
  }
  
  res.json(prefs);
}));

/* ─────────────────────────────────────────────────────────────
   PATCH /api/patient/:id/preferences
   Updates patient's UI preferences
───────────────────────────────────────────────────────────── */
router.patch('/:id/preferences', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { theme, font, timelineEngine } = req.body;

  const prefs = await prisma.patientPreferences.upsert({
    where: { patientId: id },
    create: {
      patientId: id,
      theme: theme || 'super-dark',
      font: font || 'plex',
      timelineEngine: timelineEngine || 'modern'
    },
    update: {
      theme,
      font,
      timelineEngine
    }
  });

  res.json(prefs);
}));

/* ─────────────────────────────────────────────────────────────
   PATCH /api/patient/:id/profile
   Updates patient profile details
───────────────────────────────────────────────────────────── */
router.patch('/:id/profile', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const patient = await prisma.patient.findFirst({
    where: { OR: [{ id }, { meiosisId: id }, { universalCode: id }] }
  });
  if (!patient) return res.status(404).json({ error: 'Patient not found' });

  const {
    name, email, phone, bloodGroup, address, insurancePlan,
    emergencyContacts, chronicConditions, insuranceDetails,
    organDonor, primaryPhysician
  } = req.body;

  if (email && email.toLowerCase() !== patient.email.toLowerCase()) {
    const existingPatient = await prisma.patient.findUnique({
      where: { email: email.toLowerCase() }
    });
    if (existingPatient) {
      return res.status(409).json({ error: 'Email address is already in use by another account.' });
    }
  }

  const updatedPatient = await prisma.patient.update({
    where: { id: patient.id },
    data: {
      name: name !== undefined ? name : patient.name,
      email: email !== undefined ? email.toLowerCase() : patient.email,
      phone: phone !== undefined ? phone : patient.phone,
      bloodGroup: bloodGroup !== undefined ? bloodGroup : patient.bloodGroup,
      address: address !== undefined ? address : patient.address,
      insurancePlan: insurancePlan !== undefined ? insurancePlan : patient.insurancePlan,
      emergencyContacts: emergencyContacts !== undefined ? emergencyContacts : patient.emergencyContacts,
      chronicConditions: chronicConditions !== undefined ? chronicConditions : patient.chronicConditions,
      insuranceDetails: insuranceDetails !== undefined ? insuranceDetails : patient.insuranceDetails,
      organDonor: organDonor !== undefined ? organDonor : patient.organDonor,
      primaryPhysician: primaryPhysician !== undefined ? primaryPhysician : patient.primaryPhysician,
    }
  });

  // Sync with UserAccount
  await prisma.userAccount.updateMany({
    where: { patientId: patient.id },
    data: {
      name: updatedPatient.name,
      email: updatedPatient.email
    }
  });

  res.json(updatedPatient);
}));

/* ─────────────────────────────────────────────────────────────
   PATCH /api/patient/:id/meiosis-id
   Updates patient's meiosis ID. Checks for duplicates.
───────────────────────────────────────────────────────────── */
router.patch('/:id/meiosis-id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { newMeiosisId } = req.body;

  if (!newMeiosisId || typeof newMeiosisId !== 'string' || newMeiosisId.trim().length < 4) {
    return res.status(400).json({ error: 'A valid Meiosis ID (at least 4 characters) is required.' });
  }

  const cleanId = newMeiosisId.trim();

  const patient = await prisma.patient.findFirst({
    where: { OR: [{ id }, { meiosisId: id }, { universalCode: id }] }
  });
  if (!patient) return res.status(404).json({ error: 'Patient not found' });

  if (cleanId === patient.meiosisId) {
    return res.json({ success: true, meiosisId: cleanId });
  }

  // Check unique in Patient table
  const duplicatePatient = await prisma.patient.findUnique({
    where: { meiosisId: cleanId }
  });
  if (duplicatePatient) {
    return res.status(409).json({ error: 'This Meiosis ID is already in use by another user.' });
  }

  // Check unique in UserAccount table
  const duplicateAccount = await prisma.userAccount.findUnique({
    where: { meiosisId: cleanId }
  });
  if (duplicateAccount) {
    return res.status(409).json({ error: 'This Meiosis ID is already in use by another user.' });
  }

  // Update in a transaction
  await prisma.$transaction([
    prisma.patient.update({
      where: { id: patient.id },
      data: { meiosisId: cleanId }
    }),
    prisma.userAccount.updateMany({
      where: { patientId: patient.id },
      data: { meiosisId: cleanId }
    })
  ]);

  res.json({ success: true, meiosisId: cleanId });
}));

/* ─────────────────────────────────────────────────────────────
   POST /api/patient/:id/change-password
   Updates the patient's password
───────────────────────────────────────────────────────────── */
router.post('/:id/change-password', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { currentPassword, newPassword } = req.body;

  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: 'Current password and new password are required.' });
  }

  const patient = await prisma.patient.findFirst({
    where: { OR: [{ id }, { meiosisId: id }, { universalCode: id }] }
  });
  if (!patient) return res.status(404).json({ error: 'Patient not found' });

  const account = await prisma.userAccount.findUnique({
    where: { patientId: patient.id }
  });
  if (!account) return res.status(404).json({ error: 'Associated user account not found.' });

  if (account.password !== currentPassword) {
    return res.status(400).json({ error: 'Incorrect current password.' });
  }

  await prisma.userAccount.update({
    where: { id: account.id },
    data: { password: newPassword }
  });

  res.json({ success: true, message: 'Password updated successfully.' });
}));

module.exports = router;

