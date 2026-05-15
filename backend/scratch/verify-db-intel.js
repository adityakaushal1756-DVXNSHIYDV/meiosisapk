const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function check() {
  const edges = await prisma.clinicalIntelEdge.findMany({
    select: { doctorId: true, fromName: true, toName: true, weight: true }
  });
  console.log('Clinical Edges:', JSON.stringify(edges, null, 2));

  const stats = await prisma.clinicalIntelStat.findMany({
    where: { itemType: 'assessment' },
    select: { doctorId: true, itemName: true, score: true }
  });
  console.log('Assessment Stats:', JSON.stringify(stats, null, 2));
}

check().catch(console.error).finally(() => prisma.$disconnect());
