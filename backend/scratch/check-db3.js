const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function check() {
  const doctors = await prisma.doctor.findMany({ select: { id: true, name: true, email: true } });
  console.log('Doctors:', doctors);

  const edges = await prisma.clinicalIntelEdge.findMany({
    where: { toName: 'diabetes mellitus' }
  });
  console.log('Edges to diabetes mellitus:', edges);
}

check().finally(() => prisma.$disconnect());
