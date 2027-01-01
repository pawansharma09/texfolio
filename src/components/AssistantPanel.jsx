import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Wand2,
  Plus,
  Wrench,
  Target,
  FileUp,
  SpellCheck,
  Loader2,
  ShieldCheck,
  Copy,
  Check,
  Replace,
  FilePlus2,
} from 'lucide-react';
import {
  AI_SECTION_TEMPLATES,
  analyzeResumeAts,
  generateQuickFixSnippet,
  improveBulletLocally,
} from '../lib/assistant';
import {
  aiAnalyzeJdMatch,
  aiConvertResumeToLatex,
  aiEnhanceBullets,
  aiFixLatexError,
  aiPolishGrammarAndTone,
  getLocalAiUsage,
} from '../lib/aiService';
import { extractTextFromPdfFile } from '../lib/pdfTextExtractor';
import { computeLineDiff } from '../lib/trackChanges';

const AI_TABS = [
  { id: 'ats', label: 'ATS & JD', icon: Target },
  { id: 'fix', label: 'Fix', icon: Wrench },
  { id: 'bullet', label: 'Bullets', icon: Wand2 },
  { id: 'convert', label: 'PDF→TeX', icon: FileUp },
  { id: 'polish', label: 'Polish', icon: SpellCheck },
];

