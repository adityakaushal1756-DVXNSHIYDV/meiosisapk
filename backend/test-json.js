const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function test() {
  try {
    const patient = await prisma.patient.findFirst();
    if (!patient) {
      console.log('No patient found.');
      return;
    }
    console.log('Updating patient:', patient.id);
    await prisma.patient.update({
      where: { id: patient.id },
      data: {
        chronicConditions: [{ condition: 'Diabetes', diagnosedYear: '2020', status: 'Active' }]
      }
    });
    console.log('Success!');
  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    await prisma.$disconnect();
  }
}

test();
