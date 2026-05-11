const prisma = require('./backend/src/lib/prisma');
async function check() {
  const logs = await prisma.patientAccessLog.findMany({ where: { accessType: 'EMR_CREATED' } });
  console.log(logs);
}
check();
