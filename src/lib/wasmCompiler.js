import { parseLatexLog } from './logParser';
import { buildBusytexFiles } from './wasmPreprocessor';

export const BUSYTEX_CACHE_NAME = 'texfolio-busytex-v1';

let workerInstance = null;
let requestCounter = 0;
let activeReject = null;
let progressListeners = new Set();

function emitProgress(evt) {
  for (const fn of progressListeners) {
    try {
      fn(evt);
    } catch {
      // ignore listener errors
    }
  }
}

export function subscribeCompileProgress(fn) {
  progressListeners.add(fn);
  return () => progressListeners.delete(fn);
}

function getWorker() {
  if (!workerInstance) {
    workerInstance = new Worker('/busytex-host.worker.js', { type: 'classic' });
    workerInstance.addEventListener('message', (event) => {
      const msg = event.data;
      if (msg?.type === 'progress') {
        emitProgress(msg);
      }
    });
  }
  return workerInstance;
}

export function cancelActiveCompile() {
  if (workerInstance) {
    workerInstance.terminate();
    workerInstance = null;
  }
  if (activeReject) {
    const rejectFn = activeReject;
    activeReject = null;
    rejectFn(new Error('Compilation cancelled.'));
  }
  emitProgress({ stage: 'idle', detail: 'Cancelled', percent: 0 });
}

export async function isWasmCachePopulated() {
  if (typeof caches === 'undefined') return false;
  try {
    const cache = await caches.open(BUSYTEX_CACHE_NAME);
    const keys = await cache.keys();
    return keys.some((req) => req.url.includes('busytex.wasm')) &&
      keys.some((req) => req.url.includes('texlive-basic.data'));
  } catch {
    return false;
  }
}

export async function getWasmCacheStats() {
  if (typeof caches === 'undefined') return { files: 0, bytes: 0, ready: false };
  try {
    const cache = await caches.open(BUSYTEX_CACHE_NAME);
    const keys = await cache.keys();
    let bytes = 0;
    for (const req of keys) {
      const res = await cache.match(req);
      const len = parseInt(res?.headers.get('content-length') || '0', 10);
      if (Number.isFinite(len) && len > 0) bytes += len;
    }
    const ready =
      keys.some((req) => req.url.includes('busytex.wasm')) &&
      keys.some((req) => req.url.includes('texlive-basic.data'));
    return { files: keys.length, bytes, ready };
  } catch {
    return { files: 0, bytes: 0, ready: false };
  }
}

export async function clearWasmCache() {
  if (typeof caches !== 'undefined') {
    await caches.delete(BUSYTEX_CACHE_NAME);
  }
  if (workerInstance) {
    workerInstance.terminate();
    workerInstance = null;
  }
  emitProgress({ stage: 'idle', detail: 'Cache cleared', percent: 0 });
}

/**
 * Compile a project using real BusyTeX WebAssembly (pdfLaTeX + bibtex8) lazily inside a Web Worker.
 * Automatically injects \usepackage[T1]{fontenc}, \usepackage{lmodern}, and missing resume .sty shims
 * into virtual MEMFS without touching the user's editor files.
 */
export async function compileWithBusytexWasm({
  project,
  mainTexPath = 'main.tex',
  source,
  onProgress,
}) {
  const unsub = onProgress ? subscribeCompileProgress(onProgress) : () => {};
  const worker = getWorker();
  const id = ++requestCounter;
  const startedAt = performance.now();

  const files = buildBusytexFiles(project, mainTexPath, source);
  const hasBib = (project?.files || []).some((f) => f.path.toLowerCase().endsWith('.bib')) &&
    /\\bibliography|\\printbibliography|\\cite/.test(source || '');

  try {
    const response = await new Promise((resolve, reject) => {
      activeReject = reject;

      const handleMessage = (event) => {
        const msg = event.data;
        if (!msg || msg.id !== id) return;
        if (msg.type === 'compileResult' || msg.type === 'compileError') {
          worker.removeEventListener('message', handleMessage);
          worker.removeEventListener('error', handleError);
          activeReject = null;
          if (msg.type === 'compileError') {
            reject(new Error(msg.error || 'WASM compilation error'));
          } else {
            resolve(msg);
          }
        }
      };

      const handleError = (err) => {
        worker.removeEventListener('message', handleMessage);
        worker.removeEventListener('error', handleError);
        activeReject = null;
        reject(new Error(err?.message || 'Web Worker crashed during LaTeX compile.'));
      };

      worker.addEventListener('message', handleMessage);
      worker.addEventListener('error', handleError);

      worker.postMessage({
        id,
        action: 'compile',
        payload: {
          files,
          mainTexPath,
          bibtex: hasBib ? true : false,
          rerun: true,
        },
      });
    });

    const parsedEntries = parseLatexLog(response.log, source);
    const pdfBlob = response.pdf
      ? new Blob([response.pdf], { type: 'application/pdf' })
      : null;

    const totalMs = Math.max(1, Math.round(performance.now() - startedAt));

    return {
      ok: Boolean(response.ok && pdfBlob),
      exitCode: response.exitCode,
      blob: pdfBlob,
      sizeBytes: pdfBlob ? pdfBlob.size : 0,
      durationMs: response.durationMs || totalMs,
      engine: response.engine || 'BusyTeX WASM (pdfLaTeX)',
      mode: 'wasm',
      rawLog: response.log || '',
      entries: parsedEntries,
    };
  } finally {
    unsub();
  }
}
