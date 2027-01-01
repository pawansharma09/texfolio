import JSZip from 'jszip';
import {
  arrayBufferToDataUrl,
  dataUrlToUint8Array,
  downloadBlob,
  getFileCategory,
  guessMimeType,
  sanitizeFilePath,
  slugify,
} from './utils';

export async function exportProjectToZip(project) {
  const zip = new JSZip();

  for (const file of project.files || []) {
    const safePath = sanitizeFilePath(file.path);
    if (!safePath) continue;

    if (file.kind === 'image' && typeof file.content === 'string' && file.content.startsWith('data:')) {
      zip.file(safePath, dataUrlToUint8Array(file.content), { binary: true });
    } else {
      zip.file(safePath, file.content || '');
    }
  }

  zip.file(
    'texfolio.project.json',
    JSON.stringify(
      {
        name: project.name,
        mainFile: project.mainFile,
        paperSize: project.paperSize,
        templateId: project.templateId,
        exportedAt: new Date().toISOString(),
      },
      null,
      2
    )
  );

  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  const filename = `${slugify(project.name)}.zip`;
  downloadBlob(blob, filename);
  return { filename, size: blob.size };
}

export async function importProjectFromZip(fileObj) {
  const zip = await JSZip.loadAsync(fileObj);
  const files = [];
  let meta = null;

  const entries = Object.values(zip.files).filter((entry) => !entry.dir);

  // If the zip has a single top-level wrapper folder, strip it cleanly
  const paths = entries
    .map((e) => sanitizeFilePath(e.name))
    .filter((p) => p && !p.startsWith('__MACOSX/') && !p.endsWith('.DS_Store'));

  let commonPrefix = '';
  if (paths.length > 0 && paths.every((p) => p.includes('/'))) {
    const firstRoot = paths[0].split('/')[0] + '/';
    if (paths.every((p) => p.startsWith(firstRoot))) {
      commonPrefix = firstRoot;
    }
  }

  for (const entry of entries) {
    let cleanPath = sanitizeFilePath(entry.name);
    if (!cleanPath || cleanPath.startsWith('__MACOSX/') || cleanPath.endsWith('.DS_Store')) {
      continue;
    }
    if (commonPrefix && cleanPath.startsWith(commonPrefix)) {
      cleanPath = cleanPath.slice(commonPrefix.length);
    }
    if (!cleanPath) continue;

    if (cleanPath === 'texfolio.project.json') {
      try {
        const raw = await entry.async('string');
        meta = JSON.parse(raw);
      } catch {
        meta = null;
      }
      continue;
    }

    const category = getFileCategory(cleanPath);
    if (category === 'image') {
      const buffer = await entry.async('arraybuffer');
      const mimeType = guessMimeType(cleanPath);
      files.push({
        path: cleanPath,
        kind: 'image',
        mimeType,
        content: arrayBufferToDataUrl(buffer, mimeType),
      });
    } else if (['tex', 'bib', 'sty', 'other'].includes(category)) {
      // Skip obvious binary junk files
      if (/\.(pdf|aux|log|out|fls|fdb_latexmk|synctex|zip|exe)$/i.test(cleanPath)) {
        continue;
      }
      const content = await entry.async('string');
      files.push({
        path: cleanPath,
        kind: 'text',
        mimeType: guessMimeType(cleanPath),
        content,
      });
    }
  }

  if (files.length === 0) {
    throw new Error('No supported LaTeX, BibTeX, style, or image files found in the zip archive.');
  }

  const baseName = fileObj.name.replace(/\.zip$/i, '').replace(/[-_]+/g, ' ');
  return {
    name: meta?.name || baseName || 'Imported Project',
    mainFile: meta?.mainFile || null,
    paperSize: meta?.paperSize || 'letter',
    templateId: meta?.templateId || 'custom',
    files,
  };
}
