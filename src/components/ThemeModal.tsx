import { useEffect, useState } from 'react'
import type { AssetManifest } from '@shared/types'
import { getTheme } from '@shared/project'
import { Modal } from './Modal'

interface ThemeModalProps {
  manifest: AssetManifest
  currentThemeId: string
  onClose: () => void
  onApply: (options: { themeId: string; addEmblem: boolean; addUnits: boolean }) => void
}

export function ThemeModal({ manifest, currentThemeId, onClose, onApply }: ThemeModalProps): React.JSX.Element {
  const [themeId, setThemeId] = useState(currentThemeId)
  const [addEmblem, setAddEmblem] = useState(true)
  const [addUnits, setAddUnits] = useState(true)
  const selected = manifest.themes[themeId] ?? getTheme(manifest, currentThemeId)
  const isGray = selected.mode === 'gray'

  useEffect(() => {
    setThemeId(currentThemeId)
  }, [currentThemeId])

  const apply = (): void => {
    onApply({ themeId: selected.id, addEmblem: !isGray && addEmblem, addUnits: !isGray && addUnits })
  }

  return (
    <Modal title="编辑主题" onClose={onClose} width={640} testId="theme-modal">
      <p className="modal-lead">
        主题会改变地图与主题层（底图、装饰、框线等）的主色；<strong>箭头与防御使用各自颜色，可在属性面板中单独调整，不随主题换色</strong>。
      </p>

      <div className="theme-grid" role="radiogroup" aria-label="主题">
        {manifest.themeList.map((theme) => {
          const active = theme.id === selected.id
          return (
            <button
              key={theme.id}
              type="button"
              role="radio"
              aria-checked={active}
              className={`theme-card${active ? ' active' : ''}`}
              onClick={() => setThemeId(theme.id)}
              data-testid={`theme-option-${theme.id}`}
            >
              <span className="theme-swatch" style={{ background: theme.background }}>
                <span className="theme-swatch-accent" style={{ background: theme.accent }} />
              </span>
              <span className="theme-name">{theme.name}</span>
              <span className="theme-meta">{theme.mode === 'gray' ? '默认 · 不添加任何主题' : theme.id.toUpperCase()}</span>
            </button>
          )
        })}
      </div>

      <div className={`theme-options${isGray ? ' disabled' : ''}`}>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={!isGray && addEmblem}
            disabled={isGray}
            onChange={(event) => setAddEmblem(event.target.checked)}
            data-testid="theme-add-emblem"
          />
          <span>
            <strong>阵营图标</strong>
            <small>勾选后：若还没有阵营图标，则在默认位置添加一个；已有主题管理的图标会随阵营更新，不重复添加。</small>
          </span>
        </label>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={!isGray && addUnits}
            disabled={isGray}
            onChange={(event) => setAddUnits(event.target.checked)}
            data-testid="theme-add-units"
          />
          <span>
            <strong>3 个单位图标</strong>
            <small>勾选后：若还没有由主题添加的单位图标，则在默认位置加入 3 个（暂用占位图标）。加入后可在对象管理栏逐个替换、移动或删除。</small>
          </span>
        </label>
      </div>

      <div className="modal-note">
        灰色“无主题”不会添加任何图标；切换到盟军 / 苏军 / 尤里后，地图与主题装饰用对应主色，已由主题管理的阵营图标会同步为新阵营图标。
      </div>

      <div className="modal-actions">
        <button type="button" className="toolbar-button" onClick={onClose} data-testid="theme-cancel">
          取消
        </button>
        <button type="button" className="toolbar-button primary" onClick={apply} data-testid="theme-apply">
          应用主题
        </button>
      </div>
    </Modal>
  )
}
