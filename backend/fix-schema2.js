const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  await prisma.$executeRawUnsafe('ALTER TABLE "Patient" ADD COLUMN IF NOT EXISTS "emergencyContacts" jsonb');
  console.log("Migration complete!");
}

main()
  .catch(e => console.error(e))
  .finally(() => prisma.$disconnect());
