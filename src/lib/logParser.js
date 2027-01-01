/**
 * Parses real pdfLaTeX / XeLaTeX / LuaLaTeX compile logs into structured
 * errors and warnings with exact line numbers and offending source snippets.
 */

function grabSnippet(sourceLines, lineNum) {
  if (!lineNum || lineNum < 1 || !sourceLines.length) return '';
  const idx = Math.min(sourceLines.length - 1, Math.max(0, lineNum - 1));
  return (sourceLines[idx] || '').trim().slice(0, 140);
}

export function parseLatexLog(rawLog = '', source = '') {
  if (!rawLog || typeof rawLog !== 'string') return [];

  // Extract the actual pdfLaTeX LOG section if BusyTeX wrapped stdout/stderr/log
  let logText = rawLog;
  const logSections = [...rawLog.matchAll(/LOG:\n([\s\S]*?)\n==/g)];
  if (logSections.length > 0) {
    // Prefer the last non-empty LOG section (final TeX pass)
    for (let i = logSections.length - 1; i >= 0; i -= 1) {
      if (logSections[i][1].trim().length > 0) {
        logText = logSections[i][1];
        break;
      }
    }
  }

  const lines = logText.split(/\r?\n/);
  const sourceLines = (source || '').split(/\r?\n/);
  const entries = [];
  const seen = new Set();

  const push = (entry) => {
    const key = `${entry.severity}:${entry.line || 0}:${entry.message.slice(0, 80)}`;
    if (seen.has(key)) return;
    seen.add(key);
    entries.push({
      id: `log_${entries.length + 1}`,
      ...entry,
      snippet: entry.snippet || grabSnippet(sourceLines, entry.line),
    });
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    // 1. Fatal/standard TeX errors starting with "! "
    if (line.startsWith('! ')) {
      const errorHeader = line.slice(2).trim();
      let detail = '';
      let lineNum = null;
      const contextLines = [line];

      for (let j = i + 1; j < Math.min(lines.length, i + 12); j += 1) {
        const next = lines[j];
        contextLines.push(next);

        const lineMatch = next.match(/^l\.(\d+)\s*(.*)$/);
        if (lineMatch) {
          lineNum = parseInt(lineMatch[1], 10);
          detail = lineMatch[2].trim();
          break;
        }
        if (next.startsWith('!') && j > i + 1) break;
        if (!detail && next.trim() && !next.startsWith('Type ') && !next.startsWith('See ')) {
          detail = next.trim();
        }
      }

      push({
        severity: 'error',
        kind: errorHeader.includes('Undefined control sequence')
          ? 'undefined_command'
          : errorHeader.includes('Emergency stop')
          ? 'fatal'
          : errorHeader.includes('File') && errorHeader.includes('not found')
          ? 'missing_file'
          : 'tex_error',
        line: lineNum || 1,
        title: errorHeader.replace(/\.$/, ''),
        message: detail ? `${errorHeader} (${detail.slice(0, 90)})` : errorHeader,
        raw: contextLines.join('\n'),
      });
      continue;
    }

    // 2. File-line-error style: ./main.tex:42: Undefined control sequence
    const fleMatch = line.match(/(?:\.\/)?([^:\s]+\.tex):(\d+):\s*(.+)$/);
    if (fleMatch) {
      push({
        severity: 'error',
        kind: 'tex_error',
        line: parseInt(fleMatch[2], 10),
        title: fleMatch[3].trim(),
        message: fleMatch[3].trim(),
        raw: line,
      });
      continue;
    }

    // 3. LaTeX / Package Warnings
    const warnMatch = line.match(/^(LaTeX|Package\s+\S+|Class\s+\S+)\s+Warning:\s*(.+)$/);
    if (warnMatch) {
      let msg = warnMatch[2].trim();
      let j = i + 1;
      while (j < Math.min(lines.length, i + 4) && lines[j].trim() && !/^(LaTeX|Package|Overfull|Underfull|!)/.test(lines[j])) {
        msg += ' ' + lines[j].trim();
        j += 1;
      }
      const lm = msg.match(/on input line (\d+)/i);
      push({
        severity: 'warn',
        kind: 'warning',
        line: lm ? parseInt(lm[1], 10) : null,
        title: `${warnMatch[1]} Warning`,
        message: msg.replace(/\s+/g, ' ').trim(),
        raw: msg,
      });
      continue;
    }

    // 4. Overfull / Underfull \hbox or \vbox
    const boxMatch = line.match(/^(Overfull|Underfull)\s+\\([hv]box)\s*\(([^)]+)\)\s+.*?(?:at lines?\s+(\d+)(?:--(\d+))?|detected at line (\d+))/i);
    if (boxMatch) {
      const startLine = parseInt(boxMatch[4] || boxMatch[6], 10);
      const endLine = boxMatch[5] ? parseInt(boxMatch[5], 10) : startLine;
      push({
        severity: 'warn',
        kind: 'layout',
        line: Number.isNaN(startLine) ? null : startLine,
        endLine: Number.isNaN(endLine) ? null : endLine,
        title: `${boxMatch[1]} \\${boxMatch[2]}`,
        message: `${boxMatch[1]} \\${boxMatch[2]} (${boxMatch[3]})`,
        raw: line,
      });
      continue;
    }

    // 5. Missing character warnings
    const missCharMatch = line.match(/^Missing character:\s*(.+)$/);
    if (missCharMatch) {
      push({
        severity: 'warn',
        kind: 'font',
        line: null,
        title: 'Missing character',
        message: missCharMatch[1].trim(),
        raw: line,
      });
    }
  }

  return entries;
}
