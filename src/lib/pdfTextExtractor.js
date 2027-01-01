import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/**
 * Extracts readable plain text from an uploaded resume PDF entirely client-side
 * using pdfjs-dist so no raw PDF binary ever needs to leave the browser.
 */
export async function extractTextFromPdfFile(file) {
  if (!file) throw new Error('No PDF file provided.');
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdfDoc = await loadingTask.promise;

  try {
    const pages = [];
    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum += 1) {
      const page = await pdfDoc.getPage(pageNum);
      const content = await page.getTextContent();

      // Reconstruct rough line breaks based on Y coordinate deltas
      let lastY = null;
      const lines = [];
      let currentLine = '';

      for (const item of content.items || []) {
        if (!('str' in item)) continue;
        const y = Math.round(item.transform?.[5] ?? 0);
        if (lastY !== null && Math.abs(y - lastY) > 4) {
          if (currentLine.trim()) lines.push(currentLine.trim());
          currentLine = item.str;
        } else {
          currentLine += (currentLine && !currentLine.endsWith(' ') ? ' ' : '') + item.str;
        }
        lastY = y;
      }
      if (currentLine.trim()) lines.push(currentLine.trim());
      pages.push(lines.join('\n'));
    }

    const combined = pages.join('\n\n').trim();
    if (!combined) {
      throw new Error('Could not extract text from this PDF (it may be a scanned image PDF). Paste your resume text instead.');
    }
    return { text: combined, pageCount: pdfDoc.numPages };
  } finally {
    loadingTask.destroy?.();
    pdfDoc.destroy?.();
  }
}
