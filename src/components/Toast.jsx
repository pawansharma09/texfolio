import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

export default function Toast({ toast, onDismiss }) {
  if (!toast) return null;

  const styles = {
    success:
      'bg-emerald-950/95 text-emerald-100 border-emerald-500/40 dark:bg-emerald-950/95',
    error:
      'bg-rose-950/95 text-rose-100 border-rose-500/40 dark:bg-rose-950/95',
    info:
      'bg-slate-900/95 text-slate-100 border-slate-600/50 dark:bg-slate-900/95',
  };

  const Icon =
    toast.type === 'success'
      ? CheckCircle2
      : toast.type === 'error'
      ? AlertTriangle
      : Info;

  return (
    <div className="fixed bottom-16 md:bottom-5 right-4 z-50 animate-in fade-in slide-in-from-bottom-2 duration-200 no-print">
      <div
        className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg border shadow-2xl backdrop-blur-md text-xs font-medium max-w-sm ${
          styles[toast.type] || styles.info
        }`}
      >
        <Icon className="w-4 h-4 shrink-0 opacity-90" />
        <span className="leading-snug">{toast.message}</span>
        <button
          type="button"
          onClick={onDismiss}
          className="ml-1 opacity-70 hover:opacity-100 transition-opacity"
          aria-label="Dismiss notification"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
