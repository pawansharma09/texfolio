# TeXFolio — Overleaf-Style LaTeX Resume Studio

A modern, responsive, **zero-compile-server** LaTeX Resume Studio built with **Vite**, **React**, **Tailwind CSS**, **CodeMirror 6**, **IndexedDB (`idb`)**, **BusyTeX WebAssembly (`pdfLaTeX`)**, **`latex.js` + KaTeX**, **`pdfjs-dist`**, **Yjs + PeerJS (WebRTC)**, **GitHub REST API**, **`@vercel/analytics`**, and **`gemini-3.5-flash-lite`** via a secure Vercel Serverless Function (`/api/ai`).

Designed to run completely free on **Vercel Hobby**.

---

## Feature Overview

- **Resizable 3-Pane Studio & Mobile Tabs**: Dark/light theme with draggable vertical splitters (`Files / Symbols / AI` sidebar, CodeMirror 6 editor with line numbers & lint gutter, Live Preview / Compiled PDF viewer). Automatically switches to bottom tab navigation (`Files`, `Editor`, `Preview`, `AI`) below `768px`.
- **Multi-File IndexedDB Projects + `.zip` Export/Import**: Unlimited local projects containing `.tex`, `.bib`, `.sty`, and image assets with rename, duplicate, delete, file upload, main-document selection, and JSZip archive import/export.
- **3 Single-Page ATS Templates**:
  1. **Software Engineer (Jake-Style, Letter)** — includes `\pdfgentounicode=1`, `\input{glyphtounicode}`, companion `.sty`, `.bib`, and `coverletter.tex`.
  2. **Data / AI Analyst (Letter)** — metrics-driven layout with inline KaTeX math (`F_1`, `p < 0.01`, elasticity equation) and `.bib` citations.
  3. **General Fresher / Corporate (A4)** — clean campus/corporate single-page resume.
- **Hybrid Instant Preview + Real BusyTeX WASM PDF Compile**:
  - Instant Preview while typing using `latex.js` + `katex` + faithful Computer Modern-style pagination.
  - Real **`pdfLaTeX` WebAssembly** compilation via **BusyTeX (TeX Live 2026)** in a classic Web Worker (`public/busytex-host.worker.js`), loaded **lazily only on Compile PDF / `Ctrl+Enter`**, cached in the browser **Cache API** (`texfolio-busytex-v1`), with automatic mirror fallback (`texlyre.github.io` → `busytex.github.io`).
  - Safe compile-time injection of `\usepackage[T1]{fontenc}`, `\usepackage{lmodern}`, and tiny `.sty` compatibility shims into virtual MEMFS (your raw `.tex` file stays untouched).
  - Structured LaTeX compile log parser with clickable `L<line>` badges, single-page **Overflow** warning, raw `.tex` download, PDF download, and `pdfjs-dist` HiDPI viewer with zoom, fit-to-width, and collapsible page thumbnails.
- **Full Version History & Track Changes**:
  - IndexedDB snapshots auto-saved every 2 minutes of active editing plus manual **Save Labeled Version**, inline line-by-line diffs (`diff`), and one-click **Restore** (takes a safety backup first).
  - Toggleable **Track Changes** mode highlighting insertions/edits inside CodeMirror with per-change **Accept / Reject** and **Accept All / Reject All**.
- **Real-Time Multi-User Collaboration (`Yjs` + `PeerJS`)**:
  - Generate a shareable `?room=<ROOM_ID>` link for conflict-free simultaneous editing via WebRTC with live peer cursor flags, presence pills, and a real-time **Room Chat** drawer.
- **GitHub Sync (BYO Token)**:
  - Pull and push project files atomically via the GitHub REST / Git Data API using a fine-grained Personal Access Token (memory-only by default, optional `localStorage` persistence with a clear security note).
- **AI Resume Assistant (`gemini-3.5-flash-lite` via `/api/ai`)**:
  - **Auto-Fix LaTeX Error** (`thinkingLevel: "medium"`) with patch diff preview & one-click Apply.
  - **Bullet Point Enhancer** (`thinkingLevel: "minimal"`) + instant offline verb improver.
  - **ATS Score & JD Tailor** (`thinkingLevel: "minimal"`) returning structured JSON (`matchScore`, `missingKeywords`, `sectionFeedback`, `suggestedBullets`) + offline ATS Readiness checker.
  - **Resume PDF / Text → LaTeX Converter** (`thinkingLevel: "minimal"`): extracts PDF text client-side via `pdfjs-dist` before sending text to `/api/ai`.
  - **Grammar & Tone Polish** (`thinkingLevel: "minimal"`) preserving all LaTeX commands and escapes with diff preview.
- **Citation & Symbol Tools**: Searchable symbol & snippet palette (`Resume Snippets`, `Formatting`, `Math & Greek`, `ATS Icons`, `Bullet Layouts`, `Environments`), `.bib` upload, and inline `\cite{}` autocomplete in CodeMirror.
- **Seamless Offline Mode**: Production Service Worker (`public/sw.js`) caches the app shell so editing, previewing, and IndexedDB auto-saves work smoothly while disconnected.

---

## Architecture Diagram

