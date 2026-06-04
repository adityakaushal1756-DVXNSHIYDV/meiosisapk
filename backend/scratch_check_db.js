const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function run() {
  const slots = await prisma.appointmentSlot.findMany({
    orderBy: { startAt: 'desc' },
    where: { status: 'BOOKED' },
    take: 5
  });
  console.log("Booked slots:", slots);

  const appointments = await prisma.appointment.findMany({
    orderBy: { scheduledDate: 'desc' },
    take: 2,
    include: { appointmentSlot: true }
  });
  console.log("Recent appointments:", appointments);
}
run().catch(console.error).finally(() => prisma.$disconnect());
