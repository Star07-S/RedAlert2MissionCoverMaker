import type {
  AssetManifest,
  ArrowObject,
  BaseMapDef,
  BaseMapState,
  BaseSource,
  BigBoxObject,
  CustomImageObject,
  FactionIconObject,
  ObjectType,
  PreviewObject,
  Project,
  ProjectObject,
  ShieldObject,
  SmallBoxObject,
  ThemeDef,
  UnitIconObject
} from './types'
import { DEFAULT_MARKER_COLOR, makeResRef } from './types'

export const DEFAULT_OUTPUT_BASE_NAME = 'ls800a01'

/**
 * 各类型对象的默认显示权重。权重越大越靠上；相同权重时后创建的对象在上。
 * 框架类对象在下，图片/图标类居中，箭头与防御标记保持最靠上，以兼容原有视觉层级。
 */
export const DEFAULT_OBJECT_Z: Record<ObjectType, number> = {
  smallBox: 400,
  bigBox: 400,
  preview: 400,
  customImage: 500,
  factionIcon: 500,
  unitIcon: 500,
  arrow: 600,
  shield: 600
}

export function objectZ(object: Pick<ProjectObject, 'type' | 'z'>): number {
  return typeof object.z === 'number' && Number.isFinite(object.z) ? object.z : DEFAULT_OBJECT_Z[object.type]
}

export function isObjectVisible(object: Pick<ProjectObject, 'visible'>): boolean {
  return object.visible !== false
}

export function isObjectLocked(object: Pick<ProjectObject, 'locked'>): boolean {
  return object.locked === true
}

/** 按渲染/点选优先级排序：权重升序，权重相同时保持对象数组顺序（后创建的在后、即在上）。 */
export function sortObjectsByDisplayPriority(objects: ProjectObject[]): ProjectObject[] {
  return objects
    .map((object, index) => ({ object, index }))
    .sort((a, b) => objectZ(a.object) - objectZ(b.object) || a.index - b.index)
    .map((item) => item.object)
}

export const BASE_SOURCE_LABEL: Record<Exclude<BaseSource, 'custom'>, string> = {
  world: '从世界地图开始',
  south: '从南极开始',
  north: '从北极开始'
}

export function getTheme(manifest: AssetManifest, themeId: string): ThemeDef {
  return manifest.themes[themeId] ?? manifest.themes[manifest.config.defaultTheme] ?? manifest.themeList[0]
}

export function isGrayTheme(manifest: AssetManifest, themeId: string): boolean {
  return getTheme(manifest, themeId).mode === 'gray'
}

/** 盟军 a / 苏军 s / 尤里 y；无主题或未知时退回 a。 */
export function themeSideLetter(themeId: string): 'a' | 's' | 'y' {
  if (themeId === 'allied') return 'a'
  if (themeId === 'soviet') return 's'
  if (themeId === 'yuri') return 'y'
  return 'a'
}

export function suggestedOutputBaseName(themeId: string, level = 1): string {
  const levelText = String(Math.min(99, Math.max(1, Math.trunc(level)))).padStart(2, '0')
  return `ls800${themeSideLetter(themeId)}${levelText}`
}

function getBaseMapDef(manifest: AssetManifest, source: Exclude<BaseSource, 'custom'>): BaseMapDef {
  const def = manifest.baseMaps[source]
  if (!def) throw new Error(`素材清单缺少底图 ${source}`)
  return def
}

function baseMapStateFromDef(def: BaseMapDef): BaseMapState {
  return {
    source: def.id as Exclude<BaseSource, 'custom'>,
    offsetX: 0,
    offsetY: 0,
    scale: 1,
    wrap: def.wrap
  }
}

export function createBuiltinProject(manifest: AssetManifest, source: Exclude<BaseSource, 'custom'>): Project {
  return {
    version: 1,
    themeId: manifest.config.defaultTheme,
    borderVisible: true,
    decorationVisible: true,
    baseMap: baseMapStateFromDef(getBaseMapDef(manifest, source)),
    objects: [],
    nextId: 1,
    outputBaseName: DEFAULT_OUTPUT_BASE_NAME
  }
}

/**
 * 自定义底图默认取景：等比铺满画布（cover），居中。之后可在属性面板或用空白处拖动取景。
 */
export function computeCustomBaseView(
  imageWidth: number,
  imageHeight: number,
  canvasWidth: number,
  canvasHeight: number
): Pick<BaseMapState, 'offsetX' | 'offsetY' | 'scale'> {
  if (imageWidth <= 0 || imageHeight <= 0) {
    return { offsetX: 0, offsetY: 0, scale: 1 }
  }
  const scale = Math.max(canvasWidth / imageWidth, canvasHeight / imageHeight)
  return {
    scale,
    offsetX: (canvasWidth - imageWidth * scale) / 2,
    offsetY: (canvasHeight - imageHeight * scale) / 2
  }
}

