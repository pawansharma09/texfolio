/**
 * Client wrapper for the secure Vercel Serverless Function (/api/ai).
 * Never stores or sends GEMINI_API_KEY in browser code.
 */

const USAGE_KEY = 'texfolio-ai-usage';
const CLIENT_DAILY_LIMIT = 25;

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

export function getLocalAiUsage() {
  const day = todayKey();
  try {
    const raw = JSON.parse(localStorage.getItem(USAGE_KEY) || '{}');
    if (raw.day !== day) {
      return { day, used: 0, limit: CLIENT_DAILY_LIMIT, remaining: CLIENT_DAILY_LIMIT };
    }
    const used = Number(raw.used) || 0;
    return {
      day,
      used,
      limit: Number(raw.limit) || CLIENT_DAILY_LIMIT,
      remaining: Math.max(0, (Number(raw.limit) || CLIENT_DAILY_LIMIT) - used),
    };
  } catch {
    return { day, used: 0, limit: CLIENT_DAILY_LIMIT, remaining: CLIENT_DAILY_LIMIT };
  }
}

function saveServerUsage(usage) {
  if (!usage) return;
  try {
    localStorage.setItem(
      USAGE_KEY,
      JSON.stringify({
        day: usage.resetDate || todayKey(),
        used: usage.used,
        limit: usage.limit || CLIENT_DAILY_LIMIT,
      })
    );
  } catch {
    // ignore storage quota
  }
}

async function callAiEndpoint(task, payload = {}) {
  const res = await fetch('/api/ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ task, ...payload }),
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (data?.usage) {
    saveServerUsage(data.usage);
  }

  if (!res.ok) {
    if (res.status === 404) {
      throw new Error(
        'API route /api/ai not found. Run `vercel dev` locally or deploy to Vercel with GEMINI_API_KEY configured.'
      );
    }
    const err = new Error(data?.error || `AI request failed (${res.status}).`);
    err.status = res.status;
    err.code = data?.code;
    err.usage = data?.usage;
    throw err;
  }

  return data;
}

export function aiFixLatexError({ errorMessage, line, compilerLog, snippet, context }) {
  return callAiEndpoint('fix', { errorMessage, line, compilerLog, snippet, context });
}

export function aiEnhanceBullets({ text, targetRole }) {
  return callAiEndpoint('bullet', { text, targetRole });
}

export function aiAnalyzeJdMatch({ jobDescription, resume }) {
  return callAiEndpoint('ats', { jobDescription, resume });
}

export function aiConvertResumeToLatex({ rawText, templateSource }) {
  return callAiEndpoint('convert', { rawText, templateSource });
}

export function aiPolishGrammarAndTone({ text }) {
  return callAiEndpoint('polish', { text });
}
