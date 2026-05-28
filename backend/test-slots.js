const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const doctorId = 'doc-demo6';
  const slots = await prisma.appointmentSlot.findMany({ 
    where: { doctorId },
    select: { startAt: true, slotKey: true }
  });
  
  const validFrom = new Date(new Date().getTime() + 330 * 60 * 1000);
  const logicalDate = new Date(0);
  logicalDate.setUTCFullYear(validFrom.getUTCFullYear());
  logicalDate.setUTCMonth(validFrom.getUTCMonth());
  logicalDate.setUTCDate(validFrom.getUTCDate());
  logicalDate.setUTCHours(0, 0, 0, 0);
  const rangeStart = logicalDate;
  const rangeEnd = new Date(rangeStart);
  rangeEnd.setDate(rangeEnd.getDate() + 7);
  rangeEnd.setUTCHours(0, 0, 0, 0);

  const inRange = slots.filter(s => s.startAt >= rangeStart && s.startAt < rangeEnd);
  console.log('In range total:', inRange.length);
  
  const byDate = {};
  inRange.forEach(s => {
    const d = s.startAt.toISOString().substring(0, 10);
    const type = s.slotKey ? 'has-key' : 'null-key';
    const key = `${d} (${type})`;
    byDate[key] = (byDate[key] || 0) + 1;
  });
  console.log('In-range by startAt date:', byDate);
}
main().catch(console.error).finally(() => prisma.$disconnect());
