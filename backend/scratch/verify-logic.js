const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const normalize = (name) => name.trim().toLowerCase();

async function test() {
  try {
    const query = 'fev';
    const normalizedQuery = query ? normalize(query) : '';

    console.log(`Searching for: "${normalizedQuery}"`);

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
