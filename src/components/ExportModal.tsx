import { useEffect, useMemo, useRef, useState } from 'react'
import type { AssetManifest, Project } from '@shared/types'
import { Modal } from './Modal'
import type { ImageRuntime } from '../lib/imageRuntime'
import { createCanvas, renderCompositeToCanvas } from '../lib/renderScene'
import { MAX_OPAQUE_COLORS, quantizeImage, renderQuantizedRgba } from '@shared/palette'
import { encodePal, encodeShp } from '@shared/shp'
import { validateOutputBaseName, themeSideLetter } from '@shared/project'
import { dataUrlToBytes } from '@shared/fmt'
import { useEditorStore } from '../store/editorStore'
import { toast, toastError } from '../lib/toast'

interface ExportPayload {
  shp: Uint8Array
  pal: Uint8Array
  originalUrl: string
  palUrl: string
  uniqueColors: number
  usedColors: number
}

interface ExportModalProps {
  project: Project
  manifest: AssetManifest
  runtime: ImageRuntime
  onClose: () => void
}

function nameParts(name: string, themeId: string): { letter: 'a' | 's' | 'y'; level: number } {
  const match = /^ls800([asy])(\d{2})$/.exec(name)
  return {
    letter: match ? (match[1] as 'a' | 's' | 'y') : themeSideLetter(themeId),
    level: match ? Number(match[2]) : 1
  }
}

function joinWindowsPath(directory: string, file: string): string {
  if (directory.endsWith('\\') || directory.endsWith('/')) return `${directory}${file}`
  return `${directory}\\${file}`
}

