const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

const client = new Client({
  connectionString: process.env.DATABASE_URL || 'postgresql://postgres.gvlannjlmcifhupftxth:Bharat1003531935@aws-1-ap-south-1.pooler.supabase.com:6543/postgres?pgbouncer=true',
});

async function run() {
  await client.connect();
  const sql = fs.readFileSync(path.join(__dirname, 'prisma/migrations/add_postgis_doctor_locations.sql'), 'utf-8');
  console.log('Executing migration...');
  await client.query(sql);
  console.log('Migration successful!');
  await client.end();
}

run().catch(console.error);
