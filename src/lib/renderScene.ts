import type {
  AssetManifest,
  BaseMapState,
  FrameCrop,
  PreviewObject,
  Project,
  SmallBoxObject
} from '@shared/types'
import { makeResRef } from '@shared/types'
import {
  buildConnectorSegments,
  coverSourceRect,
  frameOuterRect,
  getBigInnerRect,
  positiveModulo,
  type Rect
} from '@shared/geometry'
import { getTheme, isObjectVisible, sortObjectsByDisplayPriority } from '@shared/project'
import type { ImageRuntime, ProcessOptions } from './imageRuntime'
import {
  arrowProcessOptions,
  baseMapImageRef,
  baseMapProcessOptions,
  emblemProcessOptions,
  getArrowStyle,
  getFrameMargins,
  getShieldStyle,
  layerProcessOptions,
  layerRef,
  previewPlaceholderRef,
  shieldProcessOptions
} from './imageOptions'

export interface RenderOptions {
  width?: number
  height?: number
}

export function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

function get2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建 2D 画布')
  return ctx
}

function cropCenterSource(crop: FrameCrop): { x: number; y: number; w: number; h: number } {
  return {
    x: crop.srcX + crop.left,
    y: crop.srcY + crop.top,
    w: crop.outerW - crop.left - crop.right,
    h: crop.outerH - crop.top - crop.bottom
  }
}

interface NineSliceDrawOptions {
  /** 是否绘制中间区域（用于预览框背景；边框类对象不需要）。 */
  center?: boolean
  /** 是否绘制边框八块。 */
  border?: boolean
}

/**
 * 按 crop 从一张整画布素材中取出边框，九宫格绘制到 destOuter。
 * 目标尺寸小于边距之和时会按比例压缩边距，避免负尺寸绘制。
 */
export function drawNineSlice(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  crop: FrameCrop,
  destOuter: Rect,
  options: NineSliceDrawOptions = {}
): void {
  const drawBorder = options.border !== false
  const drawCenter = options.center === true
  if (destOuter.w <= 0 || destOuter.h <= 0) return

  let ml = crop.left
  let mr = crop.right
  let mt = crop.top
  let mb = crop.bottom
  if (ml + mr > destOuter.w) {
    const scale = destOuter.w / (ml + mr)
    ml *= scale
    mr *= scale
  }
  if (mt + mb > destOuter.h) {
    const scale = destOuter.h / (mt + mb)
    mt *= scale
    mb *= scale
  }

  const sx = crop.srcX
  const sy = crop.srcY
  const sw = crop.outerW
  const sh = crop.outerH
  const dx = destOuter.x
  const dy = destOuter.y
  const dw = destOuter.w
  const dh = destOuter.h

  const srcMidW = sw - crop.left - crop.right
  const srcMidH = sh - crop.top - crop.bottom
  const dstMidW = dw - ml - mr
  const dstMidH = dh - mt - mb

  const previousSmoothing = ctx.imageSmoothingEnabled
  ctx.imageSmoothingEnabled = false

  if (drawCenter && srcMidW > 0 && srcMidH > 0 && dstMidW > 0 && dstMidH > 0) {
    ctx.drawImage(image, sx + crop.left, sy + crop.top, srcMidW, srcMidH, dx + ml, dy + mt, dstMidW, dstMidH)
  }

  if (drawBorder) {
    // 四个角
    if (crop.left > 0 && crop.top > 0) ctx.drawImage(image, sx, sy, crop.left, crop.top, dx, dy, ml, mt)
    if (crop.right > 0 && crop.top > 0) {
      ctx.drawImage(image, sx + sw - crop.right, sy, crop.right, crop.top, dx + dw - mr, dy, mr, mt)
    }
    if (crop.left > 0 && crop.bottom > 0) {
      ctx.drawImage(image, sx, sy + sh - crop.bottom, crop.left, crop.bottom, dx, dy + dh - mb, ml, mb)
    }
    if (crop.right > 0 && crop.bottom > 0) {
      ctx.drawImage(
        image,
        sx + sw - crop.right,
        sy + sh - crop.bottom,
        crop.right,
        crop.bottom,
        dx + dw - mr,
        dy + dh - mb,
        mr,
        mb
      )
    }
    // 四条边
    if (srcMidW > 0 && crop.top > 0 && dstMidW > 0) {
      ctx.drawImage(image, sx + crop.left, sy, srcMidW, crop.top, dx + ml, dy, dstMidW, mt)
    }
    if (srcMidW > 0 && crop.bottom > 0 && dstMidW > 0) {
      ctx.drawImage(
        image,
        sx + crop.left,
        sy + sh - crop.bottom,
        srcMidW,
        crop.bottom,
        dx + ml,
        dy + dh - mb,
        dstMidW,
        mb
      )
    }
    if (srcMidH > 0 && crop.left > 0 && dstMidH > 0) {
      ctx.drawImage(image, sx, sy + crop.top, crop.left, srcMidH, dx, dy + mt, ml, dstMidH)
    }
    if (srcMidH > 0 && crop.right > 0 && dstMidH > 0) {
      ctx.drawImage(
        image,
        sx + sw - crop.right,
        sy + crop.top,
        crop.right,
        srcMidH,
        dx + dw - mr,
        dy + mt,
        mr,
        dstMidH
      )
    }
  }

  ctx.imageSmoothingEnabled = previousSmoothing
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  sourceW: number,
  sourceH: number,
  dest: Rect,
  grayscale = 0
): void {
  if (dest.w <= 0 || dest.h <= 0) return
  const src = coverSourceRect(sourceW, sourceH, dest.w, dest.h)
  const previousFilter = ctx.filter
  ctx.filter = grayscale > 0 ? `grayscale(${grayscale}%)` : 'none'
  ctx.drawImage(image, src.x, src.y, src.w, src.h, dest.x, dest.y, dest.w, dest.h)
  ctx.filter = previousFilter
}

