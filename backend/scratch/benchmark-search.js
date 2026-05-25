const { getSymptoms } = require('../src/services/intel-service');
const fuzzysort = require('fuzzysort');

async function benchmark() {
  console.log('--- Benchmarking Symptom Search ---');
  
  // First call (loads cache)
  let start = Date.now();
  const symptoms = await getSymptoms();
  console.log(`Cache loaded (${symptoms.length} items) in ${Date.now() - start}ms`);
  
  // Second call (hits cache)
  start = Date.now();
  await getSymptoms();
  console.log(`Cache hit in ${Date.now() - start}ms`);
  
  // Search test
  const query = 'head';
  start = Date.now();
  const results = fuzzysort.go(query, symptoms, { limit: 20, threshold: -1000 });
  console.log(`Search for "${query}" took ${Date.now() - start}ms`);
  console.log(`Results: ${results.length}`);
  
  process.exit(0);
}

benchmark().catch(err => {
  console.error(err);
  process.exit(1);
});
