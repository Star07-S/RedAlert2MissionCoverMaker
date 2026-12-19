import { DEFAULT_MARKER_COLOR } from './types'
import type {
  AssetConfig,
  AssetManifest,
  BaseMapDef,
  ChromaKey,
  FrameCrop,
  LayerDef,
  MarkerStyleDef,
  PreviewPlaceholderDef,
  ThemeDef,
  ThemeMode,
  TintMode,
  UnitDef,
  UnitSide
} from './types'

export class AssetManifestError extends Error {
  readonly line?: number

  constructor(message: string, line?: number) {
    super(line ? `${message}（第 ${line} 行）` : message)
    this.name = 'AssetManifestError'
    this.line = line
  }
}

type GroupSection = 'baseMaps' | 'themes' | 'layers' | 'arrows' | 'shields' | 'units' | 'previewPlaceholders'
type PlainSection = 'meta' | 'config'

const GROUP_SECTIONS: GroupSection[] = ['baseMaps', 'themes', 'layers', 'arrows', 'shields', 'units', 'previewPlaceholders']
const PLAIN_SECTIONS: PlainSection[] = ['meta', 'config']

const FIELD_RULES: Record<GroupSection, Set<string>> = {
  baseMaps: new Set(['name', 'file', 'key', 'wrap', 'tint', 'description']),
  themes: new Set(['name', 'order', 'background', 'accent', 'mode', 'emblem', 'trim']),
  layers: new Set(['name', 'file', 'key', 'tint', 'mode', 'crop', 'trim']),
  arrows: new Set(['name', 'file', 'key', 'color', 'trim']),
  shields: new Set(['name', 'file', 'key', 'color', 'trim']),
  units: new Set(['name', 'file', 'side']),
  previewPlaceholders: new Set(['name', 'file', 'side'])
}

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/
const SAFE_ID = /^[A-Za-z0-9_]+$/
const SAFE_FIELD = /^[A-Za-z0-9_]+$/

interface GroupEntry {
  value: string
  line: number
}

function fail(message: string, line?: number): never {
  throw new AssetManifestError(message, line)
}

function parseBool(value: string, where: string, line: number): boolean {
  if (value === 'true') return true
  if (value === 'false') return false
  fail(`${where} 必须是 true 或 false`, line)
}

function parseNumber(value: string, where: string, line: number): number {
  const n = Number(value)
  if (!Number.isFinite(n)) fail(`${where} 必须是数字`, line)
  return n
}

function parseInteger(value: string, where: string, line: number): number {
  const n = parseNumber(value, where, line)
  if (!Number.isInteger(n)) fail(`${where} 必须是整数`, line)
  return n
}

function parseColor(value: string, where: string, line: number): string {
  if (!HEX_COLOR.test(value)) fail(`${where} 必须是 #RRGGBB 颜色`, line)
  return value.toLowerCase()
}

function parseKey(value: string, where: string, line: number): ChromaKey {
  if (value === 'none' || value === 'blue') return value
  fail(`${where} 只能是 none 或 blue`, line)
}

function parseTint(value: string, where: string, line: number): TintMode {
  if (value === 'none' || value === 'theme') return value
  fail(`${where} 只能是 none 或 theme`, line)
}

function parseTrim(value: string, where: string, line: number): boolean {
  if (value === 'none') return false
  if (value === 'alpha') return true
  fail(`${where} 只能是 none 或 alpha`, line)
}

function parseSide(value: string, where: string, line: number): UnitSide {
  if (value === 'allied' || value === 'soviet' || value === 'yuri' || value === 'other') return value
  fail(`${where} 只能是 allied / soviet / yuri / other`, line)
}

function parseCsvNumbers(value: string, count: number, where: string, line: number): number[] {
  const parts = value.split(',').map((s) => s.trim())
  if (parts.length !== count) fail(`${where} 需要 ${count} 个数字`, line)
  return parts.map((part, i) => parseNumber(part, `${where}[${i}]`, line))
}

function parseCrop(value: string, where: string, line: number): FrameCrop {
  const nums = parseCsvNumbers(value, 8, where, line)
  return {
    outerW: nums[0],
    outerH: nums[1],
    srcX: nums[2],
    srcY: nums[3],
    left: nums[4],
    right: nums[5],
    top: nums[6],
    bottom: nums[7]
  }
}

function validateRelativeFile(value: string, where: string, line: number): void {
  if (!value) fail(`${where} 不能为空`, line)
  if (/^[A-Za-z]:/.test(value) || value.startsWith('/') || value.startsWith('\\')) {
    fail(`${where} 必须是素材库内的相对路径`, line)
  }
  if (value.split(/[\\/]/).some((part) => part === '..')) {
    fail(`${where} 不允许包含 ..`, line)
  }
}