export function createCustomProject(
  manifest: AssetManifest,
  imageRef: string,
  imageWidth: number,
  imageHeight: number
): Project {
  const view = computeCustomBaseView(
    imageWidth,
    imageHeight,
    manifest.config.canvasWidth,
    manifest.config.canvasHeight
  )
  return {
    version: 1,
    themeId: manifest.config.defaultTheme,
    borderVisible: true,
    decorationVisible: true,
    baseMap: {
      source: 'custom',
      imageRef,
      offsetX: view.offsetX,
      offsetY: view.offsetY,
      scale: view.scale,
      wrap: false
    },
    objects: [],
    nextId: 1,
    outputBaseName: DEFAULT_OUTPUT_BASE_NAME
  }
}

export function nextObjectId(project: Project, type: ProjectObject['type']): { id: string; project: Project } {
  const id = `${type}-${project.nextId}`
  return { id, project: { ...project, nextId: project.nextId + 1 } }
}

/** 所有“工厂”都在调用前通过 nextObjectId 获取 id，工厂本身保持纯函数。 */

export function makeArrow(manifest: AssetManifest, id: string, styleId: string, x: number, y: number): ArrowObject {
  const style = manifest.arrows[styleId]
  if (!style) throw new Error(`未知的箭头样式 ${styleId}`)
  return {
    id,
    type: 'arrow',
    styleId,
    x,
    y,
    rotation: 0,
    scale: 1,
    color: style.color ?? DEFAULT_MARKER_COLOR,
    visible: true,
    locked: false,
    z: DEFAULT_OBJECT_Z.arrow
  }
}

export function makeShield(manifest: AssetManifest, id: string, styleId: string, x: number, y: number): ShieldObject {
  const style = manifest.shields[styleId]
  if (!style) throw new Error(`未知的防御样式 ${styleId}`)
  return {
    id,
    type: 'shield',
    styleId,
    x,
    y,
    rotation: 0,
    scale: 1,
    color: style.color ?? DEFAULT_MARKER_COLOR,
    visible: true,
    locked: false,
    z: DEFAULT_OBJECT_Z.shield
  }
}

export function makeSmallBoxAt(id: string, cx: number, cy: number): SmallBoxObject {
  const w = 31
  const h = 30
  return {
    id,
    type: 'smallBox',
    x: Math.round(cx - w / 2),
    y: Math.round(cy - h / 2),
    w,
    h,
    visible: true,
    locked: false,
    z: DEFAULT_OBJECT_Z.smallBox
  }
}

export function makeBigBoxForSmall(
  manifest: AssetManifest,
  id: string,
  small: SmallBoxObject,
  cx: number,
  cy: number,
  zoom = manifest.config.bigZoomDefault
): BigBoxObject {
  const safeZoom = Math.max(1, zoom)
  return {
    id,
    type: 'bigBox',
    cx,
    cy,
    w: small.w * safeZoom,
    h: small.h * safeZoom,
    zoom: safeZoom,
    smallId: small.id,
    visible: true,
    locked: false,
    z: DEFAULT_OBJECT_Z.bigBox
  }
}

export function makePreview(
  manifest: AssetManifest,
  id: string,
  x: number,
  y: number,
  imageRef: string | null,
  w = manifest.config.previewDefaultWidth,
  h = manifest.config.previewDefaultHeight
): PreviewObject {
  return {
    id,
    type: 'preview',
    x,
    y,
    w,
    h,
    imageRef,
    grayscale: 0,
    visible: true,
    locked: false,
    z: DEFAULT_OBJECT_Z.preview
  }
}

export function makeUnitIcon(id: string, x: number, y: number, imageRef: string, themeAuto: boolean): UnitIconObject {
  return {
    id,
    type: 'unitIcon',
    x,
    y,
    imageRef,
    themeAuto,
    visible: true,
    locked: false,
    z: DEFAULT_OBJECT_Z.unitIcon
  }
}

export function makeFactionIcon(id: string, x: number, y: number, imageRef: string, scale = 1): FactionIconObject {
  return {
    id,
    type: 'factionIcon',
    x,
    y,
    scale,
    imageRef,
    themeManaged: true,
    visible: true,
    locked: false,
    z: DEFAULT_OBJECT_Z.factionIcon
  }
}

export function makeCustomImage(id: string, imageRef: string, x: number, y: number): CustomImageObject {
  return {
    id,
    type: 'customImage',
    imageRef,
    x,
    y,
    rotation: 0,
    scale: 1,
    visible: true,
    locked: false,
    z: DEFAULT_OBJECT_Z.customImage
  }
}

export interface ThemeApplyOptions {
  themeId: string
  addEmblem: boolean
  addUnits: boolean
}