export function ExportModal({ project, manifest, runtime, onClose }: ExportModalProps): React.JSX.Element {
  const projectSnapshotRef = useRef(project)
  const projectSnapshot = projectSnapshotRef.current
  const initialParts = useMemo(() => nameParts(project.outputBaseName, project.themeId), [project.outputBaseName, project.themeId])

  const [dither, setDither] = useState(true)
  const [previewMode, setPreviewMode] = useState<'pal' | 'original'>('pal')
  const [baseName, setBaseName] = useState(project.outputBaseName || 'ls800a01')
  const [letter, setLetter] = useState<'a' | 's' | 'y'>(initialParts.letter)
  const [level, setLevel] = useState(initialParts.level)
  const [includePng, setIncludePng] = useState(false)
  const [exportDir, setExportDir] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [payload, setPayload] = useState<ExportPayload | null>(null)
  const [exportError, setExportError] = useState<string | null>(null)
  const [writing, setWriting] = useState(false)
  const [success, setSuccess] = useState<{ files: string[]; dir: string } | null>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const stored = window.localStorage.getItem('ra2.exportDir')
        const initial = stored || (await window.ra2.getPath('documents'))
        if (!cancelled && initial) setExportDir(initial)
      } catch {
        // 取不到默认目录时允许用户手动选择
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    setPayload(null)
    const run = async (): Promise<void> => {
      try {
        const widths = manifest.config.canvasWidth
        const heights = manifest.config.canvasHeight
        const originalCanvas = await renderCompositeToCanvas(projectSnapshot, manifest, runtime)
        const originalCtx = originalCanvas.getContext('2d')
        if (!originalCtx) throw new Error('无法读取最终合成画布')
        const imageData = originalCtx.getImageData(0, 0, widths, heights)
        const result = quantizeImage(imageData.data, widths, heights, { dither })
        const quantized = renderQuantizedRgba(result)
        const palCanvas = createCanvas(widths, heights)
        const palCtx = palCanvas.getContext('2d')
        if (!palCtx) throw new Error('无法创建 PAL 预览画布')
        const quantizedImageData = palCtx.createImageData(widths, heights)
        quantizedImageData.data.set(quantized)
        palCtx.putImageData(quantizedImageData, 0, 0)
        const shp = encodeShp(widths, heights, result.indices)
        const pal = encodePal(result.palette6)
        if (cancelled) return
        setPayload({
          shp,
          pal,
          originalUrl: originalCanvas.toDataURL('image/png'),
          palUrl: palCanvas.toDataURL('image/png'),
          uniqueColors: result.uniqueColorCount,
          usedColors: result.usedColors
        })
        setLoading(false)
      } catch (cause) {
        if (cancelled) return
        setError(cause instanceof Error ? cause.message : String(cause))
        setLoading(false)
      }
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [projectSnapshot, manifest, runtime, dither])

  const nameError = validateOutputBaseName(baseName)
  const canExport = Boolean(payload) && !loading && !writing && !error && !nameError && exportDir.length > 0 && !success

  const applyNameScheme = (): void => {
    const numeric = Number.isFinite(level) ? Math.min(99, Math.max(1, Math.trunc(level))) : 1
    setLevel(numeric)
    setBaseName(`ls800${letter}${String(numeric).padStart(2, '0')}`)
  }

  const chooseFolder = async (): Promise<void> => {
    try {
      const next = await window.ra2.chooseDirectory()
      if (next) {
        setExportDir(next)
        window.localStorage.setItem('ra2.exportDir', next)
      }
    } catch (cause) {
      toastError(cause)
    }
  }

  const exportFiles = async (): Promise<void> => {
    if (!payload || writing) return
    const trimmed = baseName
    const currentNameError = validateOutputBaseName(trimmed)
    if (currentNameError) {
      setExportError(currentNameError)
      return
    }
    if (!exportDir) {
      setExportError('请先选择导出文件夹')
      return
    }
    const files: Array<{ name: string; data: Uint8Array }> = [
      { name: `${trimmed}.shp`, data: payload.shp },
      { name: `${trimmed}.pal`, data: payload.pal }
    ]
    if (includePng) {
      try {
        const png = dataUrlToBytes(payload.palUrl).bytes
        files.push({ name: `${trimmed}_preview.png`, data: png })
      } catch {
        setExportError('无法生成 PNG 预览数据')
        return
      }
    }

    setWriting(true)
    setExportError(null)
    try {
      let result = await window.ra2.writeExportFiles(exportDir, files, false)
      if (!result.ok && result.reason === 'exists') {
        setWriting(false)
        const confirmed = window.confirm(
          `目标文件夹中已存在以下文件：\n\n${result.existing.join('\n')}\n\n是否覆盖？`
        )
        if (!confirmed) {
          setExportError('已取消覆盖，未写入任何文件。')
          return
        }
        setWriting(true)
        result = await window.ra2.writeExportFiles(exportDir, files, true)
      }
      if (!result.ok) {
        setExportError(result.reason === 'exists' ? '文件仍存在，未覆盖。' : result.message)
        setWriting(false)
        return
      }
      useEditorStore.getState().commit((current) => ({ ...current, outputBaseName: trimmed }))
      window.localStorage.setItem('ra2.exportDir', exportDir)
      setSuccess({ files: result.written, dir: exportDir })
      toast('SHP / PAL 导出成功', 'success')
    } catch (cause) {
      setExportError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setWriting(false)
    }
  }

  const showInFolder = async (): Promise<void> => {
    if (!success) return
    try {
      if (success.files.length > 0) {
        await window.ra2.showItemInFolder(joinWindowsPath(success.dir, success.files[0]))
      }
    } catch (cause) {
      toastError(cause)
    }
  }

  if (success) {
    return (
      <Modal title="导出完成" onClose={onClose} width={560} testId="export-success-modal">
        <div className="export-success">
          <div className="success-badge">✓</div>
          <p className="success-title">任务封面已导出</p>
          <p className="success-dir">{success.dir}</p>
          <ul className="success-files">
            {success.files.map((file) => (
              <li key={file}><code>{file}</code></li>
            ))}
          </ul>
          <p className="modal-lead">
            将 SHP 与 PAL 放入游戏任务载入图目录（或打包进 MIX），并在 <code>missionmd.ini</code> 中用 LS800BkgdName / LS800BkgdPal 关联对应文件名。
          </p>
          <div className="modal-actions">
            <button type="button" className="toolbar-button" onClick={() => void showInFolder()}>
              在文件夹中显示
            </button>
            <button type="button" className="toolbar-button primary" onClick={onClose} data-testid="export-success-close">
              完成
            </button>
          </div>
        </div>
      </Modal>
    )
  }

  return (
    <Modal title="导出 SHP / PAL" onClose={onClose} width={1080} className="export-modal" testId="export-modal">
      <div className="export-layout">
        <section className="export-preview-panel">
          <div className="preview-tabs">
            <button
              type="button"
              className={`segment${previewMode === 'pal' ? ' active' : ''}`}
              onClick={() => setPreviewMode('pal')}
              data-testid="preview-mode-pal"
            >
              PAL 预览（实际导出）
            </button>
            <button
              type="button"
              className={`segment${previewMode === 'original' ? ' active' : ''}`}
              onClick={() => setPreviewMode('original')}
              data-testid="preview-mode-original"
            >
              原图
            </button>
          </div>
          <div className="export-preview-frame">
            {loading ? (
              <div className="export-preview-loading">正在合成并量化调色板…</div>
            ) : error ? (
              <div className="export-preview-error">生成预览失败：{error}</div>
            ) : payload ? (
              <img
                src={previewMode === 'pal' ? payload.palUrl : payload.originalUrl}
                alt={previewMode === 'pal' ? 'PAL 调色板量化预览' : '最终合成原图'}
                draggable={false}
                data-testid="export-preview-image"
              />
            ) : null}
          </div>
          {payload ? (
            <div className="export-palette-meta">
              <span>原图 <strong>{payload.uniqueColors}</strong> 色</span>
              <span>→</span>
              <span>PAL 使用 <strong>{payload.usedColors}</strong> 色</span>
              <span>（索引 0 保留透明，最多 {MAX_OPAQUE_COLORS} 个不透明色）</span>
            </div>
          ) : null}
          {payload && payload.uniqueColors > MAX_OPAQUE_COLORS ? (
            <div className="color-loss-warning" role="alert" data-testid="color-loss-warning">
              <strong>色彩过多提醒：</strong>原图有 {payload.uniqueColors} 种颜色，超过 SHP 可用的 {MAX_OPAQUE_COLORS} 个不透明色索引，导出时会自动量化并可能损失渐变/细节。请切换到“PAL 预览”检查实际效果。
            </div>
          ) : payload ? (
            <div className="color-info-ok">原图颜色数未超过 SHP 可用颜色上限，不会因颜色数量产生明显损失。</div>
          ) : null}
        </section>

        <section className="export-settings-panel">
          <div className="export-setting-block">
            <h3>文件命名</h3>
            <label className="field-label" htmlFor="export-base-name">输出基名（不含扩展名）</label>
            <input
              id="export-base-name"
              className={`text-input${nameError ? ' input-error' : ''}`}
              type="text"
              value={baseName}
              onChange={(event) => setBaseName(event.target.value)}
              data-testid="export-base-name"
              spellCheck={false}
            />
            {nameError ? <div className="field-error" data-testid="export-name-error">{nameError}</div> : null}
            <div className="name-generator">
              <span>快速命名</span>
              <select value={letter} onChange={(event) => setLetter(event.target.value as 'a' | 's' | 'y')} aria-label="阵营字母" data-testid="export-side-letter">
                <option value="a">盟军 a</option>
                <option value="s">苏军 s</option>
                <option value="y">尤里 y</option>
              </select>
              <input
                type="number"
                min={1}
                max={99}
                value={level}
                onChange={(event) => setLevel(Number(event.target.value))}
                aria-label="关卡号"
                data-testid="export-level"
              />
              <button type="button" className="toolbar-button small" onClick={applyNameScheme} data-testid="export-apply-name">
                套用
              </button>
            </div>
            <div className="prop-hint">
              将生成 <code>{baseName || '…'}.shp</code> 和 <code>{baseName || '…'}.pal</code>
              {includePng ? <> 以及 <code>{baseName || '…'}_preview.png</code></> : null}。
            </div>
          </div>

          <div className="export-setting-block">
            <h3>输出设置</h3>
            <label className="checkbox-row compact">
              <input
                type="checkbox"
                checked={dither}
                onChange={(event) => setDither(event.target.checked)}
                data-testid="export-dither"
              />
              <span>量化抖动（默认开启）</span>
            </label>
            <label className="checkbox-row compact">
              <input
                type="checkbox"
                checked={includePng}
                onChange={(event) => setIncludePng(event.target.checked)}
                data-testid="export-include-png"
              />
              <span>同时导出 PAL 效果的 PNG 预览</span>
            </label>
            <div className="export-spec">
              SHP：800×520 · 单帧 8 位索引 · 未压缩<br />
              PAL：768 字节 · 256 条 × 6 位色值
            </div>
          </div>

          <div className="export-setting-block">
            <h3>目标文件夹</h3>
            <div className="folder-row">
              <input className="text-input" type="text" value={exportDir} readOnly placeholder="请选择导出文件夹" data-testid="export-folder" />
              <button type="button" className="toolbar-button" onClick={() => void chooseFolder()} data-testid="export-choose-folder">
                选择文件夹…
              </button>
            </div>
          </div>

          {exportError ? <div className="form-error" role="alert" data-testid="export-error">{exportError}</div> : null}

          <div className="modal-actions">
            <button type="button" className="toolbar-button" onClick={onClose}>
              取消
            </button>
            <button
              type="button"
              className="toolbar-button primary export-confirm"
              disabled={!canExport}
              onClick={() => void exportFiles()}
              data-testid="export-confirm"
            >
              {writing ? '正在写入…' : loading ? '正在准备…' : '导出 SHP + PAL'}
            </button>
          </div>
        </section>
      </div>
    </Modal>
  )
}
