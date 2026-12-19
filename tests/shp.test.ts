import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { decodePal, decodeShp, encodePal, encodeShp, PAL_SIZE, SHP_HEADER_SIZE } from '../src/shared/shp'

const goldenDir = fileURLToPath(new URL('../../asset/成品/', import.meta.url))

describe('SHP(TS) 与 PAL 编解码（金标样本）', () => {
  const goldenShp = new Uint8Array(readFileSync(`${goldenDir}z01mdc.shp`))
  const goldenPal = new Uint8Array(readFileSync(`${goldenDir}z01mdc.pal`))

  it('金标 SHP 是 800×520 的单帧未压缩 8 位数据', () => {
    const decoded = decodeShp(goldenShp)
    expect(decoded.width).toBe(800)
    expect(decoded.height).toBe(520)
    expect(decoded.frameCount).toBe(1)
    expect(decoded.dataOffset).toBe(SHP_HEADER_SIZE)
    expect(decoded.indices).toHaveLength(800 * 520)
    expect(decoded.indices.includes(0)).toBe(false)
    expect(decoded.indices.reduce((max, value) => Math.max(max, value), 0)).toBe(255)
    expect(goldenShp.length).toBe(SHP_HEADER_SIZE + 800 * 520)
  })

  it('用金标像素重新编码应逐字节得到与金标完全相同的 SHP', () => {
    const decoded = decodeShp(goldenShp)
    const reencoded = encodeShp(decoded.width, decoded.height, decoded.indices)
    expect(Buffer.compare(Buffer.from(reencoded), Buffer.from(goldenShp))).toBe(0)
  })

  it('金标 PAL 是 768 字节、6 位色值', () => {
    expect(goldenPal).toHaveLength(PAL_SIZE)
    expect(Math.max(...goldenPal)).toBeLessThanOrEqual(63)
    const decoded = decodePal(goldenPal)
    expect(decoded).toEqual(goldenPal)
  })

  it('拒绝索引 0 的透明像素输出', () => {
    const indices = new Uint8Array(4)
    indices[0] = 1
    expect(() => encodeShp(2, 2, indices)).toThrow(/索引 0/)
    expect(() => encodeShp(2, 2, indices, { rejectIndexZero: false })).not.toThrow()
  })

  it('PAL 拒绝非 6 位值', () => {
    const bad = new Uint8Array(PAL_SIZE)
    bad[10] = 64
    expect(() => encodePal(bad)).toThrow(/0\.\.63/)
  })
})
