/**
 * 最终合成图到 8 位索引色/调色板的量化：
 *  - 调色板索引 0 保留（透明/不使用），不透明像素最多使用 1..255 共 255 个颜色；
 *  - PAL 条目使用 VGA 6 位色值（每通道 0..63）；
 *  - 默认使用 Floyd–Steinberg 误差扩散抖动；
 *  - 颜色数量超过可用上限时在结果中给出 uniqueColorCount 以便界面提醒。
 *
 * 这里只做纯数据计算，不依赖 DOM/Canvas，便于单元测试。
 */

export const MAX_OPAQUE_COLORS = 255
export const PALETTE_ENTRIES = 256

export interface QuantizeOptions {
  dither?: boolean
  maxColors?: number
}

export interface QuantizeResult {
  width: number
  height: number
  /** 256 个条目 × 3 通道，6 位色值（0..63）；索引 0 未使用。 */
  palette6: Uint8Array
  /** 256 个条目 × 3 通道，按 6 位调色板展开后的显示色（用于 PAL 预览）。 */
  paletteDisplay: Uint8Array
  /** width*height 个索引，值域 1..usedColors，索引 0 不出现。 */
  indices: Uint8Array
  usedColors: number
  uniqueColorCount: number
}

type Rgb = [number, number, number]

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : Math.round(n)
}

export function to6Bit(value8: number): number {
  return Math.round((value8 * 63) / 255)
}

/** PAL 6 位色值展开成 8 位显示色；预览与 SHP 解码都以这个函数为准。 */
export function from6Bit(value6: number): number {
  return Math.round((value6 * 255) / 63)
}

function pack6(r6: number, g6: number, b6: number): number {
  return (r6 << 12) | (g6 << 6) | b6
}

function rgbToInt(r: number, g: number, b: number): number {
  return (r << 16) | (g << 8) | b
}

function intToRgb(value: number): Rgb {
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

// ---------------------------------------------------------------------------
// 中位切分（Median Cut）
// ---------------------------------------------------------------------------

interface ColorBin {
  count: number
  sumR: number
  sumG: number
  sumB: number
  ar: number
  ag: number
  ab: number
}

interface ColorBox {
  items: number[]
  count: number
  sumR: number
  sumG: number
  sumB: number
  minR: number
  maxR: number
  minG: number
  maxG: number
  minB: number
  maxB: number
  range: number
  channel: 0 | 1 | 2
}

function makeBox(items: number[], bins: ColorBin[]): ColorBox {
  let count = 0
  let sumR = 0
  let sumG = 0
  let sumB = 0
  let minR = 255
  let maxR = 0
  let minG = 255
  let maxG = 0
  let minB = 255
  let maxB = 0

  for (const index of items) {
    const bin = bins[index]
    count += bin.count
    sumR += bin.sumR
    sumG += bin.sumG
    sumB += bin.sumB
    if (bin.ar < minR) minR = bin.ar
    if (bin.ar > maxR) maxR = bin.ar
    if (bin.ag < minG) minG = bin.ag
    if (bin.ag > maxG) maxG = bin.ag
    if (bin.ab < minB) minB = bin.ab
    if (bin.ab > maxB) maxB = bin.ab
  }

  const rangeR = maxR - minR
  const rangeG = maxG - minG
  const rangeB = maxB - minB
  let channel: 0 | 1 | 2 = 0
  let range = rangeR
  if (rangeG > range) {
    channel = 1
    range = rangeG
  }
  if (rangeB > range) {
    channel = 2
    range = rangeB
  }

  return { items, count, sumR, sumG, sumB, minR, maxR, minG, maxG, minB, maxB, range, channel }
}

function medianCutPalette(data: Uint8Array | Uint8ClampedArray, pixelCount: number, maxColors: number): Rgb[] {
  const BIN_COUNT = 32768
  const counts = new Uint32Array(BIN_COUNT)
  const sumR = new Float64Array(BIN_COUNT)
  const sumG = new Float64Array(BIN_COUNT)
  const sumB = new Float64Array(BIN_COUNT)
  const usedBins: number[] = []

  for (let p = 0; p < pixelCount; p += 1) {
    const i = p * 4
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const binKey = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)
    if (counts[binKey] === 0) usedBins.push(binKey)
    counts[binKey] += 1
    sumR[binKey] += r
    sumG[binKey] += g
    sumB[binKey] += b
  }

  const bins: ColorBin[] = usedBins.map((key) => {
    const count = counts[key]
    return {
      count,
      sumR: sumR[key],
      sumG: sumG[key],
      sumB: sumB[key],
      ar: sumR[key] / count,
      ag: sumG[key] / count,
      ab: sumB[key] / count
    }
  })

  const allItems = bins.map((_, index) => index)
  const boxes: ColorBox[] = [makeBox(allItems, bins)]

  while (boxes.length < maxColors) {
    let targetIndex = -1
    let targetPriority = -1
    for (let i = 0; i < boxes.length; i += 1) {
      const box = boxes[i]
      if (box.items.length <= 1) continue
      // 范围越大越需要继续切分；乘以数量的立方根，避免被大量同色区域完全支配。
      const priority = box.range * Math.cbrt(box.count)
      if (priority > targetPriority) {
        targetPriority = priority
        targetIndex = i
      }
    }
    if (targetIndex < 0) break

    const box = boxes[targetIndex]
    const channel = box.channel
    const sorted = [...box.items].sort((a, b) => {
      const ba = bins[a]
      const bb = bins[b]
      const va = channel === 0 ? ba.ar : channel === 1 ? ba.ag : ba.ab
      const vb = channel === 0 ? bb.ar : channel === 1 ? bb.ag : bb.ab
      return va - vb || a - b
    })

    const half = box.count / 2
    let cumulative = 0
    let splitAt = 1
    for (let i = 0; i < sorted.length - 1; i += 1) {
      cumulative += bins[sorted[i]].count
      if (cumulative >= half) {
        splitAt = i + 1
        break
      }
      splitAt = i + 1
    }
    if (splitAt <= 0) splitAt = 1
    if (splitAt >= sorted.length) splitAt = sorted.length - 1

    const left = sorted.slice(0, splitAt)
    const right = sorted.slice(splitAt)
    boxes.splice(targetIndex, 1, makeBox(left, bins), makeBox(right, bins))
  }

  return boxes.map((box) => {
    const count = Math.max(1, box.count)
    return [
      clampByte(box.sumR / count),
      clampByte(box.sumG / count),
      clampByte(box.sumB / count)
    ] as Rgb
  })
}

