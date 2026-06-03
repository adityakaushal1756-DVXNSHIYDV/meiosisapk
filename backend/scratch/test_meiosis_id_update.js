const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function runTest() {
  console.log('--- Starting Meiosis ID Update validation test ---');
  try {
    // 1. Get first doctor
    const doctor = await prisma.doctor.findFirst();
    if (!doctor) {
      console.error('No doctor found in the database. Test cannot run.');
      return;
    }
    console.log(`Testing with Doctor: ${doctor.name} (id: ${doctor.id}, current meiosisId: ${doctor.meiosisId})`);

    // 2. Format validation simulation
    const testFormat = (id) => /^\d{8}$/.test(String(id));
    console.log(`Validate format "12345": ${testFormat("12345")} (Expected: false)`);
    console.log(`Validate format "1234567a": ${testFormat("1234567a")} (Expected: false)`);
    console.log(`Validate format "123456789": ${testFormat("123456789")} (Expected: false)`);
    console.log(`Validate format "88492019": ${testFormat("88492019")} (Expected: true)`);

    // 3. Uniqueness simulation
    // Let's find another doctor or patient to test collision
    const otherDoc = await prisma.doctor.findFirst({
      where: { id: { not: doctor.id } }
    });
    const patient = await prisma.patient.findFirst();

    if (otherDoc) {
      console.log(`Checking uniqueness collision with another doctor's meiosisId (${otherDoc.meiosisId}):`);
      const isTaken = await prisma.doctor.findFirst({ where: { meiosisId: otherDoc.meiosisId, id: { not: doctor.id } } });
      console.log(`-> Collision detected: ${!!isTaken} (Expected: true)`);
    }

    if (patient) {
      console.log(`Checking uniqueness collision with a patient's meiosisId (${patient.meiosisId}):`);
      const isTakenByPatient = await prisma.patient.findFirst({ where: { meiosisId: patient.meiosisId } });
      console.log(`-> Collision detected: ${!!isTakenByPatient} (Expected: true)`);
    }

    // 4. Update simulation (Save current, perform patch, verify, restore)
    const backupId = doctor.meiosisId;
    const testNewId = "88888888";

    // Make sure testNewId is not taken
    const existing = await prisma.doctor.findFirst({ where: { meiosisId: testNewId } });
    if (existing) {
      console.warn(`Test ID ${testNewId} is already taken. Skipping write test.`);
    } else {
      console.log(`Simulating transaction update to ID: ${testNewId}...`);
      await prisma.$transaction(async (tx) => {
        await tx.doctor.update({
          where: { id: doctor.id },
          data: { meiosisId: testNewId }
        });
        await tx.userAccount.update({
          where: { doctorId: doctor.id },
          data: { meiosisId: testNewId }
        });
      });

      // Verify
      const updatedDoc = await prisma.doctor.findUnique({ where: { id: doctor.id } });
      const updatedUser = await prisma.userAccount.findUnique({ where: { doctorId: doctor.id } });
      console.log(`-> Doctor updated ID: ${updatedDoc.meiosisId} (Expected: ${testNewId})`);
      console.log(`-> User Account updated ID: ${updatedUser.meiosisId} (Expected: ${testNewId})`);

      // Restore backup
      console.log(`Restoring original backup ID: ${backupId}...`);
      await prisma.$transaction(async (tx) => {
        await tx.doctor.update({
          where: { id: doctor.id },
          data: { meiosisId: backupId }
        });
        await tx.userAccount.update({
          where: { doctorId: doctor.id },
          data: { meiosisId: backupId }
        });
      });
      console.log('-> Restoration complete.');
    }

  } catch (error) {
    console.error('Test failed with error:', error);
  } finally {
    await prisma.$disconnect();
  }
}

runTest();
