#!/usr/bin/env node
/**
 * 将工作区原始素材整理为应用使用的干净素材库，并生成 src-tauri/resources/assets.ini。
 *
 * 原则：
 *  - 不修改原始 asset/ 目录，只读复制所需文件；
 *  - 旧工具的蓝底/绿块不在复制阶段处理（应用运行时按 assets.ini 的 key 字段去底）；
 *  - 所有素材在 INI 中登记，新增/替换素材只需要改素材库和 INI，无需改代码。
 *
 * 用法：npm run assets
 */
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(here, '..')
const assetRoot = path.resolve(projectRoot, '..', 'asset')
const resourcesDir = path.join(projectRoot, 'src-tauri', 'resources')
const libraryDir = path.join(resourcesDir, 'library')

const unitLabels = JSON.parse(await readFile(path.join(here, 'data', 'unit-labels.json'), 'utf8'))

async function copyAsset(sourceRel, destRel) {
  const src = path.join(assetRoot, sourceRel)
  const dest = path.join(libraryDir, destRel)
  await mkdir(path.dirname(dest), { recursive: true })
  await cp(src, dest)
  return destRel
}

await rm(libraryDir, { recursive: true, force: true })
await mkdir(libraryDir, { recursive: true })

// ---------------------------------------------------------------------------
// 1. 复制素材
// ---------------------------------------------------------------------------
const baseMaps = [
  {
    id: 'world',
    name: '世界地图',
    src: '世界地图底图.png',
    dest: 'base/world.png',
    key: 'blue',
    wrap: true,
    tint: 'theme',
    description: '宽幅世界地图（1534×520）；去除蓝底后可左右循环相接'
  },
  {
    id: 'south',
    name: '南极',
    src: '世界地图_南极.png',
    dest: 'base/south.png',
    key: 'none',
    wrap: true,
    tint: 'theme',
    description: '南极洲底图（800×520，含透明区域）'
  },
  {
    id: 'north',
    name: '北极',
    src: '世界地图_北极圈.png',
    dest: 'base/north.png',
    key: 'none',
    wrap: true,
    tint: 'theme',
    description: '北极圈底图（800×520，底部含透明行）'
  }
]
for (const item of baseMaps) await copyAsset(item.src, item.dest)

// 固定图层 / 缓存好的主题层
const layers = [
  { id: 'border', name: '总边框', src: '总边框.png', dest: 'layers/border.png', key: 'none', tint: 'none', crop: 'full' },
  { id: 'decoration', name: '主题装饰', src: '紫色/装饰.png', dest: 'layers/decoration.png', key: 'none', tint: 'theme', crop: 'full' },
  { id: 'smallFrame', name: '小框边框', src: '小框.png', dest: 'layers/small_frame.png', key: 'none', tint: 'none', crop: '39,38,232,166,4,4,4,4' },
  { id: 'bigFrame', name: '大框边框', src: '大框.png', dest: 'layers/big_frame.png', key: 'none', tint: 'none', crop: '293,289,347,52,5,6,5,5' },
  { id: 'bigShadow', name: '大框阴影', src: '紫色/大框阴影.png', dest: 'layers/big_shadow.png', key: 'none', tint: 'theme', crop: '286,282,364,66,0,0,0,0' },
  { id: 'previewFrame', name: '预览图边框', src: '紫色/预览框.png', dest: 'layers/preview_frame.png', key: 'none', tint: 'theme', crop: '238,236,540,265,2,2,2,2' }
]
for (const item of layers) await copyAsset(item.src, item.dest)

// 箭头样式：通用箭头为整画布透明图，运行时裁剪到可见内容；旧箭头为蓝底素材，运行时去蓝底。
const arrows = []
await copyAsset('通用箭头.png', 'markers/arrow_generic.png')
arrows.push({ id: 'generic', name: '通用箭头', file: 'markers/arrow_generic.png', key: 'none', color: '#0888d8', trim: 'alpha' })

const rawArrows = [
  { id: 'arrow11', file: 'com_target_arrow11.png', dest: 'markers/arrow_11.png', name: '步兵攻击[↗]' },
  { id: 'arrow12', file: 'com_target_arrow12.png', dest: 'markers/arrow_12.png', name: '空投攻击[↗]' },
  { id: 'arrow13', file: 'com_target_arrow13.png', dest: 'markers/arrow_13.png', name: '战斗攻击[↗]' },
  { id: 'arrow14', file: 'com_target_arrow14.png', dest: 'markers/arrow_14.png', name: '海军攻击[↗]' },
  { id: 'arrow15', file: 'com_target_arrow15.PNG', dest: 'markers/arrow_15.png', name: '坦克攻击[↗]' }
]
for (const item of rawArrows) {
  await copyAsset(`箭头们/${item.file}`, item.dest)
  arrows.push({ ...item, file: item.dest, key: 'blue', color: '#f8f800', trim: 'none' })
}
await copyAsset('箭头们/star07_Chrnor.png', 'markers/arrow_star07.png')
arrows.push({ id: 'star07', name: '超时空攻击（star07）', file: 'markers/arrow_star07.png', key: 'blue', color: '#f8f800', trim: 'none' })
await copyAsset('箭头们/com_target_air_strike.png', 'markers/arrow_air_strike.png')
arrows.push({ id: 'airStrike', name: '空中打击', file: 'markers/arrow_air_strike.png', key: 'blue', color: '#f8f800', trim: 'none' })

