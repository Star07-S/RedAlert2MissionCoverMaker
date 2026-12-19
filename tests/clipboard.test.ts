import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { parseAssetsIni } from '../src/shared/ini'
import {
  collectSelectionGroup,
  getDeleteTargets,
  makeObjectClipboard,
  pasteObjectsFromClipboard
} from '../src/shared/clipboard'
import {
  DEFAULT_OBJECT_Z,
  createBuiltinProject,
  makeArrow,
  makeBigBoxForSmall,
  makePreview,
  makeSmallBoxAt,
  nextObjectId
} from '../src/shared/project'
import type { BigBoxObject, PreviewObject, Project, SmallBoxObject, UserImage } from '../src/shared/types'

const iniPath = fileURLToPath(new URL('../src-tauri/resources/assets.ini', import.meta.url))
const manifest = parseAssetsIni(readFileSync(iniPath, 'utf8'))

function withPair(): { project: Project; small: SmallBoxObject; big: BigBoxObject } {
  let project = createBuiltinProject(manifest, 'world')
  const smallAllocated = nextObjectId(project, 'smallBox')
  project = smallAllocated.project
  const small = makeSmallBoxAt(smallAllocated.id, 200, 200)
  const bigAllocated = nextObjectId(project, 'bigBox')
  project = bigAllocated.project
  const big = makeBigBoxForSmall(manifest, bigAllocated.id, small, 500, 300, 9)
  project = { ...project, objects: [small, big] }
  return { project, small, big }
}

