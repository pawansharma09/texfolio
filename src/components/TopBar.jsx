import { useRef } from 'react';
import {
  Play,
  Download,
  Sun,
  Moon,
  LayoutTemplate,
  FolderArchive,
  Upload,
  Zap,
  FileText,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  History,
  GitCompare,
  Users,
  Github,
  WifiOff,
} from 'lucide-react';

export default function TopBar({
  project,
  previewMode,
  onTogglePreviewMode,
  onCompile,
  isCompiling,
  onDownloadPdf,
  onExportZip,
  onImportZip,
  onOpenTemplates,
  onOpenAi,
  onOpenHistory,
  trackChangesEnabled,
  trackChangesCount = 0,
  onToggleTrackChanges,
  onOpenCollab,
  collabPeerCount = 0,
  collabLive = false,
  onOpenGitHub,
  isOnline = true,
  theme,
  onToggleTheme,
  saveStatus,
  errorCount,
}) {
  const zipInputRef = useRef(null);

  const handleZipChange = (e) => {
    const file = e.target.files?.[0];
    if (file) onImportZip(file);
    e.target.value = '';
  };

  return (
    <header className="h-12 shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-2.5 flex items-center justify-between gap-2 no-print z-20 overflow-x-auto">
      {/* Left: Brand + Active Project + Offline/Save status */}
      <div className="flex items-center gap-2 min-w-0 shrink-0">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-sm shadow-emerald-500/20">
            <span className="font-latex font-bold text-white text-sm leading-none">T</span>
          </div>
          <div className="hidden sm:flex flex-col leading-none">
            <span className="text-[13px] font-bold tracking-tight text-slate-900 dark:text-white">
              TeX<span className="text-emerald-600 dark:text-emerald-400">Folio</span>
            </span>
            <span className="text-[9px] uppercase tracking-widest text-slate-400 font-medium">
              Resume Studio
            </span>
          </div>
        </div>

        <span className="hidden sm:block h-4 w-px bg-slate-200 dark:bg-slate-800" />

        <div className="min-w-0 flex items-center gap-1.5">
          <span
            className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate max-w-[110px] sm:max-w-[150px] 2xl:max-w-[220px]"
            title={project?.name}
          >
            {project?.name || 'Untitled'}
          </span>

          {!isOnline ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30">
              <WifiOff className="w-2.5 h-2.5" />
              Offline
            </span>
          ) : (
            <span className="hidden 2xl:inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400 border border-slate-200/80 dark:border-slate-800">
              {saveStatus === 'saving' ? (
                'Saving…'
              ) : (
                <>
                  <CheckCircle2 className="w-2.5 h-2.5 text-emerald-500" />
                  Saved
                </>
              )}
            </span>
          )}

          {errorCount > 0 && (
            <span className="hidden md:inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
              <AlertCircle className="w-2.5 h-2.5" />
              {errorCount}
            </span>
          )}
        </div>
      </div>

      {/* Center: Instant Preview / Compiled PDF Toggle */}
      <div className="hidden md:flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shrink-0">
        <button
          type="button"
          onClick={() => onTogglePreviewMode('instant')}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all whitespace-nowrap ${
            previewMode === 'instant'
              ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 shadow-sm'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <Zap className="w-3 h-3" />
          Instant Preview
        </button>
        <button
          type="button"
          onClick={() => onTogglePreviewMode('pdf')}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all whitespace-nowrap ${
            previewMode === 'pdf'
              ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 shadow-sm'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <FileText className="w-3 h-3" />
          Compiled PDF
        </button>
      </div>

      {/* Right: Studio Actions */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onOpenTemplates}
          title="Starter ATS templates"
          aria-label="Templates"
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors"
        >
          <LayoutTemplate className="w-3.5 h-3.5" />
          <span className="hidden 2xl:inline">Templates</span>
        </button>

        <button
          type="button"
          onClick={onOpenHistory}
          title="Version History & Diffs"
          aria-label="Version History"
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors"
        >
          <History className="w-3.5 h-3.5" />
          <span className="hidden 2xl:inline">History</span>
        </button>

        <button
          type="button"
          onClick={onToggleTrackChanges}
          title="Toggle Track Changes mode"
          aria-label="Track Changes"
          className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
            trackChangesEnabled
              ? 'border-amber-500/45 bg-amber-500/15 text-amber-700 dark:text-amber-300'
              : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900'
          }`}
        >
          <GitCompare className="w-3.5 h-3.5" />
          {trackChangesEnabled && trackChangesCount > 0 && (
            <span className="font-mono text-[10px] font-bold">{trackChangesCount}</span>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenCollab}
          title="Share Room & Live Collaboration (Yjs + WebRTC)"
          aria-label="Share Room"
          className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
            collabLive
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          {collabLive && (
            <span className="font-mono text-[10px] font-bold">{collabPeerCount + 1}</span>
          )}
          <span className="hidden xl:inline">{collabLive ? 'Live' : 'Share'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenGitHub}
          title="GitHub Sync (BYO Token)"
          aria-label="GitHub Sync"
          className="hidden sm:inline-flex items-center justify-center p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 border border-transparent hover:border-slate-200 dark:hover:border-slate-800 transition-colors"
        >
          <Github className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onOpenAi}
          title="ATS & AI Resume Assistant"
          aria-label="AI Assistant"
          className="hidden md:inline-flex items-center gap-1 p-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5" />
        </button>

        <input
          ref={zipInputRef}
          type="file"
          accept=".zip"
          onChange={handleZipChange}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => zipInputRef.current?.click()}
          title="Import .zip project"
          aria-label="Import zip"
          className="hidden lg:inline-flex items-center justify-center p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900"
        >
          <Upload className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onExportZip}
          title="Export project as .zip"
          aria-label="Export zip"
          className="hidden lg:inline-flex items-center justify-center p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900"
        >
          <FolderArchive className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onCompile}
          disabled={isCompiling}
          title="Compile PDF via BusyTeX WebAssembly (Ctrl+Enter)"
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white shadow-sm shadow-emerald-600/20 transition-colors whitespace-nowrap"
        >
          <Play className={`w-3 h-3 fill-current ${isCompiling ? 'animate-pulse' : ''}`} />
          <span className="hidden sm:inline">{isCompiling ? 'Compiling…' : 'Compile PDF'}</span>
        </button>

        <button
          type="button"
          onClick={onDownloadPdf}
          title="Download PDF"
          aria-label="Download PDF"
          className="inline-flex items-center justify-center p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          aria-label="Toggle theme"
          className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 border border-slate-200/80 dark:border-slate-800 transition-colors"
        >
          {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>
      </div>
    </header>
  );
}
