import { FolderTree, Code2, FileText, Sparkles } from 'lucide-react';

const TABS = [
  { id: 'files', label: 'Files', icon: FolderTree },
  { id: 'editor', label: 'Editor', icon: Code2 },
  { id: 'preview', label: 'Preview', icon: FileText },
  { id: 'ai', label: 'AI', icon: Sparkles },
];

export default function MobileNav({ activeTab, onChange, errorCount = 0 }) {
  return (
    <nav
      aria-label="Mobile workspace navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-30 h-14 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md flex items-center justify-around px-1 no-print"
    >
      {TABS.map((tab) => {
        const Icon = tab.icon;
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={`relative flex flex-col items-center justify-center gap-0.5 flex-1 h-full rounded-md transition-colors ${
              active
                ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <span className="relative">
              <Icon className="w-4 h-4" />
              {tab.id === 'editor' && errorCount > 0 && (
                <span className="absolute -top-1 -right-2 min-w-[14px] h-[14px] px-0.5 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">
                  {errorCount > 9 ? '9+' : errorCount}
                </span>
              )}
            </span>
            <span className="text-[11px] leading-none">{tab.label}</span>
            {active && (
              <span className="absolute top-0 inset-x-4 h-0.5 rounded-full bg-emerald-500" />
            )}
          </button>
        );
      })}
    </nav>
  );
}
