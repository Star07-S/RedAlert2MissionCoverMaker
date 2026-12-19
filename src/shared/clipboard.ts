import type { Project, ProjectObject, UserImage } from './types'
import { collectObjectUserImageIds } from './fmt'
import { isObjectLocked, objectZ } from './project'

/**
 * 应用内对象剪贴板。
 * 对象快照会带上它引用的用户图片，粘贴到其他工程时也能恢复图片。
 */
export interface ObjectClipboard {
  objects: ProjectObject[]
  images: UserImage[]
  /** 复制前选中的对象 ID，粘贴后自动选中它的副本 */
  focusId: string
}

export interface DeleteTargets {
  /** 删除所影响的对象 ID：选中小框时包含它配对的大框 */
  ids: string[]
  /** 被锁定等原因阻止删除时的中文原因 */
  blockedReason: string | null
  /** 选中小框时配对的大框数量（用于确认提示） */
  pairedCount: number
}

export interface PasteResult {
  project: Project
  images: Record<string, UserImage>
  selectedId: string
}

/**
 * 选择对象所属的复制/粘贴组：
 *  - 小框连同它的所有配对大框；
 *  - 大框连同配对的小框，保证粘贴后仍是一对有效镜头；
 *  - 其它对象为自身。
 */
export function collectSelectionGroup(project: Project, selectedId: string): ProjectObject[] {
  const selected = project.objects.find((object) => object.id === selectedId)
  if (!selected) return []
  if (selected.type === 'smallBox') {
    return project.objects.filter(
      (object) => object.id === selected.id || (object.type === 'bigBox' && object.smallId === selected.id)
    )
  }
  if (selected.type === 'bigBox') {
    return project.objects.filter(
      (object) => object.id === selected.id || (object.type === 'smallBox' && object.id === selected.smallId)
    )
  }
  return [selected]
}

/**
 * 删除选中对象时需要移除的对象集合，以及锁定校验结果。
 * 只有选中小框时才会连带配对的大框；任意被移除的对象处于锁定时都会阻止操作。
 */
export function getDeleteTargets(project: Project, selectedId: string): DeleteTargets {
  const selected = project.objects.find((object) => object.id === selectedId)
  if (!selected) return { ids: [], blockedReason: '对象不存在', pairedCount: 0 }
  if (isObjectLocked(selected)) {
    return { ids: [selected.id], blockedReason: '对象已锁定，请先解除锁定', pairedCount: 0 }
  }
  if (selected.type !== 'smallBox') {
    return { ids: [selected.id], blockedReason: null, pairedCount: 0 }
  }

  const paired = project.objects.filter(
    (object) => object.type === 'bigBox' && object.smallId === selected.id
  )
  const lockedPaired = paired.find((object) => isObjectLocked(object))
  if (lockedPaired) {
    return {
      ids: [selected.id, ...paired.map((object) => object.id)],
      blockedReason: '与该小框配对的大框已锁定，请先解除锁定',
      pairedCount: paired.length
    }
  }
  return { ids: [selected.id, ...paired.map((object) => object.id)], blockedReason: null, pairedCount: paired.length }
}

export function collectObjectImageIds(objects: ProjectObject[]): string[] {
  return collectObjectUserImageIds(objects)
}

/** 把选中对象及其引用图片快照保存到内部剪贴板。 */
export function makeObjectClipboard(
  project: Project,
  images: Record<string, UserImage>,
  selectedId: string
): ObjectClipboard | null {
  const group = collectSelectionGroup(project, selectedId)
  if (group.length === 0) return null
  // 通过 JSON 深拷贝，避免之后的编辑影响剪贴板
  const objects = JSON.parse(JSON.stringify(group)) as ProjectObject[]
  const clipboardImages = collectObjectImageIds(objects)
    .map((id) => images[id])
    .filter((image): image is UserImage => Boolean(image))
    .map((image) => ({ ...image }))
  return { objects, images: clipboardImages, focusId: selectedId }
}

