import type { AssetManifest, ChromaKey, UserImage } from '@shared/types'
import {
  alphaBounds,
  applyMarkerColorPixels,
  applyThemeTintPixels,
  removeBlueKeyPixels
} from '@shared/color'

export interface ProcessOptions {
  key?: ChromaKey
  /** 主题 ID；null/undefined 表示不换色。'none'（灰色主题）会去色。 */
  tint?: string | null
  trimAlpha?: boolean
  markerColor?: { source: string; target: string } | null
}

function cacheKey(ref: string, options: ProcessOptions): string {
  return JSON.stringify([
    ref,
    options.key ?? 'none',
    options.tint ?? null,
    options.trimAlpha ?? false,
    options.markerColor?.source ?? null,
    options.markerColor?.target ?? null
  ])
}

/**
 * 图片运行时：
 *  - 通过 preload API 把素材文件读成 data URL；
 *  - 将素材绘制到 canvas 后按需执行去蓝底、主题换色、标记改色、按 alpha 裁剪；
 *  - 原始解码结果与处理结果都缓存，供画布快速同步绘制。
 */
export class ImageRuntime {
  private readonly manifest: AssetManifest
  private readonly lookupUserImage: (id: string) => UserImage | undefined
  private readonly dataUrlCache = new Map<string, Promise<string>>()
  private readonly rawPromises = new Map<string, Promise<HTMLImageElement>>()
  private readonly rawImages = new Map<string, HTMLImageElement>()
  private readonly processedPromises = new Map<string, Promise<HTMLCanvasElement>>()
  private readonly processed = new Map<string, HTMLCanvasElement>()

  constructor(manifest: AssetManifest, lookupUserImage: (id: string) => UserImage | undefined) {
    this.manifest = manifest
    this.lookupUserImage = lookupUserImage
  }

  private resolveDataUrl(ref: string): Promise<string> {
    const cached = this.dataUrlCache.get(ref)
    if (cached) return cached

    let promise: Promise<string>
    if (ref.startsWith('user:')) {
      const image = this.lookupUserImage(ref.slice(5))
      promise = image
        ? Promise.resolve(image.dataUrl)
        : Promise.reject(new Error(`找不到用户图片：${ref}`))
    } else if (ref.startsWith('res:')) {
      const file = ref.slice(4)
      promise = window.ra2.readAsset(file)
    } else {
      promise = Promise.reject(new Error(`不支持的图片引用：${ref}`))
    }

    this.dataUrlCache.set(ref, promise)
    promise.catch(() => {
      this.dataUrlCache.delete(ref)
    })
    return promise
  }

  private loadRaw(ref: string): Promise<HTMLImageElement> {
    const cached = this.rawPromises.get(ref)
    if (cached) return cached

    const promise = this.resolveDataUrl(ref).then(
      (dataUrl) =>
        new Promise<HTMLImageElement>((resolve, reject) => {
          const image = new Image()
          image.decoding = 'async'
          image.onload = () => {
            this.rawImages.set(ref, image)
            resolve(image)
          }
          image.onerror = () => reject(new Error(`图片解码失败：${ref}`))
          image.src = dataUrl
        })
    )

    this.rawPromises.set(ref, promise)
    promise.catch(() => {
      this.rawPromises.delete(ref)
    })
    return promise
  }

  async getProcessed(ref: string, options: ProcessOptions = {}): Promise<HTMLCanvasElement> {
    const key = cacheKey(ref, options)
    const cached = this.processed.get(key)
    if (cached) return cached
    const pending = this.processedPromises.get(key)
    if (pending) return pending

    const promise = (async () => {
      const raw = await this.loadRaw(ref)
      const width = raw.naturalWidth
      const height = raw.naturalHeight
      if (width <= 0 || height <= 0) throw new Error(`图片尺寸无效：${ref}`)

      let canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      let ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) throw new Error('无法创建 2D 画布')
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(raw, 0, 0)

      const needsPixels =
        (options.key && options.key !== 'none') ||
        options.tint !== null && options.tint !== undefined ||
        Boolean(options.markerColor) ||
        Boolean(options.trimAlpha)

      if (needsPixels) {
        const imageData = ctx.getImageData(0, 0, width, height)
        const data = imageData.data
        if (options.key === 'blue') removeBlueKeyPixels(data)
        if (options.tint !== null && options.tint !== undefined) {
          const theme = this.manifest.themes[options.tint] ?? this.manifest.themes[this.manifest.config.defaultTheme]
          if (theme) applyThemeTintPixels(data, theme)
        }
        if (options.markerColor) {
          applyMarkerColorPixels(data, options.markerColor.source, options.markerColor.target)
        }
        ctx.putImageData(imageData, 0, 0)

        if (options.trimAlpha) {
          const bounds = alphaBounds(data, width, height)
          if (bounds) {
            const trimmed = document.createElement('canvas')
            trimmed.width = bounds.w
            trimmed.height = bounds.h
            const trimmedCtx = trimmed.getContext('2d')
            if (!trimmedCtx) throw new Error('无法创建 2D 画布')
            trimmedCtx.imageSmoothingEnabled = false
            trimmedCtx.drawImage(canvas, bounds.x, bounds.y, bounds.w, bounds.h, 0, 0, bounds.w, bounds.h)
            canvas = trimmed
          }
        }
      }

      this.processed.set(key, canvas)
      return canvas
    })()

    this.processedPromises.set(key, promise)
    promise.catch(() => {
      this.processedPromises.delete(key)
    }).finally(() => {
      // 成功后也移出 pending 表，后续从 processed 缓存命中。
      if (this.processed.has(key)) this.processedPromises.delete(key)
    })
    return promise
  }

  /** 同步获取已处理图片；图片尚未加载时返回 null 并触发加载。 */
  getProcessedSync(ref: string, options: ProcessOptions = {}): HTMLCanvasElement | null {
    const key = cacheKey(ref, options)
    const cached = this.processed.get(key)
    if (cached) return cached
    void this.getProcessed(ref, options).catch(() => undefined)
    return null
  }

  clearProcessed(): void {
    this.processed.clear()
    this.processedPromises.clear()
  }
}
