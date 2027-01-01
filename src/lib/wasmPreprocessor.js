/**
 * Safe TeX source preparation & lightweight compatibility .sty shims for WASM pdfLaTeX.
 *
 * Why shims?
 * `texlive-basic.data` (~88 MB, cached in Cache API) already includes:
 *   hyperref, fancyhdr, babel, tabularx, glyphtounicode, lmodern, fontenc, color,
 *   amsmath, amssymb, geometry.
 * By supplying tiny pure-LaTeX shims in virtual MEMFS for the 6 common resume packages
 * missing from `texlive-basic` (fullpage, titlesec, enumitem, xcolor, marvosym, latexsym),
 * all 3 starter templates compile cleanly with real pdfLaTeX without downloading 300+ MB
 * of extra TeX Live bundles.
 */

const SHIM_FULLPAGE_STY = `\\NeedsTeXFormat{LaTeX2e}
\\ProvidesPackage{fullpage}[2026/01/01 TeXFolio fullpage shim]
\\DeclareOption{empty}{\\pagestyle{empty}}
\\DeclareOption{plain}{\\pagestyle{plain}}
\\DeclareOption{headings}{\\pagestyle{headings}}
\\DeclareOption{myheadings}{\\pagestyle{myheadings}}
\\DeclareOption{cm}{}
\\DeclareOption{in}{}
\\ProcessOptions\\relax
\\setlength{\\topmargin}{0pt}
\\setlength{\\headheight}{0pt}
\\setlength{\\headsep}{0pt}
\\setlength{\\footskip}{18pt}
\\setlength{\\oddsidemargin}{0pt}
\\setlength{\\evensidemargin}{0pt}
\\setlength{\\textwidth}{\\paperwidth}
\\addtolength{\\textwidth}{-2in}
\\setlength{\\textheight}{\\paperheight}
\\addtolength{\\textheight}{-2in}
\\endinput
`;

const SHIM_TITLESEC_STY = `\\NeedsTeXFormat{LaTeX2e}
\\ProvidesPackage{titlesec}[2026/01/01 TeXFolio titlesec shim]
\\providecommand{\\titlerule}{\\vspace{1.5pt}\\hrule height 0.65pt}
\\def\\titleformat{\\@ifstar{\\tf@skipstar}{\\tf@fmta}}
\\def\\tf@skipstar#1#2{\\@ifnextchar[{\\tf@fmtopt}{\\tf@fmtnoopt}}
\\def\\tf@fmta#1{\\@ifnextchar[{\\tf@fmtopt}{\\tf@fmtnoopt}}
\\def\\tf@fmtopt[#1]#2#3#4#5{\\@ifnextchar[{\\tf@fmtoptb}{}}
\\def\\tf@fmtnoopt#1#2#3#4{\\@ifnextchar[{\\tf@fmtoptb}{}}
\\def\\tf@fmtoptb[#1]{}
\\newcommand{\\titlespacing}{\\@ifstar{\\tf@sp}{\\tf@sp}}
\\def\\tf@sp#1#2#3#4{}
\\renewcommand{\\section}[1]{%
  \\par\\vspace{7pt}%
  {\\large\\scshape\\raggedright\\textbf{#1}\\par}%
  \\vspace{2pt}\\hrule height 0.6pt\\vspace{4pt}%
  \\@afterheading
}
\\renewcommand{\\subsection}[1]{%
  \\par\\vspace{4pt}%
  {\\normalsize\\bfseries\\raggedright #1\\par}%
  \\vspace{1pt}%
}
\\endinput
`;

const SHIM_ENUMITEM_STY = `\\NeedsTeXFormat{LaTeX2e}
\\ProvidesPackage{enumitem}[2026/01/01 TeXFolio enumitem shim]
\\RequirePackage{keyval}
\\newdimen\\tf@leftmargin
\\def\\tf@label{}
\\define@key{tfenum}{leftmargin}{\\tf@leftmargin=#1\\relax}
\\define@key{tfenum}{label}{\\def\\tf@label{#1}}
\\define@key{tfenum}{itemsep}{}
\\define@key{tfenum}{topsep}{}
\\define@key{tfenum}{parsep}{}
\\define@key{tfenum}{partopsep}{}
\\define@key{tfenum}{labelsep}{}
\\define@key{tfenum}{rightmargin}{}
\\let\\tf@origitemize\\itemize
\\let\\tf@origenditemize\\enditemize
\\renewenvironment{itemize}[1][]{%
  \\tf@leftmargin=1.4em
  \\def\\tf@label{\\textbullet}%
  \\if\\relax\\detokenize{#1}\\relax\\else
    \\setkeys{tfenum}{#1}%
  \\fi
  \\list{\\tf@label}{%
    \\setlength{\\leftmargin}{\\tf@leftmargin}%
    \\setlength{\\itemsep}{1.5pt}%
    \\setlength{\\parsep}{0pt}%
    \\setlength{\\topsep}{2pt}%
    \\setlength{\\partopsep}{0pt}%
  }%
}{\\endlist}
\\newcommand{\\setlist}[2][]{}
\\endinput
`;

