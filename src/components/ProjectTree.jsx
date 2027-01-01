import { useRef, useState } from 'react';
import {
  FileCode2,
  BookOpen,
  Palette,
  Image as ImageIcon,
  File as FileIcon,
  FilePlus2,
  Upload,
  FolderPlus,
  Trash2,
  Copy,
  Pencil,
  Check,
  X,
  FolderArchive,
  Star,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import {
  formatRelativeTime,
  getFileCategory,
} from '../lib/utils';

function FileTypeIcon({ path }) {
  const cat = getFileCategory(path);
  if (cat === 'tex') return <FileCode2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />;
  if (cat === 'bib') return <BookOpen className="w-3.5 h-3.5 text-amber-500 shrink-0" />;
  if (cat === 'sty') return <Palette className="w-3.5 h-3.5 text-sky-500 shrink-0" />;
  if (cat === 'image') return <ImageIcon className="w-3.5 h-3.5 text-purple-500 shrink-0" />;
  return <FileIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
}

export default function ProjectTree({
  projects,
  activeProject,
  activeFilePath,
  onSelectProject,
  onCreateProject,
  onRenameProject,
  onDuplicateProject,
  onDeleteProject,
  onExportZip,
  onImportZip,
  onSelectFile,
  onCreateFile,
  onRenameFile,
  onDeleteFile,
  onSetMainFile,
  onUploadFiles,
}) {
  const [projectsOpen, setProjectsOpen] = useState(true);
  const [filesOpen, setFilesOpen] = useState(true);
  const [editingProjectId, setEditingProjectId] = useState(null);
  const [projectDraft, setProjectDraft] = useState('');
  const [addingFile, setAddingFile] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [editingFilePath, setEditingFilePath] = useState(null);
  const [fileDraft, setFileDraft] = useState('');

  const uploadInputRef = useRef(null);
  const zipInputRef = useRef(null);

  const commitProjectRename = (id) => {
    if (projectDraft.trim()) {
      onRenameProject(id, projectDraft.trim());
    }
    setEditingProjectId(null);
  };

  const commitNewFile = (e) => {
    e.preventDefault();
    const cleaned = newFileName.trim();
    if (cleaned) {
      onCreateFile(cleaned);
    }
    setNewFileName('');
    setAddingFile(false);
  };

  const commitFileRename = (oldPath) => {
    if (fileDraft.trim() && fileDraft.trim() !== oldPath) {
      onRenameFile(oldPath, fileDraft.trim());
    }
    setEditingFilePath(null);
  };

  const handleUploadChange = (e) => {
    if (e.target.files?.length) {
      onUploadFiles(Array.from(e.target.files));
    }
    e.target.value = '';
  };

  const handleZipChange = (e) => {
    const file = e.target.files?.[0];
    if (file) onImportZip(file);
    e.target.value = '';
  };

  const sortedFiles = [...(activeProject?.files || [])].sort((a, b) => {
    if (a.path === activeProject?.mainFile) return -1;
    if (b.path === activeProject?.mainFile) return 1;
    return a.path.localeCompare(b.path);
  });

  return (
    <div className="flex flex-col h-full text-xs overflow-y-auto">
      {/* PROJECTS SECTION */}
      <div className="border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between px-3 py-2">
          <button
            type="button"
            onClick={() => setProjectsOpen((o) => !o)}
            className="flex items-center gap-1 font-semibold text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
          >
            {projectsOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            Projects ({projects.length})
          </button>
          <div className="flex items-center gap-1">
            <input
              ref={zipInputRef}
              type="file"
              accept=".zip"
              onChange={handleZipChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => zipInputRef.current?.click()}
              title="Import .zip archive"
              className="p-1 rounded text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
            >
              <Upload className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onCreateProject}
              title="New project from template"
              className="p-1 rounded text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/15"
            >
              <FolderPlus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {projectsOpen && (
          <div className="px-2 pb-2 space-y-1 max-h-52 overflow-y-auto">
            {projects.map((proj) => {
              const isActive = proj.id === activeProject?.id;
              const isEditing = editingProjectId === proj.id;

              return (
                <div
                  key={proj.id}
                  className={`group rounded-lg px-2 py-1.5 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-emerald-500/12 dark:bg-emerald-500/15 border border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
                      : 'border border-transparent hover:bg-slate-100 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-300'
                  }`}
                  onClick={() => !isEditing && onSelectProject(proj.id)}
                >
                  {isEditing ? (
                    <div
                      className="flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        autoFocus
                        type="text"
                        value={projectDraft}
                        onChange={(e) => setProjectDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitProjectRename(proj.id);
                          if (e.key === 'Escape') setEditingProjectId(null);
                        }}
                        className="flex-1 min-w-0 px-1.5 py-0.5 rounded border border-emerald-500 bg-white dark:bg-slate-950 text-[11px] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => commitProjectRename(proj.id)}
                        className="p-0.5 text-emerald-500 hover:bg-emerald-500/15 rounded"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingProjectId(null)}
                        className="p-0.5 text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 rounded"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="min-w-0 flex-1">
                        <div className="font-medium truncate text-[11.5px] leading-snug">
                          {proj.name}
                        </div>
                        <div className="text-[10px] text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
                          <span>{proj.files?.length || 0} files</span>
                          <span>•</span>
                          <span>{formatRelativeTime(proj.updatedAt)}</span>
                        </div>
                      </div>
                      <div
                        className={`flex items-center gap-0.5 shrink-0 ${
                          isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                        } transition-opacity`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProjectId(proj.id);
                            setProjectDraft(proj.name);
                          }}
                          title="Rename project"
                          className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateProject(proj.id)}
                          title="Duplicate project"
                          className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onExportZip(proj)}
                          title="Export .zip"
                          className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400"
                        >
                          <FolderArchive className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProject(proj.id)}
                          title="Delete project"
                          className="p-1 rounded hover:bg-rose-500/20 text-slate-500 hover:text-rose-500 dark:text-slate-400"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* FILES SECTION */}
      <div className="flex-1 flex flex-col min-h-0">
        <div className="flex items-center justify-between px-3 py-2">
          <button
            type="button"
            onClick={() => setFilesOpen((o) => !o)}
            className="flex items-center gap-1 font-semibold text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
          >
            {filesOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            Files ({sortedFiles.length})
          </button>
          <div className="flex items-center gap-1">
            <input
              ref={uploadInputRef}
              type="file"
              multiple
              accept=".tex,.bib,.sty,.cls,.txt,.png,.jpg,.jpeg,.webp,.gif,.svg"
              onChange={handleUploadChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => uploadInputRef.current?.click()}
              title="Upload .tex, .bib, .sty, or image files"
              className="p-1 rounded text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
            >
              <Upload className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setFilesOpen(true);
                setAddingFile(true);
              }}
              title="New file (.tex, .bib, .sty)"
              className="p-1 rounded text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/15"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {filesOpen && (
          <div className="px-2 pb-3 space-y-0.5 flex-1 overflow-y-auto">
            {addingFile && (
              <form onSubmit={commitNewFile} className="flex items-center gap-1 px-1.5 py-1 mb-1">
                <input
                  autoFocus
                  type="text"
                  value={newFileName}
                  onChange={(e) => setNewFileName(e.target.value)}
                  placeholder="e.g. skills.tex or refs.bib"
                  onKeyDown={(e) => e.key === 'Escape' && setAddingFile(false)}
                  className="flex-1 min-w-0 px-2 py-1 rounded border border-emerald-500 bg-white dark:bg-slate-950 text-[11px] focus:outline-none"
                />
                <button
                  type="submit"
                  className="p-1 rounded bg-emerald-600 text-white hover:bg-emerald-500"
                >
                  <Check className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setAddingFile(false)}
                  className="p-1 rounded text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800"
                >
                  <X className="w-3 h-3" />
                </button>
              </form>
            )}

            {sortedFiles.map((file) => {
              const isSelected = file.path === activeFilePath;
              const isMain = file.path === activeProject?.mainFile;
              const isTex = file.path.toLowerCase().endsWith('.tex');
              const isRenaming = editingFilePath === file.path;

              return (
                <div
                  key={file.id}
                  onClick={() => !isRenaming && onSelectFile(file.path)}
                  className={`group flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-md cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-slate-200/80 dark:bg-slate-800 text-slate-900 dark:text-white font-medium'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                  }`}
                >
                  {isRenaming ? (
                    <div
                      className="flex items-center gap-1 w-full"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        autoFocus
                        type="text"
                        value={fileDraft}
                        onChange={(e) => setFileDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitFileRename(file.path);
                          if (e.key === 'Escape') setEditingFilePath(null);
                        }}
                        className="flex-1 min-w-0 px-1.5 py-0.5 rounded border border-emerald-500 bg-white dark:bg-slate-950 text-[11px] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => commitFileRename(file.path)}
                        className="p-0.5 text-emerald-500"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <FileTypeIcon path={file.path} />
                        <span className="truncate font-mono text-[11px]">{file.path}</span>
                        {isMain && (
                          <span
                            title="Root compile file"
                            className="shrink-0 inline-flex items-center text-[9px] font-sans font-semibold px-1 py-0.2 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                          >
                            main
                          </span>
                        )}
                      </div>

                      <div
                        className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {isTex && !isMain && (
                          <button
                            type="button"
                            onClick={() => onSetMainFile(file.path)}
                            title="Set as main document"
                            className="p-1 rounded hover:bg-slate-300/60 dark:hover:bg-slate-700 text-slate-500 hover:text-amber-500"
                          >
                            <Star className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingFilePath(file.path);
                            setFileDraft(file.path);
                          }}
                          title="Rename file"
                          className="p-1 rounded hover:bg-slate-300/60 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteFile(file.path)}
                          title="Delete file"
                          className="p-1 rounded hover:bg-rose-500/20 text-slate-500 hover:text-rose-500"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}

            <div className="pt-3 px-1">
              <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700/80 p-2.5 text-center bg-slate-50/70 dark:bg-slate-900/40">
                <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Stored locally in <strong>IndexedDB</strong>. Upload{' '}
                  <code className="font-mono">.tex</code>, <code className="font-mono">.bib</code>,{' '}
                  <code className="font-mono">.sty</code>, or images anytime.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
