import {
  sweJakeMainTex,
  sweMacrosSty,
  sweReferencesBib,
  sweNotesTex,
} from './sweJakeTemplate';
import { dataAiMainTex, dataAiBib } from './dataAiTemplate';
import {
  corporateFresherMainTex,
  corporateCustomSty,
} from './corporateFresherTemplate';

export const RESUME_TEMPLATES = [
  {
    id: 'swe-jake',
    name: 'Software Engineer (Jake-Style)',
    category: 'Engineering',
    paperSize: 'letter',
    badge: 'Most Popular',
    description:
      'Classic single-page ATS powerhouse based on Jake Gutierrez’s format with \\pdfgentounicode=1 and glyphtounicode.',
    highlights: ['Single-page Letter', 'ATS Unicode safe', 'Multi-file ready'],
    accent: 'from-emerald-500/20 to-teal-500/10 border-emerald-500/30',
    mainFile: 'main.tex',
    files: [
      { path: 'main.tex', content: sweJakeMainTex, kind: 'text' },
      { path: 'resume-macros.sty', content: sweMacrosSty, kind: 'text' },
      { path: 'references.bib', content: sweReferencesBib, kind: 'text' },
      { path: 'coverletter.tex', content: sweNotesTex, kind: 'text' },
    ],
  },
  {
    id: 'data-ai',
    name: 'Data / AI Analyst',
    category: 'Data & ML',
    paperSize: 'letter',
    badge: 'KaTeX Math',
    description:
      'Metrics-forward layout for data scientists, AI engineers, and ML analysts with inline KaTeX formulas and citation support.',
    highlights: ['Inline LaTeX math', 'KPI & Eval focus', 'BibTeX included'],
    accent: 'from-sky-500/20 to-indigo-500/10 border-sky-500/30',
    mainFile: 'main.tex',
    files: [
      { path: 'main.tex', content: dataAiMainTex, kind: 'text' },
      { path: 'references.bib', content: dataAiBib, kind: 'text' },
    ],
  },
  {
    id: 'corporate-fresher',
    name: 'General Fresher / Corporate',
    category: 'Campus & Biz',
    paperSize: 'a4',
    badge: 'A4 Ready',
    description:
      'Clean executive single-page template ideal for fresh graduates, internships, consulting, finance, and analyst roles.',
    highlights: ['Single-page A4', 'Campus-ready', 'ATS Unicode safe'],
    accent: 'from-amber-500/20 to-orange-500/10 border-amber-500/30',
    mainFile: 'main.tex',
    files: [
      { path: 'main.tex', content: corporateFresherMainTex, kind: 'text' },
      { path: 'corporate-theme.sty', content: corporateCustomSty, kind: 'text' },
    ],
  },
];

export function getTemplateById(id) {
  return RESUME_TEMPLATES.find((t) => t.id === id) || RESUME_TEMPLATES[0];
}
