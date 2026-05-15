const express = require('express');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const crypto = require('crypto');
const prisma = require('../lib/prisma');
const asyncHandler = require('../lib/async-handler');
const { authMiddleware } = require('../middleware/auth-middleware');
const { normalize } = require('../services/intel-service');

const router = express.Router();

/**
 * GET /api/intel/suggestions
 * Returns ranked clinical suggestions based on personal stats, co-occurrence, and global fallback.
 */
router.get('/suggestions', authMiddleware, asyncHandler(async (req, res) => {
  const { type, query, context } = req.query;
  const doctorId = req.user.doctorId || req.user.id;

  if (!type) {
    return res.status(400).json({ error: 'type is required (symptom|medicine|assessment|lab)' });
  }

  const startTime = Date.now();
  const normalizedQuery = query ? normalize(query) : '';
  const contextItems = context ? context.split(',').map(normalize).filter(Boolean) : [];

  console.log(`[Intel] Req: type=${type}, doctorId=${doctorId}, context=[${contextItems.join(', ')}], query="${normalizedQuery}"`);

  // 0. Handle full database search for symptoms
  if (type === 'symptom' && req.query.full === 'true') {
    const symptoms = await prisma.existingSymptom.findMany({
      where: normalizedQuery ? {
        symptom_name: { contains: normalizedQuery, mode: 'insensitive' }
      } : undefined,
      orderBy: { symptom_name: 'asc' },
      take: 20
    });
    return res.json({ suggestions: symptoms.map(s => s.symptom_name) });
  }

  // 1. Fetch personal scores
  const personalStats = await prisma.clinicalIntelStat.findMany({
    where: {
      doctorId,
      itemType: type,
      itemName: normalizedQuery ? { contains: normalizedQuery, mode: 'insensitive' } : undefined
    },
    orderBy: { score: 'desc' },
    take: 50
  });

  // 2. Fetch co-occurrence weights if context exists
  let coOccurrenceScores = {};
  if (contextItems.length > 0) {
    const edges = await prisma.clinicalIntelEdge.findMany({
      where: {
        doctorId,
        fromName: { in: contextItems },
        toType: type,
        toName: normalizedQuery ? { contains: normalizedQuery, mode: 'insensitive' } : undefined
      }
    });

    edges.forEach(edge => {
      coOccurrenceScores[edge.toName] = (coOccurrenceScores[edge.toName] || 0) + edge.weight;
    });
  }

  // 3. Fetch global fallback scores (aggregated across all doctors)
  const globalStats = await prisma.clinicalIntelStat.groupBy({
    by: ['itemName'],
    where: {
      itemType: type,
      itemName: normalizedQuery ? { contains: normalizedQuery, mode: 'insensitive' } : undefined
    },
    _sum: { score: true },
    orderBy: { _sum: { score: 'desc' } },
    take: 50
  });

  // 4. Merge and rank
  // Formula: RankingScore = (PersonalScore * 100) + (CoOccurrenceScore * 50) + (GlobalScore * 1)
  const merged = new Map();

  // Add global stats first as baseline
  globalStats.forEach(s => {
    const name = s.itemName;
    merged.set(name, { name, score: (s._sum.score || 0), source: 'global' });
  });

  // Add/boost co-occurrence (e.g. Symptoms -> Diagnosis)
  Object.entries(coOccurrenceScores).forEach(([name, weight]) => {
    const existing = merged.get(name) || { name, score: 0, source: 'global' };
    existing.score += weight * 500;
    existing.source = 'context'; // Override if contextual
    merged.set(name, existing);
  });

  // Add/boost personal (overall frequency)
  personalStats.forEach(s => {
    const name = s.itemName;
    const existing = merged.get(name) || { name, score: 0, source: 'global' };
    existing.score += s.score * 100;
    if (existing.source !== 'context') existing.source = 'personal';
    merged.set(name, existing);
  });

  const sorted = Array.from(merged.values())
    .sort((a, b) => b.score - a.score); // Highest score at the top

  const allPatterns = type === 'medicine' 
    ? await prisma.clinicalIntelStat.findMany({
        where: { doctorId, itemType: 'med-pattern', itemName: { in: sorted.map(s => `med-pattern|${s.name}`) } }
      })
    : [];

  const patternMap = new Map(allPatterns.map(p => {
    const parts = p.itemName.split('|');
    return [parts[1], { dose: parts[2], frequency: parts[3], duration: parts[4] }];
  }));

  const suggestions = sorted.map((s) => {
    let reason = "Commonly used";
    const pattern = patternMap.get(s.name);
    
    if (s.source === 'context') reason = "Matched to current context";
    else if (s.source === 'personal') reason = "Based on your history";
    
    return { name: s.name, reason, pattern };
  });

  const allEqual = sorted.length > 0 && sorted.every(s => s.score === sorted[0].score);

  console.log(`[Intel] Done in ${Date.now() - startTime}ms`);
  res.json({ suggestions, allEqual });
}));

