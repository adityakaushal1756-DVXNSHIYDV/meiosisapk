const express = require('express');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const crypto = require('crypto');
const fuzzysort = require('fuzzysort');
const prisma = require('../lib/prisma');
const asyncHandler = require('../lib/async-handler');
const { authMiddleware } = require('../middleware/auth-middleware');
const { normalize, getSymptoms } = require('../services/intel-service');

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

  // 0. Handle full database search for symptoms using CACHE
  if (type === 'symptom' && req.query.full === 'true') {
    const allSymptoms = await getSymptoms();
    
    let results = allSymptoms;
    if (normalizedQuery) {
      const fuzzyResults = fuzzysort.go(normalizedQuery, allSymptoms, { limit: 20, threshold: -1000 });
      results = fuzzyResults.map(f => f.target);
    } else {
      results = results.slice(0, 20);
    }

    return res.json({ suggestions: results });
  }

  // 1. Fetch personal, co-occurrence, and global stats in parallel
  const [personalStats, edges, globalStats] = await Promise.all([
    prisma.clinicalIntelStat.findMany({
      where: {
        doctorId,
        itemType: type,
        itemName: normalizedQuery ? { contains: normalizedQuery, mode: 'insensitive' } : undefined
      },
      orderBy: { score: 'desc' },
      take: 100
    }),
    contextItems.length > 0 ? prisma.clinicalIntelEdge.findMany({
      where: {
        doctorId,
        fromName: { in: contextItems },
        toType: type,
        toName: normalizedQuery ? { contains: normalizedQuery, mode: 'insensitive' } : undefined
      }
    }) : Promise.resolve([]),
    prisma.clinicalIntelStat.groupBy({
      by: ['itemName'],
      where: {
        itemType: type,
        itemName: normalizedQuery ? { contains: normalizedQuery, mode: 'insensitive' } : undefined
      },
      _sum: { score: true },
      orderBy: { _sum: { score: 'desc' } },
      take: 100
    })
  ]);


  // 2. Process co-occurrence weights
  let coOccurrenceScores = {};
  edges.forEach(edge => {
    coOccurrenceScores[edge.toName] = (coOccurrenceScores[edge.toName] || 0) + edge.weight;
  });

  // 3. Merge and rank
  // Formula: RankingScore = (PersonalScore * 10) + (CoOccurrenceScore * 10000) + (GlobalScore * 1)
  const merged = new Map();

  globalStats.forEach(s => {
    const name = s.itemName;
    merged.set(name, { name, score: (s._sum.score || 0), source: 'global' });
  });

  Object.entries(coOccurrenceScores).forEach(([name, weight]) => {
    const existing = merged.get(name) || { name, score: 0, source: 'global' };
    existing.score += weight * 10000;
    existing.source = 'context';
    merged.set(name, existing);
  });

  personalStats.forEach(s => {
    const name = s.itemName;
    const existing = merged.get(name) || { name, score: 0, source: 'global' };
    existing.score += s.score * 10;
    if (existing.source !== 'context') existing.source = 'personal';
    merged.set(name, existing);
  });

  let candidates = Array.from(merged.values());

  // 4. Apply Fuzzy Search to boost matches and filter
  if (normalizedQuery) {
    const fuzzyResults = fuzzysort.go(normalizedQuery, candidates, {
      key: 'name',
      limit: 30,
      threshold: -5000 // Very lenient threshold to allow typos
    });

    candidates = fuzzyResults.map(f => {
      const item = f.obj;
      // Boost score by fuzzy similarity (f.score is negative, closer to 0 is better)
      const fuzzyBoost = Math.max(0, 10000 + f.score);
      item.score = (item.score || 0) + (fuzzyBoost / 10); 
      return item;
    });
  }

  const sorted = candidates.sort((a, b) => b.score - a.score);

  // 5. Fetch medicine patterns if needed
  const allPatterns = type === 'medicine' && sorted.length > 0
    ? await prisma.clinicalIntelStat.findMany({
        where: {
          doctorId,
          itemType: 'med-pattern',
          OR: sorted.map(s => ({ itemName: { startsWith: `${s.name}|` } }))
        },
        orderBy: { score: 'desc' }
      })
    : [];

  const patternMap = new Map();
  allPatterns.forEach(p => {
    const parts = p.itemName.split('|');
    const medName = parts[0];
    if (!patternMap.has(medName)) {
      patternMap.set(medName, { dose: parts[1], frequency: parts[2], duration: parts[3] });
    }
  });

  const suggestions = sorted.map((s) => {
    let reason = "Commonly used";
    const pattern = patternMap.get(s.name);
    
    if (s.source === 'context') reason = "Matched to current context";
    else if (s.source === 'personal') reason = "Based on your history";
    
    return { name: s.name, reason, pattern };
  });

  const allEqual = sorted.length > 1 && sorted.every(s => s.score === sorted[0].score);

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
