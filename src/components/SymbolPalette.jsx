import { useMemo, useRef, useState } from 'react';
import { Search, Plus, BookPlus } from 'lucide-react';
import { SYMBOL_CATEGORIES } from '../lib/symbols';

export default function SymbolPalette({ onInsert, onUploadBib, bibCount = 0 }) {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('resume');
  const bibInputRef = useRef(null);

  const filteredCategories = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return SYMBOL_CATEGORIES.filter((c) => c.id === activeCategory);
    }
    return SYMBOL_CATEGORIES.map((cat) => ({
      ...cat,
      items: cat.items.filter(
        (it) =>
          it.label.toLowerCase().includes(q) ||
          it.preview.toLowerCase().includes(q) ||
          it.insert.toLowerCase().includes(q) ||
          (it.description || '').toLowerCase().includes(q)
      ),
    })).filter((c) => c.items.length > 0);
  }, [query, activeCategory]);

  return (
    <div className="flex flex-col h-full text-xs">
      <div className="p-2.5 border-b border-slate-200 dark:border-slate-800 space-y-2">
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search symbols & snippets…"
              className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[11px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          {onUploadBib && (
            <>
              <input
                ref={bibInputRef}
                type="file"
                accept=".bib"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadBib(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => bibInputRef.current?.click()}
                title={`Upload .bib file for \\cite{} autocomplete (${bibCount} entries loaded)`}
                className="shrink-0 inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[10.5px] font-semibold"
              >
                <BookPlus className="w-3.5 h-3.5" />
                .bib
              </button>
            </>
          )}
        </div>

        {!query && (
          <div className="flex flex-wrap gap-1">
            {SYMBOL_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`px-2 py-1 rounded-md text-[10.5px] font-medium transition-colors ${
                  activeCategory === cat.id
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                    : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-transparent hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
        {filteredCategories.length === 0 ? (
          <p className="text-center text-slate-400 py-8 text-[11px]">
            No matching symbols or snippets.
          </p>
        ) : (
          filteredCategories.map((cat) => (
            <div key={cat.id} className="space-y-1.5">
              {query && (
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-0.5">
                  {cat.label}
                </div>
              )}

              {cat.id === 'resume' || cat.id === 'symbols' || cat.id === 'layouts' ? (
                <div className="space-y-1.5">
                  {cat.items.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => onInsert(item.insert)}
                      className="w-full text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 hover:border-emerald-500/50 hover:bg-emerald-500/5 px-2.5 py-2 transition-colors group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[11.5px] text-slate-800 dark:text-slate-100">
                          {item.label}
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
                          <Plus className="w-3 h-3 opacity-60 group-hover:opacity-100" />
                          {item.preview}
                        </span>
                      </div>
                      {item.description && (
                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {item.description}
                        </p>
                      )}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-1.5">
                  {cat.items.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => onInsert(item.insert)}
                      title={`Insert: ${item.insert}`}
                      className="flex flex-col items-start gap-0.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 hover:border-emerald-500/50 hover:bg-emerald-500/5 px-2 py-1.5 transition-colors text-left"
                    >
                      <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 truncate max-w-full">
                        {item.preview}
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-full">
                        {item.label}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
