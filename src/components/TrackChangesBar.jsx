import { useState } from 'react';
import {
  Check,
  X,
  CheckCheck,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  GitCompare,
} from 'lucide-react';

export default function TrackChangesBar({
  enabled,
  hunks = [],
  added = 0,
  removed = 0,
  onAcceptHunk,
  onRejectHunk,
  onAcceptAll,
  onRejectAll,
  onResetBaseline,
  onJumpToLine,
}) {
  const [expanded, setExpanded] = useState(true);

  if (!enabled) return null;

  return (
    <div className="shrink-0 border-b border-amber-500/30 bg-amber-50/90 dark:bg-amber-950/35 text-xs">
      <div className="px-3 py-1.5 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          className="inline-flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-200 text-[11px]"
        >
          <GitCompare className="w-3.5 h-3.5" />
          <span>Track Changes</span>
          <span className="px-1.5 py-0.2 rounded bg-amber-500/20 font-mono text-[10px]">
            {hunks.length} {hunks.length === 1 ? 'change' : 'changes'}
          </span>
          <span className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400">
            +{added}
          </span>
          <span className="font-mono text-[10px] text-rose-700 dark:text-rose-400">
            -{removed}
          </span>
          {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>

        <div className="flex items-center gap-1.5">
          {hunks.length > 0 ? (
            <>
              <button
                type="button"
                onClick={onAcceptAll}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10.5px] font-semibold"
              >
                <CheckCheck className="w-3 h-3" />
                Accept All
              </button>
              <button
                type="button"
                onClick={onRejectAll}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-[10.5px] font-semibold"
              >
                <RotateCcw className="w-3 h-3" />
                Reject All
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onResetBaseline}
              className="px-2 py-0.5 rounded border border-amber-500/40 text-amber-800 dark:text-amber-200 text-[10px] font-medium hover:bg-amber-500/15"
            >
              Update Baseline
            </button>
          )}
        </div>
      </div>

      {expanded && hunks.length > 0 && (
        <div className="max-h-36 overflow-y-auto px-3 pb-2 space-y-1.5">
          {hunks.map((hunk) => (
            <div
              key={hunk.id}
              className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 py-1.5 flex items-start justify-between gap-2"
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <button
                  type="button"
                  onClick={() => onJumpToLine?.(hunk.displayLine)}
                  className="text-[10px] font-mono font-semibold text-amber-700 dark:text-amber-300 hover:underline"
                >
                  Line {hunk.displayLine} • {hunk.kind}
                </button>
                {hunk.oldLines.slice(0, 2).map((line, i) => (
                  <div
                    key={`old_${i}`}
                    className="font-mono text-[10px] text-rose-700 dark:text-rose-300 bg-rose-500/10 px-1.5 rounded truncate"
                  >
                    - {line || ' '}
                  </div>
                ))}
                {hunk.newLines.slice(0, 2).map((line, i) => (
                  <div
                    key={`new_${i}`}
                    className="font-mono text-[10px] text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 px-1.5 rounded truncate"
                  >
                    + {line || ' '}
                  </div>
                ))}
                {(hunk.oldLines.length > 2 || hunk.newLines.length > 2) && (
                  <span className="text-[9.5px] text-slate-400">…more lines in hunk</span>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0 pt-0.5">
                <button
                  type="button"
                  onClick={() => onAcceptHunk(hunk.id)}
                  title="Accept change"
                  aria-label="Accept change"
                  className="p-1 rounded bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                >
                  <Check className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onRejectHunk(hunk.id)}
                  title="Reject change"
                  aria-label="Reject change"
                  className="p-1 rounded bg-rose-500/15 hover:bg-rose-500/30 text-rose-700 dark:text-rose-300"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
