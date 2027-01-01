/**
 * Offline Resume ATS helpers (no API key or network required).
 * Live generative AI features route securely through /api/ai (src/lib/aiService.js).
 */

const WEAK_VERBS = [
  'worked on',
  'helped with',
  'helped to',
  'responsible for',
  'assisted in',
  'assisted with',
  'did',
  'made',
  'handled',
  'tasked with',
  'participated in',
];

const STRONG_VERBS = [
  'Engineered',
  'Architected',
  'Automated',
  'Optimized',
  'Launched',
  'Reduced',
  'Accelerated',
  'Designed',
  'Implemented',
  'Spearheaded',
  'Delivered',
  'Scaled',
  'Built',
  'Analyzed',
  'Orchestrated',
];

export function analyzeResumeAts(source = '') {
  const clean = source.replace(/(?<!\\)%.*$/gm, '');
  const checks = [];
  let score = 0;

  const add = (label, passed, points, tip) => {
    checks.push({ label, passed, points, tip });
    if (passed) score += points;
  };

  add(
    'ATS Unicode safe (\\pdfgentounicode=1)',
    /\\pdfgentounicode\s*=\s*1/.test(clean),
    15,
    'Add \\pdfgentounicode=1 in the preamble so ATS scanners read ligatures accurately.'
  );
  add(
    'glyphtounicode mapping included',
    /\\input\{glyphtounicode(?:\.tex)?\}/.test(clean),
    10,
    'Add \\input{glyphtounicode} before \\begin{document} for clean pdfLaTeX extraction.'
  );

  const hasEmail = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(clean);
  const hasPhone = /(\+?\d[\d\s\-()]{8,}\d)/.test(clean);
  const hasLink = /(linkedin\.com|github\.com|\\href\{)/i.test(clean);
  add('Email address detected', hasEmail, 8, 'Include a professional email address in the header.');
  add('Phone number detected', hasPhone, 6, 'Add a reachable phone number in your header.');
  add('Portfolio / LinkedIn / GitHub link', hasLink, 6, 'Include clickable \\href links to LinkedIn or GitHub.');

  const sections = [...clean.matchAll(/\\section\*?\{([^}]+)\}/g)].map((m) =>
    m[1].toLowerCase().trim()
  );
  add('Education section present', sections.some((s) => /education|academic/.test(s)), 8, 'Include \\section{Education}.');
  add('Experience / Internship section', sections.some((s) => /experience|internship|work|employment/.test(s)), 10, 'Add \\section{Experience}.');
  add('Projects section present', sections.some((s) => /project/.test(s)), 8, 'Add \\section{Projects}.');
  add('Skills section present', sections.some((s) => /skill|competenc|technolog/.test(s)), 8, 'Include \\section{Technical Skills}.');

  const metricMatches = clean.match(
    /\b\d+(?:\.\d+)?(?:\s*(?:\\%|%|ms|s\b|x\b|k\b|m\b|\+|hours?|hrs?|users?|requests?|teams?|clients?|lakhs?|crores?))/gi
  ) || [];
  const hasDollar = /\\\$[\d,]+/.test(clean);
  const totalMetrics = metricMatches.length + (hasDollar ? 1 : 0);
  add(
    `Quantified impact metrics (${totalMetrics} found)`,
    totalMetrics >= 4,
    12,
    'Quantify at least 4 bullets with %, latency, revenue, users, or time saved.'
  );

  const lower = clean.toLowerCase();
  const weakFound = WEAK_VERBS.filter((v) => lower.includes(v));
  add(
    weakFound.length === 0 ? 'Strong action verbs (no weak openers)' : `Weak phrasing (${weakFound.slice(0, 2).join(', ')})`,
    weakFound.length === 0,
    9,
    `Replace "${weakFound[0] || 'worked on'}" with strong verbs like Engineered, Automated, Optimized, or Led.`
  );

  const bodyMatch = clean.match(/\\begin\{document\}([\s\S]*?)\\end\{document\}/);
  const body = bodyMatch ? bodyMatch[1] : clean;
  const plainWords = body
    .replace(/\\[a-zA-Z]+\*?(\[[^\]]*\])?/g, ' ')
    .replace(/[{}$\\&|]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1);

  return {
    score: Math.min(100, score),
    wordCount: plainWords.length,
    metricCount: totalMetrics,
    weakFound,
    sections,
    checks,
  };
}

