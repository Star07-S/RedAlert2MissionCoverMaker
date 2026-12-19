import type { ThemeDef } from './types'

export interface RgbColor {
  r: number
  g: number
  b: number
}

export function hexToRgb(hex: string): RgbColor {
  const value = hex.replace('#', '')
  if (!/^[0-9a-fA-F]{6}$/.test(value)) throw new Error(`无效颜色：${hex}`)
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16)
  }
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number): number => Math.max(0, Math.min(255, Math.round(v)))
  return `#${[r, g, b].map((v) => clamp(v).toString(16).padStart(2, '0')).join('')}`
}

export interface HslColor {
  /** 0..360 */
  h: number
  /** 0..1 */
  s: number
  /** 0..1 */
  l: number
}

export function rgbToHsl(r: number, g: number, b: number): HslColor {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  if (max === min) return { h: 0, s: 0, l }
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h: number
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0)
  else if (max === gn) h = (bn - rn) / d + 2
  else h = (rn - gn) / d + 4
  return { h: (h / 6) * 360, s, l }
}

export function hslToRgb(h: number, s: number, l: number): RgbColor {
  const hue = ((h % 360) + 360) % 360
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1))
  const m = l - c / 2
  let rp = 0
  let gp = 0
  let bp = 0
  if (hue < 60) [rp, gp, bp] = [c, x, 0]
  else if (hue < 120) [rp, gp, bp] = [x, c, 0]
  else if (hue < 180) [rp, gp, bp] = [0, c, x]
  else if (hue < 240) [rp, gp, bp] = [0, x, c]
  else if (hue < 300) [rp, gp, bp] = [x, 0, c]
  else [rp, gp, bp] = [c, 0, x]
  return {
    r: Math.round((rp + m) * 255),
    g: Math.round((gp + m) * 255),
    b: Math.round((bp + m) * 255)
  }
}

/**
 * 主题换色：保留明暗/纹理/透明，彩色部分换到主题强调色的色相。
 * - 灰色主题：去色成灰度；
 * - 彩色主题：低饱和度像素保持不动，彩色像素旋转色相到主题色。
 */
export function applyThemeTintPixels(data: Uint8ClampedArray, theme: ThemeDef): void {
  if (theme.mode === 'gray') {
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue
      const luminance = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
      const v = Math.round(luminance)
      data[i] = v
      data[i + 1] = v
      data[i + 2] = v
    }
    return
  }

  const accent = rgbToHsl(hexToRgb(theme.accent).r, hexToRgb(theme.accent).g, hexToRgb(theme.accent).b)
  const saturationFactor = 0.72 + 0.28 * accent.s
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    if (max === min) continue
    const saturation = (max - min) / max
    if (saturation < 0.07) continue
    const hsl = rgbToHsl(r, g, b)
    const converted = hslToRgb(accent.h, Math.min(1, hsl.s * saturationFactor), hsl.l)
    data[i] = converted.r
    data[i + 1] = converted.g
    data[i + 2] = converted.b
  }
}

/**
 * 去掉旧素材的纯蓝背景（蓝幕）。指标：
 *   蓝色通道明显高于红绿，且总亮度偏蓝。
 * 只影响匹配的像素；不会碰白色描边、黑色图标等。
 */
export function removeBlueKeyPixels(data: Uint8ClampedArray): void {
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const maxOther = Math.max(r, g)
    if (b > 170 && b - maxOther > 80 && r < 120 && g < 130) {
      data[i] = 0
      data[i + 1] = 0
      data[i + 2] = 0
      data[i + 3] = 0
    }
  }
}

/**
 * 标记（箭头/防御）独立改色：把高饱和度的填充部分替换为目标颜色，并按原图亮度保留明暗；
 * 黑色图标、白色描边和灰色细节保持原样。
 */
export function applyMarkerColorPixels(data: Uint8ClampedArray, sourceColor: string, targetHex: string): void {
  const source = hexToRgb(sourceColor)
  const target = hexToRgb(targetHex)
  const referenceMax = Math.max(source.r, source.g, source.b, 1)
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    if (max < 24) continue
    const saturation = (max - min) / max
    if (saturation < 0.22) continue
    const scale = max / referenceMax
    data[i] = Math.min(255, Math.round(target.r * scale))
    data[i + 1] = Math.min(255, Math.round(target.g * scale))
    data[i + 2] = Math.min(255, Math.round(target.b * scale))
  }
}

export interface AlphaBounds {
  x: number
  y: number
  w: number
  h: number
}

/** 按 alpha>0 的像素裁剪出包围盒；全透明时返回 null。 */
export function alphaBounds(data: Uint8ClampedArray, width: number, height: number): AlphaBounds | null {
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] === 0) continue
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }
  if (maxX < minX || maxY < minY) return null
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 }
}
