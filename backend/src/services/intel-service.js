const prisma = require('../lib/prisma');

const normalize = (name) => name.trim().toLowerCase();

let symptomCache = null;
let lastCacheUpdate = 0;
const CACHE_TTL = 1000 * 60 * 60; // 1 hour

async function getSymptoms() {
  const now = Date.now();
  if (symptomCache && (now - lastCacheUpdate < CACHE_TTL)) {
    return symptomCache;
  }

  console.log('[IntelService] Refreshing symptom cache...');
  const symptoms = await prisma.existingSymptom.findMany({
    select: { symptom_name: true }
  });
  symptomCache = symptoms.map(s => s.symptom_name);
  lastCacheUpdate = now;
  return symptomCache;
}

async function incrementStat(doctorId, itemType, itemName, itemId = null) {
  const name = normalize(itemName);
  if (!name) return;

  try {
    await prisma.clinicalIntelStat.upsert({
      where: {
        doctorId_itemType_itemName: { doctorId, itemType, itemName: name }
      },
      create: { doctorId, itemType, itemName: name, itemId, score: 1 },
      update: { score: { increment: 1 }, itemId }
    });
  } catch (err) {
    console.error(`[intel-service] Failed to increment stat for ${name}:`, err.message);
  }
}

async function incrementEdge(doctorId, fromType, fromName, toType, toName) {
  const fName = normalize(fromName);
  const tName = normalize(toName);
  if (!fName || !tName) return;

  try {
    await prisma.clinicalIntelEdge.upsert({
      where: {
        doctorId_fromType_fromName_toType_toName: { 
          doctorId, fromType, fromName: fName, toType, toName: tName 
        }
      },
      create: { doctorId, fromType, fromName: fName, toType, toName: tName, weight: 1 },
      update: { weight: { increment: 1 } }
    });
  } catch (err) {
    console.error(`[intel-service] Failed to increment edge ${fName} -> ${tName}:`, err.message);
  }
}

async function trackCoOccurrences(doctorId, type, items) {
  const normalized = items.map(normalize).filter(Boolean);
  if (normalized.length < 2) return;

  for (let i = 0; i < normalized.length; i++) {
    for (let j = 0; j < normalized.length; j++) {
      if (i === j) continue; // Don't link to self
      await incrementEdge(doctorId, type, normalized[i], type, normalized[j]);
    }
  }
}

async function incrementMedicationPattern(doctorId, medicineName, dose, frequency, duration) {
  const mName = normalize(medicineName);
  if (!mName) return;

  const patternKey = `${mName}|${dose || ''}|${frequency || ''}|${duration || ''}`;
  
  // We use ClinicalIntelStat with a special type to avoid schema changes
  await incrementStat(doctorId, 'med-pattern', patternKey);
}

module.exports = {
  getSymptoms,
  incrementStat,
  incrementEdge,
  trackCoOccurrences,
  incrementMedicationPattern,
  normalize
};