// 防御盾牌样式
const shields = []
await copyAsset('通用防御.png', 'markers/shield_generic.png')
shields.push({ id: 'generic', name: '通用防御', file: 'markers/shield_generic.png', key: 'none', color: '#30b0fc', trim: 'alpha' })
const rawShields = [
  { id: 'shield1', file: 'com_target_shield1.png', dest: 'markers/shield_1.png', name: '海军' },
  { id: 'shield2', file: 'com_target_shield2.PNG', dest: 'markers/shield_2.png', name: '防御' },
  { id: 'shield3', file: 'com_target_shield3.PNG', dest: 'markers/shield_3.png', name: '装甲' },
  { id: 'shield4', file: 'com_target_shield4.PNG', dest: 'markers/shield_4.png', name: '重要人物' },
  { id: 'shield5', file: 'com_target_shield5.png', dest: 'markers/shield_5.png', name: '空盾' }
]
for (const item of rawShields) {
  await copyAsset(`盾牌/${item.file}`, item.dest)
  shields.push({ ...item, file: item.dest, key: 'blue', color: '#f8f800', trim: 'none' })
}

// 单位图标（76×60）与预览占位图
const unitFiles = {}
for (const [unitId, info] of Object.entries(unitLabels)) {
  const dest = `units/${info.side}/${info.file}`
  await copyAsset(`单位图标们/${info.sourceDir}/${info.file}`, dest)
  unitFiles[unitId] = { ...info, file: dest }
}

const previewPlaceholders = [
  { id: 'no_data_allied', name: 'No Data（盟军）', file: 'preview/no_data_allied.png', src: '单位图标们/盟军/all_nomissimage.png', side: 'allied' },
  { id: 'no_data_soviet', name: 'No Data（苏军）', file: 'preview/no_data_soviet.png', src: '单位图标们/苏军/sov_nomissimage.png', side: 'soviet' }
]
for (const item of previewPlaceholders) await copyAsset(item.src, item.file)

const themeEmblem = path.join(libraryDir, 'themes', 'emblem.png')
await mkdir(path.dirname(themeEmblem), { recursive: true })
await cp(path.join(assetRoot, '紫色', '阵营标识.png'), themeEmblem)

// ---------------------------------------------------------------------------
// 2. 生成 assets.ini
// ---------------------------------------------------------------------------
const lines = []
const comment = (text = '') => lines.push(text ? `; ${text}` : ';')
const section = (title) => {
  lines.push('', `[${title}]`)
}
const entry = (id, fields) => {
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined || value === null) continue
    lines.push(`${id}.${key}=${value}`)
  }
  lines.push('')
}

lines.push('; ============================================================================')
lines.push('; RA2 Cover Maker — 素材管理文件 (assets.ini)')
lines.push('; ============================================================================')
lines.push('; 本文件与 library/ 目录共同组成应用的内置素材库。')
lines.push('; 每个条目的写法是「ID.字段=值」，ID 在所属分组内唯一。')
lines.push('; 新增素材：把图片放进 library/ 对应目录 -> 复制一个条目改成新 ID/文件 -> 重启软件，')
lines.push('; 或在软件中点击“素材管理 → 重新加载素材”。')
lines.push('; key=blue 表示旧素材的纯蓝背景需要在运行时去除为透明；key=none 表示图片本身已有正确透明通道。')
lines.push('; tint=theme 表示该图层/底图会随盟军/苏军/尤里主题换色；tint=none 表示保持原色。')
lines.push('; crop=外框宽,外框高,源X,源Y,左边距,右边距,上边距,下边距（用于可从整画布素材中取出的可缩放框）。')
lines.push('; trim=alpha 表示按图片透明区域的包围盒自动裁剪成精灵。')
lines.push('; 修改本文件后建议重新启动软件以彻底刷新图片缓存。')
lines.push('; ============================================================================')

lines.push('', '[meta]', 'version=1', 'title=红色警戒2任务封面制作器素材库')
lines.push('description=所有条目均由 assets.ini 管理；原始素材目录 asset/ 不被修改。')

lines.push('', '[config]')
Object.entries({
  canvasWidth: 800,
  canvasHeight: 520,
  defaultTheme: 'none',
  unitPlaceholder: 'other_z_chronorein',
  previewPlaceholderAllied: 'no_data_allied',
  previewPlaceholderSoviet: 'no_data_soviet',
  unitIconWidth: 76,
  unitIconHeight: 60,
  unitDefaultPositions: '256,380;350,380;444,380',
  emblemDefaultPosition: '60,317',
  previewDefaultWidth: 234,
  previewDefaultHeight: 232,
  bigZoomDefault: 9,
  themeDefaultName: '无主题（灰色）'
}).forEach(([k, v]) => lines.push(`${k}=${v}`))

