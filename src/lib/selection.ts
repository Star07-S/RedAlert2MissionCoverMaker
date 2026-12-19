import type { AssetManifest, Project, ProjectObject } from '@shared/types'
import {
  frameOuterRect,
  getBigInnerRect,
  degreesToRadians,
  pointInRect,
  pointInRotatedRect,
  rotatePoint,
  type Point,
  type Rect
} from '@shared/geometry'
import { isObjectLocked, isObjectVisible, sortObjectsByDisplayPriority } from '@shared/project'
import type { ImageRuntime } from './imageRuntime'
import {
  arrowProcessOptions,
  emblemProcessOptions,
  getArrowStyle,
  getFrameMargins,
  getShieldStyle,
  shieldProcessOptions
} from './imageOptions'

export type HandleId = 'nw' | 'ne' | 'se' | 'sw' | 'rotate'

export interface SelectionHandle {
  id: HandleId
  x: number
  y: number
}

export interface SelectionGeometry {
  outline: Point[]
  handles: SelectionHandle[]
  rotateAnchor?: Point
  objectId: string
  objectType: ProjectObject['type']
  /** 锁定对象只显示外轮廓，不提供操作手柄 */
  locked?: boolean
}

function rectPolygon(rect: Rect): Point[] {
  return [
    { x: rect.x, y: rect.y },
    { x: rect.x + rect.w, y: rect.y },
    { x: rect.x + rect.w, y: rect.y + rect.h },
    { x: rect.x, y: rect.y + rect.h }
  ]
}

function rectHandles(rect: Rect): SelectionHandle[] {
  return [
    { id: 'nw', x: rect.x, y: rect.y },
    { id: 'ne', x: rect.x + rect.w, y: rect.y },
    { id: 'se', x: rect.x + rect.w, y: rect.y + rect.h },
    { id: 'sw', x: rect.x, y: rect.y + rect.h }
  ]
}

function markerGeometry(
  objectId: string,
  objectType: ProjectObject['type'],
  center: Point,
  width: number,
  height: number,
  rotation: number
): SelectionGeometry {
  const halfW = width / 2
  const halfH = height / 2
  const localCorners: Array<[HandleId, number, number]> = [
    ['nw', -halfW, -halfH],
    ['ne', halfW, -halfH],
    ['se', halfW, halfH],
    ['sw', -halfW, halfH]
  ]
  const outline = localCorners.map(([, x, y]) => rotatePoint({ x: center.x + x, y: center.y + y }, center, rotation))
  const handles: SelectionHandle[] = localCorners.map(([id, x, y]) => {
    const p = rotatePoint({ x: center.x + x, y: center.y + y }, center, rotation)
    return { id, x: p.x, y: p.y }
  })
  const rotateAnchorBase = { x: center.x, y: center.y - halfH }
  const rotateAnchor = rotatePoint(rotateAnchorBase, center, rotation)
  const rotateHandlePoint = rotatePoint({ x: center.x, y: center.y - halfH - 24 }, center, rotation)
  handles.push({ id: 'rotate', x: rotateHandlePoint.x, y: rotateHandlePoint.y })
  return { outline, handles, rotateAnchor, objectId, objectType }
}

async function processedSize(
  runtime: ImageRuntime,
  ref: string,
  options: Parameters<ImageRuntime['getProcessed']>[1]
): Promise<{ width: number; height: number }> {
  const image = await runtime.getProcessed(ref, options)
  return { width: image.width, height: image.height }
}

function makePreviewImageStyle() {
  return { key: 'none' as const, tint: null, trimAlpha: false }
}

/**
 * 计算选中对象的轮廓/手柄。只对可操作对象返回；底图/固定层的选中沿用对象管理栏高亮。
 */
