import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { parseAssetsIni } from '../src/shared/ini'
import { buildConnectorSegments, coverSourceRect, getBigInnerRect, positiveModulo } from '../src/shared/geometry'
import {
  DEFAULT_OBJECT_Z,
  applyThemeChoice,
  createBuiltinProject,
  createCustomProject,
  isObjectLocked,
  isObjectVisible,
  makeArrow,
  makeBigBoxForSmall,
  makeShield,
  makeSmallBoxAt,
  normalizeProject,
  objectZ,
  sortObjectsByDisplayPriority,
  suggestedOutputBaseName,
  validateOutputBaseName
} from '../src/shared/project'
import type { Project, ProjectObject } from '../src/shared/types'

const iniPath = fileURLToPath(new URL('../src-tauri/resources/assets.ini', import.meta.url))
const manifest = parseAssetsIni(readFileSync(iniPath, 'utf8'))

describe('工程默认值与主题', () => {
  it('新建内置底图工程时使用灰色无主题、空对象并带固定层', () => {
    const project = createBuiltinProject(manifest, 'world')
    expect(project.themeId).toBe('none')
    expect(project.borderVisible).toBe(true)
    expect(project.decorationVisible).toBe(true)
    expect(project.objects).toEqual([])
    expect(project.baseMap).toMatchObject({ source: 'world', offsetX: 0, offsetY: 0, scale: 1, wrap: true })
    expect(project.outputBaseName).toBe('ls800a01')
  })

  it('自定义底图默认等比铺满 800×520 并居中', () => {
    const project = createCustomProject(manifest, 'user:abc', 1600, 800)
    expect(project.baseMap.source).toBe('custom')
    expect(project.baseMap.wrap).toBe(false)
    // cover scale = max(800/1600, 520/800) = 0.65；缩放后 1040×520，水平居中 -120
    expect(project.baseMap.scale).toBe(0.65)
    expect(project.baseMap.offsetX).toBe(-120)
    expect(project.baseMap.offsetY).toBe(0)
    const cover = coverSourceRect(1600, 800, 800, 520)
    expect(cover.y).toBe(0)
    expect(cover.h).toBe(800)
    expect(cover.w).toBeCloseTo(1230.769230769231)
    expect(cover.x).toBeCloseTo(184.61538461538453)
  })

  it('应用盟军主题时添加 1 个阵营图标和 3 个单位占位图标', () => {
    const base = createBuiltinProject(manifest, 'world')
    const next = applyThemeChoice(base, manifest, { themeId: 'allied', addEmblem: true, addUnits: true })
    expect(next.themeId).toBe('allied')
    expect(base.objects).toHaveLength(0) // 不修改旧状态（撤销依赖）
    const emblems = next.objects.filter((object) => object.type === 'factionIcon')
    const units = next.objects.filter((object) => object.type === 'unitIcon')
    expect(emblems).toHaveLength(1)
    expect(units).toHaveLength(3)
    expect(units.map((unit) => [unit.x, unit.y])).toEqual(manifest.config.unitDefaultPositions.slice(0, 3))
    expect(emblems[0]).toMatchObject({ themeManaged: true, x: 60, y: 317 })
  })

  it('重复应用主题不会重复添加图标和单位；切换主题更新自动标识', () => {
    let project = createBuiltinProject(manifest, 'world')
    project = applyThemeChoice(project, manifest, { themeId: 'allied', addEmblem: true, addUnits: true })
    project = applyThemeChoice(project, manifest, { themeId: 'soviet', addEmblem: true, addUnits: true })
    expect(project.objects.filter((object) => object.type === 'factionIcon')).toHaveLength(1)
    expect(project.objects.filter((object) => object.type === 'unitIcon')).toHaveLength(3)
    const emblem = project.objects.find((object) => object.type === 'factionIcon')
    expect(emblem && emblem.type === 'factionIcon' ? emblem.imageRef : '').toContain('themes/emblem.png')
    // 取消勾选不添加、不删除
    project = applyThemeChoice(project, manifest, { themeId: 'yuri', addEmblem: false, addUnits: false })
    expect(project.objects.filter((object) => object.type === 'factionIcon')).toHaveLength(1)
    expect(project.objects.filter((object) => object.type === 'unitIcon')).toHaveLength(3)
  })

  it('改为灰色主题时不会添加主题对象', () => {
    const project = applyThemeChoice(createBuiltinProject(manifest, 'world'), manifest, {
      themeId: 'none',
      addEmblem: true,
      addUnits: true
    })
    expect(project.themeId).toBe('none')
    expect(project.objects).toHaveLength(0)
  })

  it('建议的导出基名跟随阵营字母', () => {
    expect(suggestedOutputBaseName('allied', 1)).toBe('ls800a01')
    expect(suggestedOutputBaseName('soviet', 12)).toBe('ls800s12')
    expect(suggestedOutputBaseName('yuri', 2)).toBe('ls800y02')
  })

  it('新建防御对象继承样式默认颜色', () => {
    const shield = makeShield(manifest, 'shield-1', 'shield1', 10, 20)
    expect(shield).toMatchObject({ type: 'shield', styleId: 'shield1', color: '#f8f800', visible: true, locked: false })
    expect(makeShield(manifest, 'shield-2', 'generic', 0, 0).color).toBe('#30b0fc')
  })

  it('校验输出基名', () => {
    expect(validateOutputBaseName('ls800a01')).toBeNull()
    expect(validateOutputBaseName('')).toMatch(/不能为空/)
    expect(validateOutputBaseName('a/b')).toMatch(/不能包含/)
    expect(validateOutputBaseName('CON')).toMatch(/保留设备名/)
    expect(validateOutputBaseName('name.')).toMatch(/不能以点或空格结尾/)
  })
})

