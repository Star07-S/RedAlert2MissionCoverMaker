import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate'
import type { Project, UserImage } from './types'
import { normalizeProject } from './project'

export const FMT_FORMAT = 'ra2-cover-fmt'
/** v2：对象新增名称/可见性/锁定/显示权重，大框拥有独立框体尺寸 w/h；v1 仍可读取并迁移。 */
export const FMT_VERSION = 2
const SUPPORTED_FMT_VERSIONS = new Set([1, FMT_VERSION])

export interface FmtManifestImage {
  id: string
  name: string
  mime: string
  file: string
  width: number
  height: number
}

export interface FmtManifest {
  format: typeof FMT_FORMAT
  version: number
  project: Project
  images: FmtManifestImage[]
}

export interface UnpackedFmt {
  project: Project
  images: UserImage[]
}

export function dataUrlToBytes(dataUrl: string): { bytes: Uint8Array; mime: string } {
  const comma = dataUrl.indexOf(',')
  if (!dataUrl.startsWith('data:') || comma < 0) throw new Error('图片数据不是有效的 data URL')
  const header = dataUrl.slice(5, comma)
  const payload = dataUrl.slice(comma + 1)
  const isBase64 = header.endsWith(';base64')
  const mime = (isBase64 ? header.slice(0, -7) : header) || 'application/octet-stream'
  if (!isBase64) {
    const encoded = unescape(payload)
    const bytes = new Uint8Array(encoded.length)
    for (let i = 0; i < encoded.length; i += 1) bytes[i] = encoded.charCodeAt(i)
    return { bytes, mime }
  }
  const binary = atob(payload)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return { bytes, mime }
}

export function bytesToDataUrl(bytes: Uint8Array, mime: string): string {
  return `data:${mime};base64,${bytesToBase64(bytes)}`
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

function extensionForMime(mime: string): string {
  if (mime === 'image/jpeg' || mime === 'image/jpg') return 'jpg'
  if (mime === 'image/webp') return 'webp'
  if (mime === 'image/bmp') return 'bmp'
  if (mime === 'image/gif') return 'gif'
  return 'png'
}

function collectImageRefs(value: unknown, found: Set<string>): void {
  if (typeof value === 'string') {
    if (value.startsWith('user:')) found.add(value.slice(5))
    return
  }
  if (Array.isArray(value)) {
    for (const item of value) collectImageRefs(item, found)
    return
  }
  if (value && typeof value === 'object') {
    for (const item of Object.values(value as Record<string, unknown>)) collectImageRefs(item, found)
  }
}

/** 收集工程当前引用到的 user:<id> 图片 ID（用于保存前校验与嵌入）。 */
export function collectProjectUserImageIds(project: Project): string[] {
  const found = new Set<string>()
  collectImageRefs(project, found)
  return [...found].sort()
}

/** 收集一组对象直接/间接引用到的 user:<id> 图片 ID（供对象剪贴板使用）。 */
export function collectObjectUserImageIds(objects: unknown): string[] {
  const found = new Set<string>()
  collectImageRefs(objects, found)
  return [...found].sort()
}

/**
 * 将工程与用户图片打包为自包含的 .fmt 文件（ZIP：manifest.json + images/...）。
 * 所有传入的 images 都嵌入文件，未使用但仍在 store 中的图片也不会丢失。
 */
export function packFmt(project: Project, images: Record<string, UserImage>): Uint8Array {
  const used = collectProjectUserImageIds(project)
  const missing = used.filter((id) => !images[id])
  if (missing.length > 0) throw new Error(`工程引用了缺失的图片：${missing.join(', ')}`)

  const entries: Zippable = {}
  const manifestImages: FmtManifestImage[] = []
  const ids = Object.keys(images).sort()
  for (const id of ids) {
    const image = images[id]
    let parsed: { bytes: Uint8Array; mime: string }
    try {
      parsed = dataUrlToBytes(image.dataUrl)
    } catch (error) {
      throw new Error(`图片 ${image.name} 数据无效：${error instanceof Error ? error.message : String(error)}`)
    }
    const mime = image.mime || parsed.mime
    const file = `images/${id}.${extensionForMime(mime)}`
    entries[file] = parsed.bytes
    manifestImages.push({ id, name: image.name, mime, file, width: image.width, height: image.height })
  }

  const manifest: FmtManifest = {
    format: FMT_FORMAT,
    version: FMT_VERSION,
    project,
    images: manifestImages
  }
  entries['manifest.json'] = strToU8(JSON.stringify(manifest))
  return zipSync(entries, { level: 6 })
}

export function unpackFmt(bytes: Uint8Array): UnpackedFmt {
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(bytes)
  } catch {
    throw new Error('无法读取 .fmt：文件不是有效的工程包')
  }
  const manifestBytes = files['manifest.json']
  if (!manifestBytes) throw new Error('无法读取 .fmt：缺少 manifest.json')

  let manifest: FmtManifest
  try {
    manifest = JSON.parse(strFromU8(manifestBytes)) as FmtManifest
  } catch {
    throw new Error('无法读取 .fmt：manifest.json 解析失败')
  }
  if (manifest.format !== FMT_FORMAT) throw new Error('无法读取 .fmt：不是本软件识别的工程格式')
  if (!SUPPORTED_FMT_VERSIONS.has(manifest.version)) {
    throw new Error(`无法读取 .fmt：工程版本 ${String(manifest.version)} 不受支持`)
  }
  if (!manifest.project || typeof manifest.project !== 'object') throw new Error('无法读取 .fmt：缺少工程数据')
  if (!Array.isArray(manifest.project.objects)) throw new Error('无法读取 .fmt：工程数据不完整')

  const images: UserImage[] = []
  for (const item of manifest.images ?? []) {
    const file = files[item.file]
    if (!file) throw new Error(`无法读取 .fmt：缺少图片 ${item.name}（${item.file}）`)
    images.push({
      id: item.id,
      name: item.name,
      mime: item.mime,
      dataUrl: bytesToDataUrl(file, item.mime),
      width: item.width ?? 0,
      height: item.height ?? 0
    })
  }

  return { project: normalizeProject(manifest.project), images }
}
