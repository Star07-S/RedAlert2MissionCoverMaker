/**
 * 全局共享类型：素材清单、工程对象、编辑模型。
 * 这个文件同时被主进程、预加载脚本、渲染器与单元测试引用。
 */

export type ChromaKey = 'none' | 'blue'
export type TintMode = 'none' | 'theme'
export type ThemeMode = 'gray' | 'accent'
export type UnitSide = 'allied' | 'soviet' | 'yuri' | 'other'

export interface BaseMapDef {
  id: string
  name: string
  file: string
  key: ChromaKey
  wrap: boolean
  tint: TintMode
  description?: string
}

export interface ThemeDef {
  id: string
  name: string
  order: number
  background: string
  accent: string
  mode: ThemeMode
  emblem: string
}

export interface FrameCrop {
  outerW: number
  outerH: number
  srcX: number
  srcY: number
  left: number
  right: number
  top: number
  bottom: number
}

export interface LayerDef {
  id: string
  name: string
  file: string
  key: ChromaKey
  tint: TintMode
  mode: 'full' | 'frame' | 'sprite'
  crop?: FrameCrop
  trimAlpha: boolean
}

/** 标记（箭头/防御）在缺少默认色或旧工程缺少实例颜色时的回退颜色。 */
export const DEFAULT_MARKER_COLOR = '#f8f800'

export interface MarkerStyleDef {
  id: string
  name: string
  file: string
  key: ChromaKey
  /** 样式默认颜色；箭头必填，防御缺省时回退到 DEFAULT_MARKER_COLOR */
  color?: string
  trimAlpha: boolean
}

export interface UnitDef {
  id: string
  name: string
  file: string
  side: UnitSide
}

export interface PreviewPlaceholderDef {
  id: string
  name: string
  file: string
  side: UnitSide
}

export interface AssetConfig {
  canvasWidth: number
  canvasHeight: number
  defaultTheme: string
  unitPlaceholder: string
  previewPlaceholderAllied: string
  previewPlaceholderSoviet: string
  unitIconWidth: number
  unitIconHeight: number
  unitDefaultPositions: Array<[number, number]>
  emblemDefaultPosition: [number, number]
  previewDefaultWidth: number
  previewDefaultHeight: number
  bigZoomDefault: number
}

export interface AssetManifest {
  meta: { version: string; title: string; description?: string }
  config: AssetConfig
  baseMaps: Record<string, BaseMapDef>
  themes: Record<string, ThemeDef>
  /** 按 order 排序后的主题列表 */
  themeList: ThemeDef[]
  layers: Record<string, LayerDef>
  arrows: Record<string, MarkerStyleDef>
  shields: Record<string, MarkerStyleDef>
  units: Record<string, UnitDef>
  previewPlaceholders: Record<string, PreviewPlaceholderDef>
}

/** 固定对象的选中 ID。底图/总边框/主题装饰不在 objects 数组内。 */
export type FixedSelectionId = 'base' | 'border' | 'decoration'
export type SelectionId = FixedSelectionId | string

export type BaseSource = 'world' | 'south' | 'north' | 'custom'

/**
 * 底图状态。
 * - offsetX/offsetY 使用输出画布像素；
 * - scale 是源图像素到画布像素的缩放倍数；
 * - 当 wrap=true 时，水平方向按底图宽度首尾相接重复。
 */
export interface BaseMapState {
  source: BaseSource
  /** custom 底图使用；引用 user:<id> */
  imageRef?: string
  offsetX: number
  offsetY: number
  scale: number
  wrap: boolean
}

export type ObjectType =
  | 'arrow'
  | 'shield'
  | 'customImage'
  | 'smallBox'
  | 'bigBox'
  | 'preview'
  | 'factionIcon'
  | 'unitIcon'

interface ObjectBase {
  id: string
  type: ObjectType
  /** 用户自定义名称；留空时使用“类型 + 序号”的自动名称 */
  name?: string
  /** 是否显示；缺省视为显示 */
  visible?: boolean
  /** 是否锁定；锁定时不可编辑、移动、缩放或删除 */
  locked?: boolean
  /**
   * 显示权重：数值越大，绘制越靠上，点选优先级越高；相同权重按创建顺序（后创建在上）。
   * 缺省使用 DEFAULT_OBJECT_Z 中该类型的默认值。
   */
  z?: number
}

