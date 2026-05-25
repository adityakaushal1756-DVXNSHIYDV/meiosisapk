const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const count = await prisma.existingSymptom.count();
  console.log('Symptoms count:', count);
  process.exit(0);
}

main();
