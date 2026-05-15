const express = require('express');
const prisma = require('../lib/prisma');
const asyncHandler = require('../lib/async-handler');

const router = express.Router();

/**
 * GET /api/symptoms
 * Returns all symptom names from the symptoms table.
 */
router.get('/', asyncHandler(async (_req, res) => {
  const symptoms = await prisma.clinicalSymptom.findMany({
    orderBy: { symptom_name: 'asc' }
  });

  const names = symptoms.map(s => s.symptom_name);

  res.json({ symptoms: names });
}));

module.exports = router;
