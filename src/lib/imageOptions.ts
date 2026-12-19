import type {
  AssetManifest,
  BaseMapState,
  LayerDef,
  MarkerStyleDef,
  Project,
  ThemeDef,
  UnitDef
} from '@shared/types'
import { makeResRef } from '@shared/types'
import { cropToMargins, type FrameMargins } from '@shared/geometry'
import { getTheme } from '@shared/project'
import type { ProcessOptions } from './imageRuntime'

export function layerIdToFile(manifest: AssetManifest, layerId: string): string {
  const layer = manifest.layers[layerId]
  if (!layer) throw new Error(`素材清单缺少图层 ${layerId}`)
  return layer.file
}

export function layerRef(manifest: AssetManifest, layerId: string): string {
  return makeResRef(layerIdToFile(manifest, layerId))
}

export function layerOptions(layer: LayerDef, themeId: string): ProcessOptions {
  return {
    key: layer.key,
    tint: layer.tint === 'theme' ? themeId : null,
    trimAlpha: layer.trimAlpha
  }
}

export function layerProcessOptions(manifest: AssetManifest, layerId: string, themeId: string): ProcessOptions {
  const layer = manifest.layers[layerId]
  if (!layer) throw new Error(`素材清单缺少图层 ${layerId}`)
  return layerOptions(layer, themeId)
}

export function getFrameMargins(manifest: AssetManifest, layerId: string): FrameMargins {
  const layer = manifest.layers[layerId]
  if (!layer?.crop) throw new Error(`图层 ${layerId} 没有可用的 crop 信息`)
  return cropToMargins(layer.crop)
}

export function baseMapImageRef(project: Project, manifest: AssetManifest): string | null {
  const base = project.baseMap
  if (base.source === 'custom') return base.imageRef ?? null
  const def = manifest.baseMaps[base.source]
  if (!def) throw new Error(`素材清单缺少底图 ${base.source}`)
  return makeResRef(def.file)
}

export function baseMapProcessOptions(project: Project, manifest: AssetManifest): ProcessOptions | null {
  const base = project.baseMap
  if (base.source === 'custom') {
    return base.imageRef ? { key: 'none', tint: null, trimAlpha: false } : null
  }
  const def = manifest.baseMaps[base.source]
  if (!def) throw new Error(`素材清单缺少底图 ${base.source}`)
  return {
    key: def.key,
    tint: def.tint === 'theme' ? project.themeId : null,
    trimAlpha: false
  }
}

export function getBaseMapDefOrNull(manifest: AssetManifest, source: BaseMapState['source']) {
  return source === 'custom' ? null : manifest.baseMaps[source] ?? null
}

export function themeDef(manifest: AssetManifest, themeId: string): ThemeDef {
  return getTheme(manifest, themeId)
}

export function emblemRefForTheme(theme: ThemeDef): string {
  return makeResRef(theme.emblem)
}

export function emblemProcessOptions(themeId: string): ProcessOptions {
  return { key: 'none', tint: themeId, trimAlpha: true }
}

export function previewPlaceholderUnitId(manifest: AssetManifest, themeId: string): string {
  if (themeId === 'soviet') {
    return manifest.previewPlaceholders[manifest.config.previewPlaceholderSoviet]
      ? manifest.config.previewPlaceholderSoviet
      : manifest.config.previewPlaceholderAllied
  }
  return manifest.config.previewPlaceholderAllied
}

export function previewPlaceholderFile(manifest: AssetManifest, themeId: string): string {
  const id = previewPlaceholderUnitId(manifest, themeId)
  const def = manifest.previewPlaceholders[id]
  if (!def) throw new Error(`素材清单缺少预览占位图 ${id}`)
  return def.file
}

export function previewPlaceholderRef(manifest: AssetManifest, themeId: string): string {
  return makeResRef(previewPlaceholderFile(manifest, themeId))
}

export function unitImageRef(unit: UnitDef): string {
  return makeResRef(unit.file)
}

export function unitPlaceholderRef(manifest: AssetManifest): string {
  const unit = manifest.units[manifest.config.unitPlaceholder]
  if (!unit) throw new Error('素材清单的 unitPlaceholder 无效')
  return unitImageRef(unit)
}

export function imageFileToRef(file: string): string {
  return makeResRef(file)
}

function markerProcessOptions(style: MarkerStyleDef, color?: string | null): ProcessOptions {
  let markerColor: ProcessOptions['markerColor'] = null
  if (color && style.color && color.toLowerCase() !== style.color.toLowerCase()) {
    markerColor = { source: style.color, target: color }
  }
  return {
    key: style.key,
    tint: null,
    trimAlpha: style.trimAlpha,
    markerColor
  }
}

export function arrowProcessOptions(style: MarkerStyleDef, color?: string | null): ProcessOptions {
  return markerProcessOptions(style, color)
}

export function shieldProcessOptions(style: MarkerStyleDef, color?: string | null): ProcessOptions {
  return markerProcessOptions(style, color)
}

/** 解析 res:xxx 文件路径；用于缩略图等只需要文件名的场景。 */
export function fileFromRef(ref: string): string {
  return ref.startsWith('res:') ? ref.slice(4) : ref
}

export function getArrowStyle(manifest: AssetManifest, styleId: string): MarkerStyleDef {
  const style = manifest.arrows[styleId]
  if (!style) throw new Error(`未知的箭头样式 ${styleId}`)
  return style
}

export function getShieldStyle(manifest: AssetManifest, styleId: string): MarkerStyleDef {
  const style = manifest.shields[styleId]
  if (!style) throw new Error(`未知的防御样式 ${styleId}`)
  return style
}
