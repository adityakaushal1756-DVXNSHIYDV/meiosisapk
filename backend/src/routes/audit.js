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
          select: { name: true, meiosisId: true, universalCode: true, phone: true }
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
      actorId: log.actorMeiosisId || log.doctorId,
      actorName: log.doctorName,
      actorEmail: log.actorEmail,
      doctorMeiosisId: log.doctorMeiosisId,
      actionType: log.accessType === 'LOOKUP' ? 'RECORD_ACCESS' : (log.accessType === 'CHECK_IN' ? 'PATIENT_REGISTERED' : (log.accessType === 'EMR_CREATED' ? 'EMR_SAVED' : 'QR_SCAN')),
      resourceId: log.patientMeiosisId || log.patient.universalCode || log.patient.meiosisId,
      resourceType: 'PATIENT',
      summary: log.accessType === 'LOOKUP' 
        ? `Staff ${log.actorEmail || 'Unknown'} looked up patient ${log.patient.name} ${log.patient.phone} at ${new Date(log.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}` 
        : log.accessType === 'EMR_CREATED'
        ? `Doctor ${log.doctorMeiosisId || log.doctorId} built EMR for patient ${log.patient.meiosisId || log.patient.universalCode || log.patient.name} at ${new Date(log.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })} on ${new Date(log.createdAt).toLocaleDateString('en-IN', { weekday: 'long', day: '2-digit', month: 'short', year: 'numeric' })}`
        : (log.accessType === 'CHECK_IN' ? `Patient checked in for appointment.` : `Patient record accessed via QR scan.`),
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
  
  // 1. Identify the actor and the doctor context
  let doctorId = req.user.role === 'DOCTOR' ? req.user.doctorId || req.user.id : req.user.doctorId;
  const actorId = req.user.id;
  
  // 2. Fetch actor and doctor details if needed
  // We need the actor's email and meiosisId, and the doctor's meiosisId
  const [actor, doctor, patient] = await Promise.all([
    prisma.userAccount.findUnique({ where: { id: actorId } }),
    prisma.doctor.findUnique({ where: { id: doctorId } }),
    prisma.patient.findUnique({ where: { id: patientId } })
  ]);

  if (!actor || !patient) {
    return res.status(400).json({ error: 'Actor or Patient not found' });
  }

  if (!doctorId) {
    return res.status(400).json({ error: 'Doctor context missing' });
  }

  const log = await prisma.patientAccessLog.create({
    data: {
      patientId,
      patientMeiosisId: patient.meiosisId,
      doctorId,
      doctorMeiosisId: doctor?.meiosisId || null,
      doctorName: doctor?.name || 'Unknown Doctor',
      actorEmail: actor.email,
      actorMeiosisId: actor.meiosisId,
      accessType: accessType || 'LOOKUP'
    }
  });

  res.json(log);
}));

module.exports = router;
