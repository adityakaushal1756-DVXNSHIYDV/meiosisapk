const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function seed() {
  const doc = await prisma.doctor.findFirst({
    where: { 
      OR: [
        { email: 'adityakaushaldemo6@gmail.com' },
        { email: 'adityakaushaldemo6@gmaill.com' }
      ]
    }
  });
  if (!doc) {
    console.error('No doctor found with email adityakaushaldemo6@gmail.com');
    process.exit(1);
  }
  const doctorId = doc.id;
  console.log('Seeding for Doctor:', doc.name, '(', doctorId, ')');

  const stats = [
    { itemType: 'symptom', itemName: 'fever' },
    { itemType: 'symptom', itemName: 'cough' },
    { itemType: 'symptom', itemName: 'chest pain' },
    { itemType: 'symptom', itemName: 'polyuria' },
    { itemType: 'assessment', itemName: 'viral uri' },
    { itemType: 'assessment', itemName: 'angina pectoris' },
    { itemType: 'assessment', itemName: 'diabetes mellitus' },
    { itemType: 'medicine', itemName: 'paracetamol' },
    { itemType: 'medicine', itemName: 'aspirin' },
    { itemType: 'medicine', itemName: 'metformin' }
  ];

  for (const s of stats) {
    await prisma.clinicalIntelStat.upsert({
      where: {
        doctorId_itemType_itemName: { doctorId, itemType: s.itemType, itemName: s.itemName }
      },
      update: { score: { increment: 10 } },
      create: { doctorId, itemType: s.itemType, itemName: s.itemName, score: 10 }
    });
  }

  const edges = [
    { from: 'fever', toType: 'assessment', to: 'viral uri' },
    { from: 'cough', toType: 'assessment', to: 'viral uri' },
    { from: 'chest pain', toType: 'assessment', to: 'angina pectoris' },
    { from: 'polyuria', toType: 'assessment', to: 'diabetes mellitus' },
    { from: 'viral uri', toType: 'medicine', to: 'paracetamol' },
    { from: 'angina pectoris', toType: 'medicine', to: 'aspirin' },
    { from: 'diabetes mellitus', toType: 'medicine', to: 'metformin' }
  ];

  for (const e of edges) {
    await prisma.clinicalIntelEdge.upsert({
      where: {
        doctorId_fromType_fromName_toType_toName: { 
          doctorId, 
          fromType: 'any', 
          fromName: e.from, 
          toType: e.toType, 
          toName: e.to 
        }
      },
      update: { weight: { increment: 20 } },
      create: { 
        doctorId, 
        fromType: 'any', 
        fromName: e.from, 
        toType: e.toType, 
        toName: e.to, 
        weight: 20 
      }
    });
  }

  // Also add a medication pattern for Paracetamol
  const patternKey = 'paracetamol|500mg|TDS|5 Days';
  await prisma.clinicalIntelStat.upsert({
    where: {
      doctorId_itemType_itemName: { doctorId, itemType: 'med-pattern', itemName: patternKey }
    },
    update: { score: { increment: 10 } },
    create: { doctorId, itemType: 'med-pattern', itemName: patternKey, score: 10 }
  });

  console.log('Seeding Complete!');
}

seed()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