/**
 * POST /api/intel/differential
 * AI-powered differential diagnosis with server-side caching.
 */
router.post('/differential', authMiddleware, asyncHandler(async (req, res) => {
  const { symptoms, patientContext } = req.body;
  const doctorId = req.user.doctorId || req.user.id;

  if (!Array.isArray(symptoms) || symptoms.length === 0) {
    return res.status(400).json({ error: 'symptoms array is required' });
  }

  const normalizedSymptoms = symptoms.map(normalize).sort();
  // Include patient context in hash if provided
  const contextString = patientContext ? JSON.stringify(patientContext) : '';
  const symptomsHash = crypto.createHash('md5').update(normalizedSymptoms.join(',') + contextString).digest('hex');

  // 1. Check AI Cache
  const cached = await prisma.clinicalAiSuggestionCache.findUnique({
    where: {
      doctorId_symptomsHash: { doctorId, symptomsHash }
    }
  });

  if (cached && (new Date() - cached.createdAt < 24 * 60 * 60 * 1000)) {
    return res.json({ suggestions: cached.suggestions });
  }

  // 2. Call Gemini
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({ error: 'AI engine not configured (missing GEMINI_API_KEY).' });
  }

  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  const model = genAI.getGenerativeModel({
    model: 'gemini-2.0-flash',
    systemInstruction: 
      'You are a senior clinical diagnostic engine. ' +
      'Given a patient context (Age, Gender, Vitals) and a list of symptoms, provide 3-6 probable differential diagnoses. ' +
      'Return ONLY a valid JSON array of strings (disease names). ' +
      'No markdown, no explanation.'
  });

  try {
    let prompt = `Symptoms: ${normalizedSymptoms.join(', ')}`;
    if (patientContext) {
      prompt = `Patient: ${patientContext.age}yo ${patientContext.gender}. ` +
               `Vitals: BP ${patientContext.vitals?.bloodPressure || 'N/A'}, HR ${patientContext.vitals?.pulse || 'N/A'}, Temp ${patientContext.vitals?.temperature || 'N/A'}. ` +
               prompt;
    }
    const result = await model.generateContent(prompt);
    const rawText = result.response.text();
    
    let suggestions;
    try {
      // Robust extraction
      const cleanJson = rawText.replace(/```json|```/g, '').trim();
      suggestions = JSON.parse(cleanJson);
      if (!Array.isArray(suggestions)) throw new Error('Not an array');
    } catch (e) {
      console.error('[intel] AI parse error. Raw:', rawText);
      return res.status(502).json({ error: 'AI returned unreadable data.' });
    }

    // 3. Update Cache
    await prisma.clinicalAiSuggestionCache.upsert({
      where: { doctorId_symptomsHash: { doctorId, symptomsHash } },
      create: { doctorId, symptomsHash, suggestions },
      update: { suggestions, createdAt: new Date() }
    });

    res.json({ suggestions });
  } catch (err) {
    console.warn('[intel] Gemini detached/failed. Falling back to statistical intelligence only.');
    // Return empty suggestions instead of 502 to keep UI clean
    res.json({ suggestions: [], aiStatus: 'detached' });
  }
}));

module.exports = router;