function MiniDiff({ oldText = '', newText = '' }) {
  const { rows, added, removed } = useMemo(
    () => computeLineDiff(oldText, newText),
    [oldText, newText]
  );

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-[#0b1120]">
      <div className="px-2 py-1 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-between text-[10px] font-mono">
        <span className="text-slate-500">Patch preview</span>
        <span className="flex items-center gap-2">
          <span className="text-emerald-600 dark:text-emerald-400">+{added}</span>
          <span className="text-rose-600 dark:text-rose-400">-{removed}</span>
        </span>
      </div>
      <div className="max-h-40 overflow-auto font-mono text-[10px] leading-4">
        {rows.slice(0, 60).map((r, i) => (
          <div
            key={i}
            className={`px-2 whitespace-pre-wrap break-all ${
              r.type === 'add'
                ? 'bg-emerald-500/15 text-emerald-900 dark:text-emerald-200'
                : r.type === 'remove'
                ? 'bg-rose-500/15 text-rose-900 dark:text-rose-200'
                : 'text-slate-500'
            }`}
          >
            {r.type === 'add' ? '+ ' : r.type === 'remove' ? '- ' : '  '}
            {r.text || ' '}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function AssistantPanel({
  source,
  diagnostics = [],
  pendingFixRequest = null,
  onClearFixRequest,
  onInsertAtCursor,
  onInsertInPreamble,
  onAppendToBody,
  onApplyDocument,
  onCreateProjectFromLatex,
  onGetSelection,
  onShowToast,
}) {
  const [subTab, setSubTab] = useState('ats');
  const [usage, setUsage] = useState(() => getLocalAiUsage());
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedId, setCopiedId] = useState('');

  // Tab 1: ATS & JD Tailor
  const [jdText, setJdText] = useState('');
  const [jdResult, setJdResult] = useState(null);

  // Tab 2: Auto-Fix LaTeX Error
  const [fixLine, setFixLine] = useState('');
  const [fixErrorText, setFixErrorText] = useState('');
  const [fixSnippet, setFixSnippet] = useState('');
  const [fixResult, setFixResult] = useState(null);

  // Tab 3: Bullet Enhancer
  const [bulletInput, setBulletInput] = useState('');
  const [bulletRole, setBulletRole] = useState('');
  const [bulletAiResult, setBulletAiResult] = useState(null);
  const [bulletLocalOutput, setBulletLocalOutput] = useState('');

  // Tab 4: PDF/Text -> LaTeX Converter
  const [rawResumeText, setRawResumeText] = useState('');
  const [pdfExtracting, setPdfExtracting] = useState(false);
  const [convertedResult, setConvertedResult] = useState(null);
  const pdfFileRef = useRef(null);

  // Tab 5: Grammar & Tone Polish
  const [polishInput, setPolishInput] = useState('');
  const [polishResult, setPolishResult] = useState(null);

  const localAts = useMemo(() => analyzeResumeAts(source), [source]);

  const quickFixes = useMemo(() => {
    return diagnostics
      .map((d) => ({ diagnostic: d, fix: generateQuickFixSnippet(d) }))
      .filter((x) => x.fix);
  }, [diagnostics]);

  // Switch automatically to Fix tab when clicking "Fix with AI" in Compile Logs
  useEffect(() => {
    if (!pendingFixRequest) return;
    setSubTab('fix');
    setFixLine(pendingFixRequest.line ? String(pendingFixRequest.line) : '');
    setFixErrorText(pendingFixRequest.message || pendingFixRequest.title || '');
    const lines = (source || '').split('\n');
    const ln = Number(pendingFixRequest.line) || 1;
    const start = Math.max(0, ln - 4);
    const end = Math.min(lines.length, ln + 3);
    setFixSnippet(pendingFixRequest.snippet || lines.slice(start, end).join('\n'));
    setFixResult(null);
    setErrorMsg('');
  }, [pendingFixRequest, source]);

  const syncUsage = (data) => {
    if (data?.usage) {
      setUsage(data.usage);
    } else {
      setUsage(getLocalAiUsage());
    }
  };

  const copyText = (text, id) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(''), 1400);
  };

  const handleRunJdMatch = async () => {
    if (!jdText.trim()) return;
    setBusy(true);
    setErrorMsg('');
    setJdResult(null);
    try {
      const data = await aiAnalyzeJdMatch({ jobDescription: jdText, resume: source });
      syncUsage(data);
      setJdResult(data.result);
    } catch (err) {
      setErrorMsg(err.message);
      syncUsage(err);
    } finally {
      setBusy(false);
    }
  };

  const handleRunAutoFix = async () => {
    if (!fixErrorText.trim() && !fixSnippet.trim()) return;
    setBusy(true);
    setErrorMsg('');
    setFixResult(null);
    try {
      const data = await aiFixLatexError({
        errorMessage: fixErrorText,
        line: fixLine ? Number(fixLine) : undefined,
        compilerLog: pendingFixRequest?.raw || '',
        snippet: fixSnippet,
        context: source,
      });
      syncUsage(data);
      setFixResult(data.result);
    } catch (err) {
      setErrorMsg(err.message);
      syncUsage(err);
    } finally {
      setBusy(false);
    }
  };

  const handleApplyFixPatch = () => {
    if (!fixResult?.fixedSnippet) return;
    const target = fixResult.targetSnippet || fixSnippet;
    if (target && source.includes(target)) {
      const patched = source.replace(target, fixResult.fixedSnippet);
      onApplyDocument?.(patched, `Before AI fix (L${fixLine || '?'})`);
      onClearFixRequest?.();
      setFixResult(null);
      onShowToast?.('Applied AI LaTeX patch (backup saved to History).', 'success');
    } else {
      onInsertAtCursor(fixResult.fixedSnippet);
      onShowToast?.('Target lines differed — inserted fix at cursor instead.', 'info');
    }
  };

  const handleUseSelection = (setter) => {
    const sel = onGetSelection?.();
    if (sel && sel.trim()) {
      setter(sel.trim());
    } else {
      onShowToast?.('Select some text in the editor first.', 'info');
    }
  };

  const handleRunBulletAi = async () => {
    if (!bulletInput.trim()) return;
    setBusy(true);
    setErrorMsg('');
    setBulletAiResult(null);
    try {
      const data = await aiEnhanceBullets({ text: bulletInput, targetRole: bulletRole });
      syncUsage(data);
      setBulletAiResult(data.result);
    } catch (err) {
      setErrorMsg(err.message);
      syncUsage(err);
    } finally {
      setBusy(false);
    }
  };

  const handleUploadPdfForConvert = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPdfExtracting(true);
    setErrorMsg('');
    try {
      const { text, pageCount } = await extractTextFromPdfFile(file);
      setRawResumeText(text);
      onShowToast?.(`Extracted text from ${pageCount}-page PDF client-side.`, 'success');
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setPdfExtracting(false);
    }
  };

  const handleRunConvert = async () => {
    if (!rawResumeText.trim()) return;
    setBusy(true);
    setErrorMsg('');
    setConvertedResult(null);
    try {
      const data = await aiConvertResumeToLatex({
        rawText: rawResumeText,
        templateSource: source,
      });
      syncUsage(data);
      setConvertedResult(data.result);
    } catch (err) {
      setErrorMsg(err.message);
      syncUsage(err);
    } finally {
      setBusy(false);
    }
  };

  const handleRunPolish = async () => {
    const input = polishInput.trim() || source;
    if (!input.trim()) return;
    setBusy(true);
    setErrorMsg('');
    setPolishResult(null);
    try {
      const data = await aiPolishGrammarAndTone({ text: input });
      syncUsage(data);
      setPolishResult({ input, ...data.result });
    } catch (err) {
      setErrorMsg(err.message);
      syncUsage(err);
    } finally {
      setBusy(false);
    }
  };

  const handleApplyPolish = () => {
    if (!polishResult?.polished) return;
    if (polishResult.input === source || !polishInput.trim()) {
      onApplyDocument?.(polishResult.polished, 'Before AI Grammar Polish');
    } else if (source.includes(polishResult.input)) {
      onApplyDocument?.(
        source.replace(polishResult.input, polishResult.polished),
        'Before AI Grammar Polish'
      );
    } else {
      onInsertAtCursor(polishResult.polished);
    }
    setPolishResult(null);
    onShowToast?.('Applied polished LaTeX (backup saved in History).', 'success');
  };

  const scoreTone =
    localAts.score >= 85
      ? 'text-emerald-500 border-emerald-500/40 bg-emerald-500/10'
      : localAts.score >= 65
      ? 'text-amber-500 border-amber-500/40 bg-amber-500/10'
      : 'text-rose-500 border-rose-500/40 bg-rose-500/10';

  return (
    <div className="flex flex-col h-full text-xs overflow-hidden">
      {/* Header: Model & Daily Usage Meter */}
      <div className="px-2.5 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 space-y-1.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[11px] text-slate-800 dark:text-slate-100">
            <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
            Gemini 3.5 Flash-Lite
          </span>
          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
            {usage.remaining}/{usage.limit} left
          </span>
        </div>

        <div className="flex items-start gap-1 text-[9.5px] text-slate-500 dark:text-slate-400 leading-tight">
          <ShieldCheck className="w-3 h-3 text-emerald-500 shrink-0 mt-0.5" />
          <span>Via secure <code className="font-mono">/api/ai</code> proxy. Never paste SSN, Aadhaar, PAN, or bank IDs.</span>
        </div>

        {/* Feature Sub-Tabs */}
        <div className="grid grid-cols-5 gap-1 pt-0.5">
          {AI_TABS.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSubTab(t.id);
                  setErrorMsg('');
                }}
                className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-md text-[9.5px] font-semibold transition-colors ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35'
                    : 'bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400 border border-transparent hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Tool Body */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
        {errorMsg && (
          <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 p-2 text-[10.5px] text-rose-700 dark:text-rose-200 leading-snug">
            {errorMsg}
          </div>
        )}

        {/* TAB 1: ATS SCORE & JD TAILOR */}
        {subTab === 'ats' && (
          <>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-[11.5px] text-slate-900 dark:text-slate-100">
                    Offline ATS Readiness
                  </h3>
                  <p className="text-[10px] text-slate-500">
                    {localAts.wordCount} words • {localAts.metricCount} metrics
                  </p>
                </div>
                <div className={`w-10 h-10 rounded-full border-2 flex items-center justify-center font-bold text-xs ${scoreTone}`}>
                  {localAts.score}
                </div>
              </div>
              <ul className="space-y-1 max-h-32 overflow-y-auto">
                {localAts.checks.map((c) => (
                  <li key={c.label} className="flex items-start gap-1.5 text-[10px]">
                    {c.passed ? (
                      <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0 mt-0.5" />
                    )}
                    <span className={c.passed ? 'text-slate-600 dark:text-slate-300' : 'font-medium text-slate-800 dark:text-slate-100'}>
                      {c.label}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-3 space-y-2">
              <h3 className="font-semibold text-[11.5px] text-slate-900 dark:text-slate-100">
                JD Match & Tailor (AI)
              </h3>
              <textarea
                rows={4}
                value={jdText}
                onChange={(e) => setJdText(e.target.value)}
                placeholder="Paste target Job Description here for keyword match %, missing skills & tailored bullets…"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-[11px] focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
              />
              <button
                type="button"
                disabled={busy || !jdText.trim()}
                onClick={handleRunJdMatch}
                className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-[11px]"
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Target className="w-3.5 h-3.5" />}
                Score Against Job Description
              </button>

              {jdResult && (
                <div className="space-y-2 pt-1.5 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold">Match Score</span>
                    <span className="text-sm font-bold text-emerald-500">
                      {jdResult.matchScore ?? '—'}%
                    </span>
                  </div>

                  {jdResult.missingKeywords?.length > 0 && (
                    <div>
                      <span className="text-[10px] font-semibold text-rose-500">Missing Keywords</span>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {jdResult.missingKeywords.map((kw) => (
                          <span key={kw} className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-300 text-[10px]">
                            {kw}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {jdResult.sectionFeedback?.length > 0 && (
                    <ul className="space-y-1 text-[10.5px] text-slate-600 dark:text-slate-300 list-disc pl-4">
                      {jdResult.sectionFeedback.map((fb, i) => (
                        <li key={i}>{fb}</li>
                      ))}
                    </ul>
                  )}

                  {jdResult.suggestedBullets?.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                        Suggested Tailored Bullets
                      </span>
                      {jdResult.suggestedBullets.map((b, i) => (
                        <div key={i} className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-2 space-y-1">
                          <p className="font-mono text-[10px] text-slate-800 dark:text-slate-200">{b}</p>
                          <button
                            type="button"
                            onClick={() => onInsertAtCursor(`\\resumeItem{${b}}\n`)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-semibold"
                          >
                            <Plus className="w-3 h-3" />
                            Insert
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {quickFixes.length > 0 && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-2.5 space-y-1.5">
                <div className="text-[10.5px] font-semibold text-amber-700 dark:text-amber-300">
                  Quick Local ATS Fixes
                </div>
                {quickFixes.map(({ fix }, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() =>
                      fix.mode === 'preamble'
                        ? onInsertInPreamble(fix.snippet)
                        : onAppendToBody(fix.snippet)
                    }
                    className="w-full flex items-center justify-between px-2 py-1 rounded bg-white dark:bg-slate-900 border border-amber-500/30 text-[10px] font-medium"
                  >
                    <span>{fix.label}</span>
                    <Plus className="w-3 h-3 text-amber-500" />
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {/* TAB 2: AUTO-FIX LATEX ERROR */}
        {subTab === 'fix' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-[11.5px]">Auto-Fix LaTeX Error</h3>
              <span className="text-[9.5px] font-mono px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-300">
                thinking: medium
              </span>
            </div>

            <div className="flex gap-1.5">
              <input
                type="text"
                value={fixLine}
                onChange={(e) => setFixLine(e.target.value)}
                placeholder="Line #"
                className="w-16 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5 font-mono text-[10.5px]"
              />
              <input
                type="text"
                value={fixErrorText}
                onChange={(e) => setFixErrorText(e.target.value)}
                placeholder="Compiler error message…"
                className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-[11px]"
              />
            </div>

            <div className="flex justify-between items-center">
              <span className="text-[10px] text-slate-500">Broken snippet</span>
              <button
                type="button"
                onClick={() => handleUseSelection(setFixSnippet)}
                className="text-[10px] text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                Use editor selection
              </button>
            </div>
            <textarea
              rows={4}
              value={fixSnippet}
              onChange={(e) => setFixSnippet(e.target.value)}
              placeholder="Paste broken LaTeX line(s) or click 'Fix with AI' in Compile Logs…"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-mono text-[10.5px] resize-none"
            />
            <button
              type="button"
              disabled={busy || (!fixErrorText.trim() && !fixSnippet.trim())}
              onClick={handleRunAutoFix}
              className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-[11px]"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wrench className="w-3.5 h-3.5" />}
              Generate Fix Patch
            </button>

            {fixResult && (
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                {fixResult.explanation && (
                  <p className="text-[10.5px] text-slate-700 dark:text-slate-200 leading-snug">
                    {fixResult.explanation}
                  </p>
                )}
                <MiniDiff
                  oldText={fixResult.targetSnippet || fixSnippet}
                  newText={fixResult.fixedSnippet || fixResult.rawText || ''}
                />
                <button
                  type="button"
                  onClick={handleApplyFixPatch}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px]"
                >
                  <Replace className="w-3.5 h-3.5" />
                  Apply Patch
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: BULLET ENHANCER */}
        {subTab === 'bullet' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-3 space-y-2">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold text-[11.5px]">Bullet Point Enhancer</h3>
              <button
                type="button"
                onClick={() => handleUseSelection(setBulletInput)}
                className="text-[10px] text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                Use selection
              </button>
            </div>
            <input
              type="text"
              value={bulletRole}
              onChange={(e) => setBulletRole(e.target.value)}
              placeholder="Target role (optional, e.g. Backend Engineer)"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-[11px]"
            />
            <textarea
              rows={3}
              value={bulletInput}
              onChange={(e) => setBulletInput(e.target.value)}
              placeholder="Paste bullet(s) e.g. worked on improving API speed by 40% using Redis"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-[11px] resize-none"
            />
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={busy || !bulletInput.trim()}
                onClick={handleRunBulletAi}
                className="inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-[10.5px]"
              >
                {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                AI Rewrite
              </button>
              <button
                type="button"
                onClick={() => setBulletLocalOutput(improveBulletLocally(bulletInput))}
                className="py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-[10.5px]"
              >
                Quick Offline
              </button>
            </div>

            {bulletLocalOutput && (
              <div className="rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-2 space-y-1.5">
                <p className="font-mono text-[10px]">{`\\resumeItem{${bulletLocalOutput}}`}</p>
                <button
                  type="button"
                  onClick={() => onInsertAtCursor(`\\resumeItem{${bulletLocalOutput}}\n`)}
                  className="px-2 py-0.5 rounded bg-slate-900 dark:bg-slate-700 text-white text-[10px] font-semibold"
                >
                  Insert at Cursor
                </button>
              </div>
            )}

            {bulletAiResult?.bullets?.length > 0 && (
              <div className="space-y-1.5 pt-1 border-t border-slate-200 dark:border-slate-800">
                {bulletAiResult.rationale && (
                  <p className="text-[10px] text-slate-500">{bulletAiResult.rationale}</p>
                )}
                {bulletAiResult.bullets.map((b, i) => (
                  <div key={i} className="rounded-lg bg-emerald-500/10 border border-emerald-500/25 p-2 space-y-1.5">
                    <p className="font-mono text-[10px] text-emerald-900 dark:text-emerald-200">{b}</p>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => onInsertAtCursor(`\\resumeItem{${b}}\n`)}
                        className="flex-1 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-semibold"
                      >
                        Insert \resumeItem
                      </button>
                      <button
                        type="button"
                        onClick={() => copyText(b, `b_${i}`)}
                        className="p-1 rounded border border-emerald-500/30 text-emerald-600 dark:text-emerald-300"
                      >
                        {copiedId === `b_${i}` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
              <span className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300">
                Quick Section Blocks
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {AI_SECTION_TEMPLATES.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => onInsertAtCursor(sec.snippet)}
                    className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-emerald-500/50 text-[10px] font-medium"
                  >
                    <Plus className="w-3 h-3 text-emerald-500" />
                    {sec.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: PDF / TEXT -> LATEX CONVERTER */}
        {subTab === 'convert' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-3 space-y-2">
            <h3 className="font-semibold text-[11.5px]">Resume PDF / Text → LaTeX</h3>
            <p className="text-[10px] text-slate-500 leading-snug">
              PDFs are parsed 100% client-side with <code className="font-mono">pdfjs-dist</code>. Only extracted text is sent to <code className="font-mono">/api/ai</code>.
            </p>

            <input
              ref={pdfFileRef}
              type="file"
              accept=".pdf"
              className="hidden"
              onChange={handleUploadPdfForConvert}
            />
            <button
              type="button"
              disabled={pdfExtracting}
              onClick={() => pdfFileRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border border-dashed border-emerald-500/50 bg-emerald-500/5 hover:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px]"
            >
              {pdfExtracting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileUp className="w-3.5 h-3.5" />}
              {pdfExtracting ? 'Extracting PDF text…' : 'Upload Existing Resume PDF'}
            </button>

            <textarea
              rows={5}
              value={rawResumeText}
              onChange={(e) => setRawResumeText(e.target.value)}
              placeholder="Or paste raw resume text here…"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-[10.5px] resize-none"
            />

            <button
              type="button"
              disabled={busy || !rawResumeText.trim()}
              onClick={handleRunConvert}
              className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-[11px]"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Convert to ATS LaTeX
            </button>

            {convertedResult?.latex && (
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                {convertedResult.notes && (
                  <p className="text-[10px] text-slate-500">{convertedResult.notes}</p>
                )}
                <pre className="max-h-40 overflow-auto rounded-lg bg-slate-950 text-slate-200 p-2 font-mono text-[9.5px] whitespace-pre-wrap">
                  {convertedResult.latex}
                </pre>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onApplyDocument?.(convertedResult.latex, 'Before PDF→LaTeX import');
                      onShowToast?.('Applied converted LaTeX (backup saved).', 'success');
                    }}
                    className="inline-flex items-center justify-center gap-1 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10.5px] font-semibold"
                  >
                    <Replace className="w-3 h-3" />
                    Replace File
                  </button>
                  <button
                    type="button"
                    onClick={() => onCreateProjectFromLatex?.(convertedResult.latex)}
                    className="inline-flex items-center justify-center gap-1 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-[10.5px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <FilePlus2 className="w-3 h-3" />
                    New Project
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 5: GRAMMAR & TONE POLISH */}
        {subTab === 'polish' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-3 space-y-2">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold text-[11.5px]">Grammar & Tone Polish</h3>
              <button
                type="button"
                onClick={() => handleUseSelection(setPolishInput)}
                className="text-[10px] text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                Use selection
              </button>
            </div>
            <p className="text-[10px] text-slate-500 leading-snug">
              Leave blank to polish the entire active file while keeping all LaTeX commands (<code className="font-mono">\textbf</code>, <code className="font-mono">\href</code>, <code className="font-mono">\%</code>, <code className="font-mono">\&amp;</code>, <code className="font-mono">\$</code>) intact.
            </p>
            <textarea
              rows={4}
              value={polishInput}
              onChange={(e) => setPolishInput(e.target.value)}
              placeholder="Optional: paste a section or select text in the editor…"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-mono text-[10.5px] resize-none"
            />
            <button
              type="button"
              disabled={busy}
              onClick={handleRunPolish}
              className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-[11px]"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <SpellCheck className="w-3.5 h-3.5" />}
              Polish Grammar & Tone
            </button>

            {polishResult?.polished && (
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                {polishResult.changesSummary && (
                  <p className="text-[10px] text-slate-500">{polishResult.changesSummary}</p>
                )}
                <MiniDiff oldText={polishResult.input} newText={polishResult.polished} />
                <button
                  type="button"
                  onClick={handleApplyPolish}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px]"
                >
                  <Replace className="w-3.5 h-3.5" />
                  Apply Polish
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