export async function drawBaseLayer(
  ctx: CanvasRenderingContext2D,
  project: Project,
  manifest: AssetManifest,
  runtime: ImageRuntime
): Promise<void> {
  const canvasW = manifest.config.canvasWidth
  const canvasH = manifest.config.canvasHeight
  const theme = getTheme(manifest, project.themeId)
  ctx.fillStyle = theme.background
  ctx.fillRect(0, 0, canvasW, canvasH)

  const ref = baseMapImageRef(project, manifest)
  if (!ref) return
  const options = baseMapProcessOptions(project, manifest) ?? { key: 'none', tint: null, trimAlpha: false }
  const image = await runtime.getProcessed(ref, options)
  drawBaseImage(ctx, image, project.baseMap, project.baseMap.source === 'custom')
}

function drawBaseImage(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  base: BaseMapState,
  smooth: boolean
): void {
  const naturalW = (image as HTMLImageElement).naturalWidth ?? (image as HTMLCanvasElement).width
  const naturalH = (image as HTMLImageElement).naturalHeight ?? (image as HTMLCanvasElement).height
  if (!naturalW || !naturalH) return
  const tileW = naturalW * base.scale
  const tileH = naturalH * base.scale
  const previousSmoothing = ctx.imageSmoothingEnabled
  ctx.imageSmoothingEnabled = smooth

  if (base.wrap && tileW > 0) {
    const period = tileW
    const start = positiveModulo(base.offsetX, period)
    for (let x = start - (start > 0 ? period : 0); x < ctx.canvas.width; x += period) {
      ctx.drawImage(image, x, base.offsetY, tileW, tileH)
    }
  } else {
    ctx.drawImage(image, base.offsetX, base.offsetY, tileW, tileH)
  }
  ctx.imageSmoothingEnabled = previousSmoothing
}

