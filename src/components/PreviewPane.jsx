import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  Download,
  FileCode2,
  Printer,
  ExternalLink,
  Terminal,
  ChevronDown,
  ChevronUp,
  Zap,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Info,
  XCircle,
  Loader2,
  Sparkles,
  PanelLeft,
  Trash2,
  X,
  HardDrive,
} from 'lucide-react';
import {
  parseResumeAst,
  renderResumeModelToHtml,
  tryRenderWithLatexJs,
} from '../lib/latexEngine';
import { formatBytes } from '../lib/utils';
import PdfCanvasViewer from './PdfCanvasViewer';

const PAPER_DIMS = {
  letter: { width: 816, height: 1056, label: 'Letter' },
  a4: { width: 794, height: 1123, label: 'A4' },
};

const STAGE_LABELS = {
  idle: 'Ready',
  loading: 'Loading engine',
  fetching: 'Fetching packages',
  compiling: 'Compiling',
  done: 'Done',
  error: 'Failed',
};

export default function PreviewPane({
  source,
  project,
  previewMode,
  onTogglePreviewMode,
  pdfResult,
  pdfUrl,
  compileState,
  onCancelCompile,
  cacheStats,
  onClearCache,
  onDownloadPdf,
  onDownloadTex,
  onPaperSizeChange,
  onJumpToLine,
  onFixWithAi,
  forceShowLogsSignal = 0,
}) {
  const containerRef = useRef(null);
  const paperRef = useRef(null);
  const [zoom, setZoom] = useState(0.62);
  const [autoFit, setAutoFit] = useState(true);
  const [instantPages, setInstantPages] = useState(1);
  const [pdfActualPages, setPdfActualPages] = useState(1);
  const [activePdfPage, setActivePdfPage] = useState(1);
  const [contentHeight, setContentHeight] = useState(1056);
  const [latexJsHtml, setLatexJsHtml] = useState(null);
  const [showLogs, setShowLogs] = useState(false);
  const [showRawLog, setShowRawLog] = useState(false);
  const [showThumbnails, setShowThumbnails] = useState(false);

  // Allow parent to open the Logs drawer automatically when WASM reports errors
  useEffect(() => {
    if (forceShowLogsSignal > 0) setShowLogs(true);
  }, [forceShowLogsSignal]);

  const model = useMemo(
    () => parseResumeAst(source, project?.files || []),
    [source, project?.files]
  );

  const activePaper = project?.paperSize === 'a4' || model.paperSize === 'a4' ? 'a4' : 'letter';
  const dims = PAPER_DIMS[activePaper];

  const resumeHtml = useMemo(() => renderResumeModelToHtml(model), [model]);

  useEffect(() => {
    let cancelled = false;
    if (!model.isResumeTemplate && source.includes('\\begin{document}')) {
      tryRenderWithLatexJs(source).then((html) => {
        if (!cancelled) setLatexJsHtml(html);
      });
    } else {
      setLatexJsHtml(null);
    }
    return () => {
      cancelled = true;
    };
  }, [source, model.isResumeTemplate]);

  // Responsive fit-to-width zoom calculation
  useEffect(() => {
    if (!autoFit) return;
    const el = containerRef.current;
    if (!el) return;

    const updateZoom = () => {
      const thumbAllowance = previewMode === 'pdf' && showThumbnails ? 96 : 0;
      const avail = Math.max(200, el.clientWidth - 36 - thumbAllowance);
      const fit = Math.min(1.15, Math.max(0.32, avail / dims.width));
      setZoom(Number(fit.toFixed(2)));
    };

    updateZoom();
    const ro = new ResizeObserver(updateZoom);
    ro.observe(el);
    return () => ro.disconnect();
  }, [autoFit, dims.width, previewMode, showThumbnails]);

  // Measure rendered instant preview height
  useEffect(() => {
    if (previewMode !== 'instant') return;
    const node = paperRef.current;
    if (!node) return;
    const measure = () => {
      const h = node.scrollHeight;
      setContentHeight(h);
      const pages = Math.max(1, Math.ceil((h - 14) / dims.height));
      setInstantPages(pages);
    };
    const raf = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(raf);
  }, [resumeHtml, latexJsHtml, dims.height, previewMode]);

  const pageCount =
    previewMode === 'pdf' ? pdfActualPages || pdfResult?.pageCount || 1 : instantPages;

  // Structured log entries (prefer real parsed BusyTeX logs when available)
  const logEntries = useMemo(() => {
    if (pdfResult?.entries && pdfResult.entries.length > 0) return pdfResult.entries;
    return (pdfResult?.log || []).map((l, idx) => ({
      id: `legacy_${idx}`,
      severity: l.level === 'error' ? 'error' : l.level === 'warn' ? 'warn' : l.level === 'pass' ? 'pass' : 'info',
      line: l.line || null,
      title: l.level === 'error' ? 'Error' : l.level === 'warn' ? 'Warning' : l.level === 'pass' ? 'Passed' : 'Info',
      message: l.message,
      snippet: '',
    }));
  }, [pdfResult]);

  const errorCount = logEntries.filter((l) => l.severity === 'error').length;
  const warnCount = logEntries.filter((l) => l.severity === 'warn').length;

  const isBusy =
    compileState?.stage === 'loading' ||
    compileState?.stage === 'fetching' ||
    compileState?.stage === 'compiling';

  const adjustZoom = (delta) => {
    setAutoFit(false);
    setZoom((z) => Number(Math.min(1.75, Math.max(0.3, z + delta)).toFixed(2)));
  };

  return (
    <section className="flex flex-col h-full min-w-0 bg-slate-200/80 dark:bg-slate-900 overflow-hidden">
      {/* Preview Toolbar — single-line, zero overlap */}
      <div className="h-9 shrink-0 px-2 border-b border-slate-300/80 dark:border-slate-800 bg-white dark:bg-slate-950 flex flex-nowrap items-center justify-between gap-1.5 text-xs overflow-x-auto no-print">
        <div className="flex flex-nowrap items-center gap-1.5 shrink-0">
          {/* Mobile mode switch */}
          <div className="flex md:hidden items-center p-0.5 rounded-md bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shrink-0">
            <button
              type="button"
              onClick={() => onTogglePreviewMode('instant')}
              className={`p-1 rounded ${
                previewMode === 'instant'
                  ? 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-sm'
                  : 'text-slate-400'
              }`}
              title="Instant Preview"
              aria-label="Instant Preview"
            >
              <Zap className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onTogglePreviewMode('pdf')}
              className={`p-1 rounded ${
                previewMode === 'pdf'
                  ? 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-sm'
                  : 'text-slate-400'
              }`}
              title="Compiled PDF"
              aria-label="Compiled PDF"
            >
              <FileText className="w-3 h-3" />
            </button>
          </div>

          {previewMode === 'pdf' && (
            <button
              type="button"
              onClick={() => setShowThumbnails((s) => !s)}
              title="Toggle page thumbnails"
              aria-label="Toggle page thumbnails"
              className={`inline-flex items-center justify-center w-6 h-6 rounded-md border transition-colors shrink-0 ${
                showThumbnails
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900'
              }`}
            >
              <PanelLeft className="w-3 h-3" />
            </button>
          )}

          <span className="inline-flex items-center px-2 h-6 rounded-md bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-medium text-[11px] text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0">
            {previewMode === 'pdf' && pageCount > 1
              ? `Pg ${activePdfPage}/${pageCount}`
              : `${pageCount} ${pageCount === 1 ? 'page' : 'pages'}`}
          </span>

          {pageCount > 1 && (
            <span
              title="Single-page resume overflow: this document spans 2+ pages"
              className="inline-flex items-center gap-1 px-1.5 h-6 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/35 text-[10px] font-semibold whitespace-nowrap shrink-0"
            >
              <AlertTriangle className="w-3 h-3" />
              <span className="hidden sm:inline">Overflow</span>
            </span>
          )}

          <button
            type="button"
            onClick={() => onPaperSizeChange(activePaper === 'letter' ? 'a4' : 'letter')}
            aria-label="Toggle paper size"
            title={`Paper size: ${activePaper === 'letter' ? 'US Letter (click for A4)' : 'A4 (click for Letter)'}`}
            className="hidden lg:inline-flex items-center justify-center h-6 px-2 shrink-0 whitespace-nowrap rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-[10.5px] font-medium text-slate-700 dark:text-slate-300 transition-colors"
          >
            {activePaper === 'letter' ? 'Letter' : 'A4'}
          </button>
        </div>

        {/* Zoom & Download controls */}
        <div className="flex flex-nowrap items-center gap-1 shrink-0">
          <div className="flex items-center h-6 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 shrink-0">
            <button
              type="button"
              onClick={() => adjustZoom(-0.1)}
              title="Zoom out"
              aria-label="Zoom out"
              className="px-1.5 h-full text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-l-md"
            >
              <ZoomOut className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => setAutoFit(true)}
              title="Fit to width"
              className="px-1.5 h-full text-[10.5px] font-mono font-medium text-slate-700 dark:text-slate-200 min-w-[38px] text-center whitespace-nowrap"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => adjustZoom(0.1)}
              title="Zoom in"
              aria-label="Zoom in"
              className="px-1.5 h-full text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-r-md"
            >
              <ZoomIn className="w-3 h-3" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setAutoFit(true)}
            title="Fit to width"
            aria-label="Fit to width"
            className="hidden sm:inline-flex items-center justify-center w-6 h-6 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 shrink-0"
          >
            <Maximize2 className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={() => setShowLogs((s) => !s)}
            title="Toggle compile logs"
            className={`inline-flex items-center gap-1 px-2 h-6 rounded-md text-[10.5px] font-medium border transition-colors whitespace-nowrap shrink-0 ${
              showLogs
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : errorCount > 0
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900'
            }`}
          >
            <Terminal className="w-3 h-3" />
            <span className="hidden xl:inline">Logs</span>
            {errorCount > 0 && <span className="font-bold">{errorCount}</span>}
            {showLogs ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
          </button>

          <button
            type="button"
            onClick={onDownloadTex}
            title="Download raw .tex source"
            aria-label="Download raw .tex"
            className="hidden sm:inline-flex items-center justify-center w-6 h-6 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 shrink-0"
          >
            <FileCode2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            title="Print resume"
            aria-label="Print resume"
            className="hidden 2xl:inline-flex items-center justify-center w-6 h-6 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onDownloadPdf}
            title="Download PDF"
            aria-label="Download PDF"
            className="inline-flex items-center justify-center w-6 h-6 rounded-md text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/15 shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Compile Status Bar (Always clear, shows WASM stage progress, timing, overflow, cache & downloads) */}
      <div className="shrink-0 px-2.5 py-1.5 bg-slate-100 dark:bg-slate-950/90 border-b border-slate-200 dark:border-slate-800 space-y-1 no-print">
        <div className="flex items-center justify-between gap-2 text-[10.5px]">
          <div className="flex items-center gap-1.5 min-w-0 truncate">
            {isBusy ? (
              <Loader2 className="w-3 h-3 animate-spin text-emerald-500 shrink-0" />
            ) : compileState?.stage === 'error' ? (
              <XCircle className="w-3 h-3 text-rose-500 shrink-0" />
            ) : (
              <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
            )}

            <span className="font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
              {STAGE_LABELS[compileState?.stage] || 'Ready'}
            </span>

            <span className="text-slate-500 dark:text-slate-400 truncate">
              {compileState?.detail
                ? compileState.detail
                : pdfResult?.mode === 'wasm'
                ? `${pdfResult.engine} • ${formatBytes(pdfResult.sizeBytes)}`
                : pdfResult
                ? `Quick Preview PDF (${(pdfResult.durationMs / 1000).toFixed(2)}s) • Click Compile PDF for WASM pdfLaTeX`
                : 'Click Compile PDF for real WebAssembly pdfLaTeX'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isBusy ? (
              <button
                type="button"
                onClick={onCancelCompile}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
              >
                <X className="w-3 h-3" />
                Cancel
              </button>
            ) : (
              <>
                {cacheStats?.ready && (
                  <button
                    type="button"
                    onClick={onClearCache}
                    title={`BusyTeX WASM cached (${formatBytes(cacheStats.bytes)}). Click to clear browser cache.`}
                    className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-[9.5px] font-mono text-slate-600 dark:text-slate-300 hover:text-rose-500 transition-colors"
                  >
                    <HardDrive className="w-2.5 h-2.5" />
                    Cached
                    <Trash2 className="w-2.5 h-2.5 opacity-60" />
                  </button>
                )}

                {pdfUrl && previewMode === 'pdf' && (
                  <a
                    href={pdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 hover:underline font-medium whitespace-nowrap"
                  >
                    Open
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                )}
              </>
            )}
          </div>
        </div>

        {/* Live Progress Track when loading engine / fetching packages / compiling */}
        {isBusy && (
          <div className="w-full h-1 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-200 ${
                compileState.stage === 'compiling'
                  ? 'bg-emerald-500 animate-pulse w-full'
                  : 'bg-emerald-500'
              }`}
              style={
                compileState.stage !== 'compiling'
                  ? { width: `${Math.max(8, compileState.percent || 12)}%` }
                  : undefined
              }
            />
          </div>
        )}
      </div>

      {/* Main Preview Canvas */}
      <div ref={containerRef} className="flex-1 min-h-0 overflow-auto relative">
        {previewMode === 'instant' ? (
          <div className="min-h-full flex justify-center py-6 px-4">
            <div
              style={{
                width: `${Math.round(dims.width * zoom)}px`,
                height: `${Math.round(Math.max(dims.height, contentHeight) * zoom)}px`,
                position: 'relative',
              }}
            >
              <div
                ref={paperRef}
                className={`resume-paper ${
                  activePaper === 'a4' ? 'resume-paper-a4' : 'resume-paper-letter'
                }`}
                style={{
                  transform: `scale(${zoom})`,
                  transformOrigin: 'top left',
                }}
              >
                {latexJsHtml ? (
                  <div
                    className="latexjs-content"
                    dangerouslySetInnerHTML={{ __html: latexJsHtml }}
                  />
                ) : (
                  <div dangerouslySetInnerHTML={{ __html: resumeHtml }} />
                )}

                {Array.from({ length: Math.max(0, instantPages - 1) }).map((_, idx) => (
                  <div
                    key={idx}
                    style={{ top: `${dims.height * (idx + 1)}px` }}
                    className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-amber-500/70 flex justify-end no-print"
                  >
                    <span className="bg-amber-500 text-white text-[10px] font-sans font-semibold px-2 py-0.5 rounded-bl">
                      Page {idx + 2} break
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <PdfCanvasViewer
            blob={pdfResult?.blob}
            zoom={zoom}
            showThumbnails={showThumbnails}
            onPageCountChange={setPdfActualPages}
            onActivePageChange={setActivePdfPage}
          />
        )}
      </div>

      {/* Collapsible Structured Logs Drawer with Clickable Line Badges & "Fix with AI" */}
      {showLogs && (
        <div className="h-52 shrink-0 border-t border-slate-300 dark:border-slate-700 bg-slate-950 text-slate-200 flex flex-col no-print">
          <div className="px-3 py-1.5 border-b border-slate-800 flex items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-2">
              <Terminal className="w-3.5 h-3.5 text-emerald-400" />
              <span className="font-semibold">Compile Logs</span>
              <span className="text-[10px] font-mono text-rose-400">{errorCount} errors</span>
              <span className="text-[10px] font-mono text-amber-400">{warnCount} warnings</span>
            </div>

            <div className="flex items-center gap-2">
              {pdfResult?.rawLog && (
                <button
                  type="button"
                  onClick={() => setShowRawLog((r) => !r)}
                  className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-slate-700 text-slate-300 hover:bg-slate-800"
                >
                  {showRawLog ? 'Structured' : 'Raw log'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowLogs(false)}
                aria-label="Close logs drawer"
                className="text-slate-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-2.5 py-2 space-y-1.5">
            {showRawLog && pdfResult?.rawLog ? (
              <pre className="font-mono text-[10px] text-slate-300 whitespace-pre-wrap break-words leading-relaxed">
                {pdfResult.rawLog}
              </pre>
            ) : logEntries.length === 0 ? (
              <p className="text-[11px] text-slate-500 px-1">
                No log entries yet. Click <strong>Compile PDF</strong> or press <code>Ctrl+Enter</code>.
              </p>
            ) : (
              logEntries.map((entry) => {
                const isErr = entry.severity === 'error';
                const isWarn = entry.severity === 'warn';
                const isPass = entry.severity === 'pass';

                const badgeTone = isErr
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/40 hover:bg-rose-500/30'
                  : isWarn
                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/35 hover:bg-amber-500/25'
                  : isPass
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : 'bg-slate-800 text-slate-300 border-slate-700';

                const Icon = isErr
                  ? XCircle
                  : isWarn
                  ? AlertTriangle
                  : isPass
                  ? CheckCircle2
                  : Info;

                return (
                  <div
                    key={entry.id}
                    className="rounded-lg border border-slate-800/90 bg-slate-900/70 px-2.5 py-1.5 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-start gap-2">
                        <button
                          type="button"
                          onClick={() => entry.line && onJumpToLine(entry.line)}
                          title={entry.line ? `Jump editor to line ${entry.line}` : 'Log message'}
                          className={`shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9.5px] font-mono font-semibold transition-colors whitespace-nowrap ${badgeTone}`}
                        >
                          <Icon className="w-2.5 h-2.5 shrink-0" />
                          {entry.line ? `L${entry.line}` : entry.title}
                        </button>
                        <span className="text-[11px] font-medium text-slate-200 leading-snug break-words min-w-0">
                          {entry.message}
                        </span>
                      </div>
                      {entry.snippet && (
                        <code className="block font-mono text-[10px] text-slate-400 truncate pl-0.5">
                          {entry.snippet}
                        </code>
                      )}
                    </div>

                    {(isErr || isWarn) && (
                      <button
                        type="button"
                        onClick={() => onFixWithAi?.(entry)}
                        title="Send this error to AI Copilot for an automated fix"
                        className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-md border border-emerald-500/35 bg-emerald-500/12 hover:bg-emerald-500/25 text-emerald-300 text-[10px] font-semibold transition-colors whitespace-nowrap"
                      >
                        <Sparkles className="w-2.5 h-2.5" />
                        Fix with AI
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </section>
  );
}
