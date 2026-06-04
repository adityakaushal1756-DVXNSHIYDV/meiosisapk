const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function heal() {
  const patientId = 'pat-demo7'; // Aditaya demo
  const now = new Date();
  
  // Find appointments that were created today but have startAt in the past
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const appts = await prisma.appointment.findMany({
    where: {
      patient: {
        OR: [{ id: patientId }, { meiosisId: patientId }, { universalCode: patientId }]
      },
      createdAt: { gte: startOfToday },
      status: 'COMPLETED'
    }
  });

  for (const appt of appts) {
    const finalStartAt = new Date(now.getTime() + 60 * 60 * 1000); // 1 hour from now
    
    await prisma.appointment.update({
      where: { id: appt.id },
      data: {
        status: 'CONFIRMED',
        scheduledDate: finalStartAt,
        slotStartTime: finalStartAt
      }
    });
    
    if (appt.appointmentSlotId) {
      await prisma.appointmentSlot.update({
        where: { id: appt.appointmentSlotId },
        data: {
          startAt: finalStartAt,
          endAt: new Date(finalStartAt.getTime() + 30 * 60 * 1000)
        }
      });
    }
    console.log(`Healed appointment ${appt.id}`);
  }
}

heal().finally(() => prisma.$disconnect());
