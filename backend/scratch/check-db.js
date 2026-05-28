const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function check() {
  const edges = await prisma.clinicalIntelEdge.findMany({
    where: { fromName: 'chest pain' }
  });
  console.log('Edges for chest pain:', edges);
}

check().finally(() => prisma.$disconnect());
