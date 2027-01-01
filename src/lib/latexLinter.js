/**
 * Real-time LaTeX linter & structural validator.
 * Produces line/column diagnostics for CodeMirror gutter & compile logs.
 */

function stripComment(line) {
  let out = '';
  for (let i = 0; i < line.length; i += 1) {
    if (line[i] === '%' && (i === 0 || line[i - 1] !== '\\')) {
      break;
    }
    out += line[i];
  }
  return out;
}

export function lintLatex(source = '', filePaths = []) {
  const diagnostics = [];
  const lines = source.split('\n');
  const envStack = [];
  const braceStack = [];
  let hasDocumentClass = false;
  let hasBeginDoc = false;
  let hasEndDoc = false;
  let hasGlyphToUnicode = false;
  let hasPdfGenToUnicode = false;

  const lowerFiles = new Set(filePaths.map((p) => p.toLowerCase()));
  const lineStarts = [];
  let cursor = 0;

  for (let i = 0; i < lines.length; i += 1) {
    lineStarts.push(cursor);
    cursor += lines[i].length + 1;
  }

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx += 1) {
    const rawLine = lines[lineIdx];
    const line = stripComment(rawLine);
    const lineNum = lineIdx + 1;
    const baseOffset = lineStarts[lineIdx];

    if (/\\documentclass\b/.test(line)) hasDocumentClass = true;
    if (/\\begin\{document\}/.test(line)) hasBeginDoc = true;
    if (/\\end\{document\}/.test(line)) hasEndDoc = true;
    if (/\\input\{glyphtounicode(?:\.tex)?\}/.test(line)) hasGlyphToUnicode = true;
    if (/\\pdfgentounicode\s*=\s*1/.test(line)) hasPdfGenToUnicode = true;

    // Check unescaped special characters outside math mode
    const noMath = line.replace(/\$\$[\s\S]*?\$\$/g, '').replace(/\$[^$]*\$/g, '');
    const badPercent = noMath.match(/(?<!\\)%/);
    if (badPercent) {
      // already stripped above
    }

    // Track braces (ignoring escaped \{ and \})
    for (let col = 0; col < line.length; col += 1) {
      const ch = line[col];
      const prev = col > 0 ? line[col - 1] : '';
      const escaped = prev === '\\' && (col < 2 || line[col - 2] !== '\\');
      if (escaped) continue;

      if (ch === '{') {
        braceStack.push({ line: lineNum, col: col + 1, from: baseOffset + col });
      } else if (ch === '}') {
        if (braceStack.length === 0) {
          diagnostics.push({
            severity: 'error',
            line: lineNum,
            col: col + 1,
            from: baseOffset + col,
            to: baseOffset + col + 1,
            message: 'Unexpected closing brace `}` with no matching `{`.',
          });
        } else {
          braceStack.pop();
        }
      }
    }

    // Track \begin{env} and \end{env}
    const envRegex = /\\(begin|end)\{([^}]+)\}/g;
    let m;
    while ((m = envRegex.exec(line)) !== null) {
      const action = m[1];
      const envName = m[2].trim();
      const from = baseOffset + m.index;
      const to = from + m[0].length;
      if (action === 'begin') {
        envStack.push({ envName, line: lineNum, col: m.index + 1, from, to });
      } else if (envStack.length === 0) {
        diagnostics.push({
          severity: 'error',
          line: lineNum,
          col: m.index + 1,
          from,
          to,
          message: `\\end{${envName}} has no matching \\begin{${envName}}.`,
        });
      } else {
        const top = envStack.pop();
        if (top.envName !== envName) {
          diagnostics.push({
            severity: 'error',
            line: lineNum,
            col: m.index + 1,
            from,
            to,
            message: `Mismatched environment: expected \\end{${top.envName}} (opened on line ${top.line}), found \\end{${envName}}.`,
          });
        }
      }
    }

    // Check \input{file} / \include{file} / \includegraphics{file}
    const fileRefRegex = /\\(input|include|includegraphics(?:\[[^\]]*\])?)\{([^}]+)\}/g;
    let fMatch;
    while ((fMatch = fileRefRegex.exec(line)) !== null) {
      const cmd = fMatch[1];
      const ref = fMatch[2].trim();
      if (ref === 'glyphtounicode' || ref === 'glyphtounicode.tex') continue;
      if (lowerFiles.size > 0) {
        const candidates = [ref.toLowerCase(), `${ref.toLowerCase()}.tex`];
        if (!candidates.some((c) => lowerFiles.has(c))) {
          const from = baseOffset + fMatch.index;
          diagnostics.push({
            severity: 'warning',
            line: lineNum,
            col: fMatch.index + 1,
            from,
            to: from + fMatch[0].length,
            message: `Referenced file "${ref}" (${cmd}) was not found in this project.`,
          });
        }
      }
    }

    // Check resumeSubHeadingListStart / End balance per file later, plus common typo
    if (/\\begn\{/.test(line)) {
      const idx = line.indexOf('\\begn{');
      diagnostics.push({
        severity: 'error',
        line: lineNum,
        col: idx + 1,
        from: baseOffset + idx,
        to: baseOffset + idx + 5,
        message: 'Did you mean `\\begin{...}`?',
      });
    }
  }

  // Unclosed braces
  for (const b of braceStack.slice(-6)) {
    diagnostics.push({
      severity: 'error',
      line: b.line,
      col: b.col,
      from: b.from,
      to: b.from + 1,
      message: `Unclosed opening brace \`{\` started on line ${b.line}.`,
    });
  }

  // Unclosed environments
  for (const e of envStack) {
    diagnostics.push({
      severity: 'error',
      line: e.line,
      col: e.col,
      from: e.from,
      to: e.to,
      message: `Unclosed environment \\begin{${e.envName}} opened on line ${e.line}.`,
    });
  }

  // Check list start/end macros
  const startCount = (source.match(/\\resumeSubHeadingListStart\b/g) || []).length;
  const endCount = (source.match(/\\resumeSubHeadingListEnd\b/g) || []).length;
  if (startCount !== endCount) {
    diagnostics.push({
      severity: 'warning',
      line: 1,
      col: 1,
      from: 0,
      to: Math.min(source.length, 1),
      message: `Unbalanced \\resumeSubHeadingListStart (${startCount}) vs \\resumeSubHeadingListEnd (${endCount}).`,
    });
  }

  const itemStart = (source.match(/\\resumeItemListStart\b/g) || []).length;
  const itemEnd = (source.match(/\\resumeItemListEnd\b/g) || []).length;
  if (itemStart !== itemEnd) {
    diagnostics.push({
      severity: 'warning',
      line: 1,
      col: 1,
      from: 0,
      to: Math.min(source.length, 1),
      message: `Unbalanced \\resumeItemListStart (${itemStart}) vs \\resumeItemListEnd (${itemEnd}).`,
    });
  }

  // Full document checks (only if document looks like a root .tex file)
  if (hasDocumentClass) {
    if (!hasBeginDoc) {
      diagnostics.push({
        severity: 'error',
        line: 1,
        col: 1,
        from: 0,
        to: Math.min(source.length, 14),
        message: 'Missing \\begin{document}.',
      });
    }
    if (hasBeginDoc && !hasEndDoc) {
      const lastLine = lines.length;
      diagnostics.push({
        severity: 'error',
        line: lastLine,
        col: 1,
        from: Math.max(0, source.length - 1),
        to: source.length,
        message: 'Missing \\end{document}.',
      });
    }
    if (!hasPdfGenToUnicode) {
      diagnostics.push({
        severity: 'info',
        line: 1,
        col: 1,
        from: 0,
        to: Math.min(source.length, 14),
        message: 'ATS Tip: Add \\pdfgentounicode=1 in the preamble for clean PDF text extraction.',
      });
    }
    if (!hasGlyphToUnicode) {
      diagnostics.push({
        severity: 'info',
        line: 1,
        col: 1,
        from: 0,
        to: Math.min(source.length, 14),
        message: 'ATS Tip: Add \\input{glyphtounicode} to maximize compatibility with pdfLaTeX ATS parsers.',
      });
    }
  }

  return diagnostics;
}
