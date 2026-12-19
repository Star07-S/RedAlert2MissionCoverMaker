interface StartScreenProps {
  onNew: () => void
  onOpen: () => void
}

export function StartScreen({ onNew, onOpen }: StartScreenProps): React.JSX.Element {
  return (
    <div className="start-screen">
      <div className="start-screen-grid" aria-hidden="true" />
      <div className="start-hero">
        <span className="start-kicker">RED ALERT 2 · MISSION COVER MAKER</span>
        <h1>从这里开始制作任务封面</h1>
        <p>
          当前是空白工作区。新建工程后，从世界地图、南极、北极或自己的底图开始；在画布上右键添加箭头、防御、小框、大框与预览图。
        </p>
        <div className="start-actions">
          <button type="button" className="hero-button primary" onClick={onNew} data-testid="start-new-button">
            新建工程
          </button>
          <button type="button" className="hero-button" onClick={onOpen} data-testid="start-open-button">
            打开 .fmt 工程
          </button>
        </div>
        <ul className="start-points">
          <li><strong>灰色无主题</strong> 起步，后续按需切换盟军 / 苏军 / 尤里</li>
          <li><strong>800×520</strong> 游戏默认画布，导出 8 位 SHP + 自动 PAL</li>
          <li><strong>.fmt 临时保存</strong>，编辑到一半也能继续</li>
        </ul>
      </div>
    </div>
  )
}
