import type { Project, SmallBoxObject } from '@shared/types'
import { Modal } from './Modal'

interface PickSmallBoxModalProps {
  project: Project
  onPick: (smallId: string) => void
  onClose: () => void
}

export function unpairedSmallBoxes(project: Project): SmallBoxObject[] {
  const paired = new Set(
    project.objects.filter((object) => object.type === 'bigBox').map((object) => (object.type === 'bigBox' ? object.smallId : ''))
  )
  return project.objects.filter(
    (object): object is SmallBoxObject => object.type === 'smallBox' && !paired.has(object.id)
  )
}

export function PickSmallBoxModal({ project, onPick, onClose }: PickSmallBoxModalProps): React.JSX.Element {
  const candidates = unpairedSmallBoxes(project)
  return (
    <Modal title="为哪个小框新建大框？" onClose={onClose} width={480} testId="pick-small-modal">
      <p className="modal-lead">当前有多个尚未配对的小框。选择一个，大框会放大显示它圈定的区域，并自动与它连线。</p>
      <div className="pick-list">
        {candidates.map((small) => (
          <button key={small.id} type="button" className="pick-row" onClick={() => onPick(small.id)} data-testid={`pick-small-${small.id}`}>
            <strong>小框 {project.objects.filter((item) => item.type === 'smallBox').findIndex((item) => item.id === small.id) + 1}</strong>
            <span>
              位置 {Math.round(small.x)}, {Math.round(small.y)} · 选区 {Math.round(small.w)}×{Math.round(small.h)}
            </span>
          </button>
        ))}
        {candidates.length === 0 ? <div className="empty-hint">没有等待配对的小框。</div> : null}
      </div>
      <div className="modal-actions">
        <button type="button" className="toolbar-button" onClick={onClose}>
          取消
        </button>
      </div>
    </Modal>
  )
}
