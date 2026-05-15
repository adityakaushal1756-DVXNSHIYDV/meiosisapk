const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function test() {
  const doctorId = 'doc-001';
  
  console.log('--- Testing Suggestions API Logic ---');
  
  // 1. Symptom suggestions for 'f'
  const query = 'f';
  const type = 'symptom';
  
  const res = await fetch(`http://localhost:5002/api/intel/suggestions?type=${type}&query=${query}`, {
    headers: { Authorization: 'Bearer mock-token' } // Assuming mock auth works or I use a real token
  });
  const data = await res.json();
  console.log('Suggestions API Response:', JSON.stringify(data, null, 2));

  // 2. Medicine suggestions with context 'fever'
  const context = 'fever';
  const res2 = await fetch(`http://localhost:5002/api/intel/suggestions?type=medicine&context=${context}`, {
    headers: { Authorization: 'Bearer mock-token' }
  });
  const data2 = await res2.json();
  console.log('Contextual Medicine Response:', JSON.stringify(data2, null, 2));

  await prisma.$disconnect();
}

test().catch(console.error);