section('baseMaps')
comment('新建工程可选的起始底图。应用只读取 baseMaps 中登记的条目。')
lines.push('')
entry('world', {
  name: baseMaps[0].name,
  file: baseMaps[0].dest,
  key: baseMaps[0].key,
  wrap: 'true',
  tint: 'theme',
  description: baseMaps[0].description
})
entry('south', {
  name: baseMaps[1].name,
  file: baseMaps[1].dest,
  key: 'none',
  wrap: 'true',
  tint: 'theme',
  description: baseMaps[1].description
})
entry('north', {
  name: baseMaps[2].name,
  file: baseMaps[2].dest,
  key: 'none',
  wrap: 'true',
  tint: 'theme',
  description: baseMaps[2].description
})

section('themes')
comment('none 对应“无主题（灰色）”；其余三项为盟军/苏军/尤里。emblem 指向阵营标识文件（按主题色着色/去色）。')
lines.push('')
entry('none', {
  name: '无主题（灰色）',
  order: 0,
  background: '#777b82',
  accent: '#9aa0a8',
  mode: 'gray',
  emblem: 'themes/emblem.png'
})
entry('allied', {
  name: '盟军',
  order: 1,
  background: '#0c1545',
  accent: '#6150ff',
  mode: 'accent',
  emblem: 'themes/emblem.png'
})
entry('soviet', {
  name: '苏军',
  order: 2,
  background: '#350808',
  accent: '#ce0000',
  mode: 'accent',
  emblem: 'themes/emblem.png'
})
entry('yuri', {
  name: '尤里',
  order: 3,
  background: '#1b0925',
  accent: '#ce1efa',
  mode: 'accent',
  emblem: 'themes/emblem.png'
})

section('layers')
comment('固定层和可缩放框。crop 坐标以外框为基准；previewFrame 等边框内区会随尺寸缩放。')
lines.push('')
entry('border', { name: '总边框', file: 'layers/border.png', key: 'none', tint: 'none', mode: 'full' })
entry('decoration', { name: '主题装饰', file: 'layers/decoration.png', key: 'none', tint: 'theme', mode: 'full' })
entry('smallFrame', { name: '小框', file: 'layers/small_frame.png', key: 'none', tint: 'none', mode: 'frame', crop: '39,38,232,166,4,4,4,4' })
entry('bigFrame', { name: '大框', file: 'layers/big_frame.png', key: 'none', tint: 'none', mode: 'frame', crop: '293,289,347,52,5,6,5,5' })
entry('bigShadow', { name: '大框阴影', file: 'layers/big_shadow.png', key: 'none', tint: 'theme', mode: 'frame', crop: '286,282,364,66,0,0,0,0' })
entry('previewFrame', { name: '预览框', file: 'layers/preview_frame.png', key: 'none', tint: 'theme', mode: 'frame', crop: '238,236,540,265,2,2,2,2' })

section('arrows')
comment('箭头样式与默认颜色。color 是“恢复默认”的颜色，也是新箭头的初始颜色；每支箭头可单独改色。')
lines.push('')
for (const item of arrows) {
  entry(item.id, { name: item.name, file: item.file, key: item.key, color: item.color, trim: item.trim })
}

section('shields')
comment('防御盾牌样式与默认颜色。color 是“恢复默认”的颜色，也是新防御的初始颜色；每块防御可单独改色，不随地图主题变化。')
lines.push('')
for (const item of shields) {
  entry(item.id, { name: item.name, file: item.file, key: item.key, color: item.color, trim: item.trim })
}

section('units')
comment('单位图标库（76×60）。side 取 allied/soviet/yuri/other，用于图标选择器分组。')
lines.push('')
for (const [unitId, info] of Object.entries(unitFiles)) {
  entry(unitId, { name: info.name, file: info.file, side: info.side })
}

section('previewPlaceholders')
comment('预览图空槽位显示的占位图（234×232）。')
lines.push('')
for (const item of previewPlaceholders) {
  entry(item.id, { name: item.name, file: item.file, side: item.side })
}

lines.push('; ============================================================================')
lines.push('; 条目结束（脚本自动生成；如手工修改本文件，请保留分组和字段名）')
lines.push('; ============================================================================')

await writeFile(path.join(resourcesDir, 'assets.ini'), `${lines.join('\r\n')}\r\n`, 'utf8')

console.log(`素材库已生成：${path.relative(projectRoot, libraryDir)}`)
console.log(`基础底图 ${baseMaps.length}，图层 ${layers.length}，箭头 ${arrows.length}，盾牌 ${shields.length}，单位图标 ${Object.keys(unitFiles).length}`)
