import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { EditorState, Compartment, StateEffect, StateField } from '@codemirror/state';
import {
  EditorView,
  Decoration,
  WidgetType,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
  keymap,
} from '@codemirror/view';
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from '@codemirror/commands';
import {
  StreamLanguage,
  HighlightStyle,
  syntaxHighlighting,
  bracketMatching,
  indentOnInput,
} from '@codemirror/language';
import { stex } from '@codemirror/legacy-modes/mode/stex';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { autocompletion, closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { lintGutter, linter, setDiagnostics } from '@codemirror/lint';
import { tags as t } from '@lezer/highlight';
import { Copy, Check, Image as ImageIcon, FileCode2, AlertCircle, AlertTriangle } from 'lucide-react';
import { formatBytes } from '../lib/utils';

const setHighlightLinesEffect = StateEffect.define();
const setRemotePeersEffect = StateEffect.define();

class RemoteCursorWidget extends WidgetType {
  constructor(name, color) {
    super();
    this.name = name;
    this.color = color || '#0ea5e9';
  }
  toDOM() {
    const wrap = document.createElement('span');
    wrap.style.position = 'relative';
    wrap.style.display = 'inline-block';
    wrap.style.width = '2px';
    wrap.style.height = '1.15em';
    wrap.style.marginBottom = '-2px';
    wrap.style.backgroundColor = this.color;
    wrap.style.pointerEvents = 'none';
    wrap.style.zIndex = '10';

    const flag = document.createElement('span');
    flag.textContent = this.name;
    flag.style.position = 'absolute';
    flag.style.top = '-14px';
    flag.style.left = '-1px';
    flag.style.backgroundColor = this.color;
    flag.style.color = '#fff';
    flag.style.fontSize = '9px';
    flag.style.fontFamily = 'Inter, sans-serif';
    flag.style.fontWeight = '600';
    flag.style.lineHeight = '1';
    flag.style.padding = '2px 4px';
    flag.style.borderRadius = '3px 3px 3px 0';
    flag.style.whiteSpace = 'nowrap';
    wrap.appendChild(flag);
    return wrap;
  }
}

const trackChangesLineDeco = Decoration.line({
  attributes: { style: 'background-color: rgba(16, 185, 129, 0.14); border-left: 2px solid #10b981;' },
});

const trackChangesField = StateField.define({
  create() {
    return Decoration.none;
  },
  update(value, tr) {
    for (const e of tr.effects) {
      if (e.is(setHighlightLinesEffect)) {
        const lineNumbersList = e.value || [];
        const builder = [];
        for (const ln of lineNumbersList) {
          if (ln >= 1 && ln <= tr.state.doc.lines) {
            const line = tr.state.doc.line(ln);
            builder.push(trackChangesLineDeco.range(line.from));
          }
        }
        return Decoration.set(builder, true);
      }
    }
    return value.map(tr.changes);
  },
  provide: (f) => EditorView.decorations.from(f),
});

const remotePeersField = StateField.define({
  create() {
    return Decoration.none;
  },
  update(value, tr) {
    for (const e of tr.effects) {
      if (e.is(setRemotePeersEffect)) {
        const peers = e.value || [];
        const widgets = [];
        for (const p of peers) {
          if (!p.line || p.line < 1 || p.line > tr.state.doc.lines) continue;
          const line = tr.state.doc.line(p.line);
          const colOffset = Math.max(0, Math.min((p.col || 1) - 1, line.length));
          const pos = line.from + colOffset;
          widgets.push(
            Decoration.widget({
              widget: new RemoteCursorWidget(p.name || 'Peer', p.color),
              side: 1,
            }).range(pos)
          );
        }
        return Decoration.set(widgets, true);
      }
    }
    return value.map(tr.changes);
  },
  provide: (f) => EditorView.decorations.from(f),
});

const LATEX_COMPLETIONS = [
  { label: '\\section{}', type: 'keyword', apply: '\\section{Title}' },
  { label: '\\subsection{}', type: 'keyword', apply: '\\subsection{Subtitle}' },
  { label: '\\textbf{}', type: 'function', apply: '\\textbf{text}' },
  { label: '\\textit{}', type: 'function', apply: '\\textit{text}' },
  { label: '\\emph{}', type: 'function', apply: '\\emph{text}' },
  { label: '\\textsc{}', type: 'function', apply: '\\textsc{text}' },
  { label: '\\href{}{}', type: 'function', apply: '\\href{https://}{label}' },
  { label: '\\resumeItem{}', type: 'keyword', apply: '\\resumeItem{Quantified bullet point.}' },
  {
    label: '\\resumeSubheading{}{}{}{}',
    type: 'keyword',
    apply:
      '\\resumeSubheading\n  {Role / University}{Dates}\n  {Company / Degree}{Location}',
  },
  {
    label: '\\resumeProjectHeading{}{}',
    type: 'keyword',
    apply: '\\resumeProjectHeading\n  {\\textbf{Project} $|$ \\emph{Tech Stack}}{Year}',
  },
  { label: '\\resumeSubHeadingListStart', type: 'keyword' },
  { label: '\\resumeSubHeadingListEnd', type: 'keyword' },
  { label: '\\resumeItemListStart', type: 'keyword' },
  { label: '\\resumeItemListEnd', type: 'keyword' },
  { label: '\\pdfgentounicode=1', type: 'constant' },
  { label: '\\input{glyphtounicode}', type: 'constant' },
  { label: '\\includegraphics[]{}', type: 'function', apply: '\\includegraphics[width=2.2cm]{photo.png}' },
  { label: '\\begin{itemize}', type: 'type', apply: '\\begin{itemize}\n  \\item \n\\end{itemize}' },
  { label: '\\begin{center}', type: 'type', apply: '\\begin{center}\n  \n\\end{center}' },
  { label: '\\begin{equation}', type: 'type', apply: '\\begin{equation}\n  \n\\end{equation}' },
  { label: '\\cite{}', type: 'function', apply: '\\cite{key}' },
  { label: '\\vspace{}', type: 'function', apply: '\\vspace{4pt}' },
];

const darkHighlight = HighlightStyle.define([
  { tag: t.keyword, color: '#34d399', fontWeight: '600' },
  { tag: t.tagName, color: '#34d399' },
  { tag: t.atom, color: '#38bdf8' },
  { tag: t.comment, color: '#64748b', fontStyle: 'italic' },
  { tag: t.string, color: '#fbbf24' },
  { tag: t.number, color: '#c084fc' },
  { tag: t.bracket, color: '#94a3b8' },
  { tag: t.variableName, color: '#e2e8f0' },
  { tag: t.meta, color: '#38bdf8' },
  { tag: t.operator, color: '#f472b6' },
]);

const lightHighlight = HighlightStyle.define([
  { tag: t.keyword, color: '#047857', fontWeight: '600' },
  { tag: t.tagName, color: '#047857' },
  { tag: t.atom, color: '#0369a1' },
  { tag: t.comment, color: '#94a3b8', fontStyle: 'italic' },
  { tag: t.string, color: '#b45309' },
  { tag: t.number, color: '#7c3aed' },
  { tag: t.bracket, color: '#64748b' },
  { tag: t.variableName, color: '#0f172a' },
  { tag: t.meta, color: '#0284c7' },
  { tag: t.operator, color: '#be185d' },
]);

function makeStudioTheme(isDark) {
  return EditorView.theme(
    {
      '&': {
        backgroundColor: isDark ? '#0b1120' : '#ffffff',
        color: isDark ? '#e2e8f0' : '#0f172a',
        height: '100%',
      },
      '.cm-content': {
        caretColor: '#10b981',
        padding: '16px 0 40px 0',
      },
      '.cm-cursor, .cm-dropCursor': {
        borderLeftColor: '#10b981',
        borderLeftWidth: '2px',
      },
      '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
        backgroundColor: isDark ? 'rgba(16, 185, 129, 0.24)' : 'rgba(16, 185, 129, 0.2)',
      },
      '.cm-activeLine': {
        backgroundColor: isDark ? 'rgba(30, 41, 59, 0.55)' : 'rgba(241, 245, 249, 0.85)',
      },
      '.cm-activeLineGutter': {
        backgroundColor: isDark ? 'rgba(30, 41, 59, 0.7)' : 'rgba(226, 232, 240, 0.85)',
        color: isDark ? '#34d399' : '#047857',
        fontWeight: '600',
      },
      '.cm-gutters': {
        backgroundColor: isDark ? '#090f1d' : '#f8fafc',
        color: isDark ? '#475569' : '#94a3b8',
        borderRight: isDark ? '1px solid #1e293b' : '1px solid #e2e8f0',
      },
      '.cm-lineNumbers .cm-gutterElement': {
        padding: '0 8px 0 10px',
        minWidth: '34px',
      },
      '.cm-tooltip': {
        backgroundColor: isDark ? '#0f172a' : '#ffffff',
        border: isDark ? '1px solid #334155' : '1px solid #cbd5e1',
        color: isDark ? '#f1f5f9' : '#0f172a',
        borderRadius: '8px',
        overflow: 'hidden',
      },
      '.cm-tooltip-autocomplete ul li[aria-selected]': {
        backgroundColor: isDark ? 'rgba(16,185,129,0.22)' : 'rgba(16,185,129,0.15)',
        color: isDark ? '#ecfdf5' : '#064e3b',
      },
    },
    { dark: isDark }
  );
}

