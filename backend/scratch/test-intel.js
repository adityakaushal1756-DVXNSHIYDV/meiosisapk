const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const intelService = require('../src/services/intel-service');

async function test() {
  const doctors = await prisma.doctor.findMany({ take: 1 });
  if (doctors.length === 0) {
    console.error('No doctors found in DB. Please run seed script first.');
    return;
  }
  const doctorId = doctors[0].id;
  console.log(`Using doctor: ${doctors[0].name} (${doctorId})`);
  
  // 1. Simulate saving EMR
  const symptoms = 'Fever, Cough';
  const diagnosis = 'Viral Infection';
  const medicines = [
    { medicineName: 'Paracetamol', medicineId: 'para-1' },
    { medicineName: 'Amoxicillin', medicineId: 'amox-1' }
  ];
  
  console.log('Tracking symptoms...');
  const symptomList = symptoms.split(',').map(s => s.trim());
  for (const s of symptomList) {
    await intelService.incrementStat(doctorId, 'symptom', s);
  }
  
  console.log('Tracking assessment...');
  await intelService.incrementStat(doctorId, 'assessment', diagnosis);
  for (const s of symptomList) {
    await intelService.incrementEdge(doctorId, 'symptom', s, 'assessment', diagnosis);
  }
  
  console.log('Tracking medicines...');
  for (const m of medicines) {
    await intelService.incrementStat(doctorId, 'medicine', m.medicineName, m.medicineId);
    for (const s of symptomList) {
      await intelService.incrementEdge(doctorId, 'symptom', s, 'medicine', m.medicineName);
    }
    await intelService.incrementEdge(doctorId, 'assessment', diagnosis, 'medicine', m.medicineName);
  }
  
  console.log('--- Verification ---');
  const stats = await prisma.clinicalIntelStat.findMany({ where: { doctorId } });
  console.log('Stats:', stats);
  
  const edges = await prisma.clinicalIntelEdge.findMany({ where: { doctorId } });
  console.log('Edges Count:', edges.length);
  
  await prisma.$disconnect();
}

test().catch(console.error);