export function improveBulletLocally(bullet = '') {
  let text = bullet.trim().replace(/^\\resumeItem\{|\}$/g, '').replace(/^\\item\s*/, '');
  if (!text) {
    return 'Engineered [feature/system] using [tool/stack], reducing [bottleneck] by [XX]\\% across [scale].';
  }

  const lower = text.toLowerCase();
  for (const weak of WEAK_VERBS) {
    if (lower.startsWith(weak)) {
      const rest = text.slice(weak.length).trim();
      const gerundMatch = rest.match(/^([a-z]{3,})ing\b/i);
      if (gerundMatch) {
        const stem = gerundMatch[1];
        const past = stem.endsWith('e') ? `${stem}d` : `${stem}ed`;
        const capitalized = past.charAt(0).toUpperCase() + past.slice(1);
        text = `${capitalized}${rest.slice(gerundMatch[0].length)}`;
      } else {
        const replacement = STRONG_VERBS[text.length % STRONG_VERBS.length];
        text = `${replacement} ${rest}`;
      }
      break;
    }
  }

  text = text.charAt(0).toUpperCase() + text.slice(1);
  text = text
    .replace(/(?<!\\)%/g, '\\%')
    .replace(/(?<!\\)&/g, '\\&')
    .replace(/(?<!\\)\$(?=\d)/g, '\\$');

  const hasMetric = /\d/.test(text);
  const suffix = hasMetric
    ? text.endsWith('.')
      ? ''
      : '.'
    : ', achieving [XX]\\% faster turnaround / measurable business impact.';

  return `${text}${suffix}`;
}

export function generateQuickFixSnippet(diagnostic) {
  if (!diagnostic) return null;
  if (diagnostic.message.includes('pdfgentounicode')) {
    return {
      label: 'Insert \\pdfgentounicode=1',
      mode: 'preamble',
      snippet: '\\pdfgentounicode=1\n',
    };
  }
  if (diagnostic.message.includes('glyphtounicode')) {
    return {
      label: 'Insert \\input{glyphtounicode}',
      mode: 'preamble',
      snippet: '\\input{glyphtounicode}\n',
    };
  }
  if (diagnostic.message.includes('Missing \\end{document}')) {
    return {
      label: 'Append \\end{document}',
      mode: 'append',
      snippet: '\n\\end{document}\n',
    };
  }
  return null;
}

export const AI_SECTION_TEMPLATES = [
  {
    id: 'certifications',
    label: 'Certifications',
    snippet: `\n%-----------CERTIFICATIONS-----------
\\section{Certifications}
 \\begin{itemize}[leftmargin=0.15in, label={}]
    \\small{\\item{
     \\textbf{AWS Certified Solutions Architect -- Associate} $|$ \\emph{Amazon Web Services} (2025) \\\\
     \\textbf{Google Data Analytics Professional Certificate} $|$ \\emph{Coursera} (2024)
    }}
 \\end{itemize}\n`,
  },
  {
    id: 'publications',
    label: 'Publications',
    snippet: `\n%-----------PUBLICATIONS-----------
\\section{Publications}
  \\resumeSubHeadingListStart
    \\resumeProjectHeading
      {\\textbf{Paper Title: Scaling Retrieval-Augmented Systems} $|$ \\emph{IEEE Workshop}}{2025}
      \\resumeItemListStart
        \\resumeItem{Co-authored benchmark study comparing hybrid BM25 and dense vector recall across 10K documents.}
      \\resumeItemListEnd
  \\resumeSubHeadingListEnd\n`,
  },
  {
    id: 'experience',
    label: 'Work Role',
    snippet: `\n    \\resumeSubheading
      {Software Engineer}{Jan 2025 -- Present}
      {Company Name}{City, Country}
      \\resumeItemListStart
        \\resumeItem{Engineered core API pipeline serving 500K+ requests/day, lowering p99 latency by 42\\%.}
        \\resumeItem{Automated CI/CD quality gates and regression testing, cutting deployment rollbacks by 60\\%.}
      \\resumeItemListEnd\n`,
  },
  {
    id: 'project',
    label: 'Tech Project',
    snippet: `\n      \\resumeProjectHeading
          {\\textbf{Project Name} $|$ \\emph{React, Node.js, PostgreSQL, Docker}}{2025}
          \\resumeItemListStart
            \\resumeItem{Designed and shipped an end-to-end tool used by 250+ users with sub-200ms query response time.}
          \\resumeItemListEnd\n`,
  },
];
