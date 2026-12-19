/**
 * RA2/YR 载入图 SHP(TS) 单帧、8 位索引、未压缩格式的读写。
 *
 * 文件结构依据金标样本 asset/成品/z01mdc.shp：
 *   0..27 : 文件头/帧头（包含两处宽高、其它保留字段 0）
 *   28..31: uint32 数据偏移（32）
 *   32..  : width × height 个原始索引字节（行优先）
 *
 * 该实现同构于金标样本，便于后续用 XCC 与实际游戏验证。
 */

export const SHP_HEADER_SIZE = 32

export interface DecodedShp {
  width: number
  height: number
  frameCount: number
  dataOffset: number
  indices: Uint8Array
}

export interface ShpEncodeOptions {
  /** 默认 true：写文件前检查索引 0 是否出现；载入图通常不应使用透明索引。 */
  rejectIndexZero?: boolean
}

export function encodeShp(width: number, height: number, indices: Uint8Array, options: ShpEncodeOptions = {}): Uint8Array {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new Error('SHP 宽高必须是正整数')
  }
  if (width > 65535 || height > 65535) throw new Error('SHP 宽高超出 16 位限制')
  if (indices.length !== width * height) throw new Error('SHP 像素数据长度与宽高不一致')
  if (options.rejectIndexZero !== false) {
    for (let i = 0; i < indices.length; i += 1) {
      if (indices[i] === 0) throw new Error('SHP 不透明画面不能使用索引 0')
    }
  }

  const out = new Uint8Array(SHP_HEADER_SIZE + indices.length)
  const view = new DataView(out.buffer)
  view.setUint16(0, 0, true)
  view.setUint16(2, width, true)
  view.setUint16(4, height, true)
  view.setUint16(6, 1, true) // 帧数
  view.setUint16(8, 0, true)
  view.setUint16(10, 0, true)
  view.setUint16(12, width, true)
  view.setUint16(14, height, true)
  // 16..27 保留为 0
  view.setUint32(28, SHP_HEADER_SIZE, true)
  out.set(indices, SHP_HEADER_SIZE)
  return out
}

export function decodeShp(bytes: Uint8Array): DecodedShp {
  if (bytes.length < SHP_HEADER_SIZE) throw new Error('SHP 文件过短')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const width = view.getUint16(2, true)
  const height = view.getUint16(4, true)
  const frameCount = view.getUint16(6, true)
  const dataOffset = view.getUint32(28, true)
  if (width <= 0 || height <= 0) throw new Error('SHP 宽高无效')
  if (frameCount !== 1) throw new Error('仅支持单帧 SHP')
  if (dataOffset < SHP_HEADER_SIZE || dataOffset + width * height > bytes.length) {
    throw new Error('SHP 数据偏移或长度无效（可能不是未压缩的单帧 SHP）')
  }
  const indices = bytes.slice(dataOffset, dataOffset + width * height)
  return { width, height, frameCount, dataOffset, indices }
}

export const PAL_SIZE = 768

export function encodePal(palette6: Uint8Array): Uint8Array {
  if (palette6.length !== PAL_SIZE) throw new Error('PAL 调色板必须是 768 字节')
  for (let i = 0; i < palette6.length; i += 1) {
    if (palette6[i] > 63) throw new Error('PAL 调色板每通道必须在 0..63 范围内')
  }
  return palette6.slice()
}

export function decodePal(bytes: Uint8Array): Uint8Array {
  if (bytes.length !== PAL_SIZE) throw new Error('PAL 文件必须是 768 字节')
  for (let i = 0; i < bytes.length; i += 1) {
    if (bytes[i] > 63) throw new Error('PAL 调色板数据超出 6 位范围')
  }
  return bytes.slice()
}
