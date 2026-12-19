import type { BaseSource, AssetManifest } from '@shared/types'
import { Modal } from './Modal'
import { pickLocalImage } from '../lib/files'
import { toastError } from '../lib/toast'

interface NewProjectModalProps {
  manifest: AssetManifest
  onClose: () => void
  onCreateBuiltin: (source: Exclude<BaseSource, 'custom'>) => void
  onCreateCustom: (file: File) => Promise<void> | void
}

const START_OPTIONS: Array<{
  source: Exclude<BaseSource, 'custom'>
  title: string
  subtitle: string
  testId: string
  badge: string
}> = [
  {
    source: 'world',
    title: '从世界地图开始',
    subtitle: '宽幅世界地图，可左右滑动、首尾相接',
    testId: 'new-world-button',
    badge: 'WORLD'
  },
  {
    source: 'south',
    title: '从南极开始',
    subtitle: '以南极洲为底图的起点',
    testId: 'new-south-button',
    badge: 'SOUTH'
  },
  {
    source: 'north',
    title: '从北极开始',
    subtitle: '以北极圈为底图的起点',
    testId: 'new-north-button',
    badge: 'NORTH'
  }
]

export function NewProjectModal({ manifest, onClose, onCreateBuiltin, onCreateCustom }: NewProjectModalProps): React.JSX.Element {
  const chooseCustom = async (): Promise<void> => {
    try {
      const file = await pickLocalImage('image/png,image/jpeg')
      if (!file) return
      await onCreateCustom(file)
    } catch (error) {
      toastError(error)
    }
  }

  return (
    <Modal title="新建工程" onClose={onClose} width={720} testId="new-project-modal">
      <p className="modal-lead">
        选择一个起点。新工程默认使用<strong>灰色无主题</strong>并自动加载总边框与主题装饰；小框、大框、预览图和标记由你按需在画布上右键创建。
      </p>
      <div className="start-grid">
        {START_OPTIONS.map((option) => (
          <button
            key={option.source}
            type="button"
            className="start-card"
            data-testid={option.testId}
            onClick={() => onCreateBuiltin(option.source)}
          >
            <span className="start-badge">{option.badge}</span>
            <span className="start-title">{option.title}</span>
            <span className="start-subtitle">
              {manifest.baseMaps[option.source]?.description ?? option.subtitle}
            </span>
          </button>
        ))}
        <button type="button" className="start-card" data-testid="new-custom-button" onClick={() => void chooseCustom()}>
          <span className="start-badge">CUSTOM</span>
          <span className="start-title">从自定义的底图开始</span>
          <span className="start-subtitle">导入自己的 PNG / JPG 底图，可平移、缩放取景</span>
        </button>
      </div>
      <div className="modal-actions">
        <button type="button" className="toolbar-button" onClick={onClose}>
          取消
        </button>
      </div>
    </Modal>
  )
}
