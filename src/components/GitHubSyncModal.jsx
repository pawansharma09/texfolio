import { useState } from 'react';
import {
  Github,
  X,
  ArrowDownToLine,
  ArrowUpFromLine,
  ShieldAlert,
  Loader2,
  ExternalLink,
  CheckCircle2,
} from 'lucide-react';
import { pullFromGitHub, pushToGitHub } from '../lib/githubSync';

const GH_META_KEY = 'texfolio-gh-config';
const GH_TOKEN_KEY = 'texfolio-gh-token';

export default function GitHubSyncModal({ open, onClose, project, onApplyPulledFiles, showToast }) {
  const [repoSlug, setRepoSlug] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(GH_META_KEY) || '{}').repoSlug || '';
    } catch {
      return '';
    }
  });
  const [branch, setBranch] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(GH_META_KEY) || '{}').branch || 'main';
    } catch {
      return 'main';
    }
  });
  const [basePath, setBasePath] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(GH_META_KEY) || '{}').basePath || '';
    } catch {
      return '';
    }
  });
  const [rememberToken, setRememberToken] = useState(() => {
    try {
      return Boolean(localStorage.getItem(GH_TOKEN_KEY));
    } catch {
      return false;
    }
  });
  const [token, setToken] = useState(() => {
    try {
      return localStorage.getItem(GH_TOKEN_KEY) || '';
    } catch {
      return '';
    }
  });
  const [commitMessage, setCommitMessage] = useState(
    `Update ${project?.name || 'resume'} via TeXFolio`
  );
  const [busyAction, setBusyAction] = useState(null); // 'pull' | 'push' | null
  const [error, setError] = useState('');
  const [lastSync, setLastSync] = useState(null);

  if (!open) return null;

  const persistPrefs = (nextRemember, nextToken) => {
    try {
      localStorage.setItem(GH_META_KEY, JSON.stringify({ repoSlug, branch, basePath }));
      if (nextRemember && nextToken.trim()) localStorage.setItem(GH_TOKEN_KEY, nextToken.trim());
      else localStorage.removeItem(GH_TOKEN_KEY);
    } catch {
      // ignore storage quota
    }
  };

  const handlePull = async () => {
    setError('');
    setBusyAction('pull');
    persistPrefs(rememberToken, token);
    try {
      const result = await pullFromGitHub({ repoSlug, branch, basePath, token });
      await onApplyPulledFiles(result.files, result.commitSha);
      setLastSync({ action: 'Pulled', sha: result.commitSha, url: result.url });
      showToast?.(`Pulled ${result.files.length} files from ${repoSlug}`, 'success');
    } catch (err) {
      setError(err.message || 'Pull failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePush = async () => {
    setError('');
    setBusyAction('push');
    persistPrefs(rememberToken, token);
    try {
      const result = await pushToGitHub({
        project,
        repoSlug,
        branch,
        basePath,
        token,
        commitMessage,
      });
      setLastSync({ action: 'Pushed', sha: result.commitSha, url: result.url });
      showToast?.(`Pushed ${result.fileCount} files to ${repoSlug}`, 'success');
    } catch (err) {
      setError(err.message || 'Push failed.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="gh-sync-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-slate-800 text-white flex items-center justify-center">
              <Github className="w-4 h-4" />
            </div>
            <div>
              <h2 id="gh-sync-title" className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                GitHub Sync (BYO Token)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Push & Pull project files directly via GitHub REST API
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close GitHub Sync modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5 text-xs">
          <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-2.5 flex items-start gap-2 text-[11px] text-amber-800 dark:text-amber-200">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              <strong>Security note:</strong> Your Personal Access Token stays in memory by default and is sent only to{' '}
              <code className="font-mono">api.github.com</code>. Use a fine-grained token scoped solely to this repo (<strong>Contents: Read & Write</strong>).
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <label className="sm:col-span-2 block">
              <span className="font-medium text-slate-700 dark:text-slate-300">Repository</span>
              <input
                type="text"
                value={repoSlug}
                onChange={(e) => setRepoSlug(e.target.value)}
                placeholder="owner/repo"
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-[11.5px] focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </label>
            <label className="block">
              <span className="font-medium text-slate-700 dark:text-slate-300">Branch</span>
              <input
                type="text"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                placeholder="main"
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-[11.5px] focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </label>
          </div>

          <label className="block">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Folder path (optional)
            </span>
            <input
              type="text"
              value={basePath}
              onChange={(e) => setBasePath(e.target.value)}
              placeholder="e.g. resumes/software-engineer"
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-[11.5px] focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </label>

          <label className="block">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Fine-grained Personal Access Token
            </span>
            <input
              type="password"
              value={token}
              onChange={(e) => {
                setToken(e.target.value);
                if (rememberToken) persistPrefs(true, e.target.value);
              }}
              placeholder="github_pat_..."
              autoComplete="off"
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-[11.5px] focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </label>

          <label className="inline-flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={rememberToken}
              onChange={(e) => {
                setRememberToken(e.target.checked);
                persistPrefs(e.target.checked, token);
              }}
              className="rounded border-slate-400 text-emerald-600 focus:ring-emerald-500"
            />
            Remember token in this browser’s localStorage (optional)
          </label>

          <label className="block">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Commit message (for Push)
            </span>
            <input
              type="text"
              value={commitMessage}
              onChange={(e) => setCommitMessage(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </label>

          {error && (
            <p className="text-[11px] text-rose-500 bg-rose-500/10 border border-rose-500/25 rounded-lg p-2">
              {error}
            </p>
          )}

          {lastSync && (
            <div className="flex items-center justify-between gap-2 text-[11px] text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-lg px-2.5 py-2">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {lastSync.action} commit <code className="font-mono">{lastSync.sha.slice(0, 7)}</code>
              </span>
              <a
                href={lastSync.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold hover:underline"
              >
                View
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              disabled={Boolean(busyAction) || !repoSlug.trim()}
              onClick={handlePull}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 font-semibold text-slate-800 dark:text-slate-100"
            >
              {busyAction === 'pull' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ArrowDownToLine className="w-3.5 h-3.5" />
              )}
              Pull
            </button>
            <button
              type="button"
              disabled={Boolean(busyAction) || !repoSlug.trim()}
              onClick={handlePush}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold"
            >
              {busyAction === 'push' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ArrowUpFromLine className="w-3.5 h-3.5" />
              )}
              Push
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
