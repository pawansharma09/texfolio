import katex from 'katex';

// Cache lazy-loaded latex.js module so initial bundle stays responsive
let latexJsModulePromise = null;
async function loadLatexJs() {
  if (!latexJsModulePromise) {
    latexJsModulePromise = import('latex.js');
  }
  return latexJsModulePromise;
}

/** Remove unescaped % comments line-by-line */
export function stripLatexComments(source = '') {
  return source
    .split('\n')
    .map((line) => {
      let out = '';
      for (let i = 0; i < line.length; i += 1) {
        if (line[i] === '%') {
          let slashes = 0;
          let j = i - 1;
          while (j >= 0 && line[j] === '\\') {
            slashes += 1;
            j -= 1;
          }
          if (slashes % 2 === 0) break;
        }
        out += line[i];
      }
      return out;
    })
    .join('\n');
}

/** Skip whitespace starting at idx */
function skipWs(str, idx) {
  let i = idx;
  while (i < str.length && /\s/.test(str[i])) i += 1;
  return i;
}

/** Extract a balanced {...} group starting at idx (or after whitespace). Returns { value, end } or null. */
export function readBraceGroup(str, startIdx) {
  let i = skipWs(str, startIdx);
  if (str[i] !== '{') return null;
  let depth = 0;
  let begin = i + 1;
  for (; i < str.length; i += 1) {
    const ch = str[i];
    if (ch === '\\') {
      i += 1;
      continue;
    }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return { value: str.slice(begin, i), end: i + 1 };
      }
    }
  }
  return { value: str.slice(begin), end: str.length };
}

/** Extract an optional [...] argument starting at idx. Returns { value, end } or null. */
function readBracketGroup(str, startIdx) {
  let i = skipWs(str, startIdx);
  if (str[i] !== '[') return null;
  let depth = 0;
  let begin = i + 1;
  for (; i < str.length; i += 1) {
    const ch = str[i];
    if (ch === '\\') {
      i += 1;
      continue;
    }
    if (ch === '[') depth += 1;
    else if (ch === ']') {
      depth -= 1;
      if (depth === 0) {
        return { value: str.slice(begin, i), end: i + 1 };
      }
    }
  }
  return null;
}

/** Resolve \input{file} and \include{file} using the project's file map */
export function expandProjectInputs(source, filesMap, depth = 0) {
  if (depth > 4) return source;
  return source.replace(/\\(input|include)\{([^}]+)\}/g, (match, _cmd, rawName) => {
    const name = rawName.trim();
    if (name === 'glyphtounicode' || name === 'glyphtounicode.tex') {
      return match; // keep directive intact
    }
    const candidate =
      filesMap.get(name.toLowerCase()) ||
      filesMap.get(`${name.toLowerCase()}.tex`) ||
      filesMap.get(`${name.toLowerCase()}.sty`);
    if (candidate && typeof candidate.content === 'string') {
      return expandProjectInputs(stripLatexComments(candidate.content), filesMap, depth + 1);
    }
    return '';
  });
}

/** Parse BibTeX entries from all .bib files in the project */
export function parseBibEntries(files = []) {
  const entries = {};
  for (const file of files) {
    if (!file.path.toLowerCase().endsWith('.bib') || typeof file.content !== 'string') continue;
    const regex = /@(\w+)\s*\{\s*([^,\s]+)\s*,([\s\S]*?)\n\s*\}/g;
    let m;
    while ((m = regex.exec(file.content)) !== null) {
      const type = m[1].toLowerCase();
      const key = m[2].trim();
      const body = m[3];
      const fields = {};
      const fieldRegex = /(\w+)\s*=\s*(?:\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}|"([^"]*)"|(\w+))/g;
      let fm;
      while ((fm = fieldRegex.exec(body)) !== null) {
        fields[fm[1].toLowerCase()] = (fm[2] || fm[3] || fm[4] || '').replace(/\s+/g, ' ').trim();
      }
      entries[key] = { key, type, ...fields };
    }
  }
  return entries;
}

/** Extract custom simple \newcommand definitions so non-resume macros expand nicely */
function extractCustomCommands(preamble = '') {
  const builtIn = new Set([
    'resumeItem',
    'resumeSubheading',
    'resumeSubSubheading',
    'resumeProjectHeading',
    'resumeSubHeadingListStart',
    'resumeSubHeadingListEnd',
    'resumeItemListStart',
    'resumeItemListEnd',
    'resumeSubItem',
  ]);
  const cmds = [];
  const regex = /\\(?:re)?newcommand\*?\s*\{\\([a-zA-Z]+)\}/g;
  let m;
  while ((m = regex.exec(preamble)) !== null) {
    const name = m[1];
    if (builtIn.has(name)) continue;
    let pos = regex.lastIndex;
    let argc = 0;
    const opt = readBracketGroup(preamble, pos);
    if (opt) {
      argc = parseInt(opt.value, 10) || 0;
      pos = opt.end;
    }
    const bodyGroup = readBraceGroup(preamble, pos);
    if (bodyGroup) {
      cmds.push({ name, argc, body: bodyGroup.value });
    }
  }
  return cmds;
}

