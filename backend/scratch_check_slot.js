const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function check() {
  const slot = await prisma.appointmentSlot.findUnique({
    where: { id: 'cmozsgwy40013xibhkp5hpj14' }
  });
  console.log(slot);
}

check().finally(() => prisma.$disconnect());
