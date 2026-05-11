const prisma = require('./backend/src/lib/prisma');
async function check() {
  const accounts = await prisma.userAccount.findMany();
  console.log(accounts.map(a => ({ id: a.id, role: a.role, email: a.email, doctorId: a.doctorId })));
}
check();