function applyCustomCommands(body, cmds) {
  let result = body;
  for (const cmd of cmds) {
    const needle = `\\${cmd.name}`;
    let out = '';
    let i = 0;
    while (i < result.length) {
      const idx = result.indexOf(needle, i);
      if (idx === -1) {
        out += result.slice(i);
        break;
      }
      const nextChar = result[idx + needle.length] || '';
      if (/[a-zA-Z]/.test(nextChar)) {
        out += result.slice(i, idx + needle.length);
        i = idx + needle.length;
        continue;
      }
      out += result.slice(i, idx);
      let pos = idx + needle.length;
      if (cmd.argc === 0) {
        out += cmd.body;
        i = pos;
      } else {
        const args = [];
        let ok = true;
        for (let a = 0; a < cmd.argc; a += 1) {
          const g = readBraceGroup(result, pos);
          if (!g) {
            ok = false;
            break;
          }
          args.push(g.value);
          pos = g.end;
        }
        if (ok) {
          let expanded = cmd.body;
          args.forEach((argVal, aIdx) => {
            expanded = expanded.replace(new RegExp(`#${aIdx + 1}`, 'g'), () => argVal);
          });
          out += expanded;
          i = pos;
        } else {
          out += needle;
          i = pos;
        }
      }
    }
    result = out;
  }
  return result;
}

