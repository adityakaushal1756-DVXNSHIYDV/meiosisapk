const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const queries = [
    'ALTER TABLE "Patient" ADD COLUMN IF NOT EXISTS "chronicConditions" jsonb',
    'ALTER TABLE "Patient" ADD COLUMN IF NOT EXISTS "insuranceDetails" jsonb',
    'ALTER TABLE "Patient" ADD COLUMN IF NOT EXISTS "organDonor" text',
    'ALTER TABLE "Patient" ADD COLUMN IF NOT EXISTS "primaryPhysician" text'
  ];
  for (const q of queries) {
    await prisma.$executeRawUnsafe(q);
  }
  console.log("Migration complete!");
}

main()
  .catch(e => console.error(e))
  .finally(() => prisma.$disconnect());