const SHIM_XCOLOR_STY = `\\NeedsTeXFormat{LaTeX2e}
\\ProvidesPackage{xcolor}[2026/01/01 TeXFolio xcolor shim]
\\DeclareOption*{\\PassOptionsToPackage{\\CurrentOption}{color}}
\\ProcessOptions\\relax
\\RequirePackage{color}
\\providecommand{\\rowcolor}[2][]{}
\\providecommand{\\cellcolor}[2][]{}
\\providecommand{\\colorlet}[2]{}
\\endinput
`;

const SHIM_MARVOSYM_STY = `\\NeedsTeXFormat{LaTeX2e}
\\ProvidesPackage{marvosym}[2026/01/01 TeXFolio marvosym shim]
\\providecommand{\\Telefon}{}
\\providecommand{\\Letter}{}
\\providecommand{\\Email}{}
\\providecommand{\\Mobilefone}{}
\\endinput
`;

const SHIM_LATEXSYM_STY = `\\NeedsTeXFormat{LaTeX2e}
\\ProvidesPackage{latexsym}[2026/01/01 TeXFolio latexsym shim]
\\RequirePackage{amssymb}
\\endinput
`;

export const COMPATIBILITY_SHIMS = [
  { path: 'fullpage.sty', contents: SHIM_FULLPAGE_STY },
  { path: 'titlesec.sty', contents: SHIM_TITLESEC_STY },
  { path: 'enumitem.sty', contents: SHIM_ENUMITEM_STY },
  { path: 'xcolor.sty', contents: SHIM_XCOLOR_STY },
  { path: 'marvosym.sty', contents: SHIM_MARVOSYM_STY },
  { path: 'latexsym.sty', contents: SHIM_LATEXSYM_STY },
];

/**
 * Safely injects \usepackage[T1]{fontenc} and \usepackage{lmodern} into the preamble
 * ONLY during compilation when not already present, ensuring clean Type 1 fonts and bullets.
 * Also guards against `dvipsnames` errors in minimal `color` installs.
 */
export function injectWasmPreamble(source = '') {
  let prepared = source || '';
  if (!/\\documentclass/.test(prepared)) {
    return prepared;
  }

  const additions = [];
  if (!/\\usepackage\[[^\]]*T1[^\]]*\]\{fontenc\}/.test(prepared)) {
    additions.push('\\usepackage[T1]{fontenc}');
  }
  if (!/\\usepackage(?:\[[^\]]*\])?\{lmodern\}/.test(prepared)) {
    additions.push('\\usepackage{lmodern}');
  }

  // Safely avoid missing dvipsnames.def warning in color.sty
  prepared = prepared.replace(
    /\\usepackage\[usenames,\s*dvipsnames\]\{color\}/g,
    '\\usepackage{color}'
  );

  // Guard \titleformat block in our Jake template cleanly without raw option clashes
  if (prepared.includes('\\usepackage{titlesec}') || /\\titleformat\{\\section\}/.test(prepared)) {
    prepared = prepared.replace(
      /\\titleformat\{\\section\}\{[\s\S]*?\}\[\s*\\color\{black\}\\titlerule[\s\S]*?\]/,
      '% [TeXFolio] section rule handled cleanly by titlesec shim'
    );
  }

  if (additions.length === 0) return prepared;

  const docClassRegex = /(\\documentclass(?:\[[^\]]*\])?\{[^}]+\})/;
  if (docClassRegex.test(prepared)) {
    return prepared.replace(docClassRegex, `$1\n${additions.join('\n')}`);
  }
  return `${additions.join('\n')}\n${prepared}`;
}

function base64DataUrlToUint8Array(dataUrl = '') {
  const b64 = dataUrl.split(',')[1] || '';
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

/**
 * Build the MEMFS file array expected by BusytexPipeline.compile().
 * Never mutates the user's editor files.
 */
export function buildBusytexFiles(project, mainFilePath, mainSourceOverride = null) {
  const files = [];
  const providedPaths = new Set();

  for (const f of project?.files || []) {
    const cleanPath = (f.path || '').replace(/^\/+/, '');
    if (!cleanPath) continue;
    providedPaths.add(cleanPath.toLowerCase());

    if (f.kind === 'image' && typeof f.content === 'string' && f.content.startsWith('data:')) {
      files.push({
        path: cleanPath,
        contents: base64DataUrlToUint8Array(f.content),
      });
    } else {
      const raw =
        cleanPath === mainFilePath && typeof mainSourceOverride === 'string'
          ? mainSourceOverride
          : f.content || '';
      const contents = cleanPath === mainFilePath ? injectWasmPreamble(raw) : raw;
      files.push({
        path: cleanPath,
        contents,
      });
    }
  }

  // Ensure main file is present even if passed as override
  if (!providedPaths.has(mainFilePath.toLowerCase())) {
    files.push({
      path: mainFilePath,
      contents: injectWasmPreamble(mainSourceOverride || ''),
    });
    providedPaths.add(mainFilePath.toLowerCase());
  }

  // Inject missing compatibility .sty shims only when referenced or absent from user project
  for (const shim of COMPATIBILITY_SHIMS) {
    if (!providedPaths.has(shim.path.toLowerCase())) {
      files.push(shim);
    }
  }

  return files;
}
