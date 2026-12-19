import { describe, expect, it } from 'vitest'
import {
  alphaBounds,
  applyMarkerColorPixels,
  applyThemeTintPixels,
  hexToRgb,
  hslToRgb,
  removeBlueKeyPixels,
  rgbToHex,
  rgbToHsl
} from '../src/shared/color'
import type { ThemeDef } from '../src/shared/types'

function pixels(...rgba: Array<[number, number, number, number]>): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba.length * 4)
  rgba.forEach((color, index) => out.set(color, index * 4))
  return out
}

describe('颜色工具', () => {
  it('十六进制颜色与 RGB/HSL 往返保持稳定', () => {
    expect(hexToRgb('#6150ff')).toEqual({ r: 97, g: 80, b: 255 })
    expect(rgbToHex(97, 80, 255)).toBe('#6150ff')
    const hsl = rgbToHsl(159, 21, 189)
    const back = hslToRgb(hsl.h, hsl.s, hsl.l)
    expect(Math.abs(back.r - 159)).toBeLessThanOrEqual(2)
    expect(Math.abs(back.g - 21)).toBeLessThanOrEqual(2)
    expect(Math.abs(back.b - 189)).toBeLessThanOrEqual(2)
  })

  it('去蓝底只移除蓝色背景像素，保留白色描边与黑色图标', () => {
    const data = pixels([4, 2, 252, 255], [255, 255, 255, 255], [0, 0, 0, 255], [248, 248, 0, 255])
    removeBlueKeyPixels(data)
    expect(data[3]).toBe(0)
    expect([data[4], data[5], data[6], data[7]]).toEqual([255, 255, 255, 255])
    expect([data[8], data[9], data[10], data[11]]).toEqual([0, 0, 0, 255])
    expect([data[12], data[13], data[14], data[15]]).toEqual([248, 248, 0, 255])
  })

  it('标记改色替换高饱和填充，保留黑色图标与白色描边', () => {
    const data = pixels([248, 248, 0, 255], [0, 0, 0, 255], [255, 255, 255, 255], [120, 120, 120, 255])
    applyMarkerColorPixels(data, '#f8f800', '#36d36b')
    expect([data[0], data[1], data[2], data[3]]).toEqual([54, 211, 107, 255])
    expect([data[4], data[5], data[6], data[7]]).toEqual([0, 0, 0, 255])
    expect([data[8], data[9], data[10], data[11]]).toEqual([255, 255, 255, 255])
    expect([data[12], data[13], data[14], data[15]]).toEqual([120, 120, 120, 255])
  })

  it('灰色主题把彩色像素去色但保留透明与灰度细节', () => {
    const grayTheme: ThemeDef = {
      id: 'none',
      name: '无主题',
      order: 0,
      background: '#777b82',
      accent: '#9aa0a8',
      mode: 'gray',
      emblem: 'themes/emblem.png'
    }
    const data = pixels([159, 21, 189, 255], [20, 20, 20, 255], [100, 150, 200, 0])
    applyThemeTintPixels(data, grayTheme)
    expect(data[0]).toBe(data[1])
    expect(data[1]).toBe(data[2])
    expect([data[4], data[5], data[6]]).toEqual([20, 20, 20])
    expect(data[11]).toBe(0)
  })

  it('彩色主题换色保留灰度像素，并把彩色像素换到主题色相', () => {
    const blueTheme: ThemeDef = {
      id: 'allied',
      name: '盟军',
      order: 1,
      background: '#0c1545',
      accent: '#6150ff',
      mode: 'accent',
      emblem: 'themes/emblem.png'
    }
    const data = pixels([159, 21, 189, 255], [120, 120, 120, 255], [0, 0, 0, 0])
    applyThemeTintPixels(data, blueTheme)
    const changed = rgbToHsl(data[0], data[1], data[2])
    if (changed.s > 0.1) {
      expect(changed.h).toBeGreaterThan(220)
      expect(changed.h).toBeLessThan(270)
    }
    expect([data[4], data[5], data[6]]).toEqual([120, 120, 120])
    expect(data[11]).toBe(0)
  })

  it('按透明区域求包围盒', () => {
    const width = 5
    const height = 4
    const data = new Uint8ClampedArray(width * height * 4)
    const set = (x: number, y: number, a: number): void => {
      data[(y * width + x) * 4 + 3] = a
    }
    set(1, 1, 255)
    set(3, 2, 255)
    expect(alphaBounds(data, width, height)).toEqual({ x: 1, y: 1, w: 3, h: 2 })
    expect(alphaBounds(new Uint8ClampedArray(width * height * 4), width, height)).toBeNull()
  })
})
