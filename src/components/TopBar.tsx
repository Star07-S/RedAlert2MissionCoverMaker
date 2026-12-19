interface TopBarProps {
  hasProject: boolean
  projectPath: string | null
  dirty: boolean
  canUndo: boolean
  canRedo: boolean
  onNew: () => void
  onOpen: () => void
  onSave: () => void
  onSaveAs: () => void
  onUndo: () => void
  onRedo: () => void
  onExport: () => void
  onAssets: () => void
}

function baseName(filePath: string): string {
  const parts = filePath.split(/[\\/]/)
  return parts[parts.length - 1] || filePath
}

export function TopBar({
  hasProject,
  projectPath,
  dirty,
  canUndo,
  canRedo,
  onNew,
  onOpen,
  onSave,
  onSaveAs,
  onUndo,
  onRedo,
  onExport,
  onAssets
}: TopBarProps): React.JSX.Element {
  const fileLabel = hasProject ? (projectPath ? baseName(projectPath) : '未保存工程') : '空白工作区'
  return (
    <header className="topbar">
      <div className="brand" aria-label="红色警戒2任务封面制作器">
        <span className="brand-mark">RA2</span>
        <span className="brand-text">
          <strong>任务封面制作器</strong>
          <small>RED ALERT 2 · MISSION COVER MAKER</small>
        </span>
      </div>

      <div className="topbar-actions">
        <button type="button" className="toolbar-button primary" onClick={onNew} data-testid="new-project-button">
          新建工程
        </button>
        <button type="button" className="toolbar-button" onClick={onOpen} data-testid="open-project-button">
          打开
        </button>
        <button
          type="button"
          className="toolbar-button"
          onClick={onSave}
          disabled={!hasProject}
          data-testid="save-project-button"
        >
          保存
        </button>
        <button
          type="button"
          className="toolbar-button"
          onClick={onSaveAs}
          disabled={!hasProject}
          data-testid="save-as-button"
        >
          另存为
        </button>
        <span className="toolbar-divider" />
        <button
          type="button"
          className="icon-button"
          title="撤销 (Ctrl+Z)"
          aria-label="撤销"
          disabled={!hasProject || !canUndo}
          onClick={onUndo}
          data-testid="undo-button"
        >
          ↶
        </button>
        <button
          type="button"
          className="icon-button"
          title="重做 (Ctrl+Y)"
          aria-label="重做"
          disabled={!hasProject || !canRedo}
          onClick={onRedo}
          data-testid="redo-button"
        >
          ↷
        </button>
        <span className="toolbar-divider" />
        <button type="button" className="toolbar-button" onClick={onAssets} data-testid="assets-button">
          素材管理
        </button>
        <button
          type="button"
          className="toolbar-button export-button"
          disabled={!hasProject}
          onClick={onExport}
          data-testid="export-button"
        >
          导出 SHP / PAL
        </button>
      </div>

      <div className={`project-state${dirty ? ' dirty' : ''}`} title={projectPath ?? '尚未保存为 .fmt'}>
        <span className="project-state-dot" />
        <span>{fileLabel}{dirty ? ' *' : ''}</span>
      </div>
    </header>
  )
}
