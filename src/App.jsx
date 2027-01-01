import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import TopBar from './components/TopBar';
import LeftSidebar from './components/LeftSidebar';
import LatexEditor from './components/LatexEditor';
import PreviewPane from './components/PreviewPane';
import ResizeHandle from './components/ResizeHandle';
import MobileNav from './components/MobileNav';
import TemplateModal from './components/TemplateModal';
import AssistantPanel from './components/AssistantPanel';
import HistoryDrawer from './components/HistoryDrawer';
import TrackChangesBar from './components/TrackChangesBar';
import CollabDrawer from './components/CollabDrawer';
import GitHubSyncModal from './components/GitHubSyncModal';
import Toast from './components/Toast';
import {
  createProjectFromTemplate,
  deleteProject,
  deleteSnapshot,
  duplicateProject,
  ensureSeededProjects,
  getMeta,
  importProjectRecord,
  listSnapshots,
  renameProject,
  saveProject,
  saveSnapshot,
  setMeta,
} from './lib/db';
import { exportProjectToZip, importProjectFromZip } from './lib/zip';
import { lintLatex } from './lib/latexLinter';
import { parseBibEntries } from './lib/latexEngine';
import { compileResumeToPdf } from './lib/pdfCompiler';
import {
  cancelActiveCompile,
  clearWasmCache,
  compileWithBusytexWasm,
  getWasmCacheStats,
} from './lib/wasmCompiler';
import {
  acceptHunk,
  computeChangeHunks,
  rejectHunk,
} from './lib/trackChanges';
import { CollabSession, generateRoomId } from './lib/collab';
import {
  arrayBufferToDataUrl,
  createId,
  downloadBlob,
  getFileCategory,
  guessMimeType,
  sanitizeFilePath,
  slugify,
} from './lib/utils';

const DEFAULT_LEFT_WIDTH = 264;
const DEFAULT_RIGHT_RATIO = 0.48;
const AUTO_SNAPSHOT_INTERVAL_MS = 2 * 60 * 1000; // 2 minutes of active editing