export async function getSelectionGeometry(
  project: Project,
  manifest: AssetManifest,
  runtime: ImageRuntime,
  selectedId: string | null
): Promise<SelectionGeometry | null> {
  if (!selectedId || selectedId === 'base' || selectedId === 'border' || selectedId === 'decoration') return null
  const object = project.objects.find((item) => item.id === selectedId)
  if (!object) return null
  if (!isObjectVisible(object)) return null

  const finish = (geometry: SelectionGeometry): SelectionGeometry => {
    if (!isObjectLocked(object)) return geometry
    return { ...geometry, handles: [], rotateAnchor: undefined, locked: true }
  }

  if (object.type === 'arrow') {
    const style = getArrowStyle(manifest, object.styleId)
    const size = await processedSize(runtime, `res:${style.file}`, arrowProcessOptions(style))
    return finish(markerGeometry(object.id, object.type, { x: object.x, y: object.y }, size.width * object.scale, size.height * object.scale, object.rotation))
  }
  if (object.type === 'shield') {
    const style = getShieldStyle(manifest, object.styleId)
    const size = await processedSize(runtime, `res:${style.file}`, shieldProcessOptions(style))
    return finish(markerGeometry(object.id, object.type, { x: object.x, y: object.y }, size.width * object.scale, size.height * object.scale, object.rotation))
  }
  if (object.type === 'customImage') {
    const size = await processedSize(runtime, object.imageRef, makePreviewImageStyle())
    return finish(markerGeometry(object.id, object.type, { x: object.x, y: object.y }, size.width * object.scale, size.height * object.scale, object.rotation))
  }
  if (object.type === 'smallBox') {
    const outer = frameOuterRect({ x: object.x, y: object.y, w: object.w, h: object.h }, getFrameMargins(manifest, 'smallFrame'))
    return finish({ outline: rectPolygon(outer), handles: rectHandles(outer), objectId: object.id, objectType: object.type })
  }
  if (object.type === 'bigBox') {
    const small = project.objects.find((item) => item.id === object.smallId)
    if (!small || small.type !== 'smallBox') return null
    const inner = getBigInnerRect(object)
    const outer = frameOuterRect(inner, getFrameMargins(manifest, 'bigFrame'))
    return finish({ outline: rectPolygon(outer), handles: rectHandles(outer), objectId: object.id, objectType: object.type })
  }
  if (object.type === 'preview') {
    const outer = frameOuterRect({ x: object.x, y: object.y, w: object.w, h: object.h }, getFrameMargins(manifest, 'previewFrame'))
    return finish({ outline: rectPolygon(outer), handles: rectHandles(outer), objectId: object.id, objectType: object.type })
  }
  if (object.type === 'factionIcon') {
    const options = object.themeManaged
      ? emblemProcessOptions(project.themeId)
      : { key: 'none' as const, tint: null, trimAlpha: false }
    const size = await processedSize(runtime, object.imageRef, options)
    const rect = { x: object.x, y: object.y, w: size.width * object.scale, h: size.height * object.scale }
    return finish({ outline: rectPolygon(rect), handles: rectHandles(rect), objectId: object.id, objectType: object.type })
  }
  if (object.type === 'unitIcon') {
    const rect = { x: object.x, y: object.y, w: manifest.config.unitIconWidth, h: manifest.config.unitIconHeight }
    return finish({ outline: rectPolygon(rect), handles: [], objectId: object.id, objectType: object.type })
  }
  return null
}

export function findHandleAt(geometry: SelectionGeometry, point: Point, radius = 10): SelectionHandle | null {
  let best: SelectionHandle | null = null
  let bestDist = radius
  for (const handle of geometry.handles) {
    const d = Math.hypot(handle.x - point.x, handle.y - point.y)
    if (d <= bestDist) {
      bestDist = d
      best = handle
    }
  }
  return best
}

/** 画布选中轮廓和手柄（绘制在独立的覆盖画布上，不进入导出）。 */
export function drawSelectionOverlay(ctx: CanvasRenderingContext2D, geometry: SelectionGeometry): void {
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.lineWidth = 1.5
  ctx.strokeStyle = '#62d8ff'
  ctx.fillStyle = '#f5fbff'
  ctx.shadowColor = 'rgba(0,0,0,0.65)'
  ctx.shadowBlur = 3
  if (geometry.locked) ctx.setLineDash([6, 4])

  if (geometry.outline.length > 1) {
    ctx.beginPath()
    ctx.moveTo(geometry.outline[0].x, geometry.outline[0].y)
    for (let i = 1; i < geometry.outline.length; i += 1) ctx.lineTo(geometry.outline[i].x, geometry.outline[i].y)
    ctx.closePath()
    ctx.stroke()
  }

  if (geometry.rotateAnchor) {
    const rotate = geometry.handles.find((handle) => handle.id === 'rotate')
    if (rotate) {
      ctx.beginPath()
      ctx.moveTo(geometry.rotateAnchor.x, geometry.rotateAnchor.y)
      ctx.lineTo(rotate.x, rotate.y)
      ctx.stroke()
    }
  }

  ctx.shadowBlur = 0
  for (const handle of geometry.handles) {
    if (handle.id === 'rotate') {
      ctx.beginPath()
      ctx.arc(handle.x, handle.y, 5, 0, Math.PI * 2)
      ctx.fillStyle = '#62d8ff'
      ctx.fill()
      ctx.strokeStyle = '#0d1a24'
      ctx.lineWidth = 1.5
      ctx.stroke()
    } else {
      const size = 8
      ctx.fillStyle = '#f5fbff'
      ctx.strokeStyle = '#0d1a24'
      ctx.lineWidth = 1.5
      ctx.fillRect(handle.x - size / 2, handle.y - size / 2, size, size)
      ctx.strokeRect(handle.x - size / 2, handle.y - size / 2, size, size)
    }
  }
  ctx.restore()
}

