import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { parseAssetsIni } from '../src/shared/ini'
import { collectProjectUserImageIds, packFmt, unpackFmt } from '../src/shared/fmt'
import {
  createBuiltinProject,
  createCustomProject,
  makeArrow,
  makeBigBoxForSmall,
  makeShield,
  makeSmallBoxAt,
  nextObjectId
} from '../src/shared/project'
import type { ProjectObject, UserImage } from '../src/shared/types'
import { bytesToDataUrl } from '../src/shared/fmt'

const iniPath = fileURLToPath(new URL('../src-tauri/resources/assets.ini', import.meta.url))
const manifest = parseAssetsIni(readFileSync(iniPath, 'utf8'))
// 1×1 透明 PNG 示例
const tinyPng = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00,
  0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89, 0x00, 0x00, 0x00, 0x0a, 0x49,
  0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00, 0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00,
  0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82
])

const image: UserImage = {
  id: 'u1',
  name: '测试图.png',
  mime: 'image/png',
  dataUrl: bytesToDataUrl(tinyPng, 'image/png'),
  width: 1,
  height: 1
}

describe('.fmt 工程打包', () => {
  it('内置底图工程可以打包并完整解包', () => {
    const project = createBuiltinProject(manifest, 'world')
    project.outputBaseName = 'ls800s01'
    const bytes = packFmt(project, {})
    const unpacked = unpackFmt(bytes)
    expect(unpacked.project).toEqual(project)
    expect(unpacked.images).toEqual([])
  })

  it('自定义底图所引用的用户图片被嵌入并恢复', () => {
    const project = createCustomProject(manifest, 'user:u1', 1, 1)
    expect(collectProjectUserImageIds(project)).toEqual(['u1'])
    const bytes = packFmt(project, { u1: image })
    const unpacked = unpackFmt(bytes)
    expect(unpacked.project.baseMap.imageRef).toBe('user:u1')
    expect(unpacked.images).toHaveLength(1)
    expect(unpacked.images[0].dataUrl).toBe(image.dataUrl)
    expect(unpacked.images[0].width).toBe(1)
  })

  it('缺失图片引用时拒绝打包', () => {
    const project = createCustomProject(manifest, 'user:missing', 10, 10)
    expect(() => packFmt(project, {})).toThrow(/缺失的图片/)
  })

  it('损坏的 .fmt 不会被当作工程读取', () => {
    expect(() => unpackFmt(new Uint8Array([1, 2, 3, 4]))).toThrow(/\.fmt/)
  })

  it('防御实例的独立颜色随 .fmt 保存', () => {
    let project = createBuiltinProject(manifest, 'world')
    const allocated = nextObjectId(project, 'shield')
    project = allocated.project
    const shield = { ...makeShield(manifest, allocated.id, 'generic', 100, 100), color: '#36d36b' }
    project = { ...project, objects: [shield] }
    const unpacked = unpackFmt(packFmt(project, {}))
    const saved = unpacked.project.objects.find((object) => object.type === 'shield')
    expect(saved).toMatchObject({ styleId: 'generic', color: '#36d36b' })
  })

  it('v2 工程保存大框独立框体与对象元数据，并能读取迁移 v1 大框', () => {
    let project = createBuiltinProject(manifest, 'world')
    const smallAllocated = nextObjectId(project, 'smallBox')
    project = smallAllocated.project
    const small = makeSmallBoxAt(smallAllocated.id, 200, 200)
    const bigAllocated = nextObjectId(project, 'bigBox')
    project = bigAllocated.project
    const big = makeBigBoxForSmall(manifest, bigAllocated.id, small, 500, 300, 9)
    const styleId = Object.keys(manifest.arrows)[0]
    const arrowAllocated = nextObjectId(project, 'arrow')
    project = arrowAllocated.project
    const arrow = { ...makeArrow(manifest, arrowAllocated.id, styleId, 300, 200), name: '主箭头', z: 700, visible: false, locked: true }
    project = { ...project, objects: [small, big, arrow] }

    const bytes = packFmt(project, {})
    const files = unzipSync(bytes)
    const manifestV2 = JSON.parse(strFromU8(files['manifest.json'])) as {
      version: number
      project: { objects: ProjectObject[]; [key: string]: unknown }
    }
    expect(manifestV2.version).toBe(2)
    expect(manifestV2.project.objects.find((object) => object.type === 'bigBox')).toMatchObject({ w: big.w, h: big.h })
    expect(manifestV2.project.objects.find((object) => object.type === 'arrow')).toMatchObject({
      name: '主箭头',
      z: 700,
      visible: false,
      locked: true
    })

    // 将同一文件伪造成 v1：删掉大框 w/h 与对象元数据，读取时应当迁移。
    const legacyObjects = manifestV2.project.objects.map((object) => {
      const copy = { ...object } as Record<string, unknown>
      delete copy.visible
      delete copy.locked
      delete copy.z
      delete copy.name
      if (copy.type === 'bigBox') {
        delete copy.w
        delete copy.h
      }
      return copy
    })
    manifestV2.version = 1
    manifestV2.project = { ...manifestV2.project, objects: legacyObjects as unknown as ProjectObject[] }
    files['manifest.json'] = strToU8(JSON.stringify(manifestV2))
    const oldBytes = zipSync(files)
    const unpacked = unpackFmt(oldBytes)
    const migratedBig = unpacked.project.objects.find((object) => object.type === 'bigBox')
    expect(migratedBig).toMatchObject({ w: small.w * 9, h: small.h * 9, visible: true, locked: false })
    const migratedArrow = unpacked.project.objects.find((object) => object.type === 'arrow')
    expect(migratedArrow).toMatchObject({ visible: true, locked: false })
    expect(migratedArrow?.name).toBeUndefined()
  })
})
