import { useEffect, useMemo, useState } from 'react'
import type { AssetManifest, UnitDef, UnitSide } from '@shared/types'
import { makeResRef } from '@shared/types'
import { Modal } from './Modal'
import type { ImageRuntime } from '../lib/imageRuntime'
import { pickLocalImage } from '../lib/files'
import { toastError } from '../lib/toast'

export type UnitPickerSelection = { kind: 'unit'; unit: UnitDef } | { kind: 'file'; file: File }

const SIDE_TABS: Array<{ id: 'all' | UnitSide; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'allied', label: '盟军' },
  { id: 'soviet', label: '苏军' },
  { id: 'yuri', label: '尤里' },
  { id: 'other', label: '其它' }
]

function UnitCard({
  unit,
  runtime,
  onSelect
}: {
  unit: UnitDef
  runtime: ImageRuntime
  onSelect: () => void
}): React.JSX.Element {
  const [preview, setPreview] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    runtime
      .getProcessed(makeResRef(unit.file), { key: 'none', tint: null, trimAlpha: false })
      .then((canvas) => {
        if (!cancelled) setPreview(canvas.toDataURL('image/png'))
      })
      .catch(() => {
        if (!cancelled) setPreview(null)
      })
    return () => {
      cancelled = true
    }
  }, [unit, runtime])

  return (
    <button type="button" className="unit-card" onClick={onSelect} data-testid={`unit-option-${unit.id}`} title={unit.name}>
      <span className="unit-icon-frame">
        {preview ? <img src={preview} alt={unit.name} draggable={false} /> : <span>加载中…</span>}
      </span>
      <span className="unit-name">{unit.name}</span>
    </button>
  )
}

interface UnitPickerModalProps {
  manifest: AssetManifest
  runtime: ImageRuntime
  title?: string
  onSelect: (selection: UnitPickerSelection) => void
  onClose: () => void
}

export function UnitPickerModal({ manifest, runtime, title = '选择单位图标', onSelect, onClose }: UnitPickerModalProps): React.JSX.Element {
  const [tab, setTab] = useState<'all' | UnitSide>('all')
  const [query, setQuery] = useState('')

  const units = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    return Object.values(manifest.units).filter((unit) => {
      if (tab !== 'all' && unit.side !== tab) return false
      if (!normalized) return true
      return unit.name.toLowerCase().includes(normalized) || unit.id.toLowerCase().includes(normalized)
    })
  }, [manifest.units, query, tab])

  const importLocal = async (): Promise<void> => {
    try {
      const file = await pickLocalImage('image/png,image/jpeg')
      if (file) onSelect({ kind: 'file', file })
    } catch (error) {
      toastError(error)
    }
  }

  return (
    <Modal title={title} onClose={onClose} width={860} className="unit-picker-modal" testId="unit-picker-modal">
      <div className="unit-picker-toolbar">
        <div className="segmented">
          {SIDE_TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`segment${tab === item.id ? ' active' : ''}`}
              onClick={() => setTab(item.id)}
              data-testid={`unit-tab-${item.id}`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <input
          className="text-input unit-search"
          type="search"
          placeholder="搜索单位名称…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          data-testid="unit-search"
        />
        <button type="button" className="toolbar-button" onClick={() => void importLocal()} data-testid="unit-import-local">
          从本地图片…
        </button>
      </div>
      <div className="unit-grid-wrap">
        <div className="unit-grid">
          {units.map((unit) => (
            <UnitCard
              key={unit.id}
              unit={unit}
              runtime={runtime}
              onSelect={() => onSelect({ kind: 'unit', unit })}
            />
          ))}
          {units.length === 0 ? <div className="empty-hint">没有符合条件的单位图标。</div> : null}
        </div>
      </div>
      <div className="modal-actions">
        <span className="unit-count">共 {units.length} 个单位图标 · 76×60</span>
        <button type="button" className="toolbar-button" onClick={onClose}>
          取消
        </button>
      </div>
    </Modal>
  )
}