describe('镜头几何与底图循环', () => {
  it('新建大框默认框内区 = 小框内部宽高 × 放大倍数，并保持中心不动', () => {
    const small = makeSmallBoxAt('smallBox-1', 100, 100)
    const big = makeBigBoxForSmall(manifest, 'bigBox-1', small, 500, 250, 9)
    expect(big.w).toBeCloseTo(small.w * 9)
    expect(big.h).toBeCloseTo(small.h * 9)
    const inner = getBigInnerRect(big)
    expect(inner.w).toBeCloseTo(small.w * 9)
    expect(inner.h).toBeCloseTo(small.h * 9)
    expect(inner.x + inner.w / 2).toBeCloseTo(500)
    expect(inner.y + inner.h / 2).toBeCloseTo(250)
  })

  it('框体大小与放大倍数相互独立：改缩放/小框不改变框体，改框体不改变缩放', () => {
    const small = makeSmallBoxAt('smallBox-1', 100, 100)
    const big = makeBigBoxForSmall(manifest, 'bigBox-1', small, 500, 250, 9)
    const resizedFrame = { ...big, w: 420, h: 360 }
    expect(getBigInnerRect(resizedFrame)).toMatchObject({ w: 420, h: 360 })
    expect(resizedFrame.zoom).toBe(9)

    const zoomed = { ...resizedFrame, zoom: 18 }
    expect(getBigInnerRect(zoomed)).toEqual(getBigInnerRect(resizedFrame))
    const movedSmall = { ...small, w: 60, h: 40 }
    expect(getBigInnerRect(zoomed).w).toBe(420)
    expect(movedSmall).not.toBe(small)
  })

  it('旧版大框没有独立框体尺寸时按当时的小框×缩放迁移，并补齐对象元数据', () => {
    const small = makeSmallBoxAt('smallBox-1', 100, 100)
    const big = makeBigBoxForSmall(manifest, 'bigBox-1', small, 500, 250, 9)
    const legacyObjects = [small, big].map((object) => {
      const copy = { ...object } as Record<string, unknown>
      delete copy.visible
      delete copy.locked
      delete copy.z
      if (copy.type === 'bigBox') {
        delete copy.w
        delete copy.h
      }
      return copy as unknown as ProjectObject
    })
    const legacy: Project = { ...createBuiltinProject(manifest, 'world'), objects: legacyObjects }
    const normalized = normalizeProject(legacy)
    const normalizedSmall = normalized.objects.find((object) => object.type === 'smallBox')
    const normalizedBig = normalized.objects.find((object) => object.type === 'bigBox')
    expect(normalizedSmall).toMatchObject({ visible: true, locked: false, z: DEFAULT_OBJECT_Z.smallBox })
    expect(normalizedBig).toMatchObject({ visible: true, locked: false, z: DEFAULT_OBJECT_Z.bigBox })
    if (normalizedBig?.type === 'bigBox') {
      expect(normalizedBig.w).toBeCloseTo(normalizedSmall?.type === 'smallBox' ? normalizedSmall.w * 9 : 0)
      expect(normalizedBig.h).toBeCloseTo(normalizedSmall?.type === 'smallBox' ? normalizedSmall.h * 9 : 0)
    }
  })

  it('连线自动连接两框相互面对一侧的上下角', () => {
    const a = { x: 232, y: 166, w: 39, h: 38 }
    const b = { x: 500, y: 100, w: 200, h: 190 }
    const segments = buildConnectorSegments(a, b)
    expect(segments).toHaveLength(2)
    // 大框在小框右侧：线应从小框右边出发，落在大框左边
    expect(segments.every(([p, q]) => p.x === a.x + a.w && q.x === b.x)).toBe(true)
    expect(segments[0][0].y).toBe(a.y)
    expect(segments[0][1].y).toBe(b.y)
    expect(segments[1][0].y).toBe(a.y + a.h)
    expect(segments[1][1].y).toBe(b.y + b.h)
  })

  it('横向循环的偏移量使用正模运算', () => {
    expect(positiveModulo(-10, 1534)).toBe(1524)
    expect(positiveModulo(1534, 1534)).toBe(0)
    expect(positiveModulo(2000, 1534)).toBe(466)
  })
})

