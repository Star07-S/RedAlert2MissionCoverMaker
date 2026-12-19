/** 主进程 <-> 渲染器之间的安全 API 类型与全局声明。 */

export interface AssetResourceInfo {
  manifestText: string
  resourcesDir: string
  manifestPath: string
  libraryDir: string
}

export interface ExportFileInput {
  name: string
  data: Uint8Array
}

export type WriteExportResult =
  | { ok: true; written: string[] }
  | { ok: false; reason: 'exists'; existing: string[] }
  | { ok: false; reason: 'error'; message: string }

export interface PathName {
  name: 'documents' | 'desktop' | 'pictures'
}

export interface Ra2Api {
  getAssetManifest(): Promise<AssetResourceInfo>
  readAsset(relativePath: string): Promise<string>
  openLibraryFolder(): Promise<void>
  chooseDirectory(): Promise<string | null>
  showSaveProjectDialog(currentPath: string | null): Promise<string | null>
  showOpenProjectDialog(): Promise<string | null>
  readProjectFile(filePath: string): Promise<Uint8Array>
  writeProjectFile(filePath: string, bytes: Uint8Array): Promise<void>
  writeExportFiles(directory: string, files: ExportFileInput[], overwrite: boolean): Promise<WriteExportResult>
  getPath(name: PathName['name']): Promise<string>
  showItemInFolder(filePath: string): Promise<void>
}

declare global {
  interface Window {
    ra2: Ra2Api
  }
}

export {}
