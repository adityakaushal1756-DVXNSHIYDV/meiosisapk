const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const symptoms = [
  // General / Constitutional Symptoms
  { name: "Fever", category: "General" },
  { name: "Fatigue", category: "General" },
  { name: "Weakness", category: "General" },
  { name: "Body ache", category: "General" },
  { name: "Chills", category: "General" },
  { name: "Weight loss", category: "General" },
  { name: "Weight gain", category: "General" },
  { name: "Loss of appetite", category: "General" },
  { name: "Excessive sweating", category: "General" },
  { name: "Night sweats", category: "General" },
  { name: "Malaise", category: "General" },
  { name: "Dehydration", category: "General" },
  
  // Respiratory Symptoms
  { name: "Cough", category: "Respiratory" },
  { name: "Cold / runny nose", category: "Respiratory" },
  { name: "Sore throat", category: "Respiratory" },
  { name: "Sneezing", category: "Respiratory" },
  { name: "Breathlessness", category: "Respiratory" },
  { name: "Wheezing", category: "Respiratory" },
  { name: "Chest tightness", category: "Respiratory" },
  { name: "Nasal congestion", category: "Respiratory" },
  { name: "Phlegm / sputum", category: "Respiratory" },
  { name: "Hemoptysis (blood in cough)", category: "Respiratory" },
  { name: "Hoarseness of voice", category: "Respiratory" },
  { name: "Snoring", category: "Respiratory" },

  // Gastrointestinal Symptoms
  { name: "Abdominal pain", category: "Gastrointestinal" },
  { name: "Acidity / heartburn", category: "Gastrointestinal" },
  { name: "Bloating", category: "Gastrointestinal" },
  { name: "Nausea", category: "Gastrointestinal" },
  { name: "Vomiting", category: "Gastrointestinal" },
  { name: "Diarrhea", category: "Gastrointestinal" },
  { name: "Constipation", category: "Gastrointestinal" },
  { name: "Indigestion", category: "Gastrointestinal" },
  { name: "Gas / flatulence", category: "Gastrointestinal" },
  { name: "Loose motions", category: "Gastrointestinal" },
  { name: "Blood in stool", category: "Gastrointestinal" },
  { name: "Black stool", category: "Gastrointestinal" },
  { name: "Difficulty swallowing", category: "Gastrointestinal" },
  { name: "Jaundice", category: "Gastrointestinal" },
  { name: "Rectal pain", category: "Gastrointestinal" }
];

async function main() {
  console.log('Seeding clinical symptoms...');
  for (const s of symptoms) {
    await prisma.clinicalSymptom.upsert({
      where: { symptom_name: s.name },
      update: { category: s.category },
      create: { symptom_name: s.name, category: s.category }
    });
  }
  console.log('Seeding complete.');
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
