#!/usr/bin/env node
/**
 * 启动本地 @tauri-apps/cli，并处理当前 Windows 环境的两个构建限制：
 *
 * 1. Rust 1.100 的 x86_64-pc-windows-gnu 目标要求现代 MinGW-w64
 *    （GCC >= 14.2、GNU Binutils >= 2.44）。工作区旧 MinGW 8.1 不能使用，
 *    因此把 RA2_MINGW_BIN 或常见 MSYS2 mingw64 bin 放到 PATH 最前面。
 * 2. 工程位于中文路径时，MinGW 的 dlltool / windres 无法处理部分路径参数。
 *    这里在纯英文短路径下创建一个指向工程根目录的 NTFS junction，
 *    并让 Tauri CLI 从该 ASCII 路径运行；文件本身仍位于原工程目录。
 *    可用 RA2_BUILD_JUNCTION 指定其它 ASCII junction 路径。
 */
import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const cli = path.join(root, 'node_modules', '@tauri-apps', 'cli', 'tauri.js')
if (!existsSync(cli)) {
  console.error('未找到 @tauri-apps/cli，请先在项目目录运行 npm install')
  process.exit(1)
}

const env = { ...process.env }

// --- 现代 MinGW-w64 ---------------------------------------------------------
const mingwCandidates = [
  env.RA2_MINGW_BIN,
  'E:\\msys64\\mingw64\\bin',
  'C:\\msys64\\mingw64\\bin',
  'C:\\msys2\\mingw64\\bin'
].filter(Boolean)
const mingwBin = mingwCandidates.find((directory) => existsSync(path.join(directory, 'gcc.exe')))
if (!mingwBin) {
  console.warn('[tauri] 未找到 MSYS2 mingw64 工具链，将使用当前 PATH 中的 gcc。需要 GCC >= 14.2、GNU Binutils >= 2.44。')
}

const cargoBinCandidates = [
  env.CARGO_HOME ? path.join(env.CARGO_HOME, 'bin') : '',
  path.join(os.homedir(), '.cargo', 'bin')
].filter(Boolean)
const cargoBin = cargoBinCandidates.find((directory) => existsSync(path.join(directory, 'cargo.exe')))
if (!cargoBin) {
  console.warn('[tauri] 未找到 Cargo（%USERPROFILE%\\.cargo\\bin）。请先安装 Rust 或把 Cargo 加到 PATH。')
}

const extraBins = [mingwBin, cargoBin].filter(Boolean)
if (extraBins.length > 0) {
  const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path') ?? 'PATH'
  env[pathKey] = [...extraBins, env[pathKey]].filter(Boolean).join(path.delimiter)
}

// --- ASCII 构建路径（中文路径下 dlltool / windres 的变通） -----------------
function canUseAsciiBridge(projectRoot) {
  return process.platform === 'win32' && /[^\x00-\x7F]/.test(projectRoot)
}

function junctionPointsTo(junction, target) {
  try {
    if (!lstatSync(junction).isSymbolicLink()) return false
    return realpathSync(junction).toLowerCase() === realpathSync(target).toLowerCase()
  } catch {
    return false
  }
}

function ensureAsciiBridge(projectRoot) {
  if (!canUseAsciiBridge(projectRoot)) return projectRoot
  if (env.RA2_BUILD_JUNCTION) {
    const custom = path.resolve(env.RA2_BUILD_JUNCTION)
    const existing = (() => {
      try {
        return lstatSync(custom)
      } catch {
        return null
      }
    })()
    if (existing) {
      if (junctionPointsTo(custom, projectRoot)) return custom
      throw new Error(`RA2_BUILD_JUNCTION 已存在，但没有指向当前工程：${custom}`)
    }
    symlinkSync(projectRoot, custom, 'junction')
    return custom
  }

  const hash = createHash('sha1').update(projectRoot.toLowerCase()).digest('hex').slice(0, 8)
  const name = `ra2cm-${hash}`
  const candidates = [
    path.join(path.parse(projectRoot).root, name),
    path.join(os.tmpdir(), name)
  ].filter((candidate) => !/[^\x00-\x7F]/.test(candidate))

  for (const candidate of candidates) {
    try {
      const existing = lstatSync(candidate)
      if (existing.isSymbolicLink()) {
        if (junctionPointsTo(candidate, projectRoot)) return candidate
        continue
      }
      continue
    } catch (error) {
      if (error && error.code === 'ENOENT') {
        try {
          symlinkSync(projectRoot, candidate, 'junction')
          return candidate
        } catch {
          // 当前候选目录不可写，尝试下一个
        }
      }
    }
  }

  console.warn('[tauri] 无法创建 ASCII 构建 junction；如果工程在中文路径下，MinGW 链接可能失败。')
  return projectRoot
}

const bridge = ensureAsciiBridge(root)
if (bridge !== root) {
  console.log(`[tauri] 工程位于非 ASCII 路径，使用 ASCII 构建 junction：${bridge}`)
  if (!env.CARGO_TARGET_DIR) {
    console.warn('[tauri] 未设置 CARGO_TARGET_DIR；默认目标目录仍可能被 Cargo 解析出中文路径，导致链接失败。请设置为短的纯英文目录，例如 E:\\rt\\ra2-modern。')
  }
}

// tauri-build 生成的 resource.rc 会写入图标的绝对路径；MinGW windres 读取
// UTF-8 的中文路径会失败。把图标复制到 ASCII 目录，并通过 --config 覆盖
// bundle.icon，可让资源编译和最终 exe 图标都正常。
const args = process.argv.slice(2)
const subcommand = args.find((arg) => !arg.startsWith('-'))
if (bridge !== root && (subcommand === 'build' || subcommand === 'dev')) {
  const stagingDir = `${bridge}-icons`
  try {
    mkdirSync(stagingDir, { recursive: true })
    const configSource = path.join(root, 'src-tauri', 'tauri.conf.json')
    const projectConfig = JSON.parse(readFileSync(configSource, 'utf8'))
    const iconList = Array.isArray(projectConfig?.bundle?.icon) ? projectConfig.bundle.icon : []
    const stagedIcons = []
    for (const icon of iconList) {
      if (typeof icon !== 'string') continue
      const source = path.isAbsolute(icon) ? icon : path.join(root, 'src-tauri', icon)
      if (!existsSync(source)) {
        console.warn(`[tauri] 找不到图标：${icon}`)
        continue
      }
      const destination = path.join(stagingDir, path.basename(icon))
      copyFileSync(source, destination)
      stagedIcons.push(destination)
    }
    if (stagedIcons.length > 0) {
      const overridePath = path.join(stagingDir, 'tauri.icon-override.json')
      writeFileSync(overridePath, JSON.stringify({ bundle: { icon: stagedIcons } }), 'utf8')
      args.push('--config', overridePath)
      console.log(`[tauri] 图标已复制到 ASCII staging 目录：${stagingDir}`)
    }
  } catch (error) {
    console.warn('[tauri] 无法准备 ASCII 图标 staging，windres 可能失败：', error instanceof Error ? error.message : error)
  }
}

// 若调用方显式设置了 CARGO_TARGET_DIR，保持不变（通常可复用已有构建缓存）。
const child = spawn(process.execPath, [cli, ...args], {
  cwd: bridge,
  env,
  stdio: 'inherit'
})
child.on('error', (error) => {
  console.error(error)
  process.exit(1)
})
child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal)
  else process.exit(code ?? 1)
})
