const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function heal() {
  const now = new Date();
  
  const appts = await prisma.appointment.findMany({
    where: {
      id: {
        in: ['cmozsgx620015xibhsvmk1qa4', 'cmoacs9pd01rpxi53dqfp67uo', 'cmoabcliz00axxi53bc81w5r9']
      }
    }
  });

  for (let i=0; i<appts.length; i++) {
    const appt = appts[i];
    const finalStartAt = new Date(now.getTime() + (60 + i * 30) * 60 * 1000); 
    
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