/**
 * 命中当前显示权重最高的可见、未锁定对象。
 * 绘制与点选使用同一权重顺序；权重相同时后创建的对象在上。
 * 隐藏或锁定的对象不参与画布点选（可在对象管理栏中选中并管理）。
 * 命中不到返回 null（调用方将其视作底图/空白区域）。
 */
export async function hitTest(
  project: Project,
  manifest: AssetManifest,
  runtime: ImageRuntime,
  point: Point
): Promise<ProjectObject | null> {
  const objects = sortObjectsByDisplayPriority(project.objects)
    .filter((object) => isObjectVisible(object) && !isObjectLocked(object))
    .reverse()

  for (const object of objects) {
    if (object.type === 'arrow') {
      const style = getArrowStyle(manifest, object.styleId)
      const size = await processedSize(runtime, `res:${style.file}`, arrowProcessOptions(style))
      if (pointInRotatedRect(point, { x: object.x, y: object.y }, size.width * object.scale, size.height * object.scale, object.rotation)) {
        return object
      }
    } else if (object.type === 'shield') {
      const style = getShieldStyle(manifest, object.styleId)
      const size = await processedSize(runtime, `res:${style.file}`, shieldProcessOptions(style))
      if (pointInRotatedRect(point, { x: object.x, y: object.y }, size.width * object.scale, size.height * object.scale, object.rotation)) {
        return object
      }
    } else if (object.type === 'customImage') {
      const size = await processedSize(runtime, object.imageRef, makePreviewImageStyle())
      if (pointInRotatedRect(point, { x: object.x, y: object.y }, size.width * object.scale, size.height * object.scale, object.rotation)) {
        return object
      }
    } else if (object.type === 'factionIcon') {
      const options = object.themeManaged ? emblemProcessOptions(project.themeId) : { key: 'none' as const, tint: null, trimAlpha: false }
      const size = await processedSize(runtime, object.imageRef, options)
      if (pointInRect(point, { x: object.x, y: object.y, w: size.width * object.scale, h: size.height * object.scale })) {
        return object
      }
    } else if (object.type === 'unitIcon') {
      if (
        pointInRect(point, {
          x: object.x,
          y: object.y,
          w: manifest.config.unitIconWidth,
          h: manifest.config.unitIconHeight
        })
      ) {
        return object
      }
    } else if (object.type === 'smallBox') {
      const outer = frameOuterRect({ x: object.x, y: object.y, w: object.w, h: object.h }, getFrameMargins(manifest, 'smallFrame'))
      if (pointInRect(point, outer)) return object
    } else if (object.type === 'bigBox') {
      const small = project.objects.find((item) => item.id === object.smallId)
      if (!small || small.type !== 'smallBox') continue
      const inner = getBigInnerRect(object)
      const outer = frameOuterRect(inner, getFrameMargins(manifest, 'bigFrame'))
      if (pointInRect(point, outer)) return object
    } else if (object.type === 'preview') {
      const outer = frameOuterRect({ x: object.x, y: object.y, w: object.w, h: object.h }, getFrameMargins(manifest, 'previewFrame'))
      if (pointInRect(point, outer)) return object
    }
  }

  return null
}

/** 供交互层计算一个“指向”向量的角度（度）。 */
export function angleOfVector(dx: number, dy: number): number {
  return (Math.atan2(dy, dx) * 180) / Math.PI
}

export function rotatedHandleOffset(dx: number, dy: number, rotation: number): Point {
  const rad = degreesToRadians(rotation)
  return { x: dx * Math.cos(rad) - dy * Math.sin(rad), y: dx * Math.sin(rad) + dy * Math.cos(rad) }
}
