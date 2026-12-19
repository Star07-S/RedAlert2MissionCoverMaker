import { useEffect, useRef, useState } from 'react'
import type { AssetManifest, ProjectObject } from '@shared/types'
import {
  clamp,
  normalizeAngle,
  type FrameMargins,
  type Point,
  type Rect
} from '@shared/geometry'
import { useEditorStore } from '../store/editorStore'
import type { ImageRuntime } from '../lib/imageRuntime'
import { getFrameMargins } from '../lib/imageOptions'
import { renderComposite } from '../lib/renderScene'
import {
  drawSelectionOverlay,
  findHandleAt,
  getSelectionGeometry,
  hitTest,
  type HandleId
} from '../lib/selection'
import { pointerAngle, resizeOuterRect, type ResizeHandleId } from '../lib/stageMath'

interface StageContextRequest {
  point: Point
  clientX: number
  clientY: number
  /** 右键位置命中的可操作对象 ID；空白或不可点选对象为 null */
  hitId: string | null
}

interface EditorStageProps {
  manifest: AssetManifest
  runtime: ImageRuntime
  onContextMenu: (request: StageContextRequest) => void
}

type DragState =
  | {
      kind: 'base'
      startPoint: Point
      startOffsetX: number
      startOffsetY: number
      allowY: boolean
    }
  | {
      kind: 'move'
      id: string
      objectType: ProjectObject['type']
      startPoint: Point
      startX: number
      startY: number
    }
  | {
      kind: 'rotate'
      id: string
      center: Point
      startAngle: number
      startRotation: number
    }
  | {
      kind: 'scaleCenter'
      id: string
      mode: 'marker' | 'faction'
      center: Point
      startDistance: number
      startScale: number
      startWidth: number
      startHeight: number
    }
  | {
      kind: 'resizeFrame'
      id: string
      frameType: 'smallBox' | 'bigBox' | 'preview'
      handle: ResizeHandleId
      startOuter: Rect
      margins: FrameMargins
    }

function boundingRect(points: Point[]): Rect {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const point of points) {
    minX = Math.min(minX, point.x)
    minY = Math.min(minY, point.y)
    maxX = Math.max(maxX, point.x)
    maxY = Math.max(maxY, point.y)
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
}

function isResizeHandle(handle: HandleId): handle is ResizeHandleId {
  return handle !== 'rotate'
}

