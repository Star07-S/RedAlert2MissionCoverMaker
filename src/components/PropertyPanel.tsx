import { useEffect, useMemo, useRef, useState } from 'react'
import type {
  ArrowObject,
  AssetManifest,
  BigBoxObject,
  CustomImageObject,
  FactionIconObject,
  PreviewObject,
  Project,
  ProjectObject,
  ShieldObject,
  SmallBoxObject,
  UnitIconObject
} from '@shared/types'
import { DEFAULT_MARKER_COLOR, OBJECT_TYPE_LABEL, makeResRef, FIXED_LABEL } from '@shared/types'
import { getDeleteTargets } from '@shared/clipboard'
import { clamp, normalizeAngle } from '@shared/geometry'
import { computeCustomBaseView, getTheme, isObjectLocked, isObjectVisible, objectZ } from '@shared/project'
import { useEditorStore } from '../store/editorStore'
import { NumberField } from './NumberField'
import { objectDisplayName } from './ObjectManager'
import { getFrameMargins } from '../lib/imageOptions'

interface PropertyPanelProps {
  manifest: AssetManifest
  onOpenTheme: () => void
  onOpenStylePicker: (kind: 'arrow' | 'shield', objectId: string) => void
  onPickPreviewImage: (objectId: string) => void
  onPickCustomImage: (objectId: string) => void
  onPickFactionImage: (objectId: string) => void
  onChooseUnitImage: (objectId: string) => void
}

function fileName(path: string): string {
  const parts = path.split(/[\\/]/)
  return parts[parts.length - 1] || path
}

