import type { AssetManifest } from '@shared/types'
import type { AssetResourceInfo } from '@shared/api'
import { Modal } from './Modal'
import { toastError } from '../lib/toast'

interface AssetManagerModalProps {
  manifest: AssetManifest
  assetInfo: AssetResourceInfo
  onReload: () => void
  onClose: () => void
}

const SIDE_LABEL: Record<string, string> = {
  allied: '盟军',
  soviet: '苏军',
  yuri: '尤里',
  other: '其它'
}

export function AssetManagerModal({ manifest, assetInfo, onReload, onClose }: AssetManagerModalProps): React.JSX.Element {
  const units = Object.values(manifest.units)
  const unitCounts = units.reduce<Record<string, number>>((acc, unit) => {
    acc[unit.side] = (acc[unit.side] ?? 0) + 1
    return acc
  }, {})

  const openFolder = async (): Promise<void> => {
    try {
      await window.ra2.openLibraryFolder()
    } catch (error) {
      toastError(error)
    }
  }

  return (
    <Modal title="素材管理" onClose={onClose} width={860} testId="asset-manager-modal">
      <p className="modal-lead">
        素材清单由 <code>assets.ini</code> 管理。要新增素材：把图片放进素材目录的 <code>library/</code> 对应位置，复制并修改一条 INI 条目即可；修改后点击“重新读取素材清单”，或重启软件。原始工作区的 <code>asset/</code> 目录不会被改动。
      </p>

      <div className="asset-path-row">
        <div>
          <small>素材清单</small>
          <code>{assetInfo.manifestPath}</code>
        </div>
        <div>
          <small>素材库</small>
          <code>{assetInfo.libraryDir}</code>
        </div>
      </div>

      <div className="asset-actions">
        <button type="button" className="toolbar-button primary" onClick={onReload} data-testid="reload-assets-button">
          重新读取素材清单
        </button>
        <button type="button" className="toolbar-button" onClick={() => void openFolder()}>
          打开素材目录
        </button>
      </div>

      <div className="asset-summary">
        <span>底图 {Object.keys(manifest.baseMaps).length}</span>
        <span>主题 {manifest.themeList.length}</span>
        <span>图层 {Object.keys(manifest.layers).length}</span>
        <span>箭头 {Object.keys(manifest.arrows).length}</span>
        <span>防御 {Object.keys(manifest.shields).length}</span>
        <span>单位图标 {units.length}</span>
      </div>

      <div className="asset-sections">
        <details open>
          <summary>底图</summary>
          <table className="asset-table">
            <thead>
              <tr><th>ID</th><th>名称</th><th>文件</th><th>去底</th><th>随主题</th><th>循环</th></tr>
            </thead>
            <tbody>
              {Object.values(manifest.baseMaps).map((item) => (
                <tr key={item.id}>
                  <td>{item.id}</td><td>{item.name}</td><td><code>{item.file}</code></td>
                  <td>{item.key === 'blue' ? '蓝色键' : '无'}</td><td>{item.tint === 'theme' ? '是' : '否'}</td><td>{item.wrap ? '是' : '否'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
        <details open>
          <summary>主题</summary>
          <table className="asset-table">
            <thead>
              <tr><th>ID</th><th>名称</th><th>模式</th><th>背景色</th><th>主题色</th><th>阵营标识</th></tr>
            </thead>
            <tbody>
              {manifest.themeList.map((theme) => (
                <tr key={theme.id}>
                  <td>{theme.id}</td><td>{theme.name}</td><td>{theme.mode === 'gray' ? '灰色' : '强调色'}</td>
                  <td><span className="color-dot" style={{ background: theme.background }} />{theme.background}</td>
                  <td><span className="color-dot" style={{ background: theme.accent }} />{theme.accent}</td>
                  <td><code>{theme.emblem}</code></td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
        <details open>
          <summary>固定图层与框体</summary>
          <table className="asset-table">
            <thead>
              <tr><th>ID</th><th>名称</th><th>文件</th><th>换色</th><th>crop</th></tr>
            </thead>
            <tbody>
              {Object.values(manifest.layers).map((layer) => (
                <tr key={layer.id}>
                  <td>{layer.id}</td><td>{layer.name}</td><td><code>{layer.file}</code></td>
                  <td>{layer.tint === 'theme' ? '随主题' : '无'}</td>
                  <td>{layer.crop ? `${layer.crop.outerW}×${layer.crop.outerH} @${layer.crop.srcX},${layer.crop.srcY}` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
        <details open>
          <summary>箭头与防御样式</summary>
          <div className="asset-two-col">
            <table className="asset-table">
              <thead><tr><th>箭头</th><th>文件</th><th>默认色</th></tr></thead>
              <tbody>
                {Object.values(manifest.arrows).map((item) => (
                  <tr key={item.id}>
                    <td>{item.name}</td><td><code>{item.file}</code></td>
                    <td>{item.color ? <><span className="color-dot" style={{ background: item.color }} />{item.color}</> : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <table className="asset-table">
              <thead><tr><th>防御</th><th>文件</th><th>默认色</th></tr></thead>
              <tbody>
                {Object.values(manifest.shields).map((item) => (
                  <tr key={item.id}>
                    <td>{item.name}</td><td><code>{item.file}</code></td>
                    <td>{item.color ? <><span className="color-dot" style={{ background: item.color }} />{item.color}</> : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
        <details>
          <summary>单位图标（{units.length} 个：{Object.entries(unitCounts).map(([side, count]) => `${SIDE_LABEL[side] ?? side} ${count}`).join(' / ')}）</summary>
          <div className="asset-unit-list">
            {units.map((unit) => (
              <div className="asset-unit-row" key={unit.id}>
                <span className="asset-unit-side">{SIDE_LABEL[unit.side] ?? unit.side}</span>
                <span>{unit.name}</span>
                <code>{unit.file}</code>
              </div>
            ))}
          </div>
        </details>
      </div>

      <div className="modal-actions">
        <button type="button" className="toolbar-button" onClick={onClose}>
          关闭
        </button>
      </div>
    </Modal>
  )
}