```mermaid
flowchart LR
    U["Browser UI (React + Tailwind)"] --> CM["CodeMirror 6 Editor\n(stex, lint gutter, \\cite autocomplete)"]
    U --> IDB["IndexedDB (idb)\nProjects, Assets & Snapshots"]
    U --> SW["Service Worker (sw.js)\nOffline App Shell"]
    U --> INST["Instant Preview\n(latex.js + KaTeX)"]
    U --> PDFJS["PDF Viewer & Extractor\n(pdfjs-dist)"]
    U -- "Ctrl+Enter / Compile PDF" --> WW["BusyTeX WASM Worker\n(public/busytex-host.worker.js)"]
    WW <--> CACHE["Browser Cache API\n(texfolio-busytex-v1)"]
    WW -. "Lazy fetch on first compile" .-> CDN["TeXlyre / BusyTeX\nGitHub Pages CDN"]
    U <--> CRDT["Yjs CRDT + PeerJS\nWebRTC Mesh / Chat"]
    U -- "BYO PAT" --> GH["GitHub REST / Git Data API"]
    U -- "POST /api/ai" --> FN["Vercel Serverless Function\n(/api/ai.js)"]
    FN -- "x-goog-api-key" --> GEM["Gemini API\n(gemini-3.5-flash-lite)"]
```

---

## Local Setup

```bash
npm install
npm run dev
```

For testing the `/api/ai` Vercel Serverless Function locally:

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Add your Google AI Studio key:
   ```env
   GEMINI_API_KEY=your_key_here
   ```
3. Run with the Vercel CLI:
   ```bash
   npx vercel dev
   ```

> **Note:** Running plain `npm run dev` serves the Vite frontend (everything except `/api/ai`, including IndexedDB, Instant Preview, WASM PDF compilation, Version History, Track Changes, Collaboration, GitHub Sync, and offline ATS scoring).

---

## `GEMINI_API_KEY` & Model Safety Rules (`/api/ai.js`)

The serverless proxy calls `gemini-3.5-flash-lite` strictly from the backend using `process.env.GEMINI_API_KEY` sent via the `x-goog-api-key` header:

- **Zero forbidden sampling parameters**: Never sends `temperature`, `top_p`, `top_k`, `frequency_penalty`, or `presence_penalty`; formatting and quality are controlled through `systemInstruction` and `responseMimeType: "application/json"`.
- **Safe turn structure**: Always guarantees `contents` never ends with a `"model"` role turn.
- **Task-tuned thinking levels**: `thinkingLevel: "minimal"` for fast tasks (`bullet`, `ats`, `convert`, `polish`) and `"medium"` for complex LaTeX error fixing (`fix`).
- **Rate limits & privacy**: Handles HTTP `429` cleanly with `Retry-After`, enforces a lightweight per-client daily counter (`25` calls/day, UTC reset, in-memory per serverless instance), and displays a privacy notice reminding users not to paste sensitive personal IDs.

---

## Vercel Deployment Steps

1. Push `latex-resume-studio` to a GitHub repository.
2. Import the repository in **Vercel** (`Framework Preset: Vite`, `Build Command: npm run build`, `Output Directory: dist`).
3. In **Project Settings → Environment Variables**, add:
   - `GEMINI_API_KEY` = your Google AI Studio API key
4. Deploy! `vercel.json` handles SPA rewrites while leaving `/api/*` routed to your serverless function.

### Vercel Analytics

`<Analytics />` from `@vercel/analytics/react` is mounted inside `src/main.jsx`. Enable **Web Analytics** in your Vercel project dashboard to start collecting privacy-friendly page-view metrics automatically.

---

## WASM Compiler Trade-Offs

| Aspect | BusyTeX WASM (Browser) | Server / Local `pdflatex` |
| :--- | :--- | :--- |
| **Hosting Cost** | **Free** (works on Vercel Hobby, zero compile server) | Requires Docker/VM server or local install |
| **First Compile** | Downloads ~31 MB WASM + ~88 MB `texlive-basic.data` once (cached in Cache API) | Instant once server/TeX Live is installed |
| **Subsequent Compiles** | Fast (~1–3s directly from Cache API, works offline) | ~0.5–2s |
| **Package Coverage** | `texlive-basic` + lightweight MEMFS shims (`fullpage`, `titlesec`, `enumitem`, `xcolor`, `marvosym`, `latexsym`) | Full 4 GB+ TeX Live distribution |
| **Privacy** | `.tex` files and images never leave your device | Files uploaded to compile server |

---

## Overleaf Feature Comparison

| Feature | TeXFolio (Free / Self-Host) | Overleaf Free | Overleaf Paid |
| :--- | :---: | :---: | :---: |
| CodeMirror 6 LaTeX editor + lint gutter | Yes | Yes | Yes |
| Unlimited multi-file projects (`.tex/.bib/.sty/img`) | Yes (IndexedDB) | Limited | Yes |
| Instant Preview (`latex.js` + KaTeX) | Yes | No | No |
| Client-side `pdfLaTeX` WASM + offline editing | Yes | Cloud only | Cloud only |
| Full Version History & inline diffs | Yes | 24h only | Yes |
| Track Changes (Accept / Reject hunks) | Yes | No | Yes |
| Real-time multi-user room & chat | Yes (`Yjs` + `PeerJS`) | 1 collaborator | Unlimited |
| GitHub Sync (BYO Fine-Grained PAT) | Yes | No | Yes |
| AI Resume Assistant (`gemini-3.5-flash-lite`) | Yes (`/api/ai`) | Limited / Add-on | Add-on |
| `.zip` export/import & raw `.tex`/PDF download | Yes | Yes | Yes |

---

## Scripts

```bash
npm run dev      # Start Vite dev server
npm run build    # Production build -> dist/
npm run preview  # Preview production build locally
```
