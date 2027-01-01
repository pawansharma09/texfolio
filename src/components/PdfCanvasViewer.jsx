import { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { FileText, Loader2 } from 'lucide-react';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function PdfPageCanvas({ pdfDoc, pageNumber, scale, onPageRef }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    let renderTask = null;

    (async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale });
        const scaledViewport = page.getViewport({ scale: scale * dpr });

        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        canvas.width = Math.floor(scaledViewport.width);
        canvas.height = Math.floor(scaledViewport.height);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        renderTask = page.render({
          canvasContext: ctx,
          viewport: scaledViewport,
        });
        await renderTask.promise;
      } catch (err) {
        if (err?.name !== 'RenderingCancelledException') {
          console.error('PDF page render error:', err);
        }
      }
    })();

    return () => {
      cancelled = true;
      renderTask?.cancel?.();
    };
  }, [pdfDoc, pageNumber, scale]);

  return (
    <div
      ref={onPageRef}
      data-page={pageNumber}
      className="relative bg-white shadow-xl shadow-slate-950/35 ring-1 ring-slate-900/10 rounded-[2px] overflow-hidden shrink-0"
    >
      <canvas ref={canvasRef} className="block" />
    </div>
  );
}

function PdfThumbnail({ pdfDoc, pageNumber, active, onClick }) {
  const thumbRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    let renderTask = null;

    (async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const baseViewport = page.getViewport({ scale: 1 });
        const thumbScale = 64 / baseViewport.width;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: thumbScale });
        const scaled = page.getViewport({ scale: thumbScale * dpr });

        const canvas = thumbRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        canvas.width = Math.floor(scaled.width);
        canvas.height = Math.floor(scaled.height);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        renderTask = page.render({ canvasContext: ctx, viewport: scaled });
        await renderTask.promise;
      } catch {
        // ignore thumbnail cancellation
      }
    })();

    return () => {
      cancelled = true;
      renderTask?.cancel?.();
    };
  }, [pdfDoc, pageNumber]);

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex flex-col items-center gap-1 p-1.5 rounded-lg border transition-all ${
        active
          ? 'border-emerald-500 bg-emerald-500/10 shadow-sm'
          : 'border-transparent hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
      }`}
      title={`Jump to page ${pageNumber}`}
    >
      <div className="bg-white shadow-sm ring-1 ring-slate-900/10 rounded-[1px] overflow-hidden">
        <canvas ref={thumbRef} className="block" />
      </div>
      <span
        className={`text-[10px] font-mono leading-none ${
          active ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-slate-500 dark:text-slate-400'
        }`}
      >
        {pageNumber}
      </span>
    </button>
  );
}

export default function PdfCanvasViewer({
  blob,
  zoom = 0.62,
  showThumbnails = false,
  onPageCountChange,
  onActivePageChange,
}) {
  const [pdfDoc, setPdfDoc] = useState(null);
  const [pageCount, setPageCount] = useState(0);
  const [activePage, setActivePage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const scrollContainerRef = useRef(null);
  const pageRefs = useRef(new Map());

  useEffect(() => {
    if (!blob) {
      setPdfDoc(null);
      setPageCount(0);
      setActivePage(1);
      return;
    }

    let cancelled = false;
    let activeTask = null;
    let loadedDoc = null;

    setLoading(true);
    setError('');

    (async () => {
      try {
        const buffer = await blob.arrayBuffer();
        if (cancelled) return;
        activeTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
        loadedDoc = await activeTask.promise;
        if (cancelled) {
          loadedDoc.destroy();
          return;
        }
        setPdfDoc(loadedDoc);
        setPageCount(loadedDoc.numPages);
        setActivePage(1);
        onPageCountChange?.(loadedDoc.numPages);
        onActivePageChange?.(1);
      } catch (err) {
        if (!cancelled) {
          console.error('PDF load error:', err);
          setError('Could not render PDF preview inline. Use Download PDF or Open tab.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      activeTask?.destroy?.();
      loadedDoc?.destroy?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blob]);

  // Track active page while scrolling
  useEffect(() => {
    const scroller = scrollContainerRef.current;
    if (!scroller || pageCount <= 1) return;

    const onScroll = () => {
      const containerRect = scroller.getBoundingClientRect();
      const midY = containerRect.top + containerRect.height * 0.35;
      let closest = 1;
      let minDist = Infinity;

      for (const [pageNum, el] of pageRefs.current.entries()) {
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        const dist = Math.abs(rect.top - midY);
        if (rect.top <= midY && rect.bottom >= midY) {
          closest = pageNum;
          break;
        }
        if (dist < minDist) {
          minDist = dist;
          closest = pageNum;
        }
      }
      setActivePage(closest);
      onActivePageChange?.(closest);
    };

    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => scroller.removeEventListener('scroll', onScroll);
  }, [pageCount, onActivePageChange]);

  const scrollToPage = (pageNum) => {
    const el = pageRefs.current.get(pageNum);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setActivePage(pageNum);
      onActivePageChange?.(pageNum);
    }
  };

  // Convert preview CSS scale (816px @ 96dpi) to PDF.js scale (612pt @ 72dpi)
  const pdfScale = Number((zoom * (96 / 72)).toFixed(3));

  if (loading && !pdfDoc) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-2 text-slate-500 dark:text-slate-400 text-xs">
        <Loader2 className="w-5 h-5 animate-spin text-emerald-500" />
        Rendering PDF pages…
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-6 text-center gap-2">
        <FileText className="w-8 h-8 text-slate-400" />
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs">{error}</p>
      </div>
    );
  }

  if (!pdfDoc) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-6 text-center gap-2">
        <FileText className="w-8 h-8 text-slate-400" />
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Click <strong>Compile PDF</strong> or press <kbd className="px-1.5 py-0.5 rounded bg-slate-300/70 dark:bg-slate-800 font-mono text-[10px]">Ctrl+Enter</kbd> to compile.
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 overflow-hidden">
      {showThumbnails && (
        <aside className="w-24 shrink-0 h-full overflow-y-auto border-r border-slate-300/70 dark:border-slate-800 bg-slate-100/90 dark:bg-slate-950/70 p-2 flex flex-col items-center gap-2 no-print">
          <span className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-400">
            Pages
          </span>
          {Array.from({ length: pageCount }).map((_, idx) => (
            <PdfThumbnail
              key={idx}
              pdfDoc={pdfDoc}
              pageNumber={idx + 1}
              active={activePage === idx + 1}
              onClick={() => scrollToPage(idx + 1)}
            />
          ))}
        </aside>
      )}

      <div
        ref={scrollContainerRef}
        className="flex-1 min-w-0 h-full overflow-auto flex flex-col items-center gap-5 py-5 px-4"
      >
        {Array.from({ length: pageCount }).map((_, idx) => (
          <div key={idx} className="flex flex-col items-center gap-1.5">
            <PdfPageCanvas
              pdfDoc={pdfDoc}
              pageNumber={idx + 1}
              scale={pdfScale}
              onPageRef={(el) => {
                if (el) pageRefs.current.set(idx + 1, el);
                else pageRefs.current.delete(idx + 1);
              }}
            />
            {pageCount > 1 && (
              <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                Page {idx + 1} / {pageCount}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