export default function App() {
  const [projects, setProjects] = useState([]);
  const [activeProjectId, setActiveProjectId] = useState(null);
  const [activeFilePath, setActiveFilePath] = useState('main.tex');
  const [sidebarTab, setSidebarTab] = useState('files');
  const [mobileTab, setMobileTab] = useState('editor');
  const [previewMode, setPreviewMode] = useState('instant');
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('texfolio-theme') || 'dark';
    } catch {
      return 'dark';
    }
  });
  const [leftWidth, setLeftWidth] = useState(DEFAULT_LEFT_WIDTH);
  const [rightRatio, setRightRatio] = useState(DEFAULT_RIGHT_RATIO);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [collabOpen, setCollabOpen] = useState(false);
  const [githubOpen, setGithubOpen] = useState(false);
  const [snapshots, setSnapshots] = useState([]);
  const [saveStatus, setSaveStatus] = useState('saved');
  const [isCompiling, setIsCompiling] = useState(false);
  const [compileState, setCompileState] = useState({ stage: 'idle', detail: '', percent: 0 });
  const [cacheStats, setCacheStats] = useState({ files: 0, bytes: 0, ready: false });
  const [pdfResult, setPdfResult] = useState(null);
  const [pdfUrl, setPdfUrl] = useState(null);
  const [pendingFixRequest, setPendingFixRequest] = useState(null);
  const [forceShowLogsSignal, setForceShowLogsSignal] = useState(0);
  const [toast, setToast] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Track Changes state (per file key `${projectId}:${path}`)
  const [trackChangesEnabled, setTrackChangesEnabled] = useState(false);
  const [baselines, setBaselines] = useState({});

  // Yjs + PeerJS Collaboration state
  const [roomId, setRoomId] = useState('');
  const [collabStatus, setCollabStatus] = useState('disconnected');
  const [collabDisplayName, setCollabDisplayName] = useState(() => {
    try {
      return localStorage.getItem('texfolio-collab-name') || `Author-${Math.floor(100 + Math.random() * 899)}`;
    } catch {
      return 'Author';
    }
  });
  const [remotePeers, setRemotePeers] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);

  const editorRef = useRef(null);
  const saveTimerRef = useRef(null);
  const workspaceRef = useRef(null);
  const pdfUrlRef = useRef(null);
  const dirtySinceSnapshotRef = useRef(false);
  const collabRef = useRef(null);
  const applyingRemoteRef = useRef(false);
  const activeProjectRef = useRef(null);
  const activeFileRef = useRef(null);

  const showToast = useCallback((message, type = 'info') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(t);
  }, [toast]);

  // Online / offline listeners for seamless disconnected editing
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      showToast('Back online.', 'success');
    };
    const onOffline = () => {
      setIsOnline(false);
      showToast('Offline mode active — edits continue saving to IndexedDB.', 'info');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [showToast]);

  // Apply dark/light theme class
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('texfolio-theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const refreshCacheStats = useCallback(async () => {
    const stats = await getWasmCacheStats();
    setCacheStats(stats);
  }, []);

  // Initial IndexedDB hydration & seeding
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const seeded = await ensureSeededProjects();
        const storedId = await getMeta('activeProjectId');
        const initial = seeded.find((p) => p.id === storedId) || seeded[0];
        if (!mounted) return;
        setProjects(seeded);
        if (initial) {
          setActiveProjectId(initial.id);
          setActiveFilePath(initial.mainFile || initial.files[0]?.path || 'main.tex');
        }
        refreshCacheStats();
      } catch (err) {
        console.error(err);
        showToast('Could not open IndexedDB storage.', 'error');
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
      collabRef.current?.destroy();
      if (pdfUrlRef.current) URL.revokeObjectURL(pdfUrlRef.current);
    };
  }, [showToast, refreshCacheStats]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || projects[0] || null,
    [projects, activeProjectId]
  );

  const activeFile = useMemo(() => {
    if (!activeProject) return null;
    return (
      activeProject.files.find((f) => f.path === activeFilePath) ||
      activeProject.files.find((f) => f.path === activeProject.mainFile) ||
      activeProject.files[0] ||
      null
    );
  }, [activeProject, activeFilePath]);

  activeProjectRef.current = activeProject;
  activeFileRef.current = activeFile;

  // Load snapshots for active project
  const refreshSnapshots = useCallback(async (projectId) => {
    if (!projectId) return;
    const list = await listSnapshots(projectId);
    setSnapshots(list);
  }, []);

  useEffect(() => {
    if (activeProject?.id) {
      refreshSnapshots(activeProject.id);
      dirtySinceSnapshotRef.current = false;
    }
  }, [activeProject?.id, refreshSnapshots]);

  // Auto-save Version History snapshot every 2 minutes of active editing
  useEffect(() => {
    const timer = setInterval(async () => {
      if (!dirtySinceSnapshotRef.current || !activeProjectRef.current) return;
      dirtySinceSnapshotRef.current = false;
      try {
        await saveSnapshot(activeProjectRef.current, { isAuto: true, label: 'Auto-save' });
        refreshSnapshots(activeProjectRef.current.id);
      } catch {
        // ignore snapshot errors
      }
    }, AUTO_SNAPSHOT_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [refreshSnapshots]);

  const bibEntries = useMemo(
    () => parseBibEntries(activeProject?.files || []),
    [activeProject?.files]
  );

  const mainCompileFilePath = useMemo(() => {
    if (!activeProject) return 'main.tex';
    if (
      activeFile &&
      activeFile.kind !== 'image' &&
      activeFile.path.toLowerCase().endsWith('.tex') &&
      /\\documentclass\b/.test(activeFile.content || '')
    ) {
      return activeFile.path;
    }
    return activeProject.mainFile || 'main.tex';
  }, [activeProject, activeFile]);

  const mainSource = useMemo(() => {
    if (!activeProject) return '';
    const target = activeProject.files.find((f) => f.path === mainCompileFilePath);
    return target?.content || '';
  }, [activeProject, mainCompileFilePath]);

  const diagnostics = useMemo(() => {
    if (!activeFile || activeFile.kind === 'image' || !activeFile.path.toLowerCase().endsWith('.tex')) {
      return [];
    }
    return lintLatex(
      activeFile.content || '',
      (activeProject?.files || []).map((f) => f.path)
    );
  }, [activeFile, activeProject?.files]);

  const errorCount = useMemo(() => {
    const wasmErrors = (pdfResult?.entries || []).filter((e) => e.severity === 'error').length;
    const lintErrors = diagnostics.filter((d) => d.severity === 'error').length;
    return Math.max(wasmErrors, lintErrors);
  }, [pdfResult, diagnostics]);

  // Track Changes diff computation
  const fileKey = activeProject && activeFile ? `${activeProject.id}:${activeFile.path}` : '';
  const activeBaseline = fileKey && baselines[fileKey] !== undefined ? baselines[fileKey] : activeFile?.content || '';
  const trackDiff = useMemo(() => {
    if (!trackChangesEnabled || !activeFile || activeFile.kind === 'image') {
      return { hunks: [], added: 0, removed: 0, trackedLines: [] };
    }
    const res = computeChangeHunks(activeBaseline, activeFile.content || '');
    const trackedLines = [];
    for (const h of res.hunks) {
      if (h.newLines.length === 0) {
        trackedLines.push(Math.max(1, h.displayLine));
      } else {
        for (let ln = h.curStart + 1; ln <= h.curEnd; ln += 1) {
          trackedLines.push(ln);
        }
      }
    }
    return { ...res, trackedLines };
  }, [trackChangesEnabled, activeBaseline, activeFile]);

  const updateProjectInStateAndDb = useCallback(
    (updated, immediate = false) => {
      setProjects((prev) =>
        prev
          .map((p) => (p.id === updated.id ? updated : p))
          .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      );
      setSaveStatus('saving');
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);

      const persist = async () => {
        try {
          await saveProject(updated);
          setSaveStatus('saved');
        } catch (err) {
          console.error(err);
          showToast('Failed to save to IndexedDB.', 'error');
        }
      };

      if (immediate) persist();
      else saveTimerRef.current = setTimeout(persist, 400);
    },
    [showToast]
  );

  // Fast local jsPDF quick vector preview
  const compileQuickPdf = useCallback(
    (silent = true) => {
      if (!activeProject) return null;
      try {
        const result = compileResumeToPdf(mainSource, activeProject);
        const enriched = {
          ...result,
          mode: 'quick',
          engine: 'Instant Vector PDF',
        };
        setPdfResult(enriched);
        if (pdfUrlRef.current) URL.revokeObjectURL(pdfUrlRef.current);
        const nextUrl = URL.createObjectURL(enriched.blob);
        pdfUrlRef.current = nextUrl;
        setPdfUrl(nextUrl);
        if (!silent) {
          setCompileState({
            stage: 'done',
            detail: `Quick PDF ready in ${(enriched.durationMs / 1000).toFixed(2)}s`,
            percent: 100,
          });
        }
        return enriched;
      } catch (err) {
        console.error(err);
        return null;
      }
    },
    [activeProject, mainSource]
  );

  // Lazy BusyTeX WebAssembly compile (ONLY on button click or Ctrl+Enter!)
  const compileWasmPdf = useCallback(
    async (switchView = true) => {
      if (!activeProject || isCompiling) return null;
      setIsCompiling(true);
      if (switchView) setPreviewMode('pdf');
      setCompileState({ stage: 'loading', detail: 'Starting BusyTeX WASM worker…', percent: 5 });

      try {
        const res = await compileWithBusytexWasm({
          project: activeProject,
          mainTexPath: mainCompileFilePath,
          source: mainSource,
          onProgress: (evt) => {
            setCompileState({
              stage: evt.stage || 'loading',
              detail: evt.detail || '',
              percent: evt.percent || 0,
            });
          },
        });

        await refreshCacheStats();

        if (res.ok && res.blob) {
          setPdfResult({ ...res, pageCount: 1 });
          if (pdfUrlRef.current) URL.revokeObjectURL(pdfUrlRef.current);
          const nextUrl = URL.createObjectURL(res.blob);
          pdfUrlRef.current = nextUrl;
          setPdfUrl(nextUrl);
          const sec = (res.durationMs / 1000).toFixed(1);
          setCompileState({ stage: 'done', detail: `Done in ${sec}s • ${res.engine}`, percent: 100 });
          const warnCount = res.entries.filter((e) => e.severity === 'warn').length;
          showToast(
            `Compiled PDF with ${res.engine} in ${sec}s${warnCount ? ` (${warnCount} warnings)` : ''}`,
            'success'
          );
          if (res.entries.some((e) => e.severity === 'error')) {
            setForceShowLogsSignal((n) => n + 1);
          }
          return res;
        }

        setPdfResult((prev) => ({ ...(prev || {}), ...res, blob: prev?.blob || null }));
        const errCnt = res.entries.filter((e) => e.severity === 'error').length;
        setCompileState({
          stage: 'error',
          detail: `Failed (${errCnt || 1} error${errCnt === 1 ? '' : 's'}) — check Logs`,
          percent: 0,
        });
        setForceShowLogsSignal((n) => n + 1);
        showToast(`LaTeX compile failed with ${errCnt || 1} error${errCnt === 1 ? '' : 's'}.`, 'error');
        return res;
      } catch (err) {
        const msg = err?.message || 'WASM compile failed';
        if (msg === 'Compilation cancelled.') {
          setCompileState({ stage: 'idle', detail: 'Cancelled', percent: 0 });
          showToast('WASM compilation cancelled.', 'info');
          return null;
        }
        const fallback = compileQuickPdf(true);
        setCompileState({
          stage: 'error',
          detail: `WASM unavailable (${msg.slice(0, 50)}) — showing Quick PDF`,
          percent: 0,
        });
        showToast('Could not reach BusyTeX WASM CDN. Showing Quick Vector PDF.', 'error');
        return fallback;
      } finally {
        setIsCompiling(false);
      }
    },
    [activeProject, isCompiling, mainCompileFilePath, mainSource, refreshCacheStats, compileQuickPdf, showToast]
  );

  useEffect(() => {
    if (!activeProject) return;
    compileQuickPdf(true);
    setCompileState({ stage: 'idle', detail: '', percent: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProject?.id]);

  // Global Ctrl+Enter shortcut for WASM compile
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        compileWasmPdf(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [compileWasmPdf]);

  // --- Yjs + PeerJS Real-Time Collaboration ---
  const connectToRoom = useCallback(
    (targetRoomId) => {
      const cleaned = targetRoomId.trim();
      if (!cleaned) return;
      collabRef.current?.destroy();
      setRemotePeers([]);
      setChatMessages([]);
      setRoomId(cleaned);

      const url = new URL(window.location.href);
      url.searchParams.set('room', cleaned);
      window.history.replaceState({}, '', url.toString());

      const session = new CollabSession({
        roomId: cleaned,
        displayName: collabDisplayName,
        initialContent: activeFileRef.current?.content || '',
        onStatus: (nextStatus) => setCollabStatus(nextStatus),
        onPeers: (list) => setRemotePeers(list),
        onChatMessages: (msgs) => setChatMessages(msgs),
        onRemoteContent: (nextText) => {
          const proj = activeProjectRef.current;
          const file = activeFileRef.current;
          if (!proj || !file || file.kind === 'image') return;
          if (file.content === nextText) return;
          applyingRemoteRef.current = true;
          const updated = {
            ...proj,
            updatedAt: Date.now(),
            files: proj.files.map((f) =>
              f.id === file.id ? { ...f, content: nextText, updatedAt: Date.now() } : f
            ),
          };
          updateProjectInStateAndDb(updated, false);
          applyingRemoteRef.current = false;
        },
      });
      collabRef.current = session;
      session.start();
    },
    [collabDisplayName, updateProjectInStateAndDb]
  );

  // Auto-join room if URL contains ?room=
  useEffect(() => {
    if (loading || roomId) return;
    const params = new URLSearchParams(window.location.search);
    const urlRoom = params.get('room');
    if (urlRoom) {
      connectToRoom(urlRoom);
      setCollabOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  const handleLeaveRoom = () => {
    collabRef.current?.destroy();
    collabRef.current = null;
    setRoomId('');
    setCollabStatus('disconnected');
    setRemotePeers([]);
    setChatMessages([]);
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    window.history.replaceState({}, '', url.toString());
    showToast('Left collaboration room.', 'info');
  };

  const handleDisplayNameChange = (name) => {
    setCollabDisplayName(name);
    collabRef.current?.setDisplayName(name);
    try {
      localStorage.setItem('texfolio-collab-name', name);
    } catch {
      // ignore
    }
  };

  // --- File Editing (syncs to IndexedDB, Version History dirty flag, AND Yjs CRDT!) ---
  const handleFileContentChange = useCallback(
    (nextContent) => {
      if (!activeProject || !activeFile) return;
      dirtySinceSnapshotRef.current = true;
      const now = Date.now();
      const updated = {
        ...activeProject,
        updatedAt: now,
        files: activeProject.files.map((f) =>
          f.id === activeFile.id ? { ...f, content: nextContent, updatedAt: now } : f
        ),
      };
      updateProjectInStateAndDb(updated, false);

      if (collabRef.current && !applyingRemoteRef.current && activeFile.kind !== 'image') {
        collabRef.current.applyLocalText(nextContent);
      }
    },
    [activeProject, activeFile, updateProjectInStateAndDb]
  );

  // --- Version History Handlers ---
  const handleSaveLabeledVersion = async (label) => {
    if (!activeProject) return;
    await saveSnapshot(activeProject, { label, isAuto: false });
    dirtySinceSnapshotRef.current = false;
    await refreshSnapshots(activeProject.id);
    showToast(`Saved version "${label}"`, 'success');
  };

  const handleRestoreSnapshot = async (snapshot) => {
    if (!activeProject || !snapshot) return;
    // Save safety backup first so restoring is always reversible
    await saveSnapshot(activeProject, {
      label: `Before restore (${snapshot.label})`,
      isAuto: true,
    });
    const updated = {
      ...activeProject,
      mainFile: snapshot.mainFile || activeProject.mainFile,
      paperSize: snapshot.paperSize || activeProject.paperSize,
      updatedAt: Date.now(),
      files: snapshot.files.map((f) => ({
        ...f,
        id: f.id || createId('file'),
        updatedAt: Date.now(),
      })),
    };
    updateProjectInStateAndDb(updated, true);
    await refreshSnapshots(activeProject.id);
    setHistoryOpen(false);
    showToast(`Restored "${snapshot.label}" (backup saved).`, 'success');
  };

  const handleDeleteSnapshot = async (id) => {
    await deleteSnapshot(id);
    if (activeProject?.id) await refreshSnapshots(activeProject.id);
  };

  // --- Track Changes Handlers ---
  const handleToggleTrackChanges = () => {
    setTrackChangesEnabled((prev) => {
      const next = !prev;
      if (next && fileKey && baselines[fileKey] === undefined && activeFile) {
        setBaselines((b) => ({ ...b, [fileKey]: activeFile.content || '' }));
      }
      return next;
    });
  };

  const handleAcceptHunk = (hunkId) => {
    if (!fileKey || !activeFile) return;
    const nextBase = acceptHunk(activeBaseline, activeFile.content || '', hunkId);
    setBaselines((b) => ({ ...b, [fileKey]: nextBase }));
  };

  const handleRejectHunk = (hunkId) => {
    if (!activeFile) return;
    const reverted = rejectHunk(activeBaseline, activeFile.content || '', hunkId);
    handleFileContentChange(reverted);
  };

  const handleAcceptAll = () => {
    if (!fileKey || !activeFile) return;
    setBaselines((b) => ({ ...b, [fileKey]: activeFile.content || '' }));
    showToast('Accepted all tracked changes.', 'success');
  };

  const handleRejectAll = () => {
    if (!fileKey || !activeFile) return;
    handleFileContentChange(activeBaseline);
    showToast('Rejected all changes back to baseline.', 'info');
  };

  // --- GitHub Sync Pull handler ---
  const handleApplyPulledFiles = async (pulledFiles, sha) => {
    if (!activeProject) return;
    await saveSnapshot(activeProject, {
      label: `Before GitHub pull (${sha.slice(0, 7)})`,
      isAuto: false,
    });
    const now = Date.now();
    const mapped = pulledFiles.map((f) => ({
      id: createId('file'),
      path: f.path,
      kind: f.kind,
      mimeType: f.mimeType,
      content: f.content,
      updatedAt: now,
    }));
    const nextMain =
      mapped.find((f) => f.path === activeProject.mainFile)?.path ||
      mapped.find((f) => f.path.toLowerCase().endsWith('main.tex'))?.path ||
      mapped.find((f) => f.path.toLowerCase().endsWith('.tex'))?.path ||
      mapped[0]?.path ||
      'main.tex';
    const updated = {
      ...activeProject,
      mainFile: nextMain,
      updatedAt: now,
      files: mapped,
    };
    updateProjectInStateAndDb(updated, true);
    setActiveFilePath(nextMain);
    await refreshSnapshots(activeProject.id);
  };

  // --- Other Handlers ---
  const handleTogglePreviewMode = (mode) => {
    setPreviewMode(mode);
    if (mode === 'pdf' && !pdfResult?.blob) compileQuickPdf(true);
  };

  const handleCancelCompile = () => {
    cancelActiveCompile();
    setIsCompiling(false);
    setCompileState({ stage: 'idle', detail: 'Cancelled', percent: 0 });
  };

  const handleClearCache = async () => {
    await clearWasmCache();
    await refreshCacheStats();
    showToast('Cleared cached BusyTeX WASM packages.', 'info');
  };

  const handleDownloadPdf = () => {
    const blob = pdfResult?.blob || compileQuickPdf(true)?.blob;
    if (!blob || !activeProject) return;
    downloadBlob(blob, `${slugify(activeProject.name)}.pdf`);
    showToast(
      `Downloaded ${slugify(activeProject.name)}.pdf (${pdfResult?.mode === 'wasm' ? 'pdfLaTeX WASM' : 'Quick Preview PDF'})`,
      'success'
    );
  };

  const handleDownloadTex = () => {
    if (!activeProject) return;
    const blob = new Blob([mainSource], { type: 'application/x-tex;charset=utf-8' });
    const filename = mainCompileFilePath.split('/').pop() || `${slugify(activeProject.name)}.tex`;
    downloadBlob(blob, filename);
    showToast(`Downloaded ${filename}`, 'success');
  };

  const handleFixWithAi = (entry) => {
    setPendingFixRequest(entry);
    setSidebarTab('ai');
    setMobileTab('ai');
    if (entry.line) editorRef.current?.jumpToLine(entry.line);
    showToast(`Loaded line ${entry.line || '?'} error into AI Copilot.`, 'info');
  };

  const handleSelectProject = async (id) => {
    const proj = projects.find((p) => p.id === id);
    if (!proj) return;
    setActiveProjectId(id);
    setActiveFilePath(proj.mainFile || proj.files[0]?.path || 'main.tex');
    await setMeta('activeProjectId', id);
  };

  const handleCreateProject = async (templateId, name) => {
    try {
      const created = await createProjectFromTemplate(templateId, name);
      setProjects((prev) => [created, ...prev]);
      setActiveProjectId(created.id);
      setActiveFilePath(created.mainFile);
      await setMeta('activeProjectId', created.id);
      showToast(`Created "${created.name}"`, 'success');
      setMobileTab('editor');
    } catch (err) {
      showToast(err.message || 'Could not create project.', 'error');
    }
  };

  const handleRenameProject = async (id, newName) => {
    try {
      const updated = await renameProject(id, newName);
      setProjects((prev) => prev.map((p) => (p.id === id ? updated : p)));
      showToast('Project renamed.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDuplicateProject = async (id) => {
    try {
      const copy = await duplicateProject(id);
      setProjects((prev) => [copy, ...prev]);
      setActiveProjectId(copy.id);
      setActiveFilePath(copy.mainFile);
      await setMeta('activeProjectId', copy.id);
      showToast(`Duplicated as "${copy.name}"`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteProject = async (id) => {
    const target = projects.find((p) => p.id === id);
    if (!target) return;
    if (projects.length <= 1) {
      showToast('Create another project before deleting the last one.', 'error');
      return;
    }
    if (!window.confirm(`Delete project "${target.name}" permanently from IndexedDB?`)) return;
    await deleteProject(id);
    const remaining = projects.filter((p) => p.id !== id);
    setProjects(remaining);
    if (activeProjectId === id && remaining[0]) {
      setActiveProjectId(remaining[0].id);
      setActiveFilePath(remaining[0].mainFile || remaining[0].files[0]?.path || 'main.tex');
      await setMeta('activeProjectId', remaining[0].id);
    }
    showToast(`Deleted "${target.name}"`, 'info');
  };

  const handleExportZip = async (proj = activeProject) => {
    if (!proj) return;
    try {
      const { filename } = await exportProjectToZip(proj);
      showToast(`Exported ${filename}`, 'success');
    } catch (err) {
      showToast(err.message || 'ZIP export failed.', 'error');
    }
  };

  const handleImportZip = async (zipFile) => {
    try {
      const parsed = await importProjectFromZip(zipFile);
      const saved = await importProjectRecord(parsed);
      setProjects((prev) => [saved, ...prev]);
      setActiveProjectId(saved.id);
      setActiveFilePath(saved.mainFile);
      await setMeta('activeProjectId', saved.id);
      showToast(`Imported "${saved.name}" (${saved.files.length} files)`, 'success');
      setMobileTab('editor');
    } catch (err) {
      showToast(err.message || 'Invalid .zip archive.', 'error');
    }
  };

  const handleCreateFile = (rawName) => {
    if (!activeProject) return;
    let clean = sanitizeFilePath(rawName);
    if (!clean.includes('.')) clean = `${clean}.tex`;
    if (activeProject.files.some((f) => f.path.toLowerCase() === clean.toLowerCase())) {
      showToast(`File "${clean}" already exists.`, 'error');
      return;
    }
    const defaultContent = clean.endsWith('.bib')
      ? `@article{key2025,\n  author = {Author Name},\n  title  = {Title},\n  year   = {2025}\n}\n`
      : clean.endsWith('.sty')
      ? `% Custom macros\n\\newcommand{\\highlight}[1]{\\textbf{#1}}\n`
      : `% ${clean}\n`;
    const newFile = {
      id: createId('file'),
      path: clean,
      kind: 'text',
      mimeType: guessMimeType(clean),
      content: defaultContent,
      updatedAt: Date.now(),
    };
    const updated = {
      ...activeProject,
      updatedAt: Date.now(),
      files: [...activeProject.files, newFile],
    };
    updateProjectInStateAndDb(updated, true);
    setActiveFilePath(clean);
    showToast(`Added ${clean}`, 'success');
    setMobileTab('editor');
  };

  const handleRenameFile = (oldPath, newRawPath) => {
    if (!activeProject) return;
    const clean = sanitizeFilePath(newRawPath);
    if (!clean) return;
    if (activeProject.files.some((f) => f.path !== oldPath && f.path.toLowerCase() === clean.toLowerCase())) {
      showToast(`"${clean}" already exists.`, 'error');
      return;
    }
    const updated = {
      ...activeProject,
      mainFile: activeProject.mainFile === oldPath ? clean : activeProject.mainFile,
      updatedAt: Date.now(),
      files: activeProject.files.map((f) =>
        f.path === oldPath ? { ...f, path: clean, updatedAt: Date.now() } : f
      ),
    };
    updateProjectInStateAndDb(updated, true);
    if (activeFilePath === oldPath) setActiveFilePath(clean);
  };

  const handleDeleteFile = (path) => {
    if (!activeProject) return;
    if (activeProject.files.length <= 1) {
      showToast('A project must contain at least one file.', 'error');
      return;
    }
    if (!window.confirm(`Delete "${path}"?`)) return;
    const remaining = activeProject.files.filter((f) => f.path !== path);
    const nextMain =
      activeProject.mainFile === path
        ? remaining.find((f) => f.path.toLowerCase().endsWith('.tex'))?.path || remaining[0].path
        : activeProject.mainFile;
    const updated = {
      ...activeProject,
      mainFile: nextMain,
      updatedAt: Date.now(),
      files: remaining,
    };
    updateProjectInStateAndDb(updated, true);
    if (activeFilePath === path) setActiveFilePath(nextMain);
    showToast(`Deleted ${path}`, 'info');
  };

  const handleSetMainFile = (path) => {
    if (!activeProject) return;
    const updated = { ...activeProject, mainFile: path, updatedAt: Date.now() };
    updateProjectInStateAndDb(updated, true);
    showToast(`Main file set to ${path}`, 'success');
  };

  const handleUploadFiles = async (fileList) => {
    if (!activeProject) return;
    const added = [];
    for (const file of fileList) {
      const clean = sanitizeFilePath(file.name);
      const cat = getFileCategory(clean);
      if (cat === 'image') {
        const buffer = await file.arrayBuffer();
        const mimeType = file.type || guessMimeType(clean);
        added.push({
          id: createId('file'),
          path: clean,
          kind: 'image',
          mimeType,
          content: arrayBufferToDataUrl(buffer, mimeType),
          updatedAt: Date.now(),
        });
      } else {
        const content = await file.text();
        added.push({
          id: createId('file'),
          path: clean,
          kind: 'text',
          mimeType: file.type || guessMimeType(clean),
          content,
          updatedAt: Date.now(),
        });
      }
    }
    if (!added.length) return;
    const existingMap = new Map(activeProject.files.map((f) => [f.path.toLowerCase(), f]));
    for (const item of added) existingMap.set(item.path.toLowerCase(), item);
    const updated = {
      ...activeProject,
      updatedAt: Date.now(),
      files: Array.from(existingMap.values()),
    };
    updateProjectInStateAndDb(updated, true);
    setActiveFilePath(added[0].path);
    showToast(`Uploaded ${added.length} file${added.length > 1 ? 's' : ''}`, 'success');
  };

  const handleUploadBib = async (file) => {
    await handleUploadFiles([file]);
    showToast(`Uploaded ${file.name} — type \\cite{ to autocomplete!`, 'success');
  };

  const handlePaperSizeChange = (nextPaper) => {
    if (!activeProject) return;
    const updated = { ...activeProject, paperSize: nextPaper, updatedAt: Date.now() };
    updateProjectInStateAndDb(updated, true);
    if (pdfResult?.mode === 'quick') {
      setTimeout(() => compileQuickPdf(true), 50);
    }
  };

  const handleInsertAtCursor = (snippet) => {
    if (activeFile?.kind === 'image' && activeProject?.mainFile) {
      setActiveFilePath(activeProject.mainFile);
      setTimeout(() => editorRef.current?.insertTextAtCursor(snippet), 60);
    } else {
      editorRef.current?.insertTextAtCursor(snippet);
    }
    if (window.innerWidth < 768) setMobileTab('editor');
  };

  const handleInsertInPreamble = (snippet) => {
    if (!activeFile || activeFile.kind === 'image') return;
    const text = activeFile.content || '';
    const idx = text.indexOf('\\begin{document}');
    if (idx !== -1) {
      handleFileContentChange(`${text.slice(0, idx)}${snippet}\n${text.slice(idx)}`);
      showToast('Inserted in preamble.', 'success');
    } else {
      handleFileContentChange(`${snippet}${text}`);
    }
  };

  const handleAppendToBody = (snippet) => {
    if (!activeFile || activeFile.kind === 'image') return;
    handleFileContentChange(`${activeFile.content || ''}${snippet}`);
    showToast('Updated document.', 'success');
  };

  const handleApplyDocument = async (nextText, backupLabel = 'Before AI edit') => {
    if (!activeProject || !activeFile || activeFile.kind === 'image') return;
    await saveSnapshot(activeProject, { label: backupLabel, isAuto: false });
    handleFileContentChange(nextText);
    await refreshSnapshots(activeProject.id);
  };

  const handleCreateProjectFromLatex = async (latexSource) => {
    if (!latexSource) return;
    const created = await importProjectRecord({
      name: `Imported Resume (${new Date().toLocaleDateString()})`,
      mainFile: 'main.tex',
      paperSize: /a4paper/i.test(latexSource) ? 'a4' : 'letter',
      files: [{ path: 'main.tex', kind: 'text', mimeType: 'application/x-tex', content: latexSource }],
    });
    setProjects((prev) => [created, ...prev]);
    setActiveProjectId(created.id);
    setActiveFilePath('main.tex');
    await setMeta('activeProjectId', created.id);
    showToast('Created new project from converted PDF!', 'success');
    setMobileTab('editor');
  };

  const handleJumpToLine = (lineNum) => {
    editorRef.current?.jumpToLine(lineNum);
    if (window.innerWidth < 768) setMobileTab('editor');
  };

  const handleResizeLeft = (delta) => {
    setLeftWidth((w) => Math.max(200, Math.min(440, w + delta)));
  };

  const handleResizeRight = (delta) => {
    const total = workspaceRef.current?.clientWidth || window.innerWidth;
    const remaining = Math.max(400, total - leftWidth);
    setRightRatio((r) => {
      const nextPx = r * remaining - delta;
      return Math.max(0.28, Math.min(0.68, nextPx / remaining));
    });
  };

  const collabLive = collabStatus === 'hosting' || collabStatus === 'connected';
  const bibCount = Object.keys(bibEntries).length;

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center bg-slate-950 text-slate-300 text-xs gap-2.5">
        <div className="w-4 h-4 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
        Loading TeXFolio Studio…
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden">
      <TopBar
        project={activeProject}
        previewMode={previewMode}
        onTogglePreviewMode={handleTogglePreviewMode}
        onCompile={() => compileWasmPdf(true)}
        isCompiling={isCompiling}
        onDownloadPdf={handleDownloadPdf}
        onExportZip={() => handleExportZip(activeProject)}
        onImportZip={handleImportZip}
        onOpenTemplates={() => setTemplateModalOpen(true)}
        onOpenAi={() => {
          setSidebarTab('ai');
          setMobileTab('ai');
        }}
        onOpenHistory={() => {
          refreshSnapshots(activeProject?.id);
          setHistoryOpen(true);
        }}
        trackChangesEnabled={trackChangesEnabled}
        trackChangesCount={trackDiff.hunks.length}
        onToggleTrackChanges={handleToggleTrackChanges}
        onOpenCollab={() => setCollabOpen(true)}
        collabPeerCount={remotePeers.length}
        collabLive={collabLive}
        onOpenGitHub={() => setGithubOpen(true)}
        isOnline={isOnline}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        saveStatus={saveStatus}
        errorCount={errorCount}
      />

      {/* DESKTOP: Resizable 3-Pane Layout */}
      <div ref={workspaceRef} className="hidden md:flex flex-1 min-h-0 overflow-hidden">
        <div style={{ width: `${leftWidth}px` }} className="shrink-0 h-full overflow-hidden">
          <LeftSidebar
            activeTab={sidebarTab}
            onTabChange={setSidebarTab}
            projects={projects}
            activeProject={activeProject}
            activeFilePath={activeFile?.path}
            source={mainSource}
            diagnostics={diagnostics}
            pendingFixRequest={pendingFixRequest}
            onClearFixRequest={() => setPendingFixRequest(null)}
            onSelectProject={handleSelectProject}
            onCreateProject={() => setTemplateModalOpen(true)}
            onRenameProject={handleRenameProject}
            onDuplicateProject={handleDuplicateProject}
            onDeleteProject={handleDeleteProject}
            onExportZip={handleExportZip}
            onImportZip={handleImportZip}
            onSelectFile={setActiveFilePath}
            onCreateFile={handleCreateFile}
            onRenameFile={handleRenameFile}
            onDeleteFile={handleDeleteFile}
            onSetMainFile={handleSetMainFile}
            onUploadFiles={handleUploadFiles}
            onInsertAtCursor={handleInsertAtCursor}
            onInsertInPreamble={handleInsertInPreamble}
            onAppendToBody={handleAppendToBody}
            onApplyDocument={handleApplyDocument}
            onCreateProjectFromLatex={handleCreateProjectFromLatex}
            onGetSelection={() => editorRef.current?.getSelection() || ''}
            onShowToast={showToast}
            onUploadBib={handleUploadBib}
            bibCount={bibCount}
          />
        </div>

        <ResizeHandle
          onResize={handleResizeLeft}
          onDoubleClick={() => setLeftWidth(DEFAULT_LEFT_WIDTH)}
          label="Resize project sidebar"
        />

        <div
          style={{ flexGrow: Math.max(0.25, 1 - rightRatio), flexBasis: 0 }}
          className="min-w-[220px] h-full flex flex-col overflow-hidden"
        >
          <TrackChangesBar
            enabled={trackChangesEnabled}
            hunks={trackDiff.hunks}
            added={trackDiff.added}
            removed={trackDiff.removed}
            onAcceptHunk={handleAcceptHunk}
            onRejectHunk={handleRejectHunk}
            onAcceptAll={handleAcceptAll}
            onRejectAll={handleRejectAll}
            onResetBaseline={() =>
              fileKey && activeFile && setBaselines((b) => ({ ...b, [fileKey]: activeFile.content || '' }))
            }
            onJumpToLine={handleJumpToLine}
          />
          <div className="flex-1 min-h-0 overflow-hidden">
            <LatexEditor
              ref={editorRef}
              file={activeFile}
              value={activeFile?.content || ''}
              onChange={handleFileContentChange}
              diagnostics={diagnostics}
              theme={theme}
              bibEntries={bibEntries}
              trackedLines={trackDiff.trackedLines}
              remotePeers={remotePeers}
              onCursorChange={(info) => collabRef.current?.updateCursor(info)}
              onCompileShortcut={(kind) => {
                if (kind === 'quick') {
                  compileQuickPdf(false);
                  showToast('Saved & refreshed quick preview PDF.', 'success');
                } else {
                  compileWasmPdf(true);
                }
              }}
              onInsertSnippet={() => showToast('Copied \\includegraphics command', 'success')}
            />
          </div>
        </div>

        <ResizeHandle
          onResize={handleResizeRight}
          onDoubleClick={() => setRightRatio(DEFAULT_RIGHT_RATIO)}
          label="Resize preview pane"
        />

        <div
          style={{ flexGrow: rightRatio, flexBasis: 0 }}
          className="min-w-[260px] h-full overflow-hidden"
        >
          <PreviewPane
            source={mainSource}
            project={activeProject}
            previewMode={previewMode}
            onTogglePreviewMode={handleTogglePreviewMode}
            pdfResult={pdfResult}
            pdfUrl={pdfUrl}
            compileState={compileState}
            onCancelCompile={handleCancelCompile}
            cacheStats={cacheStats}
            onClearCache={handleClearCache}
            onDownloadPdf={handleDownloadPdf}
            onDownloadTex={handleDownloadTex}
            onPaperSizeChange={handlePaperSizeChange}
            onJumpToLine={handleJumpToLine}
            onFixWithAi={handleFixWithAi}
            forceShowLogsSignal={forceShowLogsSignal}
          />
        </div>
      </div>

      {/* MOBILE (<768px): Single Active Tab View */}
      <div className="flex md:hidden flex-1 min-h-0 overflow-hidden pb-14">
        {mobileTab === 'files' && (
          <div className="w-full h-full overflow-hidden">
            <LeftSidebar
              activeTab={sidebarTab === 'ai' ? 'files' : sidebarTab}
              onTabChange={setSidebarTab}
              projects={projects}
              activeProject={activeProject}
              activeFilePath={activeFile?.path}
              source={mainSource}
              diagnostics={diagnostics}
              pendingFixRequest={pendingFixRequest}
              onClearFixRequest={() => setPendingFixRequest(null)}
              onSelectProject={handleSelectProject}
              onCreateProject={() => setTemplateModalOpen(true)}
              onRenameProject={handleRenameProject}
              onDuplicateProject={handleDuplicateProject}
              onDeleteProject={handleDeleteProject}
              onExportZip={handleExportZip}
              onImportZip={handleImportZip}
              onSelectFile={(path) => {
                setActiveFilePath(path);
                setMobileTab('editor');
              }}
              onCreateFile={handleCreateFile}
              onRenameFile={handleRenameFile}
              onDeleteFile={handleDeleteFile}
              onSetMainFile={handleSetMainFile}
              onUploadFiles={handleUploadFiles}
              onInsertAtCursor={handleInsertAtCursor}
              onInsertInPreamble={handleInsertInPreamble}
              onAppendToBody={handleAppendToBody}
              onUploadBib={handleUploadBib}
              bibCount={bibCount}
            />
          </div>
        )}

        {mobileTab === 'editor' && (
          <div className="w-full h-full flex flex-col overflow-hidden">
            <TrackChangesBar
              enabled={trackChangesEnabled}
              hunks={trackDiff.hunks}
              added={trackDiff.added}
              removed={trackDiff.removed}
              onAcceptHunk={handleAcceptHunk}
              onRejectHunk={handleRejectHunk}
              onAcceptAll={handleAcceptAll}
              onRejectAll={handleRejectAll}
              onResetBaseline={() =>
                fileKey && activeFile && setBaselines((b) => ({ ...b, [fileKey]: activeFile.content || '' }))
              }
              onJumpToLine={handleJumpToLine}
            />
            <div className="flex-1 min-h-0 overflow-hidden">
              <LatexEditor
                ref={editorRef}
                file={activeFile}
                value={activeFile?.content || ''}
                onChange={handleFileContentChange}
                diagnostics={diagnostics}
                theme={theme}
                bibEntries={bibEntries}
                trackedLines={trackDiff.trackedLines}
                remotePeers={remotePeers}
                onCursorChange={(info) => collabRef.current?.updateCursor(info)}
                onCompileShortcut={(kind) => {
                  if (kind === 'quick') {
                    compileQuickPdf(false);
                    showToast('Saved & refreshed quick preview PDF.', 'success');
                  } else {
                    compileWasmPdf(true);
                  }
                }}
                onInsertSnippet={() => showToast('Copied command', 'success')}
              />
            </div>
          </div>
        )}

        {mobileTab === 'preview' && (
          <div className="w-full h-full overflow-hidden">
            <PreviewPane
              source={mainSource}
              project={activeProject}
              previewMode={previewMode}
              onTogglePreviewMode={handleTogglePreviewMode}
              pdfResult={pdfResult}
              pdfUrl={pdfUrl}
              compileState={compileState}
              onCancelCompile={handleCancelCompile}
              cacheStats={cacheStats}
              onClearCache={handleClearCache}
              onDownloadPdf={handleDownloadPdf}
              onDownloadTex={handleDownloadTex}
              onPaperSizeChange={handlePaperSizeChange}
              onJumpToLine={handleJumpToLine}
              onFixWithAi={handleFixWithAi}
              forceShowLogsSignal={forceShowLogsSignal}
            />
          </div>
        )}

        {mobileTab === 'ai' && (
          <div className="w-full h-full overflow-hidden bg-slate-50 dark:bg-slate-950">
            <AssistantPanel
              source={mainSource}
              diagnostics={diagnostics}
              pendingFixRequest={pendingFixRequest}
              onClearFixRequest={() => setPendingFixRequest(null)}
              onInsertAtCursor={handleInsertAtCursor}
              onInsertInPreamble={handleInsertInPreamble}
              onAppendToBody={handleAppendToBody}
              onApplyDocument={handleApplyDocument}
              onCreateProjectFromLatex={handleCreateProjectFromLatex}
              onGetSelection={() => editorRef.current?.getSelection() || ''}
              onShowToast={showToast}
            />
          </div>
        )}
      </div>

      <MobileNav activeTab={mobileTab} onChange={setMobileTab} errorCount={errorCount} />

      <TemplateModal
        open={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
        onCreate={handleCreateProject}
      />

      <HistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        snapshots={snapshots}
        activeFilePath={activeFile?.path || 'main.tex'}
        currentContent={activeFile?.content || ''}
        onSaveLabeled={handleSaveLabeledVersion}
        onRestore={handleRestoreSnapshot}
        onDelete={handleDeleteSnapshot}
      />

      <CollabDrawer
        open={collabOpen}
        onClose={() => setCollabOpen(false)}
        roomId={roomId}
        status={collabStatus}
        displayName={collabDisplayName}
        onDisplayNameChange={handleDisplayNameChange}
        peers={remotePeers}
        chatMessages={chatMessages}
        onStartRoom={() => connectToRoom(generateRoomId())}
        onJoinRoom={connectToRoom}
        onLeaveRoom={handleLeaveRoom}
        onSendChat={(text) => collabRef.current?.sendChat(text)}
      />

      <GitHubSyncModal
        open={githubOpen}
        onClose={() => setGithubOpen(false)}
        project={activeProject}
        onApplyPulledFiles={handleApplyPulledFiles}
        showToast={showToast}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
