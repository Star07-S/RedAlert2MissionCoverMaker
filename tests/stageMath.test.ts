import { describe, expect, it } from 'vitest'
import { pointerAngle, resizeOuterRect } from '../src/lib/stageMath'

describe('框体拖拽几何', () => {
  const start = { x: 100, y: 100, w: 200, h: 160 }

  it('拖动右下角只改变宽高，左上角固定', () => {
    expect(resizeOuterRect(start, 'se', { x: 360, y: 300 }, 40, 40)).toEqual({ x: 100, y: 100, w: 260, h: 200 })
  })

  it('拖动左上角时右下角固定', () => {
    expect(resizeOuterRect(start, 'nw', { x: 80, y: 70 }, 40, 40)).toEqual({ x: 80, y: 70, w: 220, h: 190 })
  })

  it('朝反方向拖过头时保持最小尺寸，不翻转矩形', () => {
    const rect = resizeOuterRect(start, 'se', { x: 0, y: 0 }, 40, 40)
    expect(rect.x).toBe(100)
    expect(rect.y).toBe(100)
    expect(rect.w).toBe(40)
    expect(rect.h).toBe(40)
  })

  it('clampPointer 可限制拖拽不超出画布', () => {
    const rect = resizeOuterRect(start, 'se', { x: 1200, y: 1000 }, 40, 40, (p) => ({
      x: Math.min(800, p.x),
      y: Math.min(520, p.y)
    }))
    expect(rect.x + rect.w).toBe(800)
    expect(rect.y + rect.h).toBe(520)
  })

  it('指针角度用于旋转手柄', () => {
    expect(pointerAngle({ x: 0, y: 0 }, { x: 10, y: 0 })).toBe(0)
    expect(pointerAngle({ x: 0, y: 0 }, { x: 0, y: 10 })).toBe(90)
  })
})
