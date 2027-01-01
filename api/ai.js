/**
 * Vercel Serverless Function: /api/ai
 * Secure proxy to Google Gemini (`gemini-3.5-flash-lite`).
 *
 * CRITICAL API RULES FOR gemini-3.5-flash-lite:
 * 1. NEVER send temperature, top_p, top_k, frequency_penalty, or presence_penalty.
 *    Control output quality, determinism, and formatting strictly via systemInstruction.
 * 2. NEVER end `contents` with a `"model"` role turn.
 * 3. Use thinking_level: "minimal" for fast tasks (bullet, ats, convert, polish)
 *    and "medium" for complex LaTeX compile error fixing (fix).
 * 4. Read process.env.GEMINI_API_KEY strictly on the server; never expose to frontend.
 */

const MODEL_ID = 'gemini-3.5-flash-lite';
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL_ID}:generateContent`;
const DAILY_LIMIT_PER_CLIENT = 25;

// In-memory best-effort per-client daily counter (resets on UTC day change or cold start)
const usageBuckets = new Map();

const TASK_CONFIG = {
  fix: {
    thinkingLevel: 'medium',
    responseMimeType: 'application/json',
    systemInstruction: [
      'You are a senior TeX/LaTeX compiler engineer specializing in pdfLaTeX ATS resumes.',
      'Analyze the provided compiler log entry, line number, and broken LaTeX snippet.',
      'Return strict JSON with keys: "explanation" (1-2 concise sentences), "targetSnippet" (exact lines from the input that should be replaced, verbatim), and "fixedSnippet" (minimal valid LaTeX replacement preserving user content).',
      'Preserve valid macros (\\resumeSubheading, \\resumeProjectHeading, \\resumeItem, \\href, \\textbf, \\emph, \\%, \\&, \\$).',
      'Do not fabricate new companies, metrics, or unrelated sections. Keep edits minimal and exact.',
    ].join(' '),
  },
  bullet: {
    thinkingLevel: 'minimal',
    responseMimeType: 'application/json',
    systemInstruction: [
      'You are an executive technical resume editor.',
      'Rewrite the provided resume bullet(s) using strong action verbs, concise XYZ structure, and properly escaped LaTeX characters (\\%, \\&, \\$).',
      'Never invent fake facts or numbers; if a metric is missing, insert a clear placeholder like [XX]% or [N].',
      'Return strict JSON with keys: "bullets" (array of polished LaTeX strings without outer \\resumeItem{} wrapper) and "rationale" (1 short sentence).',
    ].join(' '),
  },
  ats: {
    thinkingLevel: 'minimal',
    responseMimeType: 'application/json',
    systemInstruction: [
      'You are a strict ATS (Applicant Tracking System) recruiter and resume auditor.',
      'Compare the candidate LaTeX resume against the pasted Job Description.',
      'Return strict JSON with exact keys:',
      '- "matchScore": integer 0 to 100',
      '- "matchedKeywords": array of up to 12 concise strings present in both',
      '- "missingKeywords": array of up to 12 important keywords from the JD absent in the resume',
      '- "sectionFeedback": array of 3 to 5 concise actionable critique strings',
      '- "suggestedBullets": array of 2 to 4 tailored LaTeX-escaped bullet strings (use [XX] if metric unknown)',
      'Base every keyword strictly on the supplied resume and JD text.',
    ].join(' '),
  },
  convert: {
    thinkingLevel: 'minimal',
    responseMimeType: 'application/json',
    systemInstruction: [
      'You are a precision LaTeX resume typesetter.',
      'Convert the provided raw resume text or extracted PDF text into a clean, single-page, ATS-friendly LaTeX document using the exact style and custom macros of the supplied active template.',
      'Always include \\input{glyphtounicode} and \\pdfgentounicode=1 in the preamble.',
      'Escape every special LaTeX character in prose (\\%, \\&, \\$, \\#, \\_). Keep all factual details strictly faithful to the source text without inventing companies, degrees, or numbers.',
      'Return strict JSON with keys: "latex" (complete compilable .tex document from \\documentclass to \\end{document}) and "notes" (1 short sentence noting any placeholders or formatting choices).',
    ].join(' '),
  },
  polish: {
    thinkingLevel: 'minimal',
    responseMimeType: 'application/json',
    systemInstruction: [
      'You are a meticulous copyeditor specializing in LaTeX resumes.',
      'Fix grammar, spelling, parallel verb tense, clarity, and conciseness in the provided LaTeX text.',
      'CRITICAL: Do NOT alter, delete, or break any LaTeX command, brace structure, environment, hyperlink URL, or escaped character (\\textbf, \\textit, \\emph, \\href, \\resumeItem, \\resumeSubheading, \\%, \\&, \\$, \\\\).',
      'Return strict JSON with keys: "polished" (the polished LaTeX matching the input scope verbatim structurally) and "changesSummary" (1 short sentence summarizing edits).',
    ].join(' '),
  },
};

const FORBIDDEN_PARAMS = [
  'temperature',
  'top_p',
  'topP',
  'top_k',
  'topK',
  'frequency_penalty',
  'frequencyPenalty',
  'presence_penalty',
  'presencePenalty',
];

function getUtcDayKey() {
  return new Date().toISOString().slice(0, 10);
}

function getClientKey(req) {
  const fwd = req.headers?.['x-forwarded-for'] || '';
  const ip = (Array.isArray(fwd) ? fwd[0] : String(fwd).split(',')[0]).trim() || 'local';
  return `${getUtcDayKey()}:${ip}`;
}

function checkAndIncrementUsage(clientKey) {
  const day = getUtcDayKey();
  // Opportunistic cleanup of old day keys
  if (usageBuckets.size > 500) {
    for (const k of usageBuckets.keys()) {
      if (!k.startsWith(day)) usageBuckets.delete(k);
    }
  }
  const current = usageBuckets.get(clientKey) || 0;
  if (current >= DAILY_LIMIT_PER_CLIENT) {
    return { allowed: false, used: current, limit: DAILY_LIMIT_PER_CLIENT, remaining: 0, resetDate: day };
  }
  const next = current + 1;
  usageBuckets.set(clientKey, next);
  return {
    allowed: true,
    used: next,
    limit: DAILY_LIMIT_PER_CLIENT,
    remaining: Math.max(0, DAILY_LIMIT_PER_CLIENT - next),
    resetDate: day,
  };
}

/**
 * Pure payload builder exported for unit testing and strict rule enforcement.
 */
export function buildGeminiPayload({ task = 'bullet', userPrompt = '', contents = null }) {
  const config = TASK_CONFIG[task] || TASK_CONFIG.bullet;

  let normalizedContents = Array.isArray(contents) && contents.length > 0
    ? contents.map((turn) => ({
        role: turn?.role === 'model' ? 'model' : 'user',
        parts: Array.isArray(turn?.parts)
          ? turn.parts
          : [{ text: String(turn?.text || '') }],
      }))
    : [
        {
          role: 'user',
          parts: [{ text: String(userPrompt || '').trim() }],
        },
      ];

  // CRITICAL: Never end `contents` with a "model" role turn
  while (
    normalizedContents.length > 0 &&
    normalizedContents[normalizedContents.length - 1].role === 'model'
  ) {
    normalizedContents.pop();
  }
  if (normalizedContents.length === 0) {
    normalizedContents = [{ role: 'user', parts: [{ text: 'Proceed.' }] }];
  }

  const generationConfig = {
    thinkingConfig: {
      thinkingLevel: config.thinkingLevel,
    },
    responseMimeType: config.responseMimeType,
  };

  // Defensive strip ensuring no forbidden sampling parameters can ever slip in
  for (const key of FORBIDDEN_PARAMS) {
    delete generationConfig[key];
  }

  return {
    systemInstruction: {
      parts: [{ text: config.systemInstruction }],
    },
    contents: normalizedContents,
    generationConfig,
  };
}

function buildUserPrompt(task, payload = {}) {
  switch (task) {
    case 'fix':
      return [
        `Compiler error/warning on line ${payload.line || 'unknown'}: ${payload.errorMessage || ''}`,
        payload.compilerLog ? `Log excerpt:\n${String(payload.compilerLog).slice(0, 1200)}` : '',
        `Broken snippet around line ${payload.line || '?'}:\n${String(payload.snippet || '').slice(0, 2500)}`,
        payload.context ? `Surrounding file context:\n${String(payload.context).slice(0, 4500)}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');

    case 'bullet':
      return [
        `Target role / focus (optional): ${payload.targetRole || 'Software / General'}`,
        `Original bullet(s):\n${String(payload.text || '').slice(0, 2000)}`,
      ].join('\n\n');

    case 'ats':
      return [
        `JOB DESCRIPTION:\n${String(payload.jobDescription || '').slice(0, 6000)}`,
        `CANDIDATE LATEX RESUME:\n${String(payload.resume || '').slice(0, 10000)}`,
      ].join('\n\n---\n\n');

    case 'convert':
      return [
        `ACTIVE TEMPLATE STYLE REFERENCE:\n${String(payload.templateSource || '').slice(0, 4500)}`,
        `RAW RESUME TEXT TO CONVERT:\n${String(payload.rawText || '').slice(0, 12000)}`,
      ].join('\n\n---\n\n');

    case 'polish':
      return [
        'Polish grammar, clarity, and verb consistency without altering any LaTeX command or escaped character:',
        String(payload.text || '').slice(0, 10000),
      ].join('\n\n');

    default:
      return String(payload.text || payload.prompt || '').slice(0, 4000);
  }
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed. Use POST.' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(503).json({
      error:
        'Server GEMINI_API_KEY is not configured. Add GEMINI_API_KEY in Vercel Project Settings (or run `vercel dev` with `.env`) to enable Gemini AI features.',
      code: 'MISSING_API_KEY',
    });
    return;
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
  }

  const task = TASK_CONFIG[body?.task] ? body.task : null;
  if (!task) {
    res.status(400).json({
      error: 'Unsupported task. Expected one of: fix, bullet, ats, convert, polish.',
    });
    return;
  }

  const clientKey = getClientKey(req);
  const usage = checkAndIncrementUsage(clientKey);
  if (!usage.allowed) {
    res.setHeader('Retry-After', '3600');
    res.status(429).json({
      error: `Daily AI quota reached (${usage.limit} requests/day per client). Try again tomorrow or use offline ATS checks in the meantime.`,
      code: 'DAILY_LIMIT_EXCEEDED',
      usage,
    });
    return;
  }

  const userPrompt = buildUserPrompt(task, body);
  if (!userPrompt.trim()) {
    res.status(400).json({ error: 'Request input text is empty.' });
    return;
  }

  const requestBody = buildGeminiPayload({
    task,
    userPrompt,
    contents: body?.contents,
  });

  try {
    const upstream = await fetch(GEMINI_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(requestBody),
    });

    if (upstream.status === 429) {
      res.setHeader('Retry-After', upstream.headers.get('retry-after') || '60');
      res.status(429).json({
        error: 'Gemini API rate limit reached (HTTP 429). Please wait a moment and try again.',
        code: 'UPSTREAM_RATE_LIMIT',
        usage,
      });
      return;
    }

    if (!upstream.ok) {
      const errText = await upstream.text();
      res.status(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502).json({
        error: `Gemini API error (${upstream.status}): ${errText.slice(0, 260)}`,
        code: 'UPSTREAM_ERROR',
        usage,
      });
      return;
    }

    const data = await upstream.json();
    const rawText = data?.candidates?.[0]?.content?.parts
      ?.map((p) => p?.text || '')
      .join('')
      .trim();

    if (!rawText) {
      res.status(502).json({
        error: 'Gemini returned an empty response. Please refine your prompt and retry.',
        code: 'EMPTY_RESPONSE',
        usage,
      });
      return;
    }

    // Parse strict JSON response safely
    let parsed;
    try {
      const cleaned = rawText
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/\s*```$/, '')
        .trim();
      parsed = JSON.parse(cleaned);
    } catch {
      parsed = { rawText };
    }

    res.status(200).json({
      ok: true,
      task,
      model: MODEL_ID,
      thinkingLevel: TASK_CONFIG[task].thinkingLevel,
      result: parsed,
      usage,
      privacyNotice: 'Do not paste sensitive personal IDs (SSN, Aadhaar, PAN, passport, or financial details).',
    });
  } catch (err) {
    res.status(502).json({
      error: `Failed to reach Gemini API: ${err?.message || String(err)}`,
      code: 'NETWORK_ERROR',
      usage,
    });
  }
}