/** 箭头：x/y 为中心点，rotation 为角度，scale 为等比缩放 */
export interface ArrowObject extends ObjectBase {
  type: 'arrow'
  styleId: string
  x: number
  y: number
  rotation: number
  scale: number
  /** 每支箭头独立的填充色（十六进制） */
  color: string
}

export interface ShieldObject extends ObjectBase {
  type: 'shield'
  styleId: string
  x: number
  y: number
  rotation: number
  scale: number
  /** 每块防御独立的填充色；旧工程缺省时回退到样式默认色 */
  color?: string
}

/** 自定义图片：x/y 为中心点 */
export interface CustomImageObject extends ObjectBase {
  type: 'customImage'
  imageRef: string
  x: number
  y: number
  rotation: number
  scale: number
}

/** 小框：x/y/w/h 为内部选区矩形 */
export interface SmallBoxObject extends ObjectBase {
  type: 'smallBox'
  x: number
  y: number
  w: number
  h: number
}

/**
 * 大框：cx/cy 为框内区中心点，w/h 为独立的框内区尺寸；
 * zoom 只控制框内画面相对配对小框选区的放大程度，不决定框体大小。
 * 默认创建时框内区尺寸仍为“小框宽高 × zoom”，之后可分别调整。
 */
export interface BigBoxObject extends ObjectBase {
  type: 'bigBox'
  cx: number
  cy: number
  w: number
  h: number
  zoom: number
  smallId: string
}

/** 预览图：x/y/w/h 为内容矩形；外框由边框素材按固定边距包在外侧。 */
export interface PreviewObject extends ObjectBase {
  type: 'preview'
  x: number
  y: number
  w: number
  h: number
  imageRef: string | null
  /** 0-100，100 为完全灰度 */
  grayscale: number
}

/** 阵营图标：x/y 为左上方，scale 为等比缩放 */
export interface FactionIconObject extends ObjectBase {
  type: 'factionIcon'
  x: number
  y: number
  scale: number
  imageRef: string
  /** 是否仍由主题自动管理图片（用户手动替换后为 false） */
  themeManaged: boolean
}

/** 单位图标：x/y 为左上方，尺寸固定为 76×60 */
export interface UnitIconObject extends ObjectBase {
  type: 'unitIcon'
  x: number
  y: number
  imageRef: string
  /** 由主题默认添加时为 true；用户自行添加为 false */
  themeAuto: boolean
}

export type ProjectObject =
  | ArrowObject
  | ShieldObject
  | CustomImageObject
  | SmallBoxObject
  | BigBoxObject
  | PreviewObject
  | FactionIconObject
  | UnitIconObject

export interface Project {
  version: 1
  themeId: string
  borderVisible: boolean
  decorationVisible: boolean
  baseMap: BaseMapState
  objects: ProjectObject[]
  nextId: number
  outputBaseName: string
}

/** 用户导入的图片（工程内嵌副本） */
export interface UserImage {
  id: string
  name: string
  mime: string
  dataUrl: string
  width: number
  height: number
}

export type ImageRefKind = 'res' | 'user'

export interface ParsedImageRef {
  kind: ImageRefKind
  target: string
}

export interface ProjectState {
  project: Project
  images: Record<string, UserImage>
}

export const IMAGE_REF_SEPARATOR = ':'

export function makeResRef(file: string): string {
  return `res:${file}`
}

export function makeUserRef(id: string): string {
  return `user:${id}`
}

export function parseImageRef(ref: string): ParsedImageRef | null {
  const idx = ref.indexOf(IMAGE_REF_SEPARATOR)
  if (idx <= 0) return null
  const kind = ref.slice(0, idx)
  const target = ref.slice(idx + 1)
  if ((kind === 'res' || kind === 'user') && target.length > 0) {
    return { kind, target }
  }
  return null
}

export const FIXED_LABEL: Record<FixedSelectionId, string> = {
  base: '底图',
  border: '总边框',
  decoration: '主题装饰'
}

export const OBJECT_TYPE_LABEL: Record<ObjectType, string> = {
  arrow: '箭头',
  shield: '防御',
  customImage: '自定义图片',
  smallBox: '小框',
  bigBox: '大框',
  preview: '预览图',
  factionIcon: '阵营图标',
  unitIcon: '单位图标'
}
