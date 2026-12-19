import type { Point, Rect } from '@shared/geometry'

export type ResizeHandleId = 'nw' | 'ne' | 'se' | 'sw'

/**
 * 通过外框上的角手柄调整矩形：被拖拽角跟随 pointer，对角固定。
 * 结果不会小于 minW/minH；传入 clampPointer 可把指针限制在画布内。
 */
export function resizeOuterRect(
  start: Rect,
  handle: ResizeHandleId,
  pointer: Point,
  minW: number,
  minH: number,
  clampPointer?: (point: Point) => Point
): Rect {
  const p = clampPointer ? clampPointer(pointer) : pointer
  const left = start.x
  const top = start.y
  const right = start.x + start.w
  const bottom = start.y + start.h

  switch (handle) {
    case 'nw': {
      const nextRight = right
      const nextBottom = bottom
      const nextLeft = Math.min(p.x, nextRight - minW)
      const nextTop = Math.min(p.y, nextBottom - minH)
      return { x: nextLeft, y: nextTop, w: nextRight - nextLeft, h: nextBottom - nextTop }
    }
    case 'ne': {
      const nextLeft = left
      const nextBottom = bottom
      const nextTop = Math.min(p.y, nextBottom - minH)
      const nextRight = Math.max(p.x, nextLeft + minW)
      return { x: nextLeft, y: nextTop, w: nextRight - nextLeft, h: nextBottom - nextTop }
    }
    case 'sw': {
      const nextRight = right
      const nextTop = top
      const nextLeft = Math.min(p.x, nextRight - minW)
      const nextBottom = Math.max(p.y, nextTop + minH)
      return { x: nextLeft, y: nextTop, w: nextRight - nextLeft, h: nextBottom - nextTop }
    }
    case 'se':
    default: {
      const nextLeft = left
      const nextTop = top
      const nextRight = Math.max(p.x, nextLeft + minW)
      const nextBottom = Math.max(p.y, nextTop + minH)
      return { x: nextLeft, y: nextTop, w: nextRight - nextLeft, h: nextBottom - nextTop }
    }
  }
}

/** 计算指针相对 center 的角度（度）。 */
export function pointerAngle(center: Point, pointer: Point): number {
  return (Math.atan2(pointer.y - center.y, pointer.x - center.x) * 180) / Math.PI
}
