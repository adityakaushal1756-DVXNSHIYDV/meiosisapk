const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function test() {
  try {
    const type = 'symptom';
    const query = 'fev';
    const normalizedQuery = query.toLowerCase();

    console.log(`Searching for: ${normalizedQuery}`);

    const symptoms = await prisma.existingSymptom.findMany({
      where: normalizedQuery ? {
        OR: [
          { symptom_name: { contains: normalizedQuery, mode: 'insensitive' } },
          { synonyms: { contains: normalizedQuery, mode: 'insensitive' } }
        ]
      } : undefined,
      orderBy: { symptom_name: 'asc' },
      take: 20
    });

    console.log('Results:', symptoms.map(s => s.symptom_name));
    console.log('Count:', symptoms.length);
  } catch (err) {
    console.error('Error:', err);
  } finally {
    await prisma.$disconnect();
  }
}

test();