async function loadLayer(
  manifest: AssetManifest,
  runtime: ImageRuntime,
  layerId: string,
  themeId: string
): Promise<HTMLCanvasElement> {
  return runtime.getProcessed(layerRef(manifest, layerId), layerProcessOptions(manifest, layerId, themeId))
}

function findSmallBox(project: Project, smallId: string) {
  const object = project.objects.find((item) => item.id === smallId)
  return object && object.type === 'smallBox' ? object : null
}

/**
 * 大框内容区的绘制：把底图以“配对小框中心”为视口中心、按 zoom 放大后绘制到框内区。
 * 框体大小与 zoom 相互独立：
 *  - 框体更大时，能看到选区周围更多底图；
 *  - zoom 更高时，框内画面放大更多（相对小框选区）；
 *  - 默认框体 = 小框 × zoom 时，结果与原“正好显示小框范围”的模型一致。
 */
function drawBigViewportContent(
  target: CanvasRenderingContext2D,
  baseLayer: HTMLCanvasElement,
  inner: Rect,
  small: Pick<SmallBoxObject, 'x' | 'y' | 'w' | 'h'>,
  zoom: number,
  background: string
): void {
  const safeZoom = Math.max(0.0001, zoom)
  const sourceW = inner.w / safeZoom
  const sourceH = inner.h / safeZoom
  if (sourceW <= 0 || sourceH <= 0) return
  const sourceX = small.x + small.w / 2 - sourceW / 2
  const sourceY = small.y + small.h / 2 - sourceH / 2

  target.save()
  target.beginPath()
  target.rect(inner.x, inner.y, inner.w, inner.h)
  target.clip()
  // 超出底图范围的区域显示主题背景色，不输出透明孔。
  target.fillStyle = background
  target.fillRect(inner.x, inner.y, inner.w, inner.h)

  const sx0 = Math.max(0, sourceX)
  const sy0 = Math.max(0, sourceY)
  const sx1 = Math.min(baseLayer.width, sourceX + sourceW)
  const sy1 = Math.min(baseLayer.height, sourceY + sourceH)
  if (sx1 > sx0 && sy1 > sy0) {
    const dx = inner.x + (sx0 - sourceX) * safeZoom
    const dy = inner.y + (sy0 - sourceY) * safeZoom
    const dw = (sx1 - sx0) * safeZoom
    const dh = (sy1 - sy0) * safeZoom
    target.imageSmoothingEnabled = false
    target.drawImage(baseLayer, sx0, sy0, sx1 - sx0, sy1 - sy0, dx, dy, dw, dh)
  }
  target.restore()
}

