import { useMemo, useState } from 'react';
import { History, X, Tag, RotateCcw, Trash2, Clock, Plus, FileDiff } from 'lucide-react';
import { computeLineDiff } from '../lib/trackChanges';
import { formatRelativeTime } from '../lib/utils';

export default function HistoryDrawer({
  open,
  onClose,
  snapshots = [],
  activeFilePath,
  currentContent = '',
  onSaveLabeled,
  onRestore,
  onDelete,
}) {
  const [label, setLabel] = useState('');
  const [filter, setFilter] = useState('all'); // all | labeled
  const [selectedId, setSelectedId] = useState(null);

  const filtered = useMemo(() => {
    const list = filter === 'labeled' ? snapshots.filter((s) => !s.isAuto) : snapshots;
    return list;
  }, [snapshots, filter]);

  const selected = useMemo(() => {
    return (
      filtered.find((s) => s.id === selectedId) ||
      filtered[0] ||
      null
    );
  }, [filtered, selectedId]);

  const diffResult = useMemo(() => {
    if (!selected) return { rows: [], added: 0, removed: 0 };
    const snapFile = (selected.files || []).find((f) => f.path === activeFilePath);
    const oldText = snapFile?.content || '';
    return computeLineDiff(oldText, currentContent || '');
  }, [selected, activeFilePath, currentContent]);

  if (!open) return null;

  const handleSave = (e) => {
    e.preventDefault();
    const cleaned = label.trim() || `Version ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    onSaveLabeled(cleaned);
    setLabel('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Version History"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl h-full bg-white dark:bg-slate-950 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
              <History className="w-4 h-4 text-emerald-500" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Version History
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Auto-saved every 2 min to IndexedDB • Comparing against{' '}
                <code className="font-mono text-[10.5px]">{activeFilePath}</code>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close history drawer"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Save Labeled Version bar */}
        <form
          onSubmit={handleSave}
          className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0"
        >
          <div className="relative flex-1">
            <Tag className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Label this version (e.g. Tailored for Google SWE)"
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Save Labeled Version
          </button>
        </form>

        {/* Body: Snapshot List + Inline Line-by-Line Diff */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {/* Left list */}
          <div className="w-full md:w-72 shrink-0 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 flex flex-col max-h-56 md:max-h-full">
            <div className="p-2 flex items-center gap-1 border-b border-slate-200 dark:border-slate-800">
              {['all', 'labeled'].map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFilter(mode)}
                  className={`flex-1 py-1 rounded-md text-[11px] font-medium capitalize transition-colors ${
                    filter === mode
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900'
                  }`}
                >
                  {mode === 'all' ? `All (${snapshots.length})` : `Labeled (${snapshots.filter((s) => !s.isAuto).length})`}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {filtered.length === 0 ? (
                <p className="text-[11px] text-slate-400 text-center py-6 px-3">
                  No snapshots yet. Save a labeled version above or keep editing for auto-saves.
                </p>
              ) : (
                filtered.map((snap) => {
                  const isActive = selected?.id === snap.id;
                  return (
                    <div
                      key={snap.id}
                      onClick={() => setSelectedId(snap.id)}
                      className={`group rounded-lg border p-2.5 cursor-pointer transition-colors ${
                        isActive
                          ? 'border-emerald-500/50 bg-emerald-500/10'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-900/70'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1.5">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`text-[9.5px] font-semibold uppercase px-1.5 py-0.5 rounded ${
                                snap.isAuto
                                  ? 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                  : 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                              }`}
                            >
                              {snap.isAuto ? 'Auto' : 'Label'}
                            </span>
                            <span className="text-[11.5px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {snap.label}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-1">
                            <Clock className="w-2.5 h-2.5" />
                            <span>{new Date(snap.createdAt).toLocaleString()}</span>
                            <span>({formatRelativeTime(snap.createdAt)})</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDelete(snap.id);
                          }}
                          title="Delete snapshot"
                          className="p-1 rounded text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right inline diff pane */}
          <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
            {selected ? (
              <>
                <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2 text-xs">
                    <FileDiff className="w-3.5 h-3.5 text-slate-400" />
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      {selected.label}
                    </span>
                    <span className="font-mono text-[10.5px] text-emerald-600 dark:text-emerald-400">
                      +{diffResult.added}
                    </span>
                    <span className="font-mono text-[10.5px] text-rose-600 dark:text-rose-400">
                      -{diffResult.removed}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRestore(selected)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Restore this Version
                  </button>
                </div>

                <div className="flex-1 overflow-auto font-mono text-[11px] leading-5 bg-white dark:bg-[#0b1120]">
                  {diffResult.rows.length === 0 ? (
                    <p className="p-6 text-center text-slate-400 font-sans text-xs">
                      File is empty or identical.
                    </p>
                  ) : (
                    diffResult.rows.map((row, idx) => {
                      const rowBg =
                        row.type === 'add'
                          ? 'bg-emerald-500/12 text-emerald-900 dark:text-emerald-200'
                          : row.type === 'remove'
                          ? 'bg-rose-500/12 text-rose-900 dark:text-rose-200'
                          : 'text-slate-600 dark:text-slate-400';
                      const sign = row.type === 'add' ? '+' : row.type === 'remove' ? '-' : ' ';
                      return (
                        <div key={idx} className={`flex items-start px-2 ${rowBg}`}>
                          <span className="w-8 shrink-0 text-right pr-2 text-[10px] opacity-50 select-none">
                            {row.oldLine ?? ''}
                          </span>
                          <span className="w-8 shrink-0 text-right pr-2 text-[10px] opacity-50 select-none">
                            {row.newLine ?? ''}
                          </span>
                          <span className="w-4 shrink-0 select-none font-bold opacity-80">
                            {sign}
                          </span>
                          <span className="whitespace-pre-wrap break-all flex-1">
                            {row.text || ' '}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-xs text-slate-400 p-6">
                Select a version snapshot on the left to inspect its diff.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
