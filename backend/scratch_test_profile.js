const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function testProfile() {
  const id = 'pat-demo7';
  try {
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
    console.log("Found patient:", patient ? patient.id : "null");
    if (patient) {
      console.log("Appointments:", patient.appointments.length);
    }
  } catch (err) {
    console.error("Prisma error:", err);
  }
}

testProfile().finally(() => prisma.$disconnect());
