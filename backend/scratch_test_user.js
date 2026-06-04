const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function testUser() {
  const acc = await prisma.userAccount.findUnique({ where: { email: 'adityakaushaldemo7@gmail.com' } });
  console.log("Patient UserAccount:", acc);
}

testUser().finally(() => prisma.$disconnect());