describe('对象剪贴板与删除规划', () => {
  it('选中小框会连同配对大框组成复制组，选中大框也会带上配对的小框', () => {
    const { project, small, big } = withPair()
    expect(collectSelectionGroup(project, small.id).map((object) => object.id)).toEqual([small.id, big.id])
    expect(collectSelectionGroup(project, big.id).map((object) => object.id)).toEqual([small.id, big.id])
  })

  it('复制并粘贴小框/大框组：生成新 ID 与配对引用，保留框体尺寸和放大倍数', () => {
    let { project, small, big } = withPair()
    project = {
      ...project,
      objects: [small, big].map((object) => ({
        ...object,
        name: object.type === 'smallBox' ? '主选区' : '主放大框',
        visible: false,
        locked: true
      }))
    }
    small = project.objects.find((object) => object.id === small.id) as SmallBoxObject
    big = project.objects.find((object) => object.id === big.id) as BigBoxObject
    const clipboard = makeObjectClipboard(project, {}, big.id)
    expect(clipboard).not.toBeNull()
    expect(clipboard?.objects.map((object) => object.id)).toEqual([small.id, big.id])
    expect(clipboard?.focusId).toBe(big.id)

    const pasted = pasteObjectsFromClipboard(project, {}, clipboard!, 0, 800, 520)
    expect(pasted).not.toBeNull()
    const newSmall = pasted!.project.objects.find(
      (object) => object.type === 'smallBox' && object.id !== small.id
    ) as SmallBoxObject
    const newBig = pasted!.project.objects.find(
      (object) => object.type === 'bigBox' && object.id !== big.id
    ) as BigBoxObject
    expect(newSmall.id).not.toBe(small.id)
    expect(newBig.id).not.toBe(big.id)
    expect(newBig.smallId).toBe(newSmall.id)
    expect(newBig.w).toBe(big.w)
    expect(newBig.h).toBe(big.h)
    expect(newBig.zoom).toBe(big.zoom)
    expect(newSmall.name).toBe('主选区 副本')
    expect(newBig.name).toBe('主放大框 副本')
    expect(newSmall.locked).toBe(false)
    expect(newBig.locked).toBe(false)
    expect(newSmall.visible).toBe(true)
    expect(newBig.visible).toBe(true)
    expect(newBig.z).toBe(DEFAULT_OBJECT_Z.bigBox)
    expect(newSmall.x).toBe(small.x + 24)
    expect(newSmall.y).toBe(small.y + 24)
    expect(newBig.cx).toBe(big.cx + 24)
    expect(newBig.cy).toBe(big.cy + 24)
    expect(pasted!.selectedId).toBe(newBig.id)
  })

  it('连续粘贴会递增偏移，并对已存在的自定义名称追加递增副本后缀', () => {
    const styleId = Object.keys(manifest.arrows)[0]
    let project = createBuiltinProject(manifest, 'world')
    const allocated = nextObjectId(project, 'arrow')
    project = allocated.project
    const arrow = { ...makeArrow(manifest, allocated.id, styleId, 300, 200), name: '主箭头', z: 640 }
    project = { ...project, objects: [arrow] }
    const clipboard = makeObjectClipboard(project, {}, arrow.id)!
    const first = pasteObjectsFromClipboard(project, {}, clipboard, 0, 800, 520)!
    const firstCopy = first.project.objects.find((object) => object.id !== arrow.id)!
    expect(firstCopy.type).toBe('arrow')
    if (firstCopy.type === 'arrow') {
      expect(firstCopy.name).toBe('主箭头 副本')
      expect(firstCopy.x).toBe(324)
      expect(firstCopy.y).toBe(224)
      expect(firstCopy.z).toBe(640)
    }
    const second = pasteObjectsFromClipboard(first.project, first.images, clipboard, 1, 800, 520)!
    const copies = second.project.objects.filter((object) => object.id !== arrow.id)
    expect(copies).toHaveLength(2)
    expect(copies.map((object) => object.name)).toEqual(['主箭头 副本', '主箭头 副本 2'])
    const secondCopy = copies[1]
    if (secondCopy.type === 'arrow') {
      expect(secondCopy.x).toBe(348)
      expect(secondCopy.y).toBe(248)
    }
  })

  it('粘贴到其他工程时会带回引用的用户图片，并生成未锁定、显示的副本', () => {
    let project = createBuiltinProject(manifest, 'world')
    const image: UserImage = {
      id: 'img-1',
      name: '预览.png',
      mime: 'image/png',
      dataUrl: 'data:image/png;base64,AA==',
      width: 10,
      height: 10
    }
    const previewAllocated = nextObjectId(project, 'preview')
    project = previewAllocated.project
    const preview: PreviewObject = {
      ...makePreview(manifest, previewAllocated.id, 100, 100, 'user:img-1'),
      name: '主预览',
      visible: false,
      locked: true
    }
    project = { ...project, objects: [preview] }
    const clipboard = makeObjectClipboard(project, { 'img-1': image }, preview.id)!
    expect(clipboard.images).toHaveLength(1)

    const target = createBuiltinProject(manifest, 'south')
    expect(target.baseMap.source).toBe('south')
    const pasted = pasteObjectsFromClipboard(target, {}, clipboard, 0, 800, 520)!
    expect(pasted.project.objects).toHaveLength(1)
    const copy = pasted.project.objects[0]
    expect(copy.type).toBe('preview')
    if (copy.type === 'preview') {
      expect(copy.imageRef).toBe('user:img-1')
      expect(copy.w).toBe(preview.w)
      expect(copy.h).toBe(preview.h)
      expect(copy.name).toBe('主预览')
    }
    expect(copy.locked).toBe(false)
    expect(copy.visible).toBe(true)
    expect(pasted.images['img-1']).toEqual(image)
  })

  it('删除小框时连带配对大框；锁定对象或锁定配对大框会阻止删除', () => {
    const { project, small, big } = withPair()
    expect(getDeleteTargets(project, small.id)).toMatchObject({
      ids: [small.id, big.id],
      pairedCount: 1,
      blockedReason: null
    })
    expect(getDeleteTargets(project, big.id)).toMatchObject({ ids: [big.id], pairedCount: 0, blockedReason: null })

    const lockedBig = {
      ...project,
      objects: project.objects.map((object) => (object.id === big.id ? { ...object, locked: true } : object))
    }
    expect(getDeleteTargets(lockedBig, small.id).blockedReason).toMatch(/大框已锁定/)
    expect(getDeleteTargets(lockedBig, big.id).blockedReason).toMatch(/对象已锁定/)
    // 只删除被锁定的“大框”会连带删除小框吗？不会：删除大框本身只移除大框。
    expect(getDeleteTargets(lockedBig, small.id).ids).toEqual([small.id, big.id])
  })
})
