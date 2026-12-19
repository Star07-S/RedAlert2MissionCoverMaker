import { useState } from 'react'
import { Modal } from './Modal'

interface RenameModalProps {
  initialName: string
  autoName: string
  onApply: (name: string | undefined) => void
  onClose: () => void
}

/** 对象命名弹窗：留空恢复自动名称，最长 40 个字符。 */
export function RenameModal({ initialName, autoName, onApply, onClose }: RenameModalProps): React.JSX.Element {
  const [name, setName] = useState(initialName)

  const apply = (): void => {
    const trimmed = name.trim()
    onApply(trimmed.length > 0 ? trimmed : undefined)
  }

  return (
    <Modal title="命名对象" onClose={onClose} width={420} testId="rename-modal">
      <div className="rename-form">
        <label className="field">
          <span className="field-label">对象名称</span>
          <span className="field-control">
            <input
              className="field-input"
              type="text"
              value={name}
              maxLength={40}
              autoFocus
              placeholder={autoName}
              aria-label="对象名称"
              data-testid="rename-input"
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  apply()
                }
              }}
            />
          </span>
        </label>
        <p className="modal-note">
          留空并确认会恢复为自动名称（{autoName}）。命名不改变对象的显示权重；锁定对象请先在属性或对象管理栏中解除锁定。
        </p>
        <div className="modal-actions">
          <button type="button" className="toolbar-button" onClick={onClose} data-testid="rename-cancel">
            取消
          </button>
          <button type="button" className="toolbar-button primary" onClick={apply} data-testid="rename-apply">
            确定
          </button>
        </div>
      </div>
    </Modal>
  )
}
