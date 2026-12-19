import { invoke } from '@tauri-apps/api/core'
import { desktopDir, documentDir, pictureDir } from '@tauri-apps/api/path'
import { open, save } from '@tauri-apps/plugin-dialog'
import { openPath, revealItemInDir } from '@tauri-apps/plugin-opener'
import type { AssetResourceInfo, ExportFileInput, PathName, Ra2Api, WriteExportResult } from '@shared/api'

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk))
  }
  return btoa(binary)
}

function base64ToBytes(text: string): Uint8Array {
  const binary = atob(text)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return bytes
}

function firstDialogPath(value: string | string[] | null): string | null {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value[0] ?? null
  return null
}

function joinWindowsPath(directory: string, name: string): string {
  if (directory.endsWith('\\') || directory.endsWith('/')) return `${directory}${name}`
  return `${directory}\\${name}`
}

async function getDocumentsDirectory(): Promise<string> {
  try {
    return await documentDir()
  } catch {
    return ''
  }
}

async function pathFor(name: PathName['name']): Promise<string> {
  if (name === 'documents') return documentDir()
  if (name === 'desktop') return desktopDir()
  if (name === 'pictures') return pictureDir()
  throw new Error('不支持的路径名称')
}

let cachedResourcesDir: string | null = null

/**
 * Tauri 前端适配层：保持与旧 Electron preload 暴露的 window.ra2 相同的 API，
 * 让已有 React 界面与共享逻辑无需改动即可运行在 Tauri/WebView2 中。
 */
const tauriApi: Ra2Api = {
  async getAssetManifest() {
    const info = await invoke<AssetResourceInfo>('get_asset_manifest')
    cachedResourcesDir = info.resourcesDir
    return info
  },

  readAsset(relativePath) {
    return invoke<string>('read_asset', { relativePath })
  },

  async openLibraryFolder() {
    let directory = cachedResourcesDir
    if (!directory) {
      const info = await invoke<AssetResourceInfo>('get_asset_manifest')
      directory = info.resourcesDir
      cachedResourcesDir = directory
    }
    await openPath(directory)
  },

  async chooseDirectory() {
    const selected = await open({
      title: '选择文件夹',
      defaultPath: (await getDocumentsDirectory()) || undefined,
      directory: true,
      multiple: false,
      canCreateDirectories: true
    })
    return firstDialogPath(selected)
  },

  async showSaveProjectDialog(currentPath) {
    const today = new Date().toISOString().slice(0, 10)
    const documents = await getDocumentsDirectory()
    const defaultPath =
      currentPath && currentPath.length > 0
        ? currentPath
        : joinWindowsPath(documents, `RA2任务封面-${today}.fmt`)
    const selected = await save({
      title: '保存 .fmt 工程',
      defaultPath: defaultPath || undefined,
      filters: [{ name: '任务封面工程 (*.fmt)', extensions: ['fmt'] }]
    })
    if (!selected) return null
    return selected.toLowerCase().endsWith('.fmt') ? selected : `${selected}.fmt`
  },

  async showOpenProjectDialog() {
    const selected = await open({
      title: '打开 .fmt 工程',
      defaultPath: (await getDocumentsDirectory()) || undefined,
      multiple: false,
      directory: false,
      filters: [{ name: '任务封面工程 (*.fmt)', extensions: ['fmt'] }]
    })
    return firstDialogPath(selected)
  },

  async readProjectFile(filePath) {
    const encoded = await invoke<string>('read_project_file', { filePath })
    return base64ToBytes(encoded)
  },

  writeProjectFile(filePath, bytes) {
    return invoke<void>('write_project_file', {
      filePath,
      dataBase64: bytesToBase64(bytes)
    })
  },

  writeExportFiles(directory, files: ExportFileInput[], overwrite) {
    return invoke<WriteExportResult>('write_export_files', {
      directory,
      files: files.map((file) => ({ name: file.name, dataBase64: bytesToBase64(file.data) })),
      overwrite
    })
  },

  getPath(name) {
    return pathFor(name)
  },

  async showItemInFolder(filePath) {
    if (!filePath) return
    await revealItemInDir(filePath)
  }
}

export function installTauriApi(): void {
  window.ra2 = tauriApi
}