function escapeHtml(str = '') {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeKatex(expr, displayMode = false) {
  const trimmed = expr.trim();
  // Quick shortcut for pipe symbol used in Jake's resume
  if (!displayMode && (trimmed === '|' || trimmed === '\\vert')) {
    return '<span class="tex-pipe">|</span>';
  }
  if (!displayMode && trimmed === '\\bullet') {
    return '<span class="tex-bullet">&bull;</span>';
  }
  try {
    return katex.renderToString(trimmed, {
      displayMode,
      throwOnError: false,
      strict: 'ignore',
      trust: false,
    });
  } catch {
    return `<span class="katex-fallback">${escapeHtml(trimmed)}</span>`;
  }
}

/** Convert LaTeX inline markup into clean HTML (with KaTeX math & resolved images/citations) */
export function renderInlineLatexToHtml(raw = '', ctx = {}) {
  const { bibEntries = {}, imagesMap = new Map(), style = {} } = ctx;
  const s = raw || '';
  let out = '';
  let i = 0;

  while (i < s.length) {
    const ch = s[i];

    // Display math \[ ... \] handled at block level, but guard here too
    if (ch === '\\' && s[i + 1] === '[') {
      const end = s.indexOf('\\]', i + 2);
      if (end !== -1) {
        out += safeKatex(s.slice(i + 2, end), true);
        i = end + 2;
        continue;
      }
    }

    // Inline math \( ... \)
    if (ch === '\\' && s[i + 1] === '(') {
      const end = s.indexOf('\\)', i + 2);
      if (end !== -1) {
        out += safeKatex(s.slice(i + 2, end), false);
        i = end + 2;
        continue;
      }
    }

    // $$ ... $$
    if (ch === '$' && s[i + 1] === '$') {
      const end = s.indexOf('$$', i + 2);
      if (end !== -1) {
        out += safeKatex(s.slice(i + 2, end), true);
        i = end + 2;
        continue;
      }
    }

    // $ ... $
    if (ch === '$') {
      let j = i + 1;
      while (j < s.length) {
        if (s[j] === '\\') {
          j += 2;
          continue;
        }
        if (s[j] === '$') break;
        j += 1;
      }
      if (j < s.length && s[j] === '$') {
        out += safeKatex(s.slice(i + 1, j), false);
        i = j + 1;
        continue;
      }
    }

    // Line break \\ or \\[2pt]
    if (ch === '\\' && s[i + 1] === '\\') {
      i += 2;
      const opt = readBracketGroup(s, i);
      if (opt) i = opt.end;
      out += '<br />';
      continue;
    }

    // Escaped characters
    if (ch === '\\' && i + 1 < s.length) {
      const next = s[i + 1];
      if (['$', '%', '&', '#', '_', '{', '}'].includes(next)) {
        out += escapeHtml(next);
        i += 2;
        continue;
      }
      if (next === ' ' || next === ',' || next === ';') {
        out += '&nbsp;';
        i += 2;
        continue;
      }
      if (next === '-') {
        i += 2;
        continue;
      }

      // Parse control word
      const m = s.slice(i + 1).match(/^[a-zA-Z]+\*?/);
      if (m) {
        const cmd = m[0];
        let pos = i + 1 + cmd.length;

        if (cmd === 'textbf' || cmd === 'bf') {
          const g = readBraceGroup(s, pos);
          if (g) {
            out += `<strong>${renderInlineLatexToHtml(g.value, ctx)}</strong>`;
            i = g.end;
            continue;
          }
          i = pos;
          continue;
        }
        if (cmd === 'textit' || cmd === 'emph' || cmd === 'sl') {
          const g = readBraceGroup(s, pos);
          if (g) {
            out += `<em>${renderInlineLatexToHtml(g.value, ctx)}</em>`;
            i = g.end;
            continue;
          }
          i = pos;
          continue;
        }
        if (cmd === 'textsc') {
          const g = readBraceGroup(s, pos);
          if (g) {
            out += `<span class="tex-sc">${renderInlineLatexToHtml(g.value, ctx)}</span>`;
            i = g.end;
            continue;
          }
          i = pos;
          continue;
        }
        if (cmd === 'texttt' || cmd === 'code') {
          const g = readBraceGroup(s, pos);
          if (g) {
            out += `<code class="tex-tt">${renderInlineLatexToHtml(g.value, ctx)}</code>`;
            i = g.end;
            continue;
          }
          i = pos;
          continue;
        }
        if (cmd === 'underline') {
          const g = readBraceGroup(s, pos);
          if (g) {
            out += `<span class="underline">${renderInlineLatexToHtml(g.value, ctx)}</span>`;
            i = g.end;
            continue;
          }
          i = pos;
          continue;
        }
        if (cmd === 'href') {
          const urlG = readBraceGroup(s, pos);
          const textG = urlG ? readBraceGroup(s, urlG.end) : null;
          if (urlG && textG) {
            const url = urlG.value.trim();
            const safeUrl = /^(https?:|mailto:|tel:)/i.test(url) ? url : '#';
            out += `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" class="tex-link">${renderInlineLatexToHtml(textG.value, ctx)}</a>`;
            i = textG.end;
            continue;
          }
        }
        if (cmd === 'url') {
          const urlG = readBraceGroup(s, pos);
          if (urlG) {
            const url = urlG.value.trim();
            const safeUrl = /^(https?:|mailto:|tel:)/i.test(url) ? url : `https://${url}`;
            out += `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" class="tex-link">${escapeHtml(url)}</a>`;
            i = urlG.end;
            continue;
          }
        }
        if (cmd === 'cite') {
          const keyG = readBraceGroup(s, pos);
          if (keyG) {
            const keys = keyG.value.split(',').map((k) => k.trim()).filter(Boolean);
            const labels = keys.map((k) => {
              const entry = bibEntries[k];
              if (entry && entry.author) {
                const surname = entry.author.split(' and ')[0].split(' ').pop();
                return `${surname}${entry.year ? `, ${entry.year}` : ''}`;
              }
              return k;
            });
            out += `<span class="tex-cite">[${escapeHtml(labels.join('; '))}]</span>`;
            i = keyG.end;
            continue;
          }
        }
        if (cmd === 'includegraphics') {
          const optG = readBracketGroup(s, pos);
          const afterOpt = optG ? optG.end : pos;
          const fileG = readBraceGroup(s, afterOpt);
          if (fileG) {
            const fileName = fileG.value.trim().toLowerCase();
            const src = imagesMap.get(fileName);
            const widthMatch = optG?.value.match(/width\s*=\s*([\d.]+)(cm|mm|in|px|pt)/i);
            const widthStyle = widthMatch ? `width:${widthMatch[1]}${widthMatch[2]};` : 'max-width:110px;';
            if (src) {
              out += `<img src="${src}" alt="${escapeHtml(fileG.value)}" style="${widthStyle}height:auto;" class="inline-block rounded-sm object-cover align-middle" />`;
            } else {
              out += `<span class="tex-missing-img">[Missing image: ${escapeHtml(fileG.value)}]</span>`;
            }
            i = fileG.end;
            continue;
          }
        }
        if (cmd === 'vspace' || cmd === 'hspace') {
          const g = readBraceGroup(s, pos);
          i = g ? g.end : pos;
          continue;
        }
        if (cmd === 'color' || cmd === 'textcolor') {
          const cG = readBraceGroup(s, pos);
          if (cmd === 'textcolor' && cG) {
            const tG = readBraceGroup(s, cG.end);
            if (tG) {
              out += `<span style="color:${escapeHtml(cG.value.trim())}">${renderInlineLatexToHtml(tG.value, ctx)}</span>`;
              i = tG.end;
              continue;
            }
          }
          i = cG ? cG.end : pos;
          continue;
        }
        if (cmd === 'scshape') {
          style.sc = true;
          out += '<span class="tex-sc">';
          style._close = (style._close || 0) + 1;
          i = pos;
          continue;
        }
        if (['Huge', 'huge', 'LARGE', 'Large', 'large', 'normalsize', 'small', 'footnotesize', 'scriptsize', 'tiny', 'bfseries', 'itshape', 'rmfamily', 'sffamily', 'raggedright', 'centering', 'noindent', 'hfill'].includes(cmd)) {
          if (cmd === 'Huge') {
            out += '<span class="tex-huge">';
            style._close = (style._close || 0) + 1;
          } else if (cmd === 'huge') {
            out += '<span class="tex-huge-sm">';
            style._close = (style._close || 0) + 1;
          } else if (cmd === 'LARGE' || cmd === 'Large') {
            out += '<span class="tex-large">';
            style._close = (style._close || 0) + 1;
          } else if (cmd === 'large') {
            out += '<span class="tex-lg">';
            style._close = (style._close || 0) + 1;
          } else if (cmd === 'small' || cmd === 'footnotesize') {
            out += '<span class="tex-small">';
            style._close = (style._close || 0) + 1;
          } else if (cmd === 'hfill') {
            out += '<span class="inline-block flex-1"></span>';
          }
          i = pos;
          continue;
        }
        if (cmd === 'item') {
          i = pos;
          continue;
        }
        if (cmd === 'textbar') {
          out += '|';
          i = pos;
          continue;
        }
        if (cmd === 'textendash') {
          out += '&ndash;';
          i = pos;
          continue;
        }
        if (cmd === 'textemdash') {
          out += '&mdash;';
          i = pos;
          continue;
        }
        if (cmd === 'textbullet') {
          out += '&bull;';
          i = pos;
          continue;
        }
        if (cmd === 'LaTeX') {
          out += 'L<sup>A</sup>T<sub>E</sub>X';
          i = pos;
          continue;
        }
        if (cmd === 'TeX') {
          out += 'T<sub>E</sub>X';
          i = pos;
          continue;
        }

        // Fallback: skip unknown command name cleanly, keep brace arg if present
        i = pos;
        continue;
      }

      i += 1;
      continue;
    }

    // Brace group creates a scoped style context
    if (ch === '{') {
      const g = readBraceGroup(s, i);
      if (g) {
        out += renderInlineLatexToHtml(g.value, { bibEntries, imagesMap, style: {} });
        i = g.end;
        continue;
      }
    }

    if (ch === '}') {
      i += 1;
      continue;
    }

    // Typography shorthands
    if (ch === '~') {
      out += '&nbsp;';
      i += 1;
      continue;
    }
    if (s.startsWith('---', i)) {
      out += '&mdash;';
      i += 3;
      continue;
    }
    if (s.startsWith('--', i)) {
      out += '&ndash;';
      i += 2;
      continue;
    }
    if (s.startsWith('``', i)) {
      out += '&ldquo;';
      i += 2;
      continue;
    }
    if (s.startsWith("''", i)) {
      out += '&rdquo;';
      i += 2;
      continue;
    }

    out += escapeHtml(ch);
    i += 1;
  }

  for (let c = 0; c < (style._close || 0); c += 1) {
    out += '</span>';
  }
  return out;
}

/** Convert LaTeX inline markup into clean plain text + link annotations for jsPDF vector ATS export */
export function latexToPlainSegments(raw = '') {
  const s = (raw || '')
    .replace(/\\textbf\{([^{}]*)\}/g, '$1')
    .replace(/\\textit\{([^{}]*)\}/g, '$1')
    .replace(/\\emph\{([^{}]*)\}/g, '$1')
    .replace(/\\textsc\{([^{}]*)\}/g, '$1')
    .replace(/\\texttt\{([^{}]*)\}/g, '$1')
    .replace(/\\underline\{([^{}]*)\}/g, '$1')
    .replace(/\\small\s*/g, '')
    .replace(/\\scshape\s*/g, '')
    .replace(/\\Huge\s*/g, '')
    .replace(/\\huge\s*/g, '')
    .replace(/\\Large\s*/g, '')
    .replace(/\\large\s*/g, '')
    .replace(/\\vspace\{[^}]*\}/g, '')
    .replace(/\\hspace\{[^}]*\}/g, '')
    .replace(/\\href\{([^}]*)\}\{([^{}]*)\}/g, '$2')
    .replace(/\\url\{([^}]*)\}/g, '$1')
    .replace(/\$\|\$/g, '|')
    .replace(/\$\\bullet\$/g, '•')
    .replace(/\$\\varepsilon\s*=\s*\\frac\{\\partial Q \/ Q\}\{\\partial P \/ P\}\$/g, 'ε = (∂Q/Q) / (∂P/P)')
    .replace(/\$\\alpha\s*=\s*0\.65\$/g, 'α = 0.65')
    .replace(/\$F_1\s*=\s*0\.87\$/g, 'F1 = 0.87')
    .replace(/\$p\s*<\s*0\.01\$/g, 'p < 0.01')
    .replace(/\$([^$]+)\$/g, '$1')
    .replace(/\\([%&$#_{}])/g, '$1')
    .replace(/\\LaTeX/g, 'LaTeX')
    .replace(/\\TeX/g, 'TeX')
    .replace(/\\\\(?:\[[^\]]*\])?/g, '\n')
    .replace(/---/g, '—')
    .replace(/--/g, '–')
    .replace(/``|''/g, '"')
    .replace(/~/g, ' ')
    .replace(/\\[a-zA-Z]+\*?(?:\[[^\]]*\])?/g, '')
    .replace(/[{}]/g, '');

  return s
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s+/g, '\n')
    .trim();
}

