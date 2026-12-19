import { describe, expect, it } from 'vitest'
import { quantizeImage, renderQuantizedRgba, MAX_OPAQUE_COLORS } from '../src/shared/palette'

function solidImage(width: number, height: number, rgba: [number, number, number, number]): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < width * height; i += 1) data.set(rgba, i * 4)
  return data
}

function gradientImage(width: number, height: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      data[i] = Math.round((x / (width - 1)) * 255)
      data[i + 1] = Math.round((y / (height - 1)) * 255)
      data[i + 2] = (x * 7 + y * 13) % 256
      data[i + 3] = 255
    }
  }
  return data
}

describe('8 位调色板量化', () => {
  it('纯色图只用索引 1 的一个颜色，索引 0 保留', () => {
    const image = solidImage(10, 10, [12, 200, 80, 255])
    const result = quantizeImage(image, 10, 10, { dither: true })
    expect(result.usedColors).toBe(1)
    expect(result.uniqueColorCount).toBe(1)
    expect([...result.indices].every((index) => index === 1)).toBe(true)
    expect(result.palette6).toHaveLength(768)
    expect(result.palette6[0]).toBe(0)
    expect(result.palette6[3]).toBeGreaterThan(0)
    // 6 位色值范围
    expect(Math.max(...result.palette6)).toBeLessThanOrEqual(63)
    const preview = renderQuantizedRgba(result)
    expect(preview[0]).toBe(result.paletteDisplay[3])
    expect(preview[3]).toBe(255)
  })

  it('超过可用颜色上限时限制在 255 色并报告原图颜色数', () => {
    const width = 300
    const height = 200
    const result = quantizeImage(gradientImage(width, height), width, height, { dither: true })
    expect(result.uniqueColorCount).toBeGreaterThan(MAX_OPAQUE_COLORS)
    expect(result.usedColors).toBeLessThanOrEqual(MAX_OPAQUE_COLORS)
    expect(result.usedColors).toBeGreaterThan(2)
    expect(result.indices).toHaveLength(width * height)
    expect(Math.min(...result.indices)).toBe(1)
    expect(Math.max(...result.indices)).toBeLessThanOrEqual(result.usedColors)
    expect(Math.max(...result.palette6)).toBeLessThanOrEqual(63)
    expect(result.paletteDisplay).toHaveLength(768)
  })

  it('抖动开关改变渐变图的索引结果，但两者都是合法索引图', () => {
    const width = 160
    const height = 120
    const data = gradientImage(width, height)
    const dithered = quantizeImage(data, width, height, { dither: true })
    const plain = quantizeImage(data, width, height, { dither: false })
    expect(dithered.indices).not.toEqual(plain.indices)
    expect(Math.min(...plain.indices)).toBe(1)
    expect(Math.min(...dithered.indices)).toBe(1)
    expect(plain.usedColors).toBeLessThanOrEqual(255)
    expect(dithered.usedColors).toBeLessThanOrEqual(255)
  })

  it('PAL 显示色始终由 6 位色值展开，索引 0 的显示色不被使用', () => {
    const width = 64
    const height = 64
    const result = quantizeImage(gradientImage(width, height), width, height)
    for (let i = 1; i <= result.usedColors; i += 1) {
      const offset = i * 3
      for (let c = 0; c < 3; c += 1) {
        const value6 = result.palette6[offset + c]
        expect(result.paletteDisplay[offset + c]).toBe(Math.round((value6 * 255) / 63))
      }
    }
  })

  it('拒绝尺寸为 0 的图像', () => {
    expect(() => quantizeImage(new Uint8ClampedArray(0), 0, 0)).toThrow()
  })
})
