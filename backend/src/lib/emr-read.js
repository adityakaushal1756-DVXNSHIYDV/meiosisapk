const prisma = require('./prisma');
const { parseDurationToDays } = require('./parse-duration');

const PATIENT_EMR_SELECT = {
  id: true,
  meiosisId: true,
  universalCode: true,
  name: true,
  email: true,
  phone: true,
  bloodGroup: true,
  address: true,
  healthScore: true,
  insurancePlan: true,
  emergencyContact: true,
  createdAt: true,
  updatedAt: true,
  abhaAddress: true,
  abhaId: true,
  shareSettings: true,
  medicalStatus: true,
  admissionWard: true,
  admissionBed: true,
  admissionTime: true,
};

function computeItemIsActive(item, rxStartDate, rxDurationDays) {
  const now = new Date();
  const startDate = rxStartDate ? new Date(rxStartDate) : now;
  const itemDays =
    item.durationDays ??
    parseDurationToDays(item.timing) ??
    rxDurationDays ??
    30;
  const expiryMs = startDate.getTime() + itemDays * 24 * 60 * 60 * 1000;
  return now.getTime() <= expiryMs;
}

async function resolvePatient(patientId) {
  if (!patientId) return null;

  let patient = await prisma.patient.findUnique({
    where: { id: String(patientId) },
    select: PATIENT_EMR_SELECT,
  }).catch(() => null);
  if (!patient) {
    patient = await prisma.patient.findFirst({
      where: {
        OR: [
          { meiosisId: String(patientId) },
          { universalCode: String(patientId) },
        ],
      },
      select: PATIENT_EMR_SELECT,
    });
  }

  return patient;
}

function accessLevelFromShareSettings(shareSettings) {
  const settings = shareSettings && typeof shareSettings === 'object' ? shareSettings : {};
  if (settings.fullAccess === true) return 'full';
  if (settings.labOnly === true) return 'lab';
  if (settings.summaryOnly === true) return 'summary';
  return 'full';
}

async function getLinkedDoctorAccessLevel({ patient, doctorId }) {
  if (!patient?.id || !doctorId) return null;

  const link = await prisma.patientDoctor.findUnique({
    where: { patientId_doctorId: { patientId: patient.id, doctorId } },
  });
  if (!link) return null;

  return accessLevelFromShareSettings(patient.shareSettings);
}

async function buildPatientEmrPayload({ patient, accessLevel = 'full' }) {
  // In serverless environments, running multiple concurrent queries can quickly exhaust
  // the Prisma connection pool, leading to HTTP 503 (P2024) errors.
  // We run these sequentially and wrap each query in a retry loop for transient
  // pool-timeout / connection-dropped errors from Supabase's transaction pooler.

  function isRetryableError(err) {
    const msg = String(err?.message || '');
    return (
      /P2024/i.test(msg) ||
      /connection pool/i.test(msg) ||
      /timed out fetching/i.test(msg) ||
      /ETIMEOUT/i.test(msg) ||
      /Connection terminated/i.test(msg) ||
      err?.code === 'DB_TIMEOUT'
    );
  }

  async function withRetry(fn, label, maxAttempts = 3) {
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await fn();
      } catch (err) {
        if (attempt < maxAttempts && isRetryableError(err)) {
          const delay = attempt * 300; // 300 ms, 600 ms …
          console.warn(`[EMR] ${label} pool error (attempt ${attempt}/${maxAttempts}), retrying in ${delay}ms…`);
          await new Promise(r => setTimeout(r, delay));
        } else {
          throw err;
        }
      }
    }
  }

  const prescriptions = await withRetry(
    () => prisma.prescription.findMany({
      where: { patientId: patient.id },
      include: { doctor: true, items: accessLevel !== 'lab' },
      orderBy: { startDate: 'desc' },
    }),
    'prescriptions'
  );

  const labReports = await withRetry(
    () => prisma.labReport.findMany({
      where: { patientId: patient.id },
      include: { doctor: true },
      orderBy: { reportDate: 'desc' },
    }),
    'labReports'
  );

  const appointments = await withRetry(
    () => prisma.appointment.findMany({
      where: { patientId: patient.id },
      include: { doctor: true },
      orderBy: { scheduledDate: 'desc' },
    }),
    'appointments'
  );

  const hpNotes = await withRetry(
    () => prisma.hPNote.findMany({
      where: { patientId: patient.id },
      include: { doctor: true },
      orderBy: { noteDate: 'desc' },
    }),
    'hpNotes'
  ).catch(() => []);

  let prescriptionsOut = prescriptions;
  if (accessLevel === 'lab') {
    prescriptionsOut = [];
  } else if (accessLevel === 'summary') {
    prescriptionsOut = prescriptions.map((rx) => ({
      ...rx,
      doctorNote: null,
      items: [],
    }));
  }

  prescriptionsOut = prescriptionsOut.map((rx) => {
    const enrichedItems = (rx.items || []).map((item) => ({
      ...item,
      isActive: computeItemIsActive(item, rx.startDate, rx.durationDays),
    }));

    const rxIsActive = enrichedItems.length > 0
      ? enrichedItems.some((item) => item.isActive)
      : computeItemIsActive({ durationDays: null }, rx.startDate, rx.durationDays);

    return { ...rx, items: enrichedItems, isActive: rxIsActive };
  });

  return {
    patient,
    prescriptions: prescriptionsOut,
    labReports,
    appointments,
    hpNotes,
    accessLevel,
  };
}

module.exports = {
  accessLevelFromShareSettings,
  buildPatientEmrPayload,
  computeItemIsActive,
  getLinkedDoctorAccessLevel,
  resolvePatient,
};