const LatexEditor = forwardRef(function LatexEditor(
  {
    file,
    value,
    onChange,
    diagnostics = [],
    theme = 'dark',
    bibEntries = {},
    trackedLines = [],
    remotePeers = [],
    onCursorChange,
    onCompileShortcut,
    onInsertSnippet,
  },
  ref
) {
  const hostRef = useRef(null);
  const viewRef = useRef(null);
  const themeCompRef = useRef(new Compartment());
  const onChangeRef = useRef(onChange);
  const onCompileRef = useRef(onCompileShortcut);
  const onCursorRef = useRef(onCursorChange);
  const bibRef = useRef(bibEntries);
  const [cursorInfo, setCursorInfo] = useState({ line: 1, col: 1 });
  const [copiedImgCmd, setCopiedImgCmd] = useState(false);

  onChangeRef.current = onChange;
  onCompileRef.current = onCompileShortcut;
  onCursorRef.current = onCursorChange;
  bibRef.current = bibEntries;

  useImperativeHandle(ref, () => ({
    insertTextAtCursor(text) {
      const view = viewRef.current;
      if (!view) return;
      const { from, to } = view.state.selection.main;
      view.dispatch({
        changes: { from, to, insert: text },
        selection: { anchor: from + text.length },
      });
      view.focus();
    },
    jumpToLine(lineNum) {
      const view = viewRef.current;
      if (!view) return;
      const clamped = Math.max(1, Math.min(lineNum, view.state.doc.lines));
      const line = view.state.doc.line(clamped);
      view.dispatch({
        selection: { anchor: line.from },
        effects: EditorView.scrollIntoView(line.from, { y: 'center' }),
      });
      view.focus();
    },
    getSelection() {
      const view = viewRef.current;
      if (!view) return '';
      const { from, to } = view.state.selection.main;
      return from !== to ? view.state.sliceDoc(from, to) : '';
    },
  }));

  const isImage = file?.kind === 'image';

  // Mount CodeMirror 6 instance
  useEffect(() => {
    if (!hostRef.current || isImage) return;

    const latexAutocomplete = (context) => {
      // 1. Live \cite{key} autocomplete from project .bib entries!
      const citeMatch = context.matchBefore(/\\cite\{[^}\s,]*/);
      if (citeMatch) {
        const prefixLen = '\\cite{'.length;
        const from = citeMatch.from + prefixLen;
        const entries = Object.values(bibRef.current || {});
        if (entries.length > 0) {
          return {
            from,
            options: entries.map((e) => ({
              label: e.key,
              type: 'constant',
              detail: `${e.year || 'n.d.'} — ${(e.title || '').slice(0, 34)}`,
              info: `${e.author || 'Unknown'} (${e.year || 'n.d.'}). ${e.title || e.key}`,
            })),
            validFor: /^[^}\s,]*$/,
          };
        }
      }

      // 2. Standard LaTeX command & resume macro autocomplete
      const word = context.matchBefore(/\\[a-zA-Z]*/);
      if (!word || (word.from === word.to && !context.explicit)) return null;
      return {
        from: word.from,
        options: LATEX_COMPLETIONS,
        validFor: /^\\[a-zA-Z]*$/,
      };
    };

    const isDark = theme === 'dark';
    const state = EditorState.create({
      doc: value || '',
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        drawSelection(),
        history(),
        indentOnInput(),
        bracketMatching(),
        closeBrackets(),
        highlightSelectionMatches(),
        StreamLanguage.define(stex),
        autocompletion({ override: [latexAutocomplete] }),
        lintGutter(),
        linter(() => []),
        trackChangesField,
        remotePeersField,
        EditorView.lineWrapping,
        themeCompRef.current.of([
          makeStudioTheme(isDark),
          syntaxHighlighting(isDark ? darkHighlight : lightHighlight),
        ]),
        keymap.of([
          {
            key: 'Mod-s',
            preventDefault: true,
            run: () => {
              onCompileRef.current?.('quick');
              return true;
            },
          },
          {
            key: 'Mod-Enter',
            preventDefault: true,
            run: () => {
              onCompileRef.current?.('wasm');
              return true;
            },
          },
          ...closeBracketsKeymap,
          ...defaultKeymap,
          ...searchKeymap,
          ...historyKeymap,
          indentWithTab,
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current?.(update.state.doc.toString());
          }
          if (update.selectionSet || update.docChanged) {
            const head = update.state.selection.main.head;
            const line = update.state.doc.lineAt(head);
            const info = { line: line.number, col: head - line.from + 1, pos: head };
            setCursorInfo(info);
            onCursorRef.current?.(info);
          }
        }),
      ],
    });

    const view = new EditorView({ state, parent: hostRef.current });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isImage, file?.id]);

  // Sync external updates (project switch, restore, reject hunk, remote Yjs update)
  useEffect(() => {
    const view = viewRef.current;
    if (!view || isImage) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value || '' },
      });
    }
  }, [value, isImage]);

  // Switch dark/light theme live
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const isDark = theme === 'dark';
    view.dispatch({
      effects: themeCompRef.current.reconfigure([
        makeStudioTheme(isDark),
        syntaxHighlighting(isDark ? darkHighlight : lightHighlight),
      ]),
    });
  }, [theme]);

  // Push live LaTeX lint diagnostics
  useEffect(() => {
    const view = viewRef.current;
    if (!view || isImage) return;
    const docLen = view.state.doc.length;
    const cmDiagnostics = diagnostics
      .filter((d) => d.from !== undefined && d.severity !== 'info')
      .map((d) => ({
        from: Math.min(Math.max(0, d.from), docLen),
        to: Math.min(Math.max(0, Math.max(d.to, d.from + 1)), docLen),
        severity: d.severity === 'error' ? 'error' : 'warning',
        message: d.message,
      }));
    view.dispatch(setDiagnostics(view.state, cmDiagnostics));
  }, [diagnostics, value, isImage]);

  // Push Track Changes line highlights
  useEffect(() => {
    const view = viewRef.current;
    if (!view || isImage) return;
    view.dispatch({ effects: setHighlightLinesEffect.of(trackedLines) });
  }, [trackedLines, value, isImage]);

  // Push live remote collaborator cursors
  useEffect(() => {
    const view = viewRef.current;
    if (!view || isImage) return;
    view.dispatch({ effects: setRemotePeersEffect.of(remotePeers) });
  }, [remotePeers, value, isImage]);

  const errorCount = diagnostics.filter((d) => d.severity === 'error').length;
  const warnCount = diagnostics.filter((d) => d.severity === 'warning').length;
  const lineCount = (value || '').split('\n').length;
  const bibCount = Object.keys(bibEntries || {}).length;

  if (isImage && file) {
    const includeSnippet = `\\includegraphics[width=2.4cm]{${file.path}}`;
    const byteSize = Math.round(((file.content || '').length * 3) / 4);
    return (
      <div className="flex flex-col h-full bg-slate-50 dark:bg-slate-950">
        <div className="h-9 shrink-0 px-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 font-mono text-[11px] text-slate-700 dark:text-slate-200">
            <ImageIcon className="w-3.5 h-3.5 text-purple-500" />
            <span>{file.path}</span>
          </div>
          <span className="text-[10.5px] text-slate-400">{formatBytes(byteSize)}</span>
        </div>

        <div className="flex-1 overflow-auto flex flex-col items-center justify-center p-6 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-lg max-w-md w-full flex items-center justify-center">
            <img src={file.content} alt={file.path} className="max-h-72 w-auto rounded-md object-contain" />
          </div>
          <div className="flex flex-col sm:flex-row items-center gap-2 w-full max-w-md">
            <code className="flex-1 w-full truncate px-3 py-2 rounded-lg bg-slate-200/70 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono text-[11px] text-slate-800 dark:text-slate-200">
              {includeSnippet}
            </code>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(includeSnippet);
                setCopiedImgCmd(true);
                setTimeout(() => setCopiedImgCmd(false), 1500);
                onInsertSnippet?.(includeSnippet);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold shrink-0"
            >
              {copiedImgCmd ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedImgCmd ? 'Copied' : 'Copy LaTeX'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-w-0 bg-white dark:bg-[#0b1120] overflow-hidden">
      <div className="h-9 shrink-0 px-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <FileCode2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <span className="font-mono text-[11.5px] font-medium text-slate-800 dark:text-slate-100 truncate">
            {file?.path || 'main.tex'}
          </span>
          {bibCount > 0 && (
            <span className="hidden lg:inline-flex text-[9.5px] font-mono px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300">
              {bibCount} cite{bibCount === 1 ? '' : 's'}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 text-[10.5px] text-slate-500 dark:text-slate-400 shrink-0">
          {remotePeers.length > 0 && (
            <span className="inline-flex items-center gap-1 text-sky-500 font-medium">
              {remotePeers.length} live
            </span>
          )}
          <span className="hidden xl:inline">CodeMirror 6 • LaTeX</span>
          {errorCount > 0 && (
            <span className="inline-flex items-center gap-1 text-rose-500 font-semibold">
              <AlertCircle className="w-3 h-3" />
              {errorCount}
            </span>
          )}
          {warnCount > 0 && (
            <span className="inline-flex items-center gap-1 text-amber-500 font-semibold">
              <AlertTriangle className="w-3 h-3" />
              {warnCount}
            </span>
          )}
        </div>
      </div>

      <div ref={hostRef} className="flex-1 min-h-0 overflow-hidden" />

      <div className="h-6 shrink-0 px-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-3">
          <span>
            Ln {cursorInfo.line}, Col {cursorInfo.col}
          </span>
          <span>{lineCount} lines</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline">Ctrl+Enter WASM PDF • Ctrl+S save</span>
          <span>UTF-8</span>
        </div>
      </div>
    </div>
  );
});

export default LatexEditor;
