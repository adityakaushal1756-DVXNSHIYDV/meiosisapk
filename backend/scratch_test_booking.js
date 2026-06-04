const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function testBooking() {
  const doctorId = 'doc-demo6';
  const patientId = 'pat-demo7'; // any existing
  
  // 1. Get an available slot
  const slot = await prisma.appointmentSlot.findFirst({
    where: { doctorId, status: 'AVAILABLE' },
    orderBy: { startAt: 'asc' }
  });
  
  if (!slot) {
    console.log("No available slots found");
    return;
  }
  
  console.log("Found slot:", slot.id, "at", slot.startAt);
  
  // 2. Perform exactly what appointments.js does
  try {
    const updatedSlot = await prisma.appointmentSlot.updateMany({
      where: { 
        id: slot.id,
        available: true,
        status: 'AVAILABLE'
      },
      data: {
        available: false,
        status: 'BOOKED'
      }
    });
    console.log("updateMany result:", updatedSlot);
  } catch (err) {
    console.error("Error in updateMany:", err);
  }

  // 3. Check the slot again
  const slotAfter = await prisma.appointmentSlot.findUnique({
    where: { id: slot.id }
  });
  console.log("Slot after update:", slotAfter);
}

testBooking().catch(console.error).finally(() => prisma.$disconnect());
