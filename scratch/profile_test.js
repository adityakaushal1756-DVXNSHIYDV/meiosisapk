const prisma = require('../backend/src/lib/prisma');

async function test() {
  const patient = await prisma.patient.findFirst();

  if (!patient) {
    console.log("No patient found!");
    return;
  }

  console.log(`Found Patient: ${patient.name} (${patient.id})`);

  // Count child records for this patient
  const counts = {
    appointments: await prisma.appointment.count({ where: { patientId: patient.id } }),
    prescriptions: await prisma.prescription.count({ where: { patientId: patient.id } }),
    prescriptionItems: await prisma.prescriptionItem.count({ where: { prescription: { patientId: patient.id } } }),
    labReports: await prisma.labReport.count({ where: { patientId: patient.id } }),
    hpNotes: await prisma.hPNote.count({ where: { patientId: patient.id } }),
    doctorLinks: await prisma.patientDoctor.count({ where: { patientId: patient.id } }),
    preferences: await prisma.patientPreferences.count({ where: { patientId: patient.id } }),
  };
  console.log("Record counts for this patient:", counts);

  // Profile individual includes
  const runProfile = async (label, queryFn) => {
    const start = Date.now();
    await queryFn();
    console.log(`[PROFILE] ${label} took: ${Date.now() - start}ms`);
  };

  await runProfile("Only Patient profile (no includes)", () => 
    prisma.patient.findFirst({ where: { id: patient.id } })
  );

  await runProfile("Patient + Appointments (no doctor.slots)", () => 
    prisma.patient.findFirst({
      where: { id: patient.id },
      include: { appointments: { include: { doctor: true, appointmentSlot: true, queueEntry: true, payment: true } } }
    })
  );

  await runProfile("Patient + Appointments + Doctor Slots", () => 
    prisma.patient.findFirst({
      where: { id: patient.id },
      include: { 
        appointments: { 
          include: { 
            doctor: { 
              include: { 
                slots: { 
                  where: { available: true, startAt: { gte: new Date() } } 
                } 
              } 
            }, 
            appointmentSlot: true, 
            queueEntry: true, 
            payment: true 
          } 
        } 
      }
    })
  );

  await runProfile("Patient + Prescriptions", () => 
    prisma.patient.findFirst({
      where: { id: patient.id },
      include: { prescriptions: { include: { doctor: true, items: true } } }
    })
  );

  await runProfile("Patient + Lab Reports", () => 
    prisma.patient.findFirst({
      where: { id: patient.id },
      include: { labReports: { include: { doctor: true } } }
    })
  );

  await runProfile("Patient + HP Notes", () => 
    prisma.patient.findFirst({
      where: { id: patient.id },
      include: { hpNotes: { include: { doctor: true } } }
    })
  );

  await runProfile("Patient + Doctor Links", () => 
    prisma.patient.findFirst({
      where: { id: patient.id },
      include: { doctorLinks: { include: { doctor: true } } }
    })
  );

  await runProfile("Patient + Preferences", () => 
    prisma.patient.findFirst({
      where: { id: patient.id },
      include: { preferences: true }
    })
  );
}

test().catch(console.error);
