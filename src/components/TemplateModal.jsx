import { useState } from 'react';
import { X, Check, FileCode2, Sparkles } from 'lucide-react';
import { RESUME_TEMPLATES } from '../templates';

export default function TemplateModal({ open, onClose, onCreate }) {
  const [selectedId, setSelectedId] = useState(RESUME_TEMPLATES[0].id);
  const [projectName, setProjectName] = useState('');

  if (!open) return null;

  const selected = RESUME_TEMPLATES.find((t) => t.id === selectedId) || RESUME_TEMPLATES[0];

  const handleSubmit = (e) => {
    e.preventDefault();
    onCreate(selected.id, projectName.trim() || selected.name);
    setProjectName('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="template-modal-title"
        className="w-full max-w-3xl rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-emerald-500" />
            </div>
            <div>
              <h2
                id="template-modal-title"
                className="text-sm font-semibold text-slate-900 dark:text-slate-100"
              >
                New Resume from ATS Template
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                All templates include <code className="font-mono text-[11px]">\pdfgentounicode=1</code> and{' '}
                <code className="font-mono text-[11px]">glyphtounicode</code>.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close templates modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {RESUME_TEMPLATES.map((tpl) => {
              const active = tpl.id === selectedId;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(tpl.id);
                    if (!projectName.trim()) {
                      setProjectName('');
                    }
                  }}
                  className={`text-left rounded-xl border p-4 transition-all relative flex flex-col justify-between bg-gradient-to-br ${
                    tpl.accent
                  } ${
                    active
                      ? 'ring-2 ring-emerald-500 border-emerald-500/60 shadow-lg'
                      : 'border-slate-200 dark:border-slate-700/80 hover:border-slate-400 dark:hover:border-slate-600'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/80 dark:bg-slate-900/80 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700/80">
                        {tpl.badge}
                      </span>
                      {active && (
                        <span className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center">
                          <Check className="w-3 h-3" />
                        </span>
                      )}
                    </div>

                    {/* Mini visual skeleton preview */}
                    <div className="rounded-md bg-white p-2.5 mb-3 shadow-sm border border-slate-200/70 space-y-1.5">
                      <div className="h-2 w-1/2 mx-auto rounded bg-slate-800" />
                      <div className="h-1 w-3/4 mx-auto rounded bg-slate-300" />
                      <div className="pt-1 border-b border-slate-300" />
                      <div className="space-y-1">
                        <div className="h-1.5 w-2/5 rounded bg-slate-700" />
                        <div className="h-1 w-full rounded bg-slate-200" />
                        <div className="h-1 w-5/6 rounded bg-slate-200" />
                      </div>
                      <div className="pt-1 border-b border-slate-300" />
                      <div className="space-y-1">
                        <div className="h-1.5 w-1/3 rounded bg-slate-700" />
                        <div className="h-1 w-11/12 rounded bg-slate-200" />
                        <div className="h-1 w-4/5 rounded bg-slate-200" />
                      </div>
                    </div>

                    <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">
                      {tpl.name}
                    </h3>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                      {tpl.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1 mt-3 pt-2.5 border-t border-slate-200/60 dark:border-slate-700/60">
                    <span className="inline-flex items-center gap-1 text-[10px] text-slate-600 dark:text-slate-300">
                      <FileCode2 className="w-3 h-3" />
                      {tpl.files.length} files
                    </span>
                    <span className="text-[10px] text-slate-400">•</span>
                    <span className="text-[10px] text-slate-600 dark:text-slate-300 uppercase">
                      {tpl.paperSize}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <label className="flex-1 block">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Project name
              </span>
              <input
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder={selected.name}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </label>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm transition-colors"
              >
                Create Project
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
