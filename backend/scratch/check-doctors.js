const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function check() {
  const accounts = await prisma.userAccount.findMany({
    where: { role: 'DOCTOR' },
    select: { email: true, doctorId: true }
  });
  console.log('Doctor Accounts:', JSON.stringify(accounts, null, 2));

  const doctors = await prisma.doctor.findMany({
    select: { email: true, id: true, name: true }
  });
  console.log('Doctor Records:', JSON.stringify(doctors, null, 2));
}

check().catch(console.error).finally(() => prisma.$disconnect());
