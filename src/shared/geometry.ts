import type { BigBoxObject, FrameCrop } from './types'

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface FrameMargins {
  left: number
  right: number
  top: number
  bottom: number
}

export interface Point {
  x: number
  y: number
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function normalizeAngle(degrees: number): number {
  const mod = degrees % 360
  return mod < 0 ? mod + 360 : mod
}

export function degreesToRadians(degrees: number): number {
  return (degrees * Math.PI) / 180
}

export function positiveModulo(value: number, period: number): number {
  if (period <= 0) return 0
  return ((value % period) + period) % period
}

export function cropToMargins(crop: Pick<FrameCrop, 'left' | 'right' | 'top' | 'bottom'>): FrameMargins {
  return { left: crop.left, right: crop.right, top: crop.top, bottom: crop.bottom }
}

export function frameOuterRect(inner: Rect, margins: FrameMargins): Rect {
  return {
    x: inner.x - margins.left,
    y: inner.y - margins.top,
    w: inner.w + margins.left + margins.right,
    h: inner.h + margins.top + margins.bottom
  }
}

/** 大框框内区：尺寸由大框自身保存，与相对小框的放大倍数相互独立。 */
export function getBigInnerRect(big: Pick<BigBoxObject, 'cx' | 'cy' | 'w' | 'h'>): Rect {
  return { x: big.cx - big.w / 2, y: big.cy - big.h / 2, w: big.w, h: big.h }
}

/** 大框 / 小框内部矩形的判定（不包含边框）。 */
export function pointInRect(point: Point, rect: Rect): boolean {
  return point.x >= rect.x && point.y >= rect.y && point.x <= rect.x + rect.w && point.y <= rect.y + rect.h
}

export function rectContains(inner: Rect, outer: Rect): boolean {
  return inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h
}

export function pointInRotatedRect(point: Point, center: Point, width: number, height: number, rotationDeg: number): boolean {
  const rad = degreesToRadians(-rotationDeg)
  const dx = point.x - center.x
  const dy = point.y - center.y
  const lx = dx * Math.cos(rad) - dy * Math.sin(rad)
  const ly = dx * Math.sin(rad) + dy * Math.cos(rad)
  return Math.abs(lx) <= width / 2 && Math.abs(ly) <= height / 2
}

export function rotatePoint(point: Point, origin: Point, degrees: number): Point {
  const rad = degreesToRadians(degrees)
  const dx = point.x - origin.x
  const dy = point.y - origin.y
  return {
    x: origin.x + dx * Math.cos(rad) - dy * Math.sin(rad),
    y: origin.y + dx * Math.sin(rad) + dy * Math.cos(rad)
  }
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

/**
 * 计算把源图以 cover 方式填满目标矩形时，源图应取的裁剪区域。
 * 不修改目标矩形；返回的裁剪区域保持源图宽高比。
 */
export function coverSourceRect(imageW: number, imageH: number, targetW: number, targetH: number): Rect {
  if (imageW <= 0 || imageH <= 0 || targetW <= 0 || targetH <= 0) {
    return { x: 0, y: 0, w: Math.max(0, imageW), h: Math.max(0, imageH) }
  }
  const imageAspect = imageW / imageH
  const targetAspect = targetW / targetH
  if (imageAspect > targetAspect) {
    const w = imageH * targetAspect
    return { x: (imageW - w) / 2, y: 0, w, h: imageH }
  }
  const h = imageW / targetAspect
  return { x: 0, y: (imageH - h) / 2, w: imageW, h }
}

/**
 * 两个矩形（小框内区与大框内区）之间的自动连线端点。
 * 输出两条直线，每条线连接两框相互面对一侧的上下角；若中心点竖向距离更大，
 * 则从上下边连接。当两框重叠时退化为直接连接中心，保证永远有端点。
 */
export function buildConnectorSegments(innerA: Rect, innerB: Rect): Array<[Point, Point]> {
  const centerA = { x: innerA.x + innerA.w / 2, y: innerA.y + innerA.h / 2 }
  const centerB = { x: innerB.x + innerB.w / 2, y: innerB.y + innerB.h / 2 }
  const dx = centerB.x - centerA.x
  const dy = centerB.y - centerA.y
  if (Math.abs(dx) >= Math.abs(dy)) {
    if (dx >= 0) {
      return [
        [{ x: innerA.x + innerA.w, y: innerA.y }, { x: innerB.x, y: innerB.y }],
        [{ x: innerA.x + innerA.w, y: innerA.y + innerA.h }, { x: innerB.x, y: innerB.y + innerB.h }]
      ]
    }
    return [
      [{ x: innerA.x, y: innerA.y }, { x: innerB.x + innerB.w, y: innerB.y }],
      [{ x: innerA.x, y: innerA.y + innerA.h }, { x: innerB.x + innerB.w, y: innerB.y + innerB.h }]
    ]
  }
  if (dy >= 0) {
    return [
      [{ x: innerA.x, y: innerA.y + innerA.h }, { x: innerB.x, y: innerB.y }],
      [{ x: innerA.x + innerA.w, y: innerA.y + innerA.h }, { x: innerB.x + innerB.w, y: innerB.y }]
    ]
  }
  return [
    [{ x: innerA.x, y: innerA.y }, { x: innerB.x, y: innerB.y + innerB.h }],
    [{ x: innerA.x + innerA.w, y: innerA.y }, { x: innerB.x + innerB.w, y: innerB.y + innerB.h }]
  ]
}
