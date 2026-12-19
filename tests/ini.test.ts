import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { AssetManifestError, parseAssetsIni } from '../src/shared/ini'

const iniPath = fileURLToPath(new URL('../src-tauri/resources/assets.ini', import.meta.url))
const libraryDir = fileURLToPath(new URL('../src-tauri/resources/library/', import.meta.url))

function loadManifest() {
  return parseAssetsIni(readFileSync(iniPath, 'utf8'))
}

describe('assets.ini 解析', () => {
  it('能解析项目内置素材清单', () => {
    const manifest = loadManifest()
    expect(manifest.meta.version).toBe('1')
    expect(manifest.config.canvasWidth).toBe(800)
    expect(manifest.config.canvasHeight).toBe(520)
    expect(manifest.config.unitIconWidth).toBe(76)
    expect(manifest.config.unitIconHeight).toBe(60)
    expect(manifest.config.unitDefaultPositions).toEqual([
      [256, 380],
      [350, 380],
      [444, 380]
    ])
    expect(Object.keys(manifest.baseMaps).sort()).toEqual(['north', 'south', 'world'])
    expect(manifest.themeList.map((theme) => theme.id)).toEqual(['none', 'allied', 'soviet', 'yuri'])
    expect(manifest.themes.none.mode).toBe('gray')
    expect(manifest.themes.allied.accent).toBe('#6150ff')
    expect(manifest.layers.bigFrame.crop).toEqual({
      outerW: 293,
      outerH: 289,
      srcX: 347,
      srcY: 52,
      left: 5,
      right: 6,
      top: 5,
      bottom: 5
    })
    expect(manifest.layers.previewFrame.crop?.left).toBe(2)
    expect(Object.keys(manifest.arrows)).toHaveLength(8)
    expect(Object.keys(manifest.shields)).toHaveLength(6)
    expect(Object.keys(manifest.units)).toHaveLength(100)
    expect(manifest.arrows.generic.color).toBe('#0888d8')
    expect(manifest.arrows.arrow11.color).toBe('#f8f800')
    expect(manifest.arrows.arrow11.key).toBe('blue')
    expect(manifest.shields.generic.color).toBe('#30b0fc')
    expect(manifest.shields.shield1.color).toBe('#f8f800')
    expect(manifest.units[manifest.config.unitPlaceholder]).toBeDefined()
    expect(manifest.previewPlaceholders[manifest.config.previewPlaceholderAllied]).toBeDefined()
  })

  it('清单里登记的每个素材文件都实际存在于 library/', () => {
    const manifest = loadManifest()
    const files = new Set<string>()
    for (const item of Object.values(manifest.baseMaps)) files.add(item.file)
    for (const item of Object.values(manifest.themes)) files.add(item.emblem)
    for (const item of Object.values(manifest.layers)) files.add(item.file)
    for (const item of Object.values(manifest.arrows)) files.add(item.file)
    for (const item of Object.values(manifest.shields)) files.add(item.file)
    for (const item of Object.values(manifest.units)) files.add(item.file)
    for (const item of Object.values(manifest.previewPlaceholders)) files.add(item.file)
    const missing = [...files].filter((file) => !existsSync(path.join(libraryDir, file)))
    expect(missing).toEqual([])
  })

  it('防御样式缺少 color 时回退到默认色，箭头仍必须配置 color', () => {
    const base = readFileSync(iniPath, 'utf8')
    const noShieldColor = base.replace(/^shield1\.color=.*$/m, '')
    expect(parseAssetsIni(noShieldColor).shields.shield1.color).toBe('#f8f800')
    const noArrowColor = base.replace(/^arrow11\.color=.*$/m, '')
    expect(() => parseAssetsIni(noArrowColor)).toThrow(/color/)
  })

  it('遇到未知节会给出带行号的错误', () => {
    const bad = `[meta]\nversion=1\ntitle=x\n\n[config]\ncanvasWidth=800\n[wat]\na.b=1\n`
    expect(() => parseAssetsIni(bad)).toThrow(AssetManifestError)
    expect(() => parseAssetsIni(bad)).toThrow(/未知的节/)
  })

  it('遇到缺失的 config 字段会报错', () => {
    const base = readFileSync(iniPath, 'utf8')
    const broken = base.replace(/^unitPlaceholder=.*$/m, '')
    expect(() => parseAssetsIni(broken)).toThrow(/unitPlaceholder/)
  })

  it('指向不存在主题的 defaultTheme 会被拒绝', () => {
    const base = readFileSync(iniPath, 'utf8')
    const broken = base.replace(/^defaultTheme=.*$/m, 'defaultTheme=missing')
    expect(() => parseAssetsIni(broken)).toThrow(/defaultTheme/)
  })
})
