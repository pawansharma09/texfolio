/* eslint-disable no-restricted-globals */
/**
 * TeXFolio BusyTeX WebAssembly Host Worker (Classic Worker)
 *
 * - Lazily fetches TeX Live WASM assets ONLY when user triggers Compile PDF / Ctrl+Enter.
 * - Tries primary mirror (TeXlyre BusyTeX / TeX Live 2026) and falls back to BusyTeX GH Pages.
 * - Caches all fetched assets in the browser Cache API (`texfolio-busytex-v1`).
 * - Streams real byte-level download progress back to the main thread.
 * - Passes cached Blob URLs directly into BusytexPipeline (zero double downloads).
 */

const CACHE_NAME = 'texfolio-busytex-v1';

const MIRRORS = [
  {
    id: 'texlyre-tl2026',
    label: 'TeXlyre BusyTeX (TeX Live 2026)',
    baseUrl: 'https://texlyre.github.io/texlyre-busytex/core/busytex',
  },
  {
    id: 'busytex-ghpages',
    label: 'BusyTeX CDN Fallback',
    baseUrl: 'https://busytex.github.io/dist',
  },
];

let pipeline = null;
let initializedMirror = null;
let createdBlobUrls = [];
let busytexJsText = '';
let texliveBasicJsText = '';

function postProgress(stage, detail, extra = {}) {
  self.postMessage({ type: 'progress', stage, detail, ...extra });
}

async function openAssetCache() {
  if (typeof caches === 'undefined') return null;
  try {
    return await caches.open(CACHE_NAME);
  } catch {
    return null;
  }
}