function sortRgbColors(colors: Rgb[]): Rgb[] {
  return [...colors].sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])
}

function buildDisplayPalette(colors: Rgb[]): { palette6: Uint8Array; paletteDisplay: Uint8Array; usedColors: number } {
  // 先把颜色落到 6 位，再按 6 位值去重；索引顺序稳定（按 R,G,B 排序）。
  const unique = new Map<number, Rgb>()
  for (const [r, g, b] of colors) {
    const r6 = to6Bit(r)
    const g6 = to6Bit(g)
    const b6 = to6Bit(b)
    const key = pack6(r6, g6, b6)
    if (!unique.has(key)) unique.set(key, [r6, g6, b6])
  }
  const keys = [...unique.keys()].sort((a, b) => a - b)
  const usedColors = Math.min(keys.length, MAX_OPAQUE_COLORS)
  const palette6 = new Uint8Array(PALETTE_ENTRIES * 3)
  const paletteDisplay = new Uint8Array(PALETTE_ENTRIES * 3)

  for (let i = 0; i < usedColors; i += 1) {
    const key = keys[i]
    const r6 = (key >> 12) & 63
    const g6 = (key >> 6) & 63
    const b6 = key & 63
    const offset = (i + 1) * 3
    palette6[offset] = r6
    palette6[offset + 1] = g6
    palette6[offset + 2] = b6
    paletteDisplay[offset] = from6Bit(r6)
    paletteDisplay[offset + 1] = from6Bit(g6)
    paletteDisplay[offset + 2] = from6Bit(b6)
  }

  return { palette6, paletteDisplay, usedColors }
}

interface NearestPalette {
  /** 5 位 RGB 查找表，值为调色板索引（1 起）。 */
  lut: Uint8Array
}

function buildNearestLookup(paletteDisplay: Uint8Array, usedColors: number): NearestPalette {
  const lut = new Uint8Array(32768)

  for (let r5 = 0; r5 < 32; r5 += 1) {
    const r = (r5 << 3) | 4
    for (let g5 = 0; g5 < 32; g5 += 1) {
      const g = (g5 << 3) | 4
      for (let b5 = 0; b5 < 32; b5 += 1) {
        const b = (b5 << 3) | 4
        let bestIndex = 1
        let bestDistance = Number.POSITIVE_INFINITY
        for (let j = 1; j <= usedColors; j += 1) {
          const offset = j * 3
          const dr = r - paletteDisplay[offset]
          const dg = g - paletteDisplay[offset + 1]
          const db = b - paletteDisplay[offset + 2]
          const dist = dr * dr + dg * dg + db * db
          if (dist < bestDistance) {
            bestDistance = dist
            bestIndex = j
          }
        }
        lut[(r5 << 10) | (g5 << 5) | b5] = bestIndex
      }
    }
  }

  return { lut }
}