export async function renderComposite(
  target: CanvasRenderingContext2D,
  project: Project,
  manifest: AssetManifest,
  runtime: ImageRuntime
): Promise<void> {
  const width = manifest.config.canvasWidth
  const height = manifest.config.canvasHeight
  const theme = getTheme(manifest, project.themeId)

  target.save()
  target.setTransform(1, 0, 0, 1, 0, 0)
  target.globalAlpha = 1
  target.globalCompositeOperation = 'source-over'
  target.filter = 'none'
  target.imageSmoothingEnabled = true
  target.clearRect(0, 0, width, height)
  target.fillStyle = theme.background
  target.fillRect(0, 0, width, height)

  // 1) 底图（同时保留一份用于放大框取样的底图图层）
  const baseLayer = createCanvas(width, height)
  const baseCtx = get2d(baseLayer)
  await drawBaseLayer(baseCtx, project, manifest, runtime)
  target.drawImage(baseLayer, 0, 0)

  const smallMargins = getFrameMargins(manifest, 'smallFrame')
  const bigMargins = getFrameMargins(manifest, 'bigFrame')
  const previewMargins = getFrameMargins(manifest, 'previewFrame')
  const previewFrameCropValue = manifest.layers.previewFrame.crop
  if (!previewFrameCropValue) throw new Error('预览框素材缺少 crop 信息')

  // 2) 小框—大框连线：仅在底图之上，之后所有对象都会盖住它
  target.save()
  target.lineWidth = 2
  target.lineCap = 'round'
  target.strokeStyle = theme.accent
  target.globalAlpha = 0.9
  for (const object of project.objects) {
    if (object.type !== 'bigBox' || !isObjectVisible(object)) continue
    const small = findSmallBox(project, object.smallId)
    if (!small || !isObjectVisible(small)) continue
    const inner = getBigInnerRect(object)
    const smallOuter = frameOuterRect({ x: small.x, y: small.y, w: small.w, h: small.h }, smallMargins)
    const bigOuter = frameOuterRect(inner, bigMargins)
    const segments = buildConnectorSegments(smallOuter, bigOuter)
    for (const [a, b] of segments) {
      target.beginPath()
      target.moveTo(a.x, a.y)
      target.lineTo(b.x, b.y)
      target.stroke()
    }
  }
  target.restore()

  // 3) 主题装饰
  if (project.decorationVisible) {
    const decoration = await loadLayer(manifest, runtime, 'decoration', project.themeId)
    target.drawImage(decoration, 0, 0, width, height)
  }

  // 4) 所有用户对象：按显示权重从低到高逐对象完整绘制（边框随各自对象一起绘制）
  const previewFrameImage = await loadLayer(manifest, runtime, 'previewFrame', project.themeId)
  const smallFrameImage = await loadLayer(manifest, runtime, 'smallFrame', project.themeId)
  const bigFrameImage = await loadLayer(manifest, runtime, 'bigFrame', project.themeId)
  const smallFrameCrop = manifest.layers.smallFrame.crop
  const bigFrameCrop = manifest.layers.bigFrame.crop
  const drawOrder = sortObjectsByDisplayPriority(project.objects).filter(isObjectVisible)

  for (const object of drawOrder) {
    if (object.type === 'smallBox') {
      const outer = frameOuterRect({ x: object.x, y: object.y, w: object.w, h: object.h }, smallMargins)
      if (smallFrameCrop) drawNineSlice(target, smallFrameImage, smallFrameCrop, outer, { center: false, border: true })
    } else if (object.type === 'bigBox') {
      const small = findSmallBox(project, object.smallId)
      if (!small) continue
      const inner = getBigInnerRect(object)
      const outer = frameOuterRect(inner, bigMargins)
      drawBigViewportContent(target, baseLayer, inner, small, object.zoom, theme.background)
      if (bigFrameCrop) drawNineSlice(target, bigFrameImage, bigFrameCrop, outer, { center: false, border: true })
    } else if (object.type === 'preview') {
      await drawPreviewContent(target, object, project, manifest, runtime, previewFrameImage, previewFrameCropValue)
      const outer = frameOuterRect({ x: object.x, y: object.y, w: object.w, h: object.h }, previewMargins)
      drawNineSlice(target, previewFrameImage, previewFrameCropValue, outer, { center: false, border: true })
    } else if (object.type === 'customImage') {
      const image = await runtime.getProcessed(object.imageRef, { key: 'none', tint: null, trimAlpha: false })
      target.save()
      target.translate(object.x, object.y)
      target.rotate((object.rotation * Math.PI) / 180)
      target.scale(object.scale, object.scale)
      target.imageSmoothingEnabled = true
      target.drawImage(image, -image.width / 2, -image.height / 2)
      target.restore()
    } else if (object.type === 'factionIcon') {
      const options: ProcessOptions = object.themeManaged
        ? emblemProcessOptions(project.themeId)
        : { key: 'none', tint: null, trimAlpha: false }
      const image = await runtime.getProcessed(object.imageRef, options)
      target.save()
      target.imageSmoothingEnabled = true
      target.drawImage(image, object.x, object.y, image.width * object.scale, image.height * object.scale)
      target.restore()
    } else if (object.type === 'unitIcon') {
      const image = await runtime.getProcessed(object.imageRef, { key: 'none', tint: null, trimAlpha: false })
      const targetW = manifest.config.unitIconWidth
      const targetH = manifest.config.unitIconHeight
      target.save()
      target.imageSmoothingEnabled = image.width !== targetW || image.height !== targetH
      drawCoverImage(target, image, image.width, image.height, { x: object.x, y: object.y, w: targetW, h: targetH })
      target.restore()
    } else if (object.type === 'arrow') {
      const style = getArrowStyle(manifest, object.styleId)
      const image = await runtime.getProcessed(makeResRef(style.file), arrowProcessOptions(style, object.color))
      target.save()
      target.translate(object.x, object.y)
      target.rotate((object.rotation * Math.PI) / 180)
      target.scale(object.scale, object.scale)
      target.imageSmoothingEnabled = true
      target.imageSmoothingQuality = 'high'
      target.drawImage(image, -image.width / 2, -image.height / 2)
      target.restore()
    } else if (object.type === 'shield') {
      const style = getShieldStyle(manifest, object.styleId)
      const image = await runtime.getProcessed(makeResRef(style.file), shieldProcessOptions(style, object.color))
      target.save()
      target.translate(object.x, object.y)
      target.rotate((object.rotation * Math.PI) / 180)
      target.scale(object.scale, object.scale)
      target.imageSmoothingEnabled = true
      target.imageSmoothingQuality = 'high'
      target.drawImage(image, -image.width / 2, -image.height / 2)
      target.restore()
    }
  }

  // 5) 总边框
  if (project.borderVisible) {
    const border = await loadLayer(manifest, runtime, 'border', project.themeId)
    target.drawImage(border, 0, 0, width, height)
  }

  target.restore()
}