export function EditorStage({ manifest, runtime, onContextMenu }: EditorStageProps): React.JSX.Element {
  const project = useEditorStore((state) => state.project)
  const selectedId = useEditorStore((state) => state.selectedId)
  const baseCanvasRef = useRef<HTMLCanvasElement>(null)
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<DragState | null>(null)
  const pointerActiveRef = useRef(false)
  const [zoom, setZoom] = useState(1)
  const [renderError, setRenderError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const draw = async (): Promise<void> => {
      if (!project) return
      const baseCanvas = baseCanvasRef.current
      const overlayCanvas = overlayCanvasRef.current
      if (!baseCanvas || !overlayCanvas) return
      const baseCtx = baseCanvas.getContext('2d')
      const overlayCtx = overlayCanvas.getContext('2d')
      if (!baseCtx || !overlayCtx) return
      try {
        await renderComposite(baseCtx, project, manifest, runtime)
        const geometry = await getSelectionGeometry(project, manifest, runtime, selectedId)
        if (cancelled) return
        overlayCtx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height)
        if (geometry) drawSelectionOverlay(overlayCtx, geometry)
        setRenderError(null)
      } catch (error) {
        if (!cancelled) setRenderError(error instanceof Error ? error.message : String(error))
      }
    }
    void draw()
    return () => {
      cancelled = true
    }
  }, [project, manifest, runtime, selectedId])

  if (!project) return <div className="stage-empty" />

  const toLogical = (event: { clientX: number; clientY: number }): Point => {
    const canvas = overlayCanvasRef.current
    if (!canvas) return { x: 0, y: 0 }
    const rect = canvas.getBoundingClientRect()
    return {
      x: ((event.clientX - rect.left) / Math.max(1, rect.width)) * manifest.config.canvasWidth,
      y: ((event.clientY - rect.top) / Math.max(1, rect.height)) * manifest.config.canvasHeight
    }
  }

  const finishDrag = (): void => {
    if (dragRef.current) {
      dragRef.current = null
      useEditorStore.getState().endTransaction()
    }
  }

  const setupDragFromHandle = (
    handle: HandleId,
    point: Point,
    object: ProjectObject,
    geometryOutline: Point[]
  ): boolean => {
    if (object.type === 'arrow' || object.type === 'shield' || object.type === 'customImage') {
      const center = { x: object.x, y: object.y }
      if (handle === 'rotate') {
        dragRef.current = {
          kind: 'rotate',
          id: object.id,
          center,
          startAngle: pointerAngle(center, point),
          startRotation: object.rotation
        }
        return true
      }
      if (!isResizeHandle(handle)) return false
      dragRef.current = {
        kind: 'scaleCenter',
        id: object.id,
        mode: 'marker',
        center,
        startDistance: Math.max(1, Math.hypot(point.x - center.x, point.y - center.y)),
        startScale: object.scale,
        startWidth: 0,
        startHeight: 0
      }
      return true
    }
    if (object.type === 'factionIcon') {
      if (!isResizeHandle(handle)) return false
      const bounds = boundingRect(geometryOutline)
      const center = { x: bounds.x + bounds.w / 2, y: bounds.y + bounds.h / 2 }
      dragRef.current = {
        kind: 'scaleCenter',
        id: object.id,
        mode: 'faction',
        center,
        startDistance: Math.max(1, Math.hypot(point.x - center.x, point.y - center.y)),
        startScale: object.scale,
        startWidth: bounds.w,
        startHeight: bounds.h
      }
      return true
    }
    if (object.type === 'smallBox' || object.type === 'bigBox' || object.type === 'preview') {
      if (!isResizeHandle(handle)) return false
      const margins =
        object.type === 'smallBox'
          ? getFrameMargins(manifest, 'smallFrame')
          : object.type === 'bigBox'
            ? getFrameMargins(manifest, 'bigFrame')
            : getFrameMargins(manifest, 'previewFrame')
      dragRef.current = {
        kind: 'resizeFrame',
        id: object.id,
        frameType: object.type,
        handle,
        startOuter: boundingRect(geometryOutline),
        margins
      }
      return true
    }
    return false
  }

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>): void => {
    if (event.button !== 0) return
    const target = event.currentTarget
    target.setPointerCapture(event.pointerId)
    pointerActiveRef.current = true
    const point = toLogical(event)
    const initial = useEditorStore.getState()
    const currentProject = initial.project
    if (!currentProject) return
    event.preventDefault()

    void (async () => {
      const selectionGeometry = await getSelectionGeometry(currentProject, manifest, runtime, initial.selectedId)
      const live = useEditorStore.getState()
      if (!live.project) return
      const selectedObject = selectionGeometry
        ? live.project.objects.find((item) => item.id === selectionGeometry.objectId) ?? null
        : null

      if (selectionGeometry && selectedObject) {
        const handle = findHandleAt(selectionGeometry, point)
        if (handle) {
          if (!pointerActiveRef.current) return
          live.beginTransaction()
          const started = setupDragFromHandle(handle.id, point, selectedObject, selectionGeometry.outline)
          if (!started) {
            live.endTransaction()
            dragRef.current = null
          }
          return
        }
      }

      const hit = await hitTest(live.project, manifest, runtime, point)
      if (!pointerActiveRef.current) {
        if (hit) live.setSelected(hit.id)
        else live.setSelected('base')
        return
      }
      live.beginTransaction()
      if (hit) {
        live.setSelected(hit.id)
        dragRef.current = {
          kind: 'move',
          id: hit.id,
          objectType: hit.type,
          startPoint: point,
          startX: hit.type === 'bigBox' ? hit.cx : hit.type === 'arrow' || hit.type === 'shield' || hit.type === 'customImage' ? hit.x : hit.x,
          startY: hit.type === 'bigBox' ? hit.cy : hit.type === 'arrow' || hit.type === 'shield' || hit.type === 'customImage' ? hit.y : hit.y
        }
      } else {
        live.setSelected('base')
        dragRef.current = {
          kind: 'base',
          startPoint: point,
          startOffsetX: live.project.baseMap.offsetX,
          startOffsetY: live.project.baseMap.offsetY,
          allowY: live.project.baseMap.source === 'custom'
        }
      }
    })()
  }

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>): void => {
    const drag = dragRef.current
    if (!drag) return
    const state = useEditorStore.getState()
    if (!state.project) return
    const point = toLogical(event)

    if (drag.kind === 'base') {
      const dx = point.x - drag.startPoint.x
      const dy = point.y - drag.startPoint.y
      state.updateTransient((current) => ({
        ...current,
        baseMap: {
          ...current.baseMap,
          offsetX: drag.startOffsetX + dx,
          offsetY: drag.allowY ? drag.startOffsetY + dy : drag.startOffsetY
        }
      }))
      return
    }

    if (drag.kind === 'resizeFrame') {
      const minContent = drag.frameType === 'smallBox' ? 4 : 16
      const minOuterW = drag.margins.left + drag.margins.right + minContent
      const minOuterH = drag.margins.top + drag.margins.bottom + minContent
      const clampPointer = drag.frameType === 'smallBox'
        ? (p: Point): Point => ({
            x: clamp(p.x, drag.margins.left, manifest.config.canvasWidth - drag.margins.right),
            y: clamp(p.y, drag.margins.top, manifest.config.canvasHeight - drag.margins.bottom)
          })
        : undefined
      const outer = resizeOuterRect(drag.startOuter, drag.handle, point, minOuterW, minOuterH, clampPointer)
      let x = outer.x + drag.margins.left
      let y = outer.y + drag.margins.top
      let w = outer.w - drag.margins.left - drag.margins.right
      let h = outer.h - drag.margins.top - drag.margins.bottom
      if (drag.frameType === 'smallBox') {
        w = clamp(w, 4, manifest.config.canvasWidth)
        h = clamp(h, 4, manifest.config.canvasHeight)
        x = clamp(x, 0, manifest.config.canvasWidth - w)
        y = clamp(y, 0, manifest.config.canvasHeight - h)
      } else {
        w = clamp(w, 16, 2000)
        h = clamp(h, 16, 2000)
      }
      state.updateTransient((current) => ({
        ...current,
        objects: current.objects.map((item) => {
          if (item.id !== drag.id || item.type !== drag.frameType) return item
          if (drag.frameType === 'bigBox' && item.type === 'bigBox') {
            // 拖动大框角柄只改框体大小；中心保持在原对角锚点对应的位置。
            return { ...item, cx: x + w / 2, cy: y + h / 2, w, h } as ProjectObject
          }
          return { ...item, x, y, w, h } as ProjectObject
        })
      }))
      return
    }

    state.updateTransient((current) => ({
      ...current,
      objects: current.objects.map((item) => {
        if (item.id !== drag.id) return item
        if (drag.kind === 'move') {
          const dx = point.x - drag.startPoint.x
          const dy = point.y - drag.startPoint.y
          if (item.type === 'smallBox') {
            const targetW = item.w
            const targetH = item.h
            return {
              ...item,
              x: clamp(drag.startX + dx, 0, manifest.config.canvasWidth - targetW),
              y: clamp(drag.startY + dy, 0, manifest.config.canvasHeight - targetH)
            }
          }
          if (item.type === 'bigBox') {
            return { ...item, cx: drag.startX + dx, cy: drag.startY + dy }
          }
          return { ...item, x: drag.startX + dx, y: drag.startY + dy } as ProjectObject
        }
        if (drag.kind === 'rotate') {
          if (item.type !== 'arrow' && item.type !== 'shield' && item.type !== 'customImage') return item
          const angle = pointerAngle(drag.center, point)
          let rotation = normalizeAngle(drag.startRotation + (angle - drag.startAngle))
          if (event.shiftKey) rotation = normalizeAngle(Math.round(rotation / 15) * 15)
          return { ...item, rotation } as ProjectObject
        }
        if (drag.kind === 'scaleCenter') {
          const ratio =
            Math.hypot(point.x - drag.center.x, point.y - drag.center.y) / Math.max(1, drag.startDistance)
          if (drag.mode === 'marker') {
            if (item.type !== 'arrow' && item.type !== 'shield' && item.type !== 'customImage') return item
            return { ...item, scale: clamp(drag.startScale * ratio, 0.05, 50) } as ProjectObject
          }
          if (item.type !== 'factionIcon') return item
          const nextScale = clamp(drag.startScale * ratio, 0.1, 10)
          const finalRatio = nextScale / drag.startScale
          return {
            ...item,
            scale: nextScale,
            x: drag.center.x - (drag.startWidth * finalRatio) / 2,
            y: drag.center.y - (drag.startHeight * finalRatio) / 2
          }
        }
        return item
      })
    }))
  }

  const onPointerUp = (event: React.PointerEvent<HTMLCanvasElement>): void => {
    pointerActiveRef.current = false
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    finishDrag()
  }

  const onLostPointerCapture = (): void => {
    pointerActiveRef.current = false
    finishDrag()
  }

  const onCanvasContextMenu = (event: React.MouseEvent<HTMLCanvasElement>): void => {
    event.preventDefault()
    const point = toLogical(event)
    const clientX = event.clientX
    const clientY = event.clientY
    void (async () => {
      const hit = await hitTest(project, manifest, runtime, point)
      onContextMenu({ point, clientX, clientY, hitId: hit?.id ?? null })
    })()
  }

  const fitToView = (): void => {
    const container = scrollRef.current
    if (!container) return
    const width = container.clientWidth - 48
    const height = container.clientHeight - 64
    const next = Math.min(width / manifest.config.canvasWidth, height / manifest.config.canvasHeight)
    setZoom(clamp(next, 0.25, 2))
  }

  return (
    <div className="stage-area">
      <div className="stage-scroll" ref={scrollRef}>
        <div
          className="stage-frame"
          style={{ width: manifest.config.canvasWidth * zoom, height: manifest.config.canvasHeight * zoom }}
          data-testid="stage-frame"
        >
          <canvas
            ref={baseCanvasRef}
            className="stage-canvas stage-base"
            width={manifest.config.canvasWidth}
            height={manifest.config.canvasHeight}
            data-testid="base-canvas"
          />
          <canvas
            ref={overlayCanvasRef}
            className="stage-canvas stage-overlay"
            width={manifest.config.canvasWidth}
            height={manifest.config.canvasHeight}
            data-testid="overlay-canvas"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onLostPointerCapture={onLostPointerCapture}
            onContextMenu={onCanvasContextMenu}
          />
        </div>
      </div>

      {renderError ? (
        <div className="stage-render-error" role="alert">
          画面渲染出现问题：{renderError}
        </div>
      ) : null}

      <div className="stage-toolbar">
        <span className="stage-hint">右键空白处创建对象 · 右键对象打开菜单 · 左键拖空白处滑动底图 · 拖动角柄缩放/旋转</span>
        <div className="zoom-controls">
          <button type="button" className="mini-button" aria-label="缩小视图" onClick={() => setZoom((z) => clamp(Number((z - 0.1).toFixed(2)), 0.25, 2.5))} data-testid="zoom-out">
            −
          </button>
          <span className="zoom-label" data-testid="zoom-label">{Math.round(zoom * 100)}%</span>
          <button type="button" className="mini-button" aria-label="放大视图" onClick={() => setZoom((z) => clamp(Number((z + 0.1).toFixed(2)), 0.25, 2.5))} data-testid="zoom-in">
            +
          </button>
          <button type="button" className="mini-button wide" onClick={() => setZoom(1)}>
            100%
          </button>
          <button type="button" className="mini-button wide" onClick={fitToView}>
            适应
          </button>
        </div>
      </div>
    </div>
  )
}