/** Extract clickable URLs from a chunk of LaTeX */
export function extractLinks(raw = '') {
  const links = [];
  let pos = 0;
  while (pos < raw.length) {
    const idx = raw.indexOf('\\href{', pos);
    if (idx === -1) break;
    const urlG = readBraceGroup(raw, idx + 5);
    const labelG = urlG ? readBraceGroup(raw, urlG.end) : null;
    if (urlG && labelG) {
      links.push({
        url: urlG.value.trim(),
        label: latexToPlainSegments(labelG.value),
      });
      pos = labelG.end;
    } else {
      pos = idx + 6;
    }
  }
  return links;
}

/** Parse a document body into a structured Resume AST for both HTML preview and ATS jsPDF vector generation */
export function parseResumeAst(rawSource = '', projectFiles = []) {
  const filesMap = new Map();
  const imagesMap = new Map();

  for (const f of projectFiles) {
    const key = f.path.toLowerCase();
    filesMap.set(key, f);
    if (f.kind === 'image' && f.content) {
      imagesMap.set(key, f.content);
      const base = key.split('/').pop();
      if (base) imagesMap.set(base, f.content);
    }
  }

  const cleanSource = expandProjectInputs(stripLatexComments(rawSource), filesMap);
  const bibEntries = parseBibEntries(projectFiles);

  // Paper size detection
  let paperSize = 'letter';
  if (/a4paper/i.test(cleanSource)) paperSize = 'a4';

  const docStartMatch = cleanSource.match(/\\begin\{document\}/);
  const docEndIdx = cleanSource.lastIndexOf('\\end{document}');
  const preamble = docStartMatch ? cleanSource.slice(0, docStartMatch.index) : '';
  let body = docStartMatch
    ? cleanSource.slice(
        docStartMatch.index + docStartMatch[0].length,
        docEndIdx > docStartMatch.index ? docEndIdx : cleanSource.length
      )
    : cleanSource;

  const customCommands = extractCustomCommands(preamble);
  if (customCommands.length > 0) {
    body = applyCustomCommands(body, customCommands);
  }

  const isResumeTemplate =
    /\\resumeSubheading|\\resumeProjectHeading|\\resumeItem|\\resumeSubHeadingListStart|\\titleformat\{\\section\}|\\input\{glyphtounicode\}|\\pdfgentounicode\s*=\s*1/.test(
      cleanSource
    );

  const hasHeader = body.includes('\\begin{center}');
  const blocks = [];
  let i = 0;

  while (i < body.length) {
    i = skipWs(body, i);
    if (i >= body.length) break;

    // 1. \begin{center} ... \end{center}
    if (body.startsWith('\\begin{center}', i)) {
      const end = body.indexOf('\\end{center}', i);
      const inner = end !== -1 ? body.slice(i + 14, end) : body.slice(i + 14);
      const lines = inner
        .split(/\\\\(?:\[[^\]]*\])?/)
        .map((l) => l.trim())
        .filter(Boolean);
      const nameLine = lines[0] || '';
      const subLines = lines.slice(1);
      blocks.push({
        type: 'header',
        nameRaw: nameLine,
        namePlain: latexToPlainSegments(nameLine),
        subLinesRaw: subLines,
        subLinesPlain: subLines.map((l) => latexToPlainSegments(l)),
        links: extractLinks(inner),
      });
      i = end !== -1 ? end + 12 : body.length;
      continue;
    }

    // 2. \section{...} or \section*{...}
    if (body.startsWith('\\section', i) && !/[a-zA-Z]/.test(body[i + 8] || '')) {
      let pos = i + 8;
      if (body[pos] === '*') pos += 1;
      const g = readBraceGroup(body, pos);
      if (g) {
        blocks.push({
          type: 'section',
          titleRaw: g.value,
          titlePlain: latexToPlainSegments(g.value),
        });
        i = g.end;
        continue;
      }
    }

    // 3. \subsection{...}
    if (body.startsWith('\\subsection', i) && !/[a-zA-Z]/.test(body[i + 11] || '')) {
      let pos = i + 11;
      if (body[pos] === '*') pos += 1;
      const g = readBraceGroup(body, pos);
      if (g) {
        blocks.push({
          type: 'subsection',
          titleRaw: g.value,
          titlePlain: latexToPlainSegments(g.value),
        });
        i = g.end;
        continue;
      }
    }

    // 4. \resumeSubheading{a}{b}{c}{d}
    if (body.startsWith('\\resumeSubheading', i) && !/[a-zA-Z]/.test(body[i + 17] || '')) {
      const a = readBraceGroup(body, i + 17);
      const b = a ? readBraceGroup(body, a.end) : null;
      const c = b ? readBraceGroup(body, b.end) : null;
      const d = c ? readBraceGroup(body, c.end) : null;
      if (a && b && c && d) {
        blocks.push({
          type: 'subheading',
          topLeft: a.value,
          topRight: b.value,
          bottomLeft: c.value,
          bottomRight: d.value,
          topLeftPlain: latexToPlainSegments(a.value),
          topRightPlain: latexToPlainSegments(b.value),
          bottomLeftPlain: latexToPlainSegments(c.value),
          bottomRightPlain: latexToPlainSegments(d.value),
        });
        i = d.end;
        continue;
      }
    }

    // 5. \resumeProjectHeading{left}{right}
    if (body.startsWith('\\resumeProjectHeading', i) && !/[a-zA-Z]/.test(body[i + 21] || '')) {
      const a = readBraceGroup(body, i + 21);
      const b = a ? readBraceGroup(body, a.end) : null;
      if (a && b) {
        blocks.push({
          type: 'projectHeading',
          left: a.value,
          right: b.value,
          leftPlain: latexToPlainSegments(a.value),
          rightPlain: latexToPlainSegments(b.value),
          links: extractLinks(a.value + ' ' + b.value),
        });
        i = b.end;
        continue;
      }
    }

    // 6. \resumeItem{...}
    if (body.startsWith('\\resumeItem', i) && !/[a-zA-Z]/.test(body[i + 11] || '')) {
      const g = readBraceGroup(body, i + 11);
      if (g) {
        // Group consecutive bullets into a single list block
        const last = blocks[blocks.length - 1];
        const bullet = {
          raw: g.value,
          plain: latexToPlainSegments(g.value),
          links: extractLinks(g.value),
        };
        if (last && last.type === 'bullets') {
          last.items.push(bullet);
        } else {
          blocks.push({ type: 'bullets', items: [bullet] });
        }
        i = g.end;
        continue;
      }
    }

    // 7. Skip wrapper list macros (handled cleanly by grouping)
    const wrappers = [
      '\\resumeSubHeadingListStart',
      '\\resumeSubHeadingListEnd',
      '\\resumeItemListStart',
      '\\resumeItemListEnd',
    ];
    const matchedWrapper = wrappers.find(
      (w) => body.startsWith(w, i) && !/[a-zA-Z]/.test(body[i + w.length] || '')
    );
    if (matchedWrapper) {
      i += matchedWrapper.length;
      continue;
    }

    // 8. Display math \[...\] or $$...$$ or \begin{equation|align}
    if (body.startsWith('\\[', i)) {
      const end = body.indexOf('\\]', i + 2);
      if (end !== -1) {
        blocks.push({ type: 'math', raw: body.slice(i + 2, end) });
        i = end + 2;
        continue;
      }
    }
    if (body.startsWith('$$', i)) {
      const end = body.indexOf('$$', i + 2);
      if (end !== -1) {
        blocks.push({ type: 'math', raw: body.slice(i + 2, end) });
        i = end + 2;
        continue;
      }
    }
    const mathEnvMatch = body.slice(i).match(/^\\begin\{(equation\*?|align\*?)\}/);
    if (mathEnvMatch) {
      const envName = mathEnvMatch[1];
      const endTag = `\\end{${envName}}`;
      const end = body.indexOf(endTag, i + mathEnvMatch[0].length);
      if (end !== -1) {
        blocks.push({
          type: 'math',
          raw: body.slice(i + mathEnvMatch[0].length, end),
        });
        i = end + endTag.length;
        continue;
      }
    }

    // 9. \begin{itemize}...\end{itemize} (e.g. Technical Skills block or regular list)
    const listMatch = body.slice(i).match(/^\\begin\{(itemize|enumerate)\}/);
    if (listMatch) {
      const envName = listMatch[1];
      const endTag = `\\end{${envName}}`;
      const end = body.indexOf(endTag, i + listMatch[0].length);
      let pos = i + listMatch[0].length;
      const opt = readBracketGroup(body, pos);
      const isBareList = Boolean(opt && /label\s*=\s*\{\s*\}/.test(opt.value));
      if (opt) pos = opt.end;
      const inner = end !== -1 ? body.slice(pos, end) : body.slice(pos);

      // Parse items carefully
      const parts = inner.split(/\\item\b/).map((p) => p.trim()).filter(Boolean);
      if (isBareList) {
        for (const p of parts) {
          const lines = p
            .split(/\\\\(?:\[[^\]]*\])?/)
            .map((l) => l.trim())
            .filter(Boolean);
          blocks.push({
            type: 'skills',
            linesRaw: lines,
            linesPlain: lines.map((l) => latexToPlainSegments(l)),
          });
        }
      } else {
        blocks.push({
          type: envName === 'enumerate' ? 'orderedBullets' : 'bullets',
          items: parts.map((p) => ({
            raw: p,
            plain: latexToPlainSegments(p),
            links: extractLinks(p),
          })),
        });
      }
      i = end !== -1 ? end + endTag.length : body.length;
      continue;
    }

    // 10. Standalone \begin{tabular*}...\end{tabular*}
    const tabMatch = body.slice(i).match(/^\\begin\{(tabular\*?)\}/);
    if (tabMatch) {
      const envName = tabMatch[1];
      const endTag = `\\end{${envName}}`;
      const end = body.indexOf(endTag, i);
      let pos = i + tabMatch[0].length;
      if (envName === 'tabular*') {
        const w = readBraceGroup(body, pos);
        if (w) pos = w.end;
      }
      const alignOpt = readBracketGroup(body, pos);
      if (alignOpt) pos = alignOpt.end;
      const colSpec = readBraceGroup(body, pos);
      if (colSpec) pos = colSpec.end;
      const inner = end !== -1 ? body.slice(pos, end) : body.slice(pos);
      const rows = inner
        .split(/\\\\(?:\[[^\]]*\])?/)
        .map((r) => r.trim())
        .filter(Boolean)
        .map((r) => r.split(/(?<!\\)&/).map((c) => c.trim()));
      blocks.push({
        type: 'table',
        rows,
      });
      i = end !== -1 ? end + endTag.length : body.length;
      continue;
    }

    // 11. \vspace{...}
    if (body.startsWith('\\vspace', i)) {
      const g = readBraceGroup(body, i + 7);
      if (g) {
        const pt = parseFloat(g.value);
        if (!Number.isNaN(pt) && pt > 0) {
          blocks.push({ type: 'spacer', pt: Math.min(pt, 32) });
        }
        i = g.end;
        continue;
      }
    }

    // 12. \bibliography / \printbibliography
    if (body.startsWith('\\bibliography', i) || body.startsWith('\\printbibliography', i)) {
      const endLine = body.indexOf('\n', i);
      const bibList = Object.values(bibEntries);
      if (bibList.length > 0) {
        blocks.push({ type: 'references', entries: bibList });
      }
      i = endLine !== -1 ? endLine + 1 : body.length;
      continue;
    }

    // 13. General paragraph up to next blank line or recognized command
    let next = i;
    while (next < body.length) {
      if (body.startsWith('\n\n', next)) break;
      if (
        next > i &&
        (body.startsWith('\\section', next) ||
          body.startsWith('\\subsection', next) ||
          body.startsWith('\\begin{', next) ||
          body.startsWith('\\resumeSubheading', next) ||
          body.startsWith('\\resumeProjectHeading', next) ||
          body.startsWith('\\resumeItem', next) ||
          body.startsWith('\\[', next) ||
          body.startsWith('$$', next) ||
          body.startsWith('\\vspace', next))
      ) {
        break;
      }
      next += 1;
    }
    const chunk = body.slice(i, next).trim();
    i = next === i ? i + 1 : next;
    if (chunk) {
      // Handle lone \small{...} or \noindent ...
      blocks.push({
        type: 'paragraph',
        raw: chunk,
        plain: latexToPlainSegments(chunk),
        links: extractLinks(chunk),
      });
    }
  }

  // Extract metadata
  const titleName =
    blocks.find((b) => b.type === 'header')?.namePlain?.replace(/\s+/g, ' ').trim() ||
    'Untitled Document';

  return {
    paperSize,
    isResumeTemplate,
    hasHeader,
    titleName,
    blocks,
    bibEntries,
    imagesMap,
    hasPdfGenToUnicode: /\\pdfgentounicode\s*=\s*1/.test(cleanSource),
    hasGlyphToUnicode: /\\input\{glyphtounicode(?:\.tex)?\}/.test(cleanSource),
  };
}

