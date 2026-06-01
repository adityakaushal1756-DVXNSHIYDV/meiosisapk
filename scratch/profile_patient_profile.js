const prisma = require('../backend/src/lib/prisma');

async function run() {
  const patient = await prisma.patient.findFirst();
  if (!patient) {
    console.log("No patient found");
    return;
  }

  console.log(`Profiling full profile query for ${patient.name}...`);

  // Original query structure (before optimization - fetching all slots)
  const startOriginal = Date.now();
  await prisma.patient.findFirst({
    where: { id: patient.id },
    include: {
      appointments: {
        include: {
          doctor: {
            include: {
              slots: {
                where: {
                  available: true,
                  startAt: { gte: new Date() }
                },
                orderBy: { startAt: 'asc' }
              }
            }
          },
          appointmentSlot: true,
          queueEntry: true,
          payment: true
        },
        orderBy: { scheduledDate: 'asc' }
      },
      prescriptions: {
        include: { doctor: true, items: true },
        orderBy: { startDate: 'desc' }
      },
      labReports: {
        include: { doctor: true },
        orderBy: { reportDate: 'desc' }
      },
      hpNotes: {
        include: { doctor: true },
        orderBy: { noteDate: 'desc' }
      },
      doctorLinks: {
        include: { doctor: true }
      },
      preferences: true
    }
  });
  console.log(`Original query took: ${Date.now() - startOriginal}ms`);

  // Optimized query structure (after optimization - no doctor slots)
  const startOptimized = Date.now();
  await prisma.patient.findFirst({
    where: { id: patient.id },
    include: {
      appointments: {
        include: {
          doctor: true,
          appointmentSlot: true,
          queueEntry: true,
          payment: true
        },
        orderBy: { scheduledDate: 'asc' }
      },
      prescriptions: {
        include: { doctor: true, items: true },
        orderBy: { startDate: 'desc' }
      },
      labReports: {
        include: { doctor: true },
        orderBy: { reportDate: 'desc' }
      },
      hpNotes: {
        include: { doctor: true },
        orderBy: { noteDate: 'desc' }
      },
      doctorLinks: {
        include: { doctor: true }
      },
      preferences: true
    }
  });
  console.log(`Optimized query took: ${Date.now() - startOptimized}ms`);
}

run().catch(console.error);
