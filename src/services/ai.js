import axios from 'axios';

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.6-flash';

export function cleanJsonMarkdown(text) {
  if (!text) return '';
  let cleaned = text.trim();
  if (cleaned.startsWith('```')) {
    const lines = cleaned.split('\n');
    if (lines.length > 0 && lines[0].startsWith('```')) {
      lines.shift();
    }
    if (lines.length > 0 && lines[lines.length - 1].trim() === '```') {
      lines.pop();
    }
    cleaned = lines.join('\n').trim();
  }
  return cleaned;
}

export async function callGemini(prompt, jsonMode = false, timeoutMs = 20000) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY not configured on server');
  }

  const candidateModels = [
    GEMINI_MODEL,
    'gemini-flash-latest',
    'gemini-flash-lite-latest',
    'gemini-3.6-flash'
  ];
  const models = [...new Set(candidateModels)];

  const headers = {
    'Content-Type': 'application/json',
    'X-goog-api-key': apiKey
  };

  const payload = {
    contents: [{ parts: [{ text: prompt }] }]
  };

  if (jsonMode) {
    payload.generationConfig = { responseMimeType: 'application/json' };
  }

  let lastErr = null;
  for (const m of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`;
    try {
      const resp = await axios.post(url, payload, { headers, timeout: timeoutMs });
      if (resp.status === 200 && resp.data) {
        const candidates = resp.data.candidates || [];
        if (candidates.length > 0) {
          const parts = candidates[0].content?.parts || [];
          if (parts.length > 0 && parts[0].text) {
            return parts[0].text;
          }
        }
      }
    } catch (err) {
      lastErr = err.response?.data?.error?.message || err.message;
      continue;
    }
  }

  throw new Error(`Gemini API error: ${lastErr || 'Unknown error'}`);
}