export function PropertyPanel({
  manifest,
  onOpenTheme,
  onOpenStylePicker,
  onPickPreviewImage,
  onPickCustomImage,
  onPickFactionImage,
  onChooseUnitImage
}: PropertyPanelProps): React.JSX.Element | null {
  const project = useEditorStore((state) => state.project)
  const selectedId = useEditorStore((state) => state.selectedId)
  const images = useEditorStore((state) => state.images)
  const commit = useEditorStore((state) => state.commit)
  const updateTransient = useEditorStore((state) => state.updateTransient)
  const beginTransaction = useEditorStore((state) => state.beginTransaction)
  const endTransaction = useEditorStore((state) => state.endTransaction)
  const deleteSelection = useEditorStore((state) => state.deleteSelection)
  const grayDragging = useRef(false)
  const bodyRef = useRef<HTMLDivElement>(null)

  const unitNameByFile = useMemo(() => {
    const map = new Map<string, string>()
    for (const unit of Object.values(manifest.units)) map.set(unit.file, unit.name)
    for (const item of Object.values(manifest.previewPlaceholders)) map.set(item.file, item.name)
    return map
  }, [manifest])

  useEffect(() => {
    // 切换选中对象时回到属性顶部，避免继承上一个对象的滚动位置。
    bodyRef.current?.scrollTo({ top: 0 })
  }, [selectedId])

  if (!project) return null
  const theme = getTheme(manifest, project.themeId)

  const title =
    selectedId === 'base'
      ? FIXED_LABEL.base
      : selectedId === 'border'
        ? FIXED_LABEL.border
        : selectedId === 'decoration'
          ? FIXED_LABEL.decoration
          : selectedId
            ? (() => {
                const item = project.objects.find((object) => object.id === selectedId)
                return item ? objectDisplayName(project, item) : '属性'
              })()
            : '属性'

  const imageLabel = (ref: string | null, themeManaged = false): string => {
    if (!ref) return '空（显示占位图）'
    if (ref.startsWith('user:')) return images[ref.slice(5)]?.name ?? '用户图片'
    if (ref.startsWith('res:')) {
      const file = ref.slice(4)
      if (themeManaged) return `主题标识（${theme.name}）`
      return unitNameByFile.get(file) ?? fileName(file)
    }
    return ref
  }

  const setBase = (changes: Partial<typeof project.baseMap>): void => {
    commit((current) => ({ ...current, baseMap: { ...current.baseMap, ...changes } }))
  }

  const resetBaseView = (): void => {
    if (project.baseMap.source === 'custom') {
      const userRef = project.baseMap.imageRef
      const image = userRef?.startsWith('user:') ? images[userRef.slice(5)] : undefined
      const view = image
        ? computeCustomBaseView(image.width, image.height, manifest.config.canvasWidth, manifest.config.canvasHeight)
        : { offsetX: 0, offsetY: 0, scale: 1 }
      setBase(view)
    } else {
      setBase({ offsetX: 0, offsetY: 0, scale: 1 })
    }
  }

  const object =
    selectedId && selectedId !== 'base' && selectedId !== 'border' && selectedId !== 'decoration'
      ? project.objects.find((item) => item.id === selectedId) ?? null
      : null

  const patchObject = (changes: Record<string, unknown>): void => {
    if (!object || isObjectLocked(object)) return
    commit((current) => ({
      ...current,
      objects: current.objects.map((item) =>
        item.id === object.id ? ({ ...item, ...changes } as ProjectObject) : item
      )
    }))
  }

  const icon = (object: ProjectObject | null): string => {
    if (object?.type === 'arrow') return '➤'
    if (object?.type === 'shield') return '◆'
    return '✦'
  }

  let body: React.JSX.Element | null = null

  if (selectedId === 'base') {
    const sourceDescription =
      project.baseMap.source === 'custom'
        ? imageLabel(project.baseMap.imageRef ?? null)
        : manifest.baseMaps[project.baseMap.source]?.name ?? project.baseMap.source
    body = (
      <>
        <div className="prop-hero">
          <div>
            <strong>底图</strong>
            <span>{sourceDescription} · {theme.name}</span>
          </div>
          <button type="button" className="toolbar-button small" onClick={onOpenTheme} data-testid="base-edit-theme-button">
            编辑主题…
          </button>
        </div>

        <div className="prop-section">
          <h3>取景</h3>
          <div className="prop-grid two">
            <NumberField label="水平偏移" value={project.baseMap.offsetX} precision={1} onCommit={(v) => setBase({ offsetX: v })} suffix="px" testId="prop-base-offset-x" />
            <NumberField label="垂直偏移" value={project.baseMap.offsetY} precision={1} onCommit={(v) => setBase({ offsetY: v })} suffix="px" testId="prop-base-offset-y" />
            <NumberField label="缩放" value={project.baseMap.scale} min={0.1} max={8} step={0.01} precision={3} onCommit={(v) => setBase({ scale: v })} suffix="×" testId="prop-base-scale" />
            <label className="checkbox-row compact">
              <input
                type="checkbox"
                checked={project.baseMap.wrap}
                onChange={(event) => setBase({ wrap: event.target.checked })}
                data-testid="prop-base-wrap"
              />
              <span>水平循环相接</span>
            </label>
          </div>
          <div className="prop-hint">在画布空白/底图上按住左键拖动即可横向循环滑动底图；自定义底图可同时上下拖动取景。滑动不会移动其他对象。</div>
          <button type="button" className="toolbar-button small" onClick={resetBaseView} data-testid="base-reset-view">
            复位取景
          </button>
        </div>

        <div className="prop-section">
          <h3>主题</h3>
          <div className="prop-theme-row">
            <span>{theme.name}</span>
            <span className="prop-theme-colors">
              <span className="color-dot" style={{ background: theme.background }} />
              <span className="color-dot" style={{ background: theme.accent }} />
            </span>
          </div>
          <div className="prop-hint">
            灰色“无主题”时地图与主题装饰去色；选择盟军/苏军/尤里后主题层按对应主色着色。箭头与防御不随主题换色。
          </div>
        </div>
      </>
    )
  } else if (selectedId === 'border' || selectedId === 'decoration') {
    const isBorder = selectedId === 'border'
    const visible = isBorder ? project.borderVisible : project.decorationVisible
    body = (
      <>
        <div className="prop-hero">
          <div>
            <strong>{isBorder ? '总边框' : '主题装饰'}</strong>
            <span>{isBorder ? '固定覆盖在最上层' : `随主题换色 · ${theme.name}`}</span>
          </div>
        </div>
        <div className="prop-section">
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={visible}
              onChange={(event) =>
                commit((current) =>
                  isBorder
                    ? { ...current, borderVisible: event.target.checked }
                    : { ...current, decorationVisible: event.target.checked }
                )
              }
              data-testid={isBorder ? 'prop-border-visible' : 'prop-decoration-visible'}
            />
            <span>显示该固定层</span>
          </label>
          <div className="prop-hint">固定层不占对象列表的删除入口；可在左侧对象管理栏用眼睛按钮快速切换显示状态。</div>
        </div>
      </>
    )
  } else if (!object) {
    body = <div className="empty-hint">选择一个对象以编辑属性。</div>
  } else if (object.type === 'arrow') {
    const arrow: ArrowObject = object
    const style = manifest.arrows[arrow.styleId]
    const defaultColor = style?.color ?? '#f8f800'
    body = (
      <>
        <div className="prop-section">
          <div className="prop-line">
            <span>样式</span>
            <strong>{style?.name ?? arrow.styleId}</strong>
            <button type="button" className="toolbar-button small" onClick={() => onOpenStylePicker('arrow', arrow.id)} data-testid="arrow-change-style">
              更换样式…
            </button>
          </div>
          <div className="prop-line">
            <span>颜色</span>
            <input
              type="color"
              className="color-input"
              value={arrow.color}
              onChange={(event) => patchObject({ color: event.target.value })}
              aria-label="箭头颜色"
              data-testid="prop-arrow-color"
            />
            <code>{arrow.color.toUpperCase()}</code>
            <button
              type="button"
              className="toolbar-button small"
              disabled={arrow.color.toLowerCase() === defaultColor.toLowerCase()}
              onClick={() => patchObject({ color: defaultColor })}
              data-testid="arrow-reset-color"
            >
              恢复默认
            </button>
          </div>
          <div className="prop-hint">箭头的颜色由自身属性决定，与地图主题无关；修改颜色会替换填充色并保留明暗、白色描边和图标细节。</div>
        </div>
        <div className="prop-section">
          <h3>位置与变换</h3>
          <div className="prop-grid two">
            <NumberField label="X" value={arrow.x} precision={1} onCommit={(v) => patchObject({ x: v })} suffix="px" testId="prop-arrow-x" />
            <NumberField label="Y" value={arrow.y} precision={1} onCommit={(v) => patchObject({ y: v })} suffix="px" testId="prop-arrow-y" />
            <NumberField label="旋转" value={normalizeAngle(arrow.rotation)} min={0} max={360} precision={1} onCommit={(v) => patchObject({ rotation: normalizeAngle(v) })} suffix="°" testId="prop-arrow-rotation" />
            <NumberField label="缩放" value={arrow.scale} min={0.05} max={50} step={0.05} precision={2} onCommit={(v) => patchObject({ scale: v })} suffix="×" testId="prop-arrow-scale" />
          </div>
        </div>
      </>
    )
  } else if (object.type === 'shield') {
    const shield: ShieldObject = object
    const style = manifest.shields[shield.styleId]
    const defaultColor = style?.color ?? DEFAULT_MARKER_COLOR
    const color = shield.color ?? defaultColor
    body = (
      <>
        <div className="prop-section">
          <div className="prop-line">
            <span>样式</span>
            <strong>{style?.name ?? shield.styleId}</strong>
            <button type="button" className="toolbar-button small" onClick={() => onOpenStylePicker('shield', shield.id)} data-testid="shield-change-style">
              更换样式…
            </button>
          </div>
          <div className="prop-line">
            <span>颜色</span>
            <input
              type="color"
              className="color-input"
              value={color}
              onChange={(event) => patchObject({ color: event.target.value })}
              aria-label="防御颜色"
              data-testid="prop-shield-color"
            />
            <code>{color.toUpperCase()}</code>
            <button
              type="button"
              className="toolbar-button small"
              disabled={color.toLowerCase() === defaultColor.toLowerCase()}
              onClick={() => patchObject({ color: defaultColor })}
              data-testid="shield-reset-color"
            >
              恢复默认
            </button>
          </div>
          <div className="prop-hint">防御的颜色由自身属性决定，与地图主题无关；修改颜色会替换填充色并保留明暗、白色描边和图标细节。</div>
        </div>
        <div className="prop-section">
          <h3>位置与变换</h3>
          <div className="prop-grid two">
            <NumberField label="X" value={shield.x} precision={1} onCommit={(v) => patchObject({ x: v })} suffix="px" testId="prop-shield-x" />
            <NumberField label="Y" value={shield.y} precision={1} onCommit={(v) => patchObject({ y: v })} suffix="px" testId="prop-shield-y" />
            <NumberField label="旋转" value={normalizeAngle(shield.rotation)} min={0} max={360} precision={1} onCommit={(v) => patchObject({ rotation: normalizeAngle(v) })} suffix="°" testId="prop-shield-rotation" />
            <NumberField label="缩放" value={shield.scale} min={0.05} max={50} step={0.05} precision={2} onCommit={(v) => patchObject({ scale: v })} suffix="×" testId="prop-shield-scale" />
          </div>
        </div>
      </>
    )
  } else if (object.type === 'customImage') {
    const imageObject: CustomImageObject = object
    body = (
      <>
        <div className="prop-section">
          <div className="prop-line">
            <span>图片</span>
            <strong className="image-name">{imageLabel(imageObject.imageRef)}</strong>
            <button type="button" className="toolbar-button small" onClick={() => onPickCustomImage(imageObject.id)} data-testid="custom-image-replace">
              更换图片…
            </button>
          </div>
        </div>
        <div className="prop-section">
          <h3>位置与变换</h3>
          <div className="prop-grid two">
            <NumberField label="X" value={imageObject.x} precision={1} onCommit={(v) => patchObject({ x: v })} suffix="px" />
            <NumberField label="Y" value={imageObject.y} precision={1} onCommit={(v) => patchObject({ y: v })} suffix="px" />
            <NumberField label="旋转" value={normalizeAngle(imageObject.rotation)} min={0} max={360} precision={1} onCommit={(v) => patchObject({ rotation: normalizeAngle(v) })} suffix="°" />
            <NumberField label="缩放" value={imageObject.scale} min={0.05} max={50} step={0.05} precision={2} onCommit={(v) => patchObject({ scale: v })} suffix="×" />
          </div>
        </div>
      </>
    )
  } else if (object.type === 'smallBox') {
    const params = object as SmallBoxObject
    const bigBoxes = project.objects.filter((item) => item.type === 'bigBox' && item.smallId === params.id)
    const updateSmall = (changes: Partial<Pick<SmallBoxObject, 'x' | 'y' | 'w' | 'h'>>): void => {
      commit((current) => ({
        ...current,
        objects: current.objects.map((item) => {
          if (item.id !== params.id || item.type !== 'smallBox') return item
          let x = changes.x ?? item.x
          let y = changes.y ?? item.y
          let w = changes.w ?? item.w
          let h = changes.h ?? item.h
          w = clamp(w, 4, manifest.config.canvasWidth)
          h = clamp(h, 4, manifest.config.canvasHeight)
          x = clamp(x, 0, manifest.config.canvasWidth - w)
          y = clamp(y, 0, manifest.config.canvasHeight - h)
          return { ...item, x, y, w, h }
        })
      }))
    }
    body = (
      <>
        <div className="prop-section">
          <h3>选区尺寸</h3>
          <div className="prop-grid two">
            <NumberField label="X" value={params.x} min={0} precision={1} onCommit={(v) => updateSmall({ x: v })} suffix="px" testId="prop-small-x" />
            <NumberField label="Y" value={params.y} min={0} precision={1} onCommit={(v) => updateSmall({ y: v })} suffix="px" testId="prop-small-y" />
            <NumberField label="宽" value={params.w} min={4} precision={1} onCommit={(v) => updateSmall({ w: v })} suffix="px" testId="prop-small-w" />
            <NumberField label="高" value={params.h} min={4} precision={1} onCommit={(v) => updateSmall({ h: v })} suffix="px" testId="prop-small-h" />
          </div>
          <div className="prop-hint">
            小框内部区域就是底图选区。{bigBoxes.length > 0 ? `已自动与 ${bigBoxes.length} 个大框配对，移动/缩放小框时大框内容同步更新。` : '右键画面选择“新建大框”可创建与它配对的放大框。'}
          </div>
        </div>
      </>
    )
  } else if (object.type === 'bigBox') {
    const big = object as BigBoxObject
    const small = project.objects.find((item) => item.id === big.smallId && item.type === 'smallBox')
    const selectedW = small && small.type === 'smallBox' ? small.w : 0
    const selectedH = small && small.type === 'smallBox' ? small.h : 0
    const bigMargins = getFrameMargins(manifest, 'bigFrame')
    const outerW = big.w + bigMargins.left + bigMargins.right
    const outerH = big.h + bigMargins.top + bigMargins.bottom
    body = (
      <>
        <div className="prop-section">
          <div className="prop-line">
            <span>配对</span>
            <strong>{small ? objectDisplayName(project, small) : '小框不存在'}</strong>
          </div>
          <div className="prop-line">
            <span>小框选区</span>
            <strong>{selectedW.toFixed(0)} × {selectedH.toFixed(0)} px</strong>
          </div>
          <div className="prop-line">
            <span>外框尺寸</span>
            <strong>{outerW.toFixed(0)} × {outerH.toFixed(0)} px</strong>
          </div>
        </div>
        <div className="prop-section">
          <h3>位置与框体大小</h3>
          <div className="prop-grid two">
            <NumberField label="中心 X" value={big.cx} precision={1} onCommit={(v) => patchObject({ cx: v })} suffix="px" />
            <NumberField label="中心 Y" value={big.cy} precision={1} onCommit={(v) => patchObject({ cy: v })} suffix="px" />
            <NumberField label="框内区宽" value={big.w} min={16} max={2000} precision={1} onCommit={(v) => patchObject({ w: clamp(v, 16, 2000) })} suffix="px" testId="prop-big-w" />
            <NumberField label="框内区高" value={big.h} min={16} max={2000} precision={1} onCommit={(v) => patchObject({ h: clamp(v, 16, 2000) })} suffix="px" testId="prop-big-h" />
          </div>
          <div className="prop-hint">拖动大框角上的手柄只改变框体大小，不改放大倍数。大框外框始终比框内区多出固定的边框边距。</div>
        </div>
        <div className="prop-section">
          <h3>相对小框的放大倍数</h3>
          <div className="prop-grid two">
            <NumberField label="放大倍数" value={big.zoom} min={1} max={50} step={0.1} precision={2} onCommit={(v) => patchObject({ zoom: clamp(v, 1, 50) })} suffix="×" testId="prop-big-zoom" />
          </div>
          <div className="prop-hint">
            放大倍数只影响框内画面的放大程度：数值越大，框内显示的小框选区细节越近；它不改变框体大小。框内以配对的小框选区中心为中心取景，框体比“小框 × 放大倍数”更大时，会看到选区周围的底图。
          </div>
        </div>
      </>
    )
  } else if (object.type === 'preview') {
    const preview: PreviewObject = object
    const updatePreview = (changes: Partial<Pick<PreviewObject, 'x' | 'y' | 'w' | 'h' | 'grayscale' | 'imageRef'>>, transient = false): void => {
      const apply = (current: typeof project) => ({
        ...current,
        objects: current.objects.map((item) => {
          if (item.id !== preview.id || item.type !== 'preview') return item
          const next = { ...item, ...changes }
          next.w = clamp(next.w, 16, 2000)
          next.h = clamp(next.h, 16, 2000)
          if (changes.grayscale !== undefined) next.grayscale = clamp(changes.grayscale, 0, 100)
          return next
        })
      })
      if (transient) updateTransient(apply)
      else commit(apply)
    }
    body = (
      <>
        <div className="prop-section">
          <div className="prop-line">
            <span>图片</span>
            <strong className="image-name">{imageLabel(preview.imageRef)}</strong>
            <button type="button" className="toolbar-button small" onClick={() => onPickPreviewImage(preview.id)} data-testid="preview-replace">
              更换图片…
            </button>
          </div>
        </div>
        <div className="prop-section">
          <h3>位置与尺寸</h3>
          <div className="prop-grid two">
            <NumberField label="X" value={preview.x} precision={1} onCommit={(v) => updatePreview({ x: v })} suffix="px" testId="prop-preview-x" />
            <NumberField label="Y" value={preview.y} precision={1} onCommit={(v) => updatePreview({ y: v })} suffix="px" testId="prop-preview-y" />
            <NumberField label="宽" value={preview.w} min={16} precision={1} onCommit={(v) => updatePreview({ w: v })} suffix="px" testId="prop-preview-w" />
            <NumberField label="高" value={preview.h} min={16} precision={1} onCommit={(v) => updatePreview({ h: v })} suffix="px" testId="prop-preview-h" />
          </div>
        </div>
        <div className="prop-section">
          <h3>灰度</h3>
          <div className="slider-row">
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={preview.grayscale}
              aria-label="预览图灰度"
              data-testid="prop-preview-grayscale"
              onPointerDown={() => {
                grayDragging.current = true
                beginTransaction()
              }}
              onChange={(event) => {
                const value = Number(event.target.value)
                if (grayDragging.current) updatePreview({ grayscale: value }, true)
                else updatePreview({ grayscale: value }, false)
              }}
              onPointerUp={() => {
                if (grayDragging.current) {
                  grayDragging.current = false
                  endTransaction()
                }
              }}
              onPointerCancel={() => {
                if (grayDragging.current) {
                  grayDragging.current = false
                  endTransaction()
                }
              }}
            />
            <NumberField label="灰度值" value={preview.grayscale} min={0} max={100} precision={0} onCommit={(v) => updatePreview({ grayscale: v })} suffix="%" />
          </div>
          <div className="prop-hint">0 为原图，100 为完全灰度；只影响预览图片内容，不影响边框、其他对象或主题。</div>
        </div>
      </>
    )
  } else if (object.type === 'unitIcon') {
    const unit = object as UnitIconObject
    body = (
      <>
        <div className="prop-section">
          <div className="prop-line">
            <span>图标</span>
            <strong className="image-name">{imageLabel(unit.imageRef)}</strong>
            <button type="button" className="toolbar-button small" onClick={() => onChooseUnitImage(unit.id)} data-testid="unit-replace">
              选择图标…
            </button>
          </div>
          <div className="prop-hint">单位图标固定 76×60 像素；可拖动位置，也可从单位图标库或本地图片替换。不随主题换色。</div>
        </div>
        <div className="prop-section">
          <h3>位置</h3>
          <div className="prop-grid two">
            <NumberField label="X" value={unit.x} precision={1} onCommit={(v) => patchObject({ x: v })} suffix="px" />
            <NumberField label="Y" value={unit.y} precision={1} onCommit={(v) => patchObject({ y: v })} suffix="px" />
          </div>
        </div>
      </>
    )
  } else if (object.type === 'factionIcon') {
    const faction = object as FactionIconObject
    const canRestore = !faction.themeManaged && theme.mode !== 'gray'
    body = (
      <>
        <div className="prop-section">
          <div className="prop-line">
            <span>图片</span>
            <strong className="image-name">{imageLabel(faction.imageRef, faction.themeManaged)}</strong>
            <button type="button" className="toolbar-button small" onClick={() => onPickFactionImage(faction.id)} data-testid="faction-replace">
              更换图片…
            </button>
          </div>
          {canRestore ? (
            <button
              type="button"
              className="toolbar-button small"
              onClick={() =>
                patchObject({ imageRef: makeResRef(theme.emblem), themeManaged: true })
              }
              data-testid="faction-restore"
            >
              恢复为当前主题标识
            </button>
          ) : null}
          <div className="prop-hint">
            {faction.themeManaged ? '该图标由主题管理，切换盟军/苏军/尤里时会自动换成对应阵营标识。' : '已使用自定义图片，切换主题时不会被覆盖。'}
          </div>
        </div>
        <div className="prop-section">
          <h3>位置与缩放</h3>
          <div className="prop-grid two">
            <NumberField label="X" value={faction.x} precision={1} onCommit={(v) => patchObject({ x: v })} suffix="px" />
            <NumberField label="Y" value={faction.y} precision={1} onCommit={(v) => patchObject({ y: v })} suffix="px" />
            <NumberField label="缩放" value={faction.scale} min={0.1} max={10} step={0.05} precision={2} onCommit={(v) => patchObject({ scale: v })} suffix="×" />
          </div>
        </div>
      </>
    )
  }

  return (
    <section className="sidebar-section property-panel" aria-label="属性">
      <header className="sidebar-heading">
        <h2>属性</h2>
        <span className="sidebar-count">{title}</span>
      </header>
      <div className="property-body" data-testid="property-panel" ref={bodyRef}>
        {object ? (
          <>
            <ObjectHeader project={project} object={object} onDelete={deleteSelection} icon={icon(object)} />
            <ObjectMeta project={project} object={object} />
            <fieldset className="prop-lockable" disabled={isObjectLocked(object)}>
              {body}
            </fieldset>
          </>
        ) : (
          body
        )}
      </div>
    </section>
  )
}

