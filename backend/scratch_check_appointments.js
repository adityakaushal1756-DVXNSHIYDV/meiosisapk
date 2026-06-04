const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function checkAppts() {
  const patientId = 'pat-demo7'; // or whatever the patient id is
  const appts = await prisma.appointment.findMany({
    where: {
      patient: {
        OR: [{ id: patientId }, { meiosisId: patientId }, { universalCode: patientId }]
      }
    },
    include: {
      patient: true,
      appointmentSlot: true
    },
    orderBy: { createdAt: 'desc' },
    take: 5
  });
  console.log("Recent appointments:");
  appts.forEach(a => {
    console.log(`- ID: ${a.id}, Status: ${a.status}, Date: ${a.scheduledDate}, Slot: ${a.appointmentSlotId}`);
  });
}

checkAppts().finally(() => prisma.$disconnect());