function makeUniquePastedName(base: string, used: Set<string>): string {
  if (!used.has(base)) return base
  let index = 1
  let candidate = `${base} 副本`
  while (used.has(candidate)) {
    index += 1
    candidate = `${base} 副本 ${index}`
  }
  return candidate
}

function shiftedPastedObject(
  object: ProjectObject,
  shift: number,
  canvasWidth: number,
  canvasHeight: number
): ProjectObject {
  switch (object.type) {
    case 'smallBox': {
      const x = Math.round(object.x + shift)
      const y = Math.round(object.y + shift)
      return {
        ...object,
        x: Math.min(Math.max(0, x), Math.max(0, canvasWidth - object.w)),
        y: Math.min(Math.max(0, y), Math.max(0, canvasHeight - object.h))
      }
    }
    case 'bigBox':
      return { ...object, cx: object.cx + shift, cy: object.cy + shift }
    case 'preview':
      return { ...object, x: object.x + shift, y: object.y + shift }
    default:
      return { ...object, x: object.x + shift, y: object.y + shift }
  }
}

/**
 * 将剪贴板中的对象实例化到当前工程。
 * - 新对象使用新的 ID；小框/大框的配对关系会重新映射；
 * - 名称冲突时自动加“副本”后缀；自动名称不保存，会按新顺序重新编号；
 * - 粘贴出的对象总是显示且未锁定，避免复制隐藏/锁定的对象后看不到或改不了；
 * - 新对象整体平移 24px × serial，便于连续粘贴。
 */
export function pasteObjectsFromClipboard(
  project: Project,
  images: Record<string, UserImage>,
  clipboard: ObjectClipboard,
  serial: number,
  canvasWidth: number,
  canvasHeight: number
): PasteResult | null {
  const availableIds = new Set(clipboard.objects.map((object) => object.id))
  const templates = clipboard.objects.filter(
    (object) => object.type !== 'bigBox' || availableIds.has(object.smallId)
  )
  if (templates.length === 0) return null

  const idMap = new Map<string, string>()
  let nextId = project.nextId
  for (const object of templates) {
    idMap.set(object.id, `${object.type}-${nextId}`)
    nextId += 1
  }

  const usedNames = new Set(
    project.objects
      .map((object) => object.name?.trim())
      .filter((name): name is string => Boolean(name))
  )
  const shift = 24 * (Math.max(0, serial) + 1)
  const pasted: ProjectObject[] = []

  for (const template of templates) {
    const source = JSON.parse(JSON.stringify(template)) as ProjectObject
    const id = idMap.get(template.id)
    if (!id) continue
    let clone: ProjectObject = {
      ...source,
      id,
      visible: true,
      locked: false,
      z: objectZ(template)
    }
    const sourceName = template.name?.trim()
    if (sourceName) {
      const unique = makeUniquePastedName(sourceName, usedNames)
      usedNames.add(unique)
      clone.name = unique
    } else {
      delete clone.name
    }
    if (clone.type === 'bigBox') {
      const newSmallId = idMap.get(clone.smallId)
      if (!newSmallId) continue
      clone = { ...clone, smallId: newSmallId }
    }
    if (clone.type === 'factionIcon') clone = { ...clone, themeManaged: false }
    if (clone.type === 'unitIcon') clone = { ...clone, themeAuto: false }
    clone = shiftedPastedObject(clone, shift, canvasWidth, canvasHeight)
    pasted.push(clone)
  }
  if (pasted.length === 0) return null

  const nextImages: Record<string, UserImage> = { ...images }
  for (const image of clipboard.images) {
    if (!nextImages[image.id]) nextImages[image.id] = { ...image }
  }

  const newFocusId = idMap.get(clipboard.focusId) ?? pasted[0].id
  const focusExists = pasted.some((object) => object.id === newFocusId)
  return {
    project: { ...project, objects: [...project.objects, ...pasted], nextId },
    images: nextImages,
    selectedId: focusExists ? newFocusId : pasted[0].id
  }
}
