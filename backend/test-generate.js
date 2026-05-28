const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { generateAndPersistSlots } = require('./src/slot-generation-engine');

async function main() {
  const doctorId = 'doc-demo6';
  try {
    const result = await generateAndPersistSlots(prisma, doctorId, 'MANUAL', 7);
    console.log('Success:', result);
  } catch (err) {
    console.error('Failed:', err);
  }
}
main().finally(() => prisma.$disconnect());
