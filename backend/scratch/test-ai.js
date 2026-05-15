const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const { GoogleGenerativeAI } = require("@google/generative-ai");

async function testAi() {
  const apiKey = process.env.GEMINI_API_KEY;
  console.log('Using API Key:', apiKey ? (apiKey.substring(0, 8) + '...') : 'MISSING');
  
  if (!apiKey || apiKey === 'your_gemini_api_key_here') {
    console.error('ERROR: GEMINI_API_KEY is not set correctly in .env');
    return;
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({
    model: 'gemini-2.0-flash-lite',
    systemInstruction: 
      'You are a senior clinical diagnostic engine. ' +
      'Given a list of symptoms, provide 3-6 probable differential diagnoses. ' +
      'Return ONLY a valid JSON array of strings (disease names). ' +
      'No markdown, no explanation.'
  });

  const symptoms = ['Fever', 'Dry Cough', 'Loss of taste'];
  console.log('Testing symptoms:', symptoms.join(', '));

  try {
    const result = await model.generateContent(`Symptoms: ${symptoms.join(', ')}`);
    const rawText = result.response.text();
    console.log('AI Raw Output:', rawText);
    
    try {
      const cleanJson = rawText.replace(/```json|```/g, '').trim();
      const suggestions = JSON.parse(cleanJson);
      console.log('Parsed Suggestions:', suggestions);
      if (Array.isArray(suggestions) && suggestions.length > 0) {
        console.log('✅ AI is working perfectly!');
      } else {
        console.log('❌ AI returned an empty or invalid array.');
      }
    } catch (e) {
      console.error('❌ AI parse error:', e.message);
    }
  } catch (err) {
    console.error('❌ Gemini API failure:', err.message);
  }
}

testAi();