function mapPixels(
  data: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  paletteDisplay: Uint8Array,
  usedColors: number,
  dither: boolean
): Uint8Array {
  const pixelCount = width * height
  const indices = new Uint8Array(pixelCount)
  const { lut } = buildNearestLookup(paletteDisplay, usedColors)

  if (!dither) {
    for (let p = 0; p < pixelCount; p += 1) {
      const i = p * 4
      const key = ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3)
      indices[p] = lut[key]
    }
    return indices
  }

  // Floyd–Steinberg 误差扩散（从左到右）。
  let current = new Float32Array((width + 2) * 3)
  let next = new Float32Array((width + 2) * 3)

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const p = y * width + x
      const i = p * 4
      const e = (x + 1) * 3
      let r = data[i] + current[e]
      let g = data[i + 1] + current[e + 1]
      let b = data[i + 2] + current[e + 2]
      r = r < 0 ? 0 : r > 255 ? 255 : r
      g = g < 0 ? 0 : g > 255 ? 255 : g
      b = b < 0 ? 0 : b > 255 ? 255 : b

      const key = ((Math.round(r) >> 3) << 10) | ((Math.round(g) >> 3) << 5) | (Math.round(b) >> 3)
      const paletteIndex = lut[key]
      indices[p] = paletteIndex

      const paletteOffset = paletteIndex * 3
      const er = r - paletteDisplay[paletteOffset]
      const eg = g - paletteDisplay[paletteOffset + 1]
      const eb = b - paletteDisplay[paletteOffset + 2]

      const right = e + 3
      const downLeft = (x) * 3
      const down = e
      const downRight = e + 3
      current[right] += (er * 7) / 16
      current[right + 1] += (eg * 7) / 16
      current[right + 2] += (eb * 7) / 16
      next[downLeft] += (er * 3) / 16
      next[downLeft + 1] += (eg * 3) / 16
      next[downLeft + 2] += (eb * 3) / 16
      next[down] += (er * 5) / 16
      next[down + 1] += (eg * 5) / 16
      next[down + 2] += (eb * 5) / 16
      next[downRight] += (er * 1) / 16
      next[downRight + 1] += (eg * 1) / 16
      next[downRight + 2] += (eb * 1) / 16
    }
    const swap = current
    current = next
    next = swap
    next.fill(0)
  }

  return indices
}

export function quantizeImage(
  data: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  options: QuantizeOptions = {}
): QuantizeResult {
  if (width <= 0 || height <= 0) throw new Error('图像尺寸必须大于 0')
  const pixelCount = width * height
  if (data.length < pixelCount * 4) throw new Error('像素数据长度不足')

  const dither = options.dither !== false
  const maxColors = Math.max(1, Math.min(MAX_OPAQUE_COLORS, Math.floor(options.maxColors ?? MAX_OPAQUE_COLORS)))

  const unique = new Set<number>()
  for (let p = 0; p < pixelCount; p += 1) {
    const i = p * 4
    unique.add(rgbToInt(data[i], data[i + 1], data[i + 2]))
  }
  const uniqueColorCount = unique.size

  let candidateColors: Rgb[]
  if (uniqueColorCount <= maxColors) {
    candidateColors = [...unique].map(intToRgb)
  } else {
    candidateColors = medianCutPalette(data, pixelCount, maxColors)
  }

  const sortedCandidates = sortRgbColors(candidateColors)
  const { palette6, paletteDisplay, usedColors } = buildDisplayPalette(sortedCandidates)
  if (usedColors <= 0) throw new Error('量化失败：没有可用颜色')

  const indices = mapPixels(data, width, height, paletteDisplay, usedColors, dither)

  return {
    width,
    height,
    palette6,
    paletteDisplay,
    indices,
    usedColors,
    uniqueColorCount
  }
}

/** 用调色板重建 RGBA 预览；索引 0 视为透明。 */
export function renderQuantizedRgba(result: QuantizeResult): Uint8ClampedArray {
  const { width, height, indices, paletteDisplay } = result
  const out = new Uint8ClampedArray(width * height * 4)
  for (let p = 0; p < width * height; p += 1) {
    const index = indices[p]
    const source = index * 3
    const dest = p * 4
    if (index === 0) {
      out[dest] = 0
      out[dest + 1] = 0
      out[dest + 2] = 0
      out[dest + 3] = 0
      continue
    }
    out[dest] = paletteDisplay[source]
    out[dest + 1] = paletteDisplay[source + 1]
    out[dest + 2] = paletteDisplay[source + 2]
    out[dest + 3] = 255
  }
  return out
}