/**
 * 应用主题选择：
 *  - 仅改变主题及主题层；不删除用户对象；
 *  - 勾选“阵营图标”：若没有任何阵营图标则添加一个；已有由主题管理的阵营图标时替换为新主题标识；不重复添加；
 *  - 勾选“3 个单位图标”：仅当工程中还没有任何由主题添加的单位图标时添加 3 个占位图标；不重复添加；
 *  - 灰色/无主题模式不会添加任何主题图标。
 */
export function applyThemeChoice(project: Project, manifest: AssetManifest, options: ThemeApplyOptions): Project {
  const theme = manifest.themes[options.themeId]
  if (!theme) throw new Error(`未知主题 ${options.themeId}`)
  let next: Project = { ...project, themeId: theme.id, objects: [...project.objects] }

  if (theme.mode === 'gray') return next

  const emblemRef = makeResRef(theme.emblem)

  // 已由主题管理的阵营图标随主题更新图片（用户自行替换过的 themeManaged=false、锁定对象不覆盖）
  next.objects = next.objects.map((object) =>
    object.type === 'factionIcon' && object.themeManaged && !isObjectLocked(object)
      ? { ...object, imageRef: emblemRef }
      : object
  )

  const hasAnyFactionIcon = next.objects.some((object) => object.type === 'factionIcon')
  if (options.addEmblem && !hasAnyFactionIcon) {
    const allocated = nextObjectId(next, 'factionIcon')
    next = allocated.project
    const [x, y] = manifest.config.emblemDefaultPosition
    next.objects.push(makeFactionIcon(allocated.id, x, y, emblemRef))
  }

  const hasAutoUnitIcons = next.objects.some((object) => object.type === 'unitIcon' && object.themeAuto)
  if (options.addUnits && !hasAutoUnitIcons) {
    const placeholderUnit = manifest.units[manifest.config.unitPlaceholder]
    if (!placeholderUnit) throw new Error('素材清单的 unitPlaceholder 无效')
    const placeholderRef = makeResRef(placeholderUnit.file)
    const positions = manifest.config.unitDefaultPositions.slice(0, 3)
    for (const [x, y] of positions) {
      const allocated = nextObjectId(next, 'unitIcon')
      next = allocated.project
      next.objects.push(makeUnitIcon(allocated.id, x, y, placeholderRef, true))
    }
  }

  return next
}

/**
 * 打开工程时规范化对象元数据并迁移旧版大框：
 *  - 旧版大框没有自己的 w/h，按“小框宽高 × 当时的 zoom”补出，保持旧画面；
 *  - 旧版对象没有 visible/locked/z 时补上默认值。
 * 该函数是幂等的，当前版本写出的对象经过它不会改变。
 */
export function normalizeProject(project: Project): Project {
  const smallById = new Map<string, SmallBoxObject>()
  for (const object of project.objects) {
    if (object.type === 'smallBox') smallById.set(object.id, object)
  }
  const objects = project.objects.map((object): ProjectObject => {
    let next: ProjectObject = {
      ...object,
      visible: object.visible ?? true,
      locked: object.locked ?? false,
      z: object.z ?? DEFAULT_OBJECT_Z[object.type]
    }
    if (next.type === 'bigBox') {
      const small = smallById.get(next.smallId)
      const zoom = Number.isFinite(next.zoom) && next.zoom > 0 ? Math.max(1, next.zoom) : 1
      const fallbackW = Math.max(16, (small?.w ?? 100) * zoom)
      const fallbackH = Math.max(16, (small?.h ?? 100) * zoom)
      const w = Number.isFinite(next.w) && next.w > 0 ? Math.max(16, next.w) : fallbackW
      const h = Number.isFinite(next.h) && next.h > 0 ? Math.max(16, next.h) : fallbackH
      next = { ...next, zoom, w, h }
    }
    return next
  })
  return { ...project, objects }
}

const RESERVED_WINDOWS_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i

/**
 * 校验输出基名（不带 .shp/.pal）。返回中文错误文字；null 表示通过。
 */
export function validateOutputBaseName(name: string): string | null {
  if (name.length === 0) return '输出基名不能为空'
  if (name !== name.trim()) return '输出基名首尾不能有空格'
  if (name.length > 80) return '输出基名不能超过 80 个字符'
  if (/[\\/:*?"<>|]/.test(name)) return '输出基名不能包含 \\ / : * ? " < > |'
  if (/[\u0000-\u001f]/.test(name)) return '输出基名不能包含控制字符'
  if (name === '.' || name === '..') return '输出基名不能是 . 或 ..'
  if (/[. ]$/.test(name)) return '输出基名不能以点或空格结尾'
  if (RESERVED_WINDOWS_NAMES.test(name)) return '输出基名不能使用 Windows 保留设备名'
  return null
}