async function fetchWithCacheAndProgress(url, mimeType, label, onBytes) {
  const cache = await openAssetCache();

  if (cache) {
    const cached = await cache.match(url);
    if (cached && cached.ok) {
      const buf = await cached.arrayBuffer();
      onBytes?.(buf.byteLength, buf.byteLength, true);
      return { buffer: buf, cached: true };
    }
  }

  const res = await fetch(url, { mode: 'cors' });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${label}`);
  }

  const isCompressed = Boolean(res.headers.get('content-encoding'));
  const totalHeader = isCompressed ? 0 : parseInt(res.headers.get('content-length') || '0', 10);
  const total = Number.isFinite(totalHeader) && totalHeader > 0 ? totalHeader : 0;

  if (!res.body || !res.body.getReader) {
    const buf = await res.arrayBuffer();
    onBytes?.(buf.byteLength, buf.byteLength, false);
    if (cache) {
      await cache.put(
        url,
        new Response(buf.slice(0), {
          headers: { 'Content-Type': mimeType, 'Content-Length': String(buf.byteLength) },
        })
      );
    }
    return { buffer: buf, cached: false };
  }

  const reader = res.body.getReader();
  const chunks = [];
  let loaded = 0;
  let lastEmit = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    const now = Date.now();
    if (now - lastEmit > 100 || (total && loaded >= total)) {
      lastEmit = now;
      onBytes?.(loaded, total || loaded, false);
    }
  }

  const merged = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  const finalBuffer = merged.buffer;
  if (cache) {
    try {
      await cache.put(
        url,
        new Response(finalBuffer.slice(0), {
          headers: { 'Content-Type': mimeType, 'Content-Length': String(finalBuffer.byteLength) },
        })
      );
    } catch {
      // Cache quota exceeded — still succeed using in-memory buffer
    }
  }

  return { buffer: finalBuffer, cached: false };
}

function makeBlobUrl(buffer, mimeType) {
  const url = URL.createObjectURL(new Blob([buffer], { type: mimeType }));
  createdBlobUrls.push(url);
  return url;
}

async function ensureEngineInitialized() {
  if (pipeline) return initializedMirror;

  let lastErr = null;

  for (const mirror of MIRRORS) {
    try {
      postProgress('loading', `Loading engine from ${mirror.label}…`, {
        mirror: mirror.id,
        percent: 5,
      });

      const base = mirror.baseUrl;

      // 1. Fetch tiny runtime scripts first
      const [pipeRes, engineJsRes, pkgJsRes] = await Promise.all([
        fetchWithCacheAndProgress(
          `${base}/busytex_pipeline.js`,
          'application/javascript',
          'busytex_pipeline.js'
        ),
        fetchWithCacheAndProgress(
          `${base}/busytex.js`,
          'application/javascript',
          'busytex.js'
        ),
        fetchWithCacheAndProgress(
          `${base}/texlive-basic.js`,
          'application/javascript',
          'texlive-basic.js'
        ),
      ]);

      const decoder = new TextDecoder();
      const pipelineJsText = decoder.decode(pipeRes.buffer);
      busytexJsText = decoder.decode(engineJsRes.buffer);
      texliveBasicJsText = decoder.decode(pkgJsRes.buffer);

      const allScriptsCached = pipeRes.cached && engineJsRes.cached && pkgJsRes.cached;

      // 2. Fetch WASM binary (~28–31 MB) & texlive-basic.data (~72–88 MB) with combined monotonic progress
      let wasmLoaded = 0;
      let wasmTotal = 32507525;
      let dataLoaded = 0;
      let dataTotal = 92788392;
      let wasmCached = false;
      let dataCached = false;

      const emitFetchProgress = () => {
        const effectiveWasmTotal = Math.max(wasmTotal, wasmLoaded);
        const effectiveDataTotal = Math.max(dataTotal, dataLoaded);
        const total = Math.max(1, effectiveWasmTotal + effectiveDataTotal);
        const loaded = wasmLoaded + dataLoaded;
        const pct = Math.min(96, Math.max(8, Math.round((loaded / total) * 100)));
        const bothCached = wasmCached && dataCached;
        const mbLoaded = (loaded / (1024 * 1024)).toFixed(1);
        const mbTotal = (total / (1024 * 1024)).toFixed(1);
        postProgress(
          bothCached ? 'loading' : 'fetching',
          bothCached
            ? 'Loading cached TeX Live WASM…'
            : `Fetching packages (${mbLoaded} / ${mbTotal} MB)`,
          {
            mirror: mirror.id,
            percent: pct,
            loadedBytes: loaded,
            totalBytes: total,
            cached: bothCached && allScriptsCached,
          }
        );
      };

      emitFetchProgress();

      const [wasmRes, dataRes] = await Promise.all([
        fetchWithCacheAndProgress(
          `${base}/busytex.wasm`,
          'application/wasm',
          'busytex.wasm',
          (l, t, isCached) => {
            wasmLoaded = l;
            if (t > 0) wasmTotal = Math.max(wasmTotal, t);
            wasmCached = isCached;
            emitFetchProgress();
          }
        ),
        fetchWithCacheAndProgress(
          `${base}/texlive-basic.data`,
          'application/octet-stream',
          'texlive-basic.data',
          (l, t, isCached) => {
            dataLoaded = l;
            if (t > 0) dataTotal = Math.max(dataTotal, t);
            dataCached = isCached;
            emitFetchProgress();
          }
        ),
      ]);

      postProgress('loading', 'Initializing WebAssembly TeX engine…', {
        mirror: mirror.id,
        percent: 98,
        cached: wasmRes.cached && dataRes.cached && allScriptsCached,
      });

      const wasmBlobUrl = makeBlobUrl(wasmRes.buffer, 'application/wasm');
      const dataBlobUrl = makeBlobUrl(dataRes.buffer, 'application/octet-stream');
      const busytexJsUrl = makeBlobUrl(engineJsRes.buffer, 'application/javascript');
      const texliveJsUrl = makeBlobUrl(pkgJsRes.buffer, 'application/javascript');

      // Evaluate BusytexPipeline in worker scope
      const pipeBlobUrl = makeBlobUrl(new TextEncoder().encode(pipelineJsText), 'application/javascript');
      self.importScripts(pipeBlobUrl);

      if (typeof self.BusytexPipeline === 'undefined') {
        throw new Error('BusytexPipeline failed to expose global class.');
      }

      // Override locateFile so Emscripten loads texlive-basic.data straight from our cached Blob URL!
      self.BusytexPipeline.locateFile = function locateCachedFile(fileName) {
        if (fileName && fileName.endsWith('texlive-basic.data')) {
          return dataBlobUrl;
        }
        return fileName;
      };

      // Also ensure the WASM script loader handles blob URLs smoothly
      const loader = (scriptUrl) => {
        self.importScripts(scriptUrl);
        return Promise.resolve();
      };

      let initResolve;
      const initDone = new Promise((resolve) => {
        initResolve = resolve;
      });

      pipeline = new self.BusytexPipeline(
        busytexJsUrl,
        wasmBlobUrl,
        [texliveJsUrl],
        [texliveJsUrl],
        [],
        (msg) => {
          self.postMessage({ type: 'stdout', message: String(msg || '') });
        },
        (versions) => {
          initResolve(versions);
        },
        true, // preload Module immediately
        loader
      );

      // Guard against Emscripten expecting globalModule to locate texlive-basic.data
      if (pipeline.Module) {
        await pipeline.Module;
      }
      await Promise.race([
        initDone,
        new Promise((resolve) => setTimeout(resolve, 60000)),
      ]);

      // Note: suppress unused var warnings in linters
      void busytexJsText;
      void texliveBasicJsText;

      initializedMirror = mirror;
      return mirror;
    } catch (err) {
      lastErr = err;
      pipeline = null;
      for (const u of createdBlobUrls) {
        try {
          URL.revokeObjectURL(u);
        } catch {
          // ignore
        }
      }
      createdBlobUrls = [];
    }
  }

  throw lastErr || new Error('All BusyTeX WASM CDN mirrors failed.');
}

self.onmessage = async (event) => {
  const { id, action, payload } = event.data || {};

  if (action === 'clearCache') {
    try {
      if (typeof caches !== 'undefined') {
        await caches.delete(CACHE_NAME);
      }
      self.postMessage({ type: 'cacheCleared', id, ok: true });
    } catch (err) {
      self.postMessage({ type: 'cacheCleared', id, ok: false, error: String(err) });
    }
    return;
  }

  if (action === 'compile') {
    const startMs = Date.now();
    try {
      const mirror = await ensureEngineInitialized();

      postProgress('compiling', 'Compiling LaTeX with pdfLaTeX (WASM)…', {
        mirror: mirror?.id,
        percent: 100,
      });

      const { files, mainTexPath, bibtex, rerun } = payload;

      const result = await pipeline.compile(
        files,
        mainTexPath,
        bibtex ?? null,
        false, // bibtex8 (no heavy biber wasm needed)
        false, // makeindex off for resumes
        rerun ?? true,
        'silent',
        'pdftex_bibtex8',
        [],
        '',
        false
      );

      const durationMs = Date.now() - startMs;
      const pdfBytes = result?.pdf instanceof Uint8Array ? result.pdf : new Uint8Array(result?.pdf || []);

      self.postMessage(
        {
          type: 'compileResult',
          id,
          ok: result?.exit_code === 0 && pdfBytes.byteLength > 0,
          exitCode: result?.exit_code ?? -1,
          pdf: pdfBytes.byteLength > 0 ? pdfBytes.buffer : null,
          log: result?.log || '',
          durationMs,
          engine: mirror?.label || 'BusyTeX WASM',
        },
        pdfBytes.byteLength > 0 ? [pdfBytes.buffer] : []
      );
    } catch (err) {
      self.postMessage({
        type: 'compileError',
        id,
        error: err?.message || String(err),
        durationMs: Date.now() - startMs,
      });
    }
  }
};
