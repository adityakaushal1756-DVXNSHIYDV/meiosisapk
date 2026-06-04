const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function testQuery() {
  const doctorId = 'doc-demo6';
  
  // Find slots returned by the same where clause
  const slots = await prisma.appointmentSlot.findMany({
    where: {
      doctorId,
      status: 'AVAILABLE'
    },
    orderBy: { startAt: 'asc' },
    take: 5
  });
  
  console.log("Returned AVAILABLE slots:", slots.map(s => ({id: s.id, status: s.status})));
}

testQuery().catch(console.error).finally(() => prisma.$disconnect());
