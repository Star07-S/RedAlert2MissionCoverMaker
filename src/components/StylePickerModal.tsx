import { useEffect, useState } from 'react'
import type { AssetManifest, MarkerStyleDef } from '@shared/types'
import { Modal } from './Modal'
import type { ImageRuntime } from '../lib/imageRuntime'
import { arrowProcessOptions, shieldProcessOptions } from '../lib/imageOptions'

interface StyleCardProps {
  style: MarkerStyleDef
  kind: 'arrow' | 'shield'
  runtime: ImageRuntime
  active: boolean
  onSelect: () => void
}

function StyleCard({ style, kind, runtime, active, onSelect }: StyleCardProps): React.JSX.Element {
  const [preview, setPreview] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const options = kind === 'arrow' ? arrowProcessOptions(style) : shieldProcessOptions(style)
    runtime
      .getProcessed(`res:${style.file}`, options)
      .then((canvas) => {
        if (!cancelled) setPreview(canvas.toDataURL('image/png'))
      })
      .catch(() => {
        if (!cancelled) setPreview(null)
      })
    return () => {
      cancelled = true
    }
  }, [style, kind, runtime])

  return (
    <button
      type="button"
      className={`style-card${active ? ' active' : ''}`}
      onClick={onSelect}
      data-testid={`style-option-${style.id}`}
    >
      <span className="style-preview">
        {preview ? <img src={preview} alt="" draggable={false} /> : <span className="style-preview-empty">加载中…</span>}
      </span>
      <span className="style-name">{style.name}</span>
      {style.color ? (
        <span className="style-meta">
          <span className="color-dot" style={{ background: style.color }} />
          默认 {style.color.toUpperCase()}
        </span>
      ) : (
        <span className="style-meta">独立样式</span>
      )}
    </button>
  )
}

interface StylePickerModalProps {
  kind: 'arrow' | 'shield'
  manifest: AssetManifest
  runtime: ImageRuntime
  currentStyleId?: string
  onSelect: (styleId: string) => void
  onClose: () => void
}

export function StylePickerModal({ kind, manifest, runtime, currentStyleId, onSelect, onClose }: StylePickerModalProps): React.JSX.Element {
  const styles = Object.values(kind === 'arrow' ? manifest.arrows : manifest.shields)

  return (
    <Modal
      title={kind === 'arrow' ? '选择箭头样式' : '选择防御样式'}
      onClose={onClose}
      width={760}
      testId="style-picker-modal"
    >
      <p className="modal-lead">
        点击样式即可加入。旧箭头/防御素材的蓝底会自动去除；样式颜色与地图主题无关，加入后可在右侧属性面板单独调整。
      </p>
      <div className="style-grid">
        {styles.map((style) => (
          <StyleCard
            key={style.id}
            style={style}
            kind={kind}
            runtime={runtime}
            active={style.id === currentStyleId}
            onSelect={() => onSelect(style.id)}
          />
        ))}
      </div>
      <div className="modal-actions">
        <button type="button" className="toolbar-button" onClick={onClose}>
          取消
        </button>
      </div>
    </Modal>
  )
}