function requireField(
  fields: Record<string, GroupEntry>,
  field: string,
  where: string,
  idLine: number
): GroupEntry {
  const entry = fields[field]
  if (!entry) fail(`${where}.${field} 缺失`, idLine)
  return entry
}

function parseAssetsIni(text: string): AssetManifest {
  const source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const lines = source.split('\n')

  const plain: Record<PlainSection, Record<string, GroupEntry>> = {
    meta: {},
    config: {}
  }
  const groups: Record<GroupSection, Record<string, Record<string, GroupEntry>>> = {
    baseMaps: {},
    themes: {},
    layers: {},
    arrows: {},
    shields: {},
    units: {},
    previewPlaceholders: {}
  }
  const groupIdLine: Record<GroupSection, Record<string, number>> = {
    baseMaps: {},
    themes: {},
    layers: {},
    arrows: {},
    shields: {},
    units: {},
    previewPlaceholders: {}
  }
  const seenSections = new Set<string>()
  let current: { kind: 'plain'; name: PlainSection } | { kind: 'group'; name: GroupSection } | null = null

  for (let i = 0; i < lines.length; i += 1) {
    const lineNo = i + 1
    const raw = lines[i]
    const line = raw.trim()
    if (!line || line.startsWith(';') || line.startsWith('#')) continue

    if (line.startsWith('[')) {
      if (!line.endsWith(']')) fail('节标题缺少右方括号', lineNo)
      const section = line.slice(1, -1).trim()
      if ((PLAIN_SECTIONS as string[]).includes(section)) {
        current = { kind: 'plain', name: section as PlainSection }
      } else if ((GROUP_SECTIONS as string[]).includes(section)) {
        current = { kind: 'group', name: section as GroupSection }
      } else {
        fail(`未知的节 [${section}]`, lineNo)
      }
      if (seenSections.has(section)) fail(`节 [${section}] 重复出现`, lineNo)
      seenSections.add(section)
      continue
    }

    if (!current) fail('条目必须位于某个 [节] 之下', lineNo)
    const eq = line.indexOf('=')
    if (eq < 0) fail('条目缺少 =', lineNo)
    const key = line.slice(0, eq).trim()
    const value = line.slice(eq + 1).trim()
    if (!key) fail('键不能为空', lineNo)

    if (current.kind === 'plain') {
      if (plain[current.name][key]) fail(`[${current.name}] 中键 ${key} 重复`, lineNo)
      plain[current.name][key] = { value, line: lineNo }
      continue
    }

    const dot = key.indexOf('.')
    if (dot <= 0 || dot === key.length - 1) fail(`键 ${key} 必须写成 ID.字段 的形式`, lineNo)
    const id = key.slice(0, dot)
    const field = key.slice(dot + 1)
    if (!SAFE_ID.test(id)) fail(`ID "${id}" 只能包含字母、数字、下划线`, lineNo)
    if (!SAFE_FIELD.test(field)) fail(`字段 "${field}" 只能包含字母、数字、下划线`, lineNo)
    if (!FIELD_RULES[current.name].has(field)) {
      fail(`[${current.name}] 不支持字段 "${field}"`, lineNo)
    }
    const bucket = groups[current.name]
    if (!bucket[id]) {
      bucket[id] = {}
      groupIdLine[current.name][id] = lineNo
    }
    if (bucket[id][field]) fail(`${current.name}.${id}.${field} 重复`, lineNo)
    bucket[id][field] = { value, line: lineNo }
  }

  for (const name of ['meta', 'config', ...GROUP_SECTIONS] as const) {
    if (!seenSections.has(name)) fail(`缺少节 [${name}]`)
  }

  // ---------------------------------------------------------------------
  // meta / config
  // ---------------------------------------------------------------------
  const metaVersion = plain.meta.version?.value
  const metaTitle = plain.meta.title?.value
  if (!metaVersion) fail('[meta] 缺少 version')
  if (!metaTitle) fail('[meta] 缺少 title')
  const meta = {
    version: metaVersion,
    title: metaTitle,
    description: plain.meta.description?.value
  }

  const configValues = plain.config
  const configLine = (field: string): GroupEntry => {
    const entry = configValues[field]
    if (!entry) fail(`[config] 缺少 ${field}`)
    return entry
  }
  const config: AssetConfig = {
    canvasWidth: parseInteger(configLine('canvasWidth').value, 'config.canvasWidth', configLine('canvasWidth').line),
    canvasHeight: parseInteger(configLine('canvasHeight').value, 'config.canvasHeight', configLine('canvasHeight').line),
    defaultTheme: configLine('defaultTheme').value,
    unitPlaceholder: configLine('unitPlaceholder').value,
    previewPlaceholderAllied: configLine('previewPlaceholderAllied').value,
    previewPlaceholderSoviet: configLine('previewPlaceholderSoviet').value,
    unitIconWidth: parseInteger(configLine('unitIconWidth').value, 'config.unitIconWidth', configLine('unitIconWidth').line),
    unitIconHeight: parseInteger(configLine('unitIconHeight').value, 'config.unitIconHeight', configLine('unitIconHeight').line),
    unitDefaultPositions: configLine('unitDefaultPositions').value
      .split(';')
      .filter((part) => part.trim().length > 0)
      .map((part, index) => {
        const nums = parseCsvNumbers(part, 2, `config.unitDefaultPositions[${index}]`, configLine('unitDefaultPositions').line)
        return [nums[0], nums[1]] as [number, number]
      }),
    emblemDefaultPosition: (() => {
      const nums = parseCsvNumbers(
        configLine('emblemDefaultPosition').value,
        2,
        'config.emblemDefaultPosition',
        configLine('emblemDefaultPosition').line
      )
      return [nums[0], nums[1]] as [number, number]
    })(),
    previewDefaultWidth: parseInteger(configLine('previewDefaultWidth').value, 'config.previewDefaultWidth', configLine('previewDefaultWidth').line),
    previewDefaultHeight: parseInteger(
      configLine('previewDefaultHeight').value,
      'config.previewDefaultHeight',
      configLine('previewDefaultHeight').line
    ),
    bigZoomDefault: parseNumber(configLine('bigZoomDefault').value, 'config.bigZoomDefault', configLine('bigZoomDefault').line)
  }

  if (config.unitDefaultPositions.length === 0) {
    fail('config.unitDefaultPositions 至少需要一个坐标', configLine('unitDefaultPositions').line)
  }

  // ---------------------------------------------------------------------
  // baseMaps
  // ---------------------------------------------------------------------
  const baseMaps: Record<string, BaseMapDef> = {}
  for (const [id, fields] of Object.entries(groups.baseMaps)) {
    const line = groupIdLine.baseMaps[id]
    const who = `baseMaps.${id}`
    const name = requireField(fields, 'name', who, line).value
    const file = requireField(fields, 'file', who, line).value
    validateRelativeFile(file, `${who}.file`, fields.file.line)
    baseMaps[id] = {
      id,
      name,
      file,
      key: parseKey(requireField(fields, 'key', who, line).value, `${who}.key`, fields.key.line),
      wrap: fields.wrap ? parseBool(fields.wrap.value, `${who}.wrap`, fields.wrap.line) : true,
      tint: parseTint(requireField(fields, 'tint', who, line).value, `${who}.tint`, fields.tint.line),
      description: fields.description?.value
    }
  }
  for (const required of ['world', 'south', 'north']) {
    if (!baseMaps[required]) fail(`baseMaps 缺少必需的底图条目 ${required}`)
  }

  // ---------------------------------------------------------------------
  // themes
  // ---------------------------------------------------------------------
  const themes: Record<string, ThemeDef> = {}
  const themeLine: Record<string, number> = {}
  for (const [id, fields] of Object.entries(groups.themes)) {
    const line = groupIdLine.themes[id]
    const who = `themes.${id}`
    const modeRaw = requireField(fields, 'mode', who, line).value
    if (modeRaw !== 'gray' && modeRaw !== 'accent') {
      fail(`${who}.mode 只能是 gray 或 accent`, fields.mode.line)
    }
    const emblem = requireField(fields, 'emblem', who, line).value
    validateRelativeFile(emblem, `${who}.emblem`, fields.emblem.line)
    themes[id] = {
      id,
      name: requireField(fields, 'name', who, line).value,
      order: parseNumber(requireField(fields, 'order', who, line).value, `${who}.order`, fields.order.line),
      background: parseColor(requireField(fields, 'background', who, line).value, `${who}.background`, fields.background.line),
      accent: parseColor(requireField(fields, 'accent', who, line).value, `${who}.accent`, fields.accent.line),
      mode: modeRaw as ThemeMode,
      emblem
    }
    themeLine[id] = line
  }
  const themeList = Object.values(themes).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
  if (themeList.length === 0) fail('themes 至少需要一个主题')
  if (!themes[config.defaultTheme]) fail(`config.defaultTheme = "${config.defaultTheme}" 不存在于 themes`, configLine('defaultTheme').line)

  // ---------------------------------------------------------------------
  // layers
  // ---------------------------------------------------------------------
  const layers: Record<string, LayerDef> = {}
  for (const [id, fields] of Object.entries(groups.layers)) {
    const line = groupIdLine.layers[id]
    const who = `layers.${id}`
    const name = requireField(fields, 'name', who, line).value
    const file = requireField(fields, 'file', who, line).value
    validateRelativeFile(file, `${who}.file`, fields.file.line)
    const modeRaw = requireField(fields, 'mode', who, line).value
    if (modeRaw !== 'full' && modeRaw !== 'frame' && modeRaw !== 'sprite') {
      fail(`${who}.mode 只能是 full / frame / sprite`, fields.mode.line)
    }
    let crop: FrameCrop | undefined
    if (fields.crop) crop = parseCrop(fields.crop.value, `${who}.crop`, fields.crop.line)
    if (modeRaw === 'frame' && !crop) fail(`${who} 是 frame，必须有 crop 字段`, line)
    layers[id] = {
      id,
      name,
      file,
      key: fields.key ? parseKey(fields.key.value, `${who}.key`, fields.key.line) : 'none',
      tint: parseTint(requireField(fields, 'tint', who, line).value, `${who}.tint`, fields.tint.line),
      mode: modeRaw,
      crop,
      trimAlpha: fields.trim ? parseTrim(fields.trim.value, `${who}.trim`, fields.trim.line) : false
    }
  }
  for (const required of ['border', 'decoration', 'smallFrame', 'bigFrame', 'previewFrame']) {
    if (!layers[required]) fail(`layers 缺少必需的图层条目 ${required}`)
  }

  // ---------------------------------------------------------------------
  // markers
  // ---------------------------------------------------------------------
  function parseMarkerGroup(groupName: 'arrows' | 'shields', requireColor: boolean): Record<string, MarkerStyleDef> {
    const result: Record<string, MarkerStyleDef> = {}
    for (const [id, fields] of Object.entries(groups[groupName])) {
      const line = groupIdLine[groupName][id]
      const who = `${groupName}.${id}`
      const name = requireField(fields, 'name', who, line).value
      const file = requireField(fields, 'file', who, line).value
      validateRelativeFile(file, `${who}.file`, fields.file.line)
      const colorEntry = fields.color
      if (requireColor && !colorEntry) fail(`${who}.color 缺失`, line)
      const color = colorEntry
        ? parseColor(colorEntry.value, `${who}.color`, colorEntry.line)
        : requireColor
          ? undefined
          : DEFAULT_MARKER_COLOR
      result[id] = {
        id,
        name,
        file,
        key: fields.key ? parseKey(fields.key.value, `${who}.key`, fields.key.line) : 'none',
        color,
        trimAlpha: fields.trim ? parseTrim(fields.trim.value, `${who}.trim`, fields.trim.line) : false
      }
    }
    if (Object.keys(result).length === 0) fail(`[${groupName}] 至少需要一个样式`)
    return result
  }
  const arrows = parseMarkerGroup('arrows', true)
  const shields = parseMarkerGroup('shields', false)

  // ---------------------------------------------------------------------
  // units / preview placeholders
  // ---------------------------------------------------------------------
  function parseUnitLike(groupName: 'units' | 'previewPlaceholders'): Record<string, UnitDef | PreviewPlaceholderDef> {
    const result: Record<string, UnitDef> = {}
    for (const [id, fields] of Object.entries(groups[groupName])) {
      const line = groupIdLine[groupName][id]
      const who = `${groupName}.${id}`
      const name = requireField(fields, 'name', who, line).value
      const file = requireField(fields, 'file', who, line).value
      validateRelativeFile(file, `${who}.file`, fields.file.line)
      result[id] = {
        id,
        name,
        file,
        side: parseSide(requireField(fields, 'side', who, line).value, `${who}.side`, fields.side.line)
      }
    }
    return result
  }
  const units = parseUnitLike('units') as Record<string, UnitDef>
  const previewPlaceholders = parseUnitLike('previewPlaceholders') as Record<string, PreviewPlaceholderDef>
  if (Object.keys(units).length === 0) fail('[units] 至少需要一个单位图标')
  if (!units[config.unitPlaceholder]) {
    fail(`config.unitPlaceholder = "${config.unitPlaceholder}" 不存在于 units`, configLine('unitPlaceholder').line)
  }
  if (!previewPlaceholders[config.previewPlaceholderAllied]) {
    fail(
      `config.previewPlaceholderAllied = "${config.previewPlaceholderAllied}" 不存在于 previewPlaceholders`,
      configLine('previewPlaceholderAllied').line
    )
  }
  if (!previewPlaceholders[config.previewPlaceholderSoviet]) {
    fail(
      `config.previewPlaceholderSoviet = "${config.previewPlaceholderSoviet}" 不存在于 previewPlaceholders`,
      configLine('previewPlaceholderSoviet').line
    )
  }

  return {
    meta,
    config,
    baseMaps,
    themes,
    themeList,
    layers,
    arrows,
    shields,
    units,
    previewPlaceholders
  }
}

export { parseAssetsIni }
export { HEX_COLOR }