function ObjectHeader({
  project,
  object,
  onDelete,
  icon
}: {
  project: Project
  object: ProjectObject
  onDelete: () => void
  icon: string
}): React.JSX.Element {
  const deleteBlocked = getDeleteTargets(project, object.id).blockedReason
  return (
    <div className="prop-hero">
      <div className="prop-hero-title">
        <span className="prop-hero-icon" aria-hidden="true">{icon}</span>
        <div>
          <strong>{objectDisplayName(project, object)}</strong>
          <span>{OBJECT_TYPE_LABEL[object.type]}</span>
        </div>
      </div>
      <button
        type="button"
        className="toolbar-button small danger"
        onClick={onDelete}
        disabled={Boolean(deleteBlocked)}
        title={deleteBlocked ?? undefined}
        data-testid="delete-object-button"
      >
        删除
      </button>
    </div>
  )
}

/**
 * 所有用户对象共用的属性区：名称、显示/锁定开关与显示权重。
 * 锁定后只禁用名称和权重；显示与锁定开关仍可用于恢复对象或解除锁定。
 */
function ObjectMeta({ project, object }: { project: Project; object: ProjectObject }): React.JSX.Element {
  const commit = useEditorStore((state) => state.commit)
  const locked = isObjectLocked(object)
  const visible = isObjectVisible(object)
  const autoName = objectDisplayName(project, { ...object, name: undefined })
  const [nameDraft, setNameDraft] = useState(object.name ?? '')
  const skipBlurCommit = useRef(false)

  useEffect(() => {
    setNameDraft(object.name ?? '')
  }, [object.id, object.name])

  const patch = (changes: Partial<Pick<ProjectObject, 'name' | 'visible' | 'locked' | 'z'>>): void => {
    commit((current) => ({
      ...current,
      objects: current.objects.map((item) =>
        item.id === object.id ? ({ ...item, ...changes } as ProjectObject) : item
      )
    }))
  }

  const commitName = (): void => {
    if (skipBlurCommit.current) {
      skipBlurCommit.current = false
      setNameDraft(object.name ?? '')
      return
    }
    if (locked) {
      setNameDraft(object.name ?? '')
      return
    }
    const trimmed = nameDraft.trim()
    const nextName = trimmed.length > 0 ? trimmed : undefined
    if ((object.name?.trim() ?? '') === (nextName ?? '')) return
    patch({ name: nextName })
  }

  return (
    <div className="prop-section prop-meta" data-testid="object-meta">
      <h3>对象属性</h3>
      <label className="field" title="留空则使用自动编号名称">
        <span className="field-label">名称</span>
        <span className="field-control">
          <input
            className="field-input"
            type="text"
            value={nameDraft}
            maxLength={40}
            placeholder={autoName}
            disabled={locked}
            aria-label="对象名称"
            data-testid="prop-object-name"
            onChange={(event) => setNameDraft(event.target.value)}
            onBlur={commitName}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                event.currentTarget.blur()
              } else if (event.key === 'Escape') {
                skipBlurCommit.current = true
                setNameDraft(object.name ?? '')
                event.currentTarget.blur()
              }
            }}
          />
        </span>
      </label>
      <div className="prop-meta-row">
        <label className="checkbox-row compact" title="控制对象是否显示（快捷键 Shift+V）">
          <input
            type="checkbox"
            checked={visible}
            onChange={(event) => patch({ visible: event.target.checked })}
            data-testid="prop-object-visible"
          />
          <span>显示</span>
        </label>
        <label className="checkbox-row compact" title="锁定后对象不可编辑、移动、缩放或删除（快捷键 Shift+C）">
          <input
            type="checkbox"
            checked={locked}
            onChange={(event) => patch({ locked: event.target.checked })}
            data-testid="prop-object-locked"
          />
          <span>锁定</span>
        </label>
      </div>
      <NumberField
        label="显示权重"
        value={objectZ(object)}
        step={10}
        precision={0}
        disabled={locked}
        onCommit={(value) => patch({ z: Math.round(value) })}
        testId="prop-object-z"
        title="数值越大，绘制越靠上，点选优先级越高；相同权重时后创建的对象在上"
      />
      <div className="prop-hint">
        显示权重越大越靠上，绘制与点选使用同一顺序；锁定后不可移动、缩放、改名、调整权重或删除。
      </div>
    </div>
  )
}
