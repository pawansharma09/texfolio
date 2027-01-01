import { FolderTree, Sigma, Sparkles } from 'lucide-react';
import ProjectTree from './ProjectTree';
import SymbolPalette from './SymbolPalette';
import AssistantPanel from './AssistantPanel';

export default function LeftSidebar({
  activeTab,
  onTabChange,
  projects,
  activeProject,
  activeFilePath,
  source,
  diagnostics,
  pendingFixRequest,
  onClearFixRequest,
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
  onInsertAtCursor,
  onInsertInPreamble,
  onAppendToBody,
  onApplyDocument,
  onCreateProjectFromLatex,
  onGetSelection,
  onShowToast,
  onUploadBib,
  bibCount = 0,
}) {
  const tabs = [
    { id: 'files', label: 'Files', icon: FolderTree },
    { id: 'symbols', label: 'Symbols', icon: Sigma },
    { id: 'ai', label: 'AI / ATS', icon: Sparkles },
  ];

  return (
    <aside className="flex flex-col h-full bg-slate-50/90 dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800 min-w-0 overflow-hidden">
      <div className="flex items-center border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-1.5 pt-1.5 gap-1 shrink-0">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-[11px] font-semibold rounded-t-md border-b-2 transition-colors ${
                active
                  ? 'border-emerald-500 text-emerald-700 dark:text-emerald-300 bg-emerald-500/5'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex-1 min-h-0 overflow-hidden">
        {activeTab === 'files' && (
          <ProjectTree
            projects={projects}
            activeProject={activeProject}
            activeFilePath={activeFilePath}
            onSelectProject={onSelectProject}
            onCreateProject={onCreateProject}
            onRenameProject={onRenameProject}
            onDuplicateProject={onDuplicateProject}
            onDeleteProject={onDeleteProject}
            onExportZip={onExportZip}
            onImportZip={onImportZip}
            onSelectFile={onSelectFile}
            onCreateFile={onCreateFile}
            onRenameFile={onRenameFile}
            onDeleteFile={onDeleteFile}
            onSetMainFile={onSetMainFile}
            onUploadFiles={onUploadFiles}
          />
        )}

        {activeTab === 'symbols' && (
          <SymbolPalette
            onInsert={onInsertAtCursor}
            onUploadBib={onUploadBib}
            bibCount={bibCount}
          />
        )}

        {activeTab === 'ai' && (
          <AssistantPanel
            source={source}
            diagnostics={diagnostics}
            pendingFixRequest={pendingFixRequest}
            onClearFixRequest={onClearFixRequest}
            onInsertAtCursor={onInsertAtCursor}
            onInsertInPreamble={onInsertInPreamble}
            onAppendToBody={onAppendToBody}
            onApplyDocument={onApplyDocument}
            onCreateProjectFromLatex={onCreateProjectFromLatex}
            onGetSelection={onGetSelection}
            onShowToast={onShowToast}
          />
        )}
      </div>
    </aside>
  );
}
