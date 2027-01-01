import { diffLines } from 'diff';

function splitLinesPreserve(value = '') {
  if (!value) return [];
  const raw = value.split('\n');
  if (raw[raw.length - 1] === '') raw.pop();
  return raw;
}

/**
 * Compute structured line-by-line diff rows for the Version History drawer.
 */
export function computeLineDiff(oldText = '', newText = '') {
  const parts = diffLines(oldText || '', newText || '');
  const rows = [];
  let oldLine = 1;
  let newLine = 1;
  let added = 0;
  let removed = 0;

  for (const part of parts) {
    const lines = splitLinesPreserve(part.value);
    for (const text of lines) {
      if (part.added) {
        rows.push({ type: 'add', oldLine: null, newLine: newLine++, text });
        added += 1;
      } else if (part.removed) {
        rows.push({ type: 'remove', oldLine: oldLine++, newLine: null, text });
        removed += 1;
      } else {
        rows.push({ type: 'context', oldLine: oldLine++, newLine: newLine++, text });
      }
    }
  }

  return { rows, added, removed };
}

/**
 * Compute interactive Track Changes hunks comparing an accepted baseline to current text.
 * Supports Accept (apply hunk into baseline) and Reject (revert hunk in current).
 */
export function computeChangeHunks(baseline = '', current = '') {
  const parts = diffLines(baseline || '', current || '');
  const hunks = [];
  const baseLines = [];
  const curLines = [];
  let added = 0;
  let removed = 0;
  let i = 0;

  while (i < parts.length) {
    const part = parts[i];

    if (!part.added && !part.removed) {
      const lines = splitLinesPreserve(part.value);
      baseLines.push(...lines);
      curLines.push(...lines);
      i += 1;
      continue;
    }

    const oldLines = [];
    const newLines = [];
    const baseStart = baseLines.length;
    const curStart = curLines.length;

    while (i < parts.length && (parts[i].added || parts[i].removed)) {
      const pLines = splitLinesPreserve(parts[i].value);
      if (parts[i].removed) {
        oldLines.push(...pLines);
        baseLines.push(...pLines);
        removed += pLines.length;
      } else if (parts[i].added) {
        newLines.push(...pLines);
        curLines.push(...pLines);
        added += pLines.length;
      }
      i += 1;
    }

    const kind =
      oldLines.length > 0 && newLines.length > 0
        ? 'replace'
        : newLines.length > 0
        ? 'insert'
        : 'delete';

    hunks.push({
      id: `hunk_${hunks.length + 1}_${baseStart}_${curStart}`,
      kind,
      oldLines,
      newLines,
      baseStart,
      baseEnd: baseStart + oldLines.length,
      curStart,
      curEnd: curStart + newLines.length,
      displayLine: curStart + 1,
    });
  }

  return { hunks, added, removed };
}

/** Accept a single hunk: merge it into baseline */
export function acceptHunk(baseline = '', current = '', hunkId) {
  const { hunks } = computeChangeHunks(baseline, current);
  const hunk = hunks.find((h) => h.id === hunkId);
  if (!hunk) return baseline;

  const baseLines = baseline === '' ? [] : baseline.split('\n');
  const hadTrailingNewline = baseline.endsWith('\n');
  if (hadTrailingNewline && baseLines[baseLines.length - 1] === '') baseLines.pop();

  baseLines.splice(hunk.baseStart, hunk.oldLines.length, ...hunk.newLines);
  return baseLines.join('\n') + (current.endsWith('\n') || hadTrailingNewline ? '\n' : '');
}

/** Reject a single hunk: revert it inside current text */
export function rejectHunk(baseline = '', current = '', hunkId) {
  const { hunks } = computeChangeHunks(baseline, current);
  const hunk = hunks.find((h) => h.id === hunkId);
  if (!hunk) return current;

  const curLines = current === '' ? [] : current.split('\n');
  const hadTrailingNewline = current.endsWith('\n');
  if (hadTrailingNewline && curLines[curLines.length - 1] === '') curLines.pop();

  curLines.splice(hunk.curStart, hunk.newLines.length, ...hunk.oldLines);
  return curLines.join('\n') + (baseline.endsWith('\n') || hadTrailingNewline ? '\n' : '');
}
