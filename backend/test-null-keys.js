const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const doctorId = 'doc-demo6';
  const slots = await prisma.appointmentSlot.findMany({ 
    where: { 
      doctorId,
      slotKey: null,
      startAt: { gte: new Date('2026-06-01T00:00:00Z'), lt: new Date('2026-06-02T00:00:00Z') }
    },
    select: { id: true, startAt: true, status: true }
  });
  console.log('Null key slots on 2026-06-01:');
  console.table(slots);
}
main().finally(() => prisma.$disconnect());