describe('对象显示属性、锁定与显示权重', () => {
  it('显示权重从小到大排序，权重相同的按创建顺序（后者在上）', () => {
    const styleId = Object.keys(manifest.arrows)[0]
    const a = { ...makeArrow(manifest, 'arrow-1', styleId, 0, 0), z: 600 }
    const b = { ...makeArrow(manifest, 'arrow-2', styleId, 0, 0), z: 100 }
    const c = { ...makeArrow(manifest, 'arrow-3', styleId, 0, 0), z: 600 }
    const sorted = sortObjectsByDisplayPriority([a, b, c])
    expect(sorted.map((object) => object.id)).toEqual(['arrow-2', 'arrow-1', 'arrow-3'])
    expect(objectZ(a)).toBe(600)
    expect(objectZ({ type: 'unitIcon', z: undefined })).toBe(DEFAULT_OBJECT_Z.unitIcon)
  })

  it('缺省可见/锁定字段按显示、未锁定处理；显式字段可覆盖', () => {
    const styleId = Object.keys(manifest.arrows)[0]
    const arrow = makeArrow(manifest, 'arrow-1', styleId, 0, 0)
    expect(isObjectVisible(arrow)).toBe(true)
    expect(isObjectLocked(arrow)).toBe(false)
    expect(isObjectVisible({ ...arrow, visible: false })).toBe(false)
    expect(isObjectLocked({ ...arrow, locked: true })).toBe(true)
  })

  it('锁定由主题管理的图标后，切换主题不会覆盖其图片', () => {
    const customManifest = {
      ...manifest,
      themes: {
        ...manifest.themes,
        allied: { ...manifest.themes.allied, emblem: 'themes/a.png' },
        soviet: { ...manifest.themes.soviet, emblem: 'themes/b.png' }
      }
    }
    let project = applyThemeChoice(createBuiltinProject(manifest, 'world'), customManifest, {
      themeId: 'allied',
      addEmblem: true,
      addUnits: false
    })
    const emblem = project.objects.find((object) => object.type === 'factionIcon')
    expect(emblem?.type === 'factionIcon' ? emblem.imageRef : '').toBe('res:themes/a.png')
    project = {
      ...project,
      objects: project.objects.map((object) => (object.id === emblem?.id ? { ...object, locked: true } : object))
    }
    project = applyThemeChoice(project, customManifest, { themeId: 'soviet', addEmblem: true, addUnits: false })
    const lockedEmblem = project.objects.find((object) => object.type === 'factionIcon')
    expect(lockedEmblem?.type === 'factionIcon' ? lockedEmblem.imageRef : '').toBe('res:themes/a.png')
  })
})
