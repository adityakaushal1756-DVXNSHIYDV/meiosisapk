const express = require('express');
const prisma = require('../lib/prisma');
const asyncHandler = require('../lib/async-handler');
const { authMiddleware } = require('../middleware/auth-middleware');

const router = express.Router();

// Get all audit logs across the system
router.get('/', authMiddleware, asyncHandler(async (req, res) => {
  // Security Check: Only STAFF or DOCTORS can see audit logs
  if (!['DOCTOR', 'RECEPTION', 'NURSE', 'REGISTRAR', 'RESIDENT', 'INTERN'].includes(req.user.role)) {
    return res.status(403).json({ error: 'unauthorized_access' });
  }

  // Multi-Tenancy Check: Enforce clinic/doctor isolation
  // We determine the "Owner ID" (the doctor this staff/doctor belongs to)
  let doctorId = req.user.role === 'DOCTOR' ? req.user.doctorId || req.user.id : req.user.doctorId;

  if (!doctorId) {
    // Fallback: Fetch from DB if not in token (for existing sessions)
    const account = await prisma.userAccount.findUnique({
      where: { id: req.user.id },
      include: { staff: true }
    });
    doctorId = account?.doctorId || account?.staff?.doctorId;
  }

  if (!doctorId) {
    return res.status(400).json({ error: 'doctor_context_missing' });
  }

  const limit = parseInt(req.query.limit) || 100;

  // Fetch only logs related to this specific doctor/clinic
  const [accessLogs, transcriptLogs] = await Promise.all([
    prisma.patientAccessLog.findMany({
      where: { doctorId },
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        patient: {
          select: { name: true, meiosisId: true, universalCode: true }
        }
      }
    }),
    prisma.aiTranscriptLog.findMany({
      where: {
        OR: [
          { patientId: { not: null } }, // Generic filter for now, can be narrowed by patient links
        ]
      },
      take: limit,
      orderBy: { createdAt: 'desc' }
    })
  ]);

  // Merge and normalize logs
  const unifiedLogs = [
    ...accessLogs.map(log => ({
      id: log.id,
      timestamp: log.createdAt,
      actorId: log.doctorId,
      actorName: log.doctorName,
      actionType: log.accessType === 'LOOKUP' ? 'RECORD_ACCESS' : (log.accessType === 'CHECK_IN' ? 'PATIENT_REGISTERED' : 'QR_SCAN'),
      resourceId: log.patient.universalCode || log.patient.meiosisId,
      resourceType: 'PATIENT',
      summary: log.accessType === 'LOOKUP' ? `Patient record looked up.` : (log.accessType === 'CHECK_IN' ? `Patient checked in for appointment.` : `Patient record accessed via QR scan.`),
      category: 'ACCESS',
      severity: 'normal',
      targetName: log.patient.name // For Recent Activity list
    })),
    ...transcriptLogs.map(log => ({
      id: log.id,
      timestamp: log.createdAt,
      actorId: log.doctorId || 'SYSTEM',
      actorName: 'AI Scribe',
      actionType: 'TRANSCRIPT_CREATED',
      resourceId: log.patientId || '—',
      resourceType: 'PATIENT',
      summary: `AI transcription generated for patient.`,
      category: 'TRANSCRIPT',
      severity: 'normal'
    }))
  ].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  res.json(unifiedLogs.slice(0, limit));
}));

router.post('/', authMiddleware, asyncHandler(async (req, res) => {
  const { patientId, accessType } = req.body;
  let doctorId = req.user.role === 'DOCTOR' ? req.user.doctorId || req.user.id : req.user.doctorId;

  if (!doctorId) {
    // Fallback: Fetch from DB if not in token
    const account = await prisma.userAccount.findUnique({
      where: { id: req.user.id },
      include: { staff: true }
    });
    doctorId = account?.doctorId || account?.staff?.doctorId;
  }

  const doctorName = req.user.name || 'Staff';

  if (!doctorId || !patientId) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const log = await prisma.patientAccessLog.create({
    data: {
      patientId,
      doctorId,
      doctorName,
      accessType: accessType || 'LOOKUP'
    }
  });

  res.json(log);
}));

module.exports = router;