async function drawPreviewContent(
  target: CanvasRenderingContext2D,
  object: PreviewObject,
  project: Project,
  manifest: AssetManifest,
  runtime: ImageRuntime,
  previewFrameImage: HTMLCanvasElement,
  previewFrameCrop: FrameCrop
): Promise<void> {
  const contentRect: Rect = { x: object.x, y: object.y, w: object.w, h: object.h }

  // 预览框素材内部的深色渐变作为图片背景
  const center = cropCenterSource(previewFrameCrop)
  if (center.w > 0 && center.h > 0 && contentRect.w > 0 && contentRect.h > 0) {
    const previousSmoothing = target.imageSmoothingEnabled
    target.imageSmoothingEnabled = false
    target.drawImage(previewFrameImage, center.x, center.y, center.w, center.h, contentRect.x, contentRect.y, contentRect.w, contentRect.h)
    target.imageSmoothingEnabled = previousSmoothing
  }

  let ref: string
  if (object.imageRef) ref = object.imageRef
  else ref = previewPlaceholderRef(manifest, project.themeId)

  let image: HTMLCanvasElement
  try {
    image = await runtime.getProcessed(ref, { key: 'none', tint: null, trimAlpha: false })
  } catch {
    image = await runtime.getProcessed(previewPlaceholderRef(manifest, project.themeId), {
      key: 'none',
      tint: null,
      trimAlpha: false
    })
  }

  target.save()
  target.beginPath()
  target.rect(contentRect.x, contentRect.y, contentRect.w, contentRect.h)
  target.clip()
  target.imageSmoothingEnabled = true
  target.imageSmoothingQuality = 'high'
  drawCoverImage(target, image, image.width, image.height, contentRect, object.grayscale)
  target.restore()
}

export async function renderCompositeToCanvas(
  project: Project,
  manifest: AssetManifest,
  runtime: ImageRuntime
): Promise<HTMLCanvasElement> {
  const canvas = createCanvas(manifest.config.canvasWidth, manifest.config.canvasHeight)
  const ctx = get2d(canvas)
  await renderComposite(ctx, project, manifest, runtime)
  return canvas
}