/** Try real latex.js rendering for standard LaTeX articles */
export async function tryRenderWithLatexJs(source = '') {
  try {
    const latexModule = await loadLatexJs();
    const parse = latexModule.parse || latexModule.default?.parse;
    const HtmlGenerator = latexModule.HtmlGenerator || latexModule.default?.HtmlGenerator;
    if (!parse || !HtmlGenerator) return null;

    // Strip pdflatex-only directives so latex.js can parse basic articles cleanly
    const normalized = source
      .replace(/\\input\{glyphtounicode(?:\.tex)?\}/g, '')
      .replace(/\\pdfgentounicode\s*=\s*\d+/g, '')
      .replace(/\\usepackage\[[^\]]*\]\{hyperref\}/g, '\\usepackage{hyperref}')
      .replace(/\\usepackage\{marvosym\}/g, '');

    const generator = new HtmlGenerator({ hyphenate: false });
    const doc = parse(normalized, { generator });
    const fragment = doc.domFragment();
    const container = document.createElement('div');
    container.appendChild(fragment);
    return container.innerHTML;
  } catch {
    return null;
  }
}

/** Render parsed ResumeModel blocks to clean HTML string */
export function renderResumeModelToHtml(model) {
  const ctx = {
    bibEntries: model.bibEntries,
    imagesMap: model.imagesMap,
  };

  return model.blocks
    .map((block) => {
      switch (block.type) {
        case 'header':
          return `
            <header class="tex-header">
              <div class="tex-name">${renderInlineLatexToHtml(block.nameRaw, ctx)}</div>
              ${block.subLinesRaw
                .map((l) => `<div class="tex-contact">${renderInlineLatexToHtml(l, ctx)}</div>`)
                .join('')}
            </header>
          `;
        case 'section':
          return `
            <h2 class="tex-section">
              <span>${renderInlineLatexToHtml(block.titleRaw, ctx)}</span>
            </h2>
          `;
        case 'subsection':
          return `<h3 class="tex-subsection">${renderInlineLatexToHtml(block.titleRaw, ctx)}</h3>`;
        case 'subheading':
          return `
            <div class="tex-subheading">
              <div class="tex-row">
                <span class="tex-sub-tl">${renderInlineLatexToHtml(block.topLeft, ctx)}</span>
                <span class="tex-sub-tr">${renderInlineLatexToHtml(block.topRight, ctx)}</span>
              </div>
              <div class="tex-row">
                <span class="tex-sub-bl">${renderInlineLatexToHtml(block.bottomLeft, ctx)}</span>
                <span class="tex-sub-br">${renderInlineLatexToHtml(block.bottomRight, ctx)}</span>
              </div>
            </div>
          `;
        case 'projectHeading':
          return `
            <div class="tex-project">
              <span class="tex-proj-l">${renderInlineLatexToHtml(block.left, ctx)}</span>
              <span class="tex-proj-r">${renderInlineLatexToHtml(block.right, ctx)}</span>
            </div>
          `;
        case 'bullets':
          return `
            <ul class="tex-bullets">
              ${block.items.map((it) => `<li>${renderInlineLatexToHtml(it.raw, ctx)}</li>`).join('')}
            </ul>
          `;
        case 'orderedBullets':
          return `
            <ol class="tex-ordered">
              ${block.items.map((it) => `<li>${renderInlineLatexToHtml(it.raw, ctx)}</li>`).join('')}
            </ol>
          `;
        case 'skills':
          return `
            <div class="tex-skills">
              ${block.linesRaw
                .map((l) => `<div class="tex-skill-line">${renderInlineLatexToHtml(l, ctx)}</div>`)
                .join('')}
            </div>
          `;
        case 'table':
          return `
            <table class="tex-table">
              <tbody>
                ${block.rows
                  .map(
                    (row) => `
                  <tr>
                    ${row
                      .map(
                        (cell, ci) =>
                          `<td class="${ci === row.length - 1 && row.length > 1 ? 'text-right' : 'text-left'}">${renderInlineLatexToHtml(cell, ctx)}</td>`
                      )
                      .join('')}
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          `;
        case 'math':
          return `<div class="tex-math-display">${safeKatex(block.raw, true)}</div>`;
        case 'spacer':
          return `<div style="height:${block.pt}px"></div>`;
        case 'references':
          return `
            <div class="tex-references">
              <h2 class="tex-section"><span>References</span></h2>
              <ol class="tex-ordered">
                ${block.entries
                  .map(
                    (e) =>
                      `<li>${escapeHtml(e.author || 'Unknown')} (${escapeHtml(e.year || 'n.d.')}). <em>${escapeHtml(e.title || e.key)}</em>. ${escapeHtml(e.journal || e.booktitle || '')}</li>`
                  )
                  .join('')}
              </ol>
            </div>
          `;
        case 'paragraph':
        default:
          return `<p class="tex-para">${renderInlineLatexToHtml(block.raw, ctx)}</p>`;
      }
    })
    .join('\n');
}
