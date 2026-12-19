import { create } from 'zustand'
import type { AssetResourceInfo } from '@shared/api'
import type { AssetManifest, Project, SelectionId, UserImage } from '@shared/types'
import type { ObjectClipboard } from '@shared/clipboard'
import { getDeleteTargets, makeObjectClipboard, pasteObjectsFromClipboard } from '@shared/clipboard'

const HISTORY_LIMIT = 100

export interface EditorState {
  manifest: AssetManifest | null
  assetInfo: AssetResourceInfo | null
  assetError: string | null

  project: Project | null
  projectPath: string | null
  dirty: boolean
  images: Record<string, UserImage>
  selectedId: SelectionId | null

  /** 应用内对象剪贴板；跨工程保留，粘贴时会把缺失的用户图片一并带回 */
  clipboard: ObjectClipboard | null
  /** 连续粘贴的偏移序号 */
  clipboardPasteSerial: number

  past: Project[]
  future: Project[]
  transactionStart: Project | null

  setAssets: (manifest: AssetManifest, info: AssetResourceInfo) => void
  setAssetError: (message: string | null) => void

  startNewProject: (project: Project, images: Record<string, UserImage>) => void
  loadProject: (project: Project, images: Record<string, UserImage>, filePath: string) => void
  markSaved: (filePath: string) => void

  setSelected: (id: SelectionId | null) => void

  commit: (updater: (project: Project) => Project) => void
  beginTransaction: () => void
  updateTransient: (updater: (project: Project) => Project) => void
  endTransaction: () => void
  undo: () => void
  redo: () => void

  upsertUserImage: (image: UserImage) => void
  deleteSelection: () => boolean
  copySelection: () => boolean
  cutSelection: () => boolean
  pasteClipboard: () => boolean
}

function normalizeSelection(project: Project, selection: SelectionId | null): SelectionId | null {
  if (!selection) return null
  if (selection === 'base' || selection === 'border' || selection === 'decoration') return selection
  return project.objects.some((object) => object.id === selection) ? selection : 'base'
}

function projectsEqual(a: Project, b: Project): boolean {
  if (a === b) return true
  try {
    return JSON.stringify(a) === JSON.stringify(b)
  } catch {
    return false
  }
}

export const useEditorStore = create<EditorState>((set, get) => ({
  manifest: null,
  assetInfo: null,
  assetError: null,

  project: null,
  projectPath: null,
  dirty: false,
  images: {},
  selectedId: null,

  clipboard: null,
  clipboardPasteSerial: 0,

  past: [],
  future: [],
  transactionStart: null,

  setAssets: (manifest, assetInfo) => set({ manifest, assetInfo, assetError: null }),
  setAssetError: (assetError) => set({ assetError }),

  startNewProject: (project, images) =>
    set({
      project,
      images,
      projectPath: null,
      dirty: false,
      selectedId: 'base',
      clipboardPasteSerial: 0,
      past: [],
      future: [],
      transactionStart: null
    }),

  loadProject: (project, images, filePath) =>
    set({
      project,
      images,
      projectPath: filePath,
      dirty: false,
      selectedId: 'base',
      clipboardPasteSerial: 0,
      past: [],
      future: [],
      transactionStart: null
    }),

  markSaved: (projectPath) => set({ projectPath, dirty: false }),

  setSelected: (id) => {
    const { project } = get()
    if (!project) return
    set({ selectedId: normalizeSelection(project, id) })
  },

  commit: (updater) => {
    const state = get()
    if (!state.project) return
    const next = updater(state.project)
    if (projectsEqual(next, state.project)) return
    set({
      project: next,
      past: [...state.past, state.project].slice(-HISTORY_LIMIT),
      future: [],
      dirty: true,
      selectedId: normalizeSelection(next, state.selectedId)
    })
  },

  beginTransaction: () => {
    const { project, transactionStart } = get()
    if (!project || transactionStart) return
    set({ transactionStart: project })
  },

  updateTransient: (updater) => {
    const state = get()
    if (!state.project) return
    const next = updater(state.project)
    if (projectsEqual(next, state.project)) return
    set({
      project: next,
      dirty: true,
      selectedId: normalizeSelection(next, state.selectedId)
    })
  },

  endTransaction: () => {
    const state = get()
    if (!state.transactionStart || !state.project) {
      set({ transactionStart: null })
      return
    }
    if (projectsEqual(state.transactionStart, state.project)) {
      set({ transactionStart: null })
      return
    }
    set({
      past: [...state.past, state.transactionStart].slice(-HISTORY_LIMIT),
      future: [],
      transactionStart: null,
      dirty: true
    })
  },

  undo: () => {
    const state = get()
    if (!state.project || state.past.length === 0) return
    const previous = state.past[state.past.length - 1]
    set({
      project: previous,
      past: state.past.slice(0, -1),
      future: [state.project, ...state.future],
      transactionStart: null,
      dirty: true,
      selectedId: normalizeSelection(previous, state.selectedId)
    })
  },

  redo: () => {
    const state = get()
    if (!state.project || state.future.length === 0) return
    const next = state.future[0]
    set({
      project: next,
      past: [...state.past, state.project].slice(-HISTORY_LIMIT),
      future: state.future.slice(1),
      transactionStart: null,
      dirty: true,
      selectedId: normalizeSelection(next, state.selectedId)
    })
  },

  upsertUserImage: (image) => set((state) => ({ images: { ...state.images, [image.id]: image } })),

  deleteSelection: () => {
    const state = get()
    if (!state.project || !state.selectedId) return false
    if (state.selectedId === 'base' || state.selectedId === 'border' || state.selectedId === 'decoration') return false
    const targets = getDeleteTargets(state.project, state.selectedId)
    if (targets.blockedReason) return false
    if (targets.pairedCount > 0) {
      const confirmed = window.confirm(
        `该小框与 ${targets.pairedCount} 个大框配对，删除会同时移除配对的大框（之后仍可撤销）。是否继续？`
      )
      if (!confirmed) return false
    }
    const removedIds = new Set(targets.ids)
    const next: Project = {
      ...state.project,
      objects: state.project.objects.filter((item) => !removedIds.has(item.id))
    }
    get().commit(() => next)
    set({ selectedId: 'base' })
    return true
  },

  copySelection: () => {
    const state = get()
    if (!state.project || !state.selectedId) return false
    if (state.selectedId === 'base' || state.selectedId === 'border' || state.selectedId === 'decoration') return false
    const clipboard = makeObjectClipboard(state.project, state.images, state.selectedId)
    if (!clipboard) return false
    set({ clipboard, clipboardPasteSerial: 0 })
    return true
  },

  cutSelection: () => {
    const state = get()
    if (!state.project || !state.selectedId) return false
    if (state.selectedId === 'base' || state.selectedId === 'border' || state.selectedId === 'decoration') return false
    const targets = getDeleteTargets(state.project, state.selectedId)
    if (targets.blockedReason) return false
    if (targets.pairedCount > 0) {
      const confirmed = window.confirm(
        `该小框与 ${targets.pairedCount} 个大框配对，剪切会同时移除配对的大框（之后仍可撤销）。是否继续？`
      )
      if (!confirmed) return false
    }
    const clipboard = makeObjectClipboard(state.project, state.images, state.selectedId)
    if (!clipboard) return false
    const removedIds = new Set(targets.ids)
    const next: Project = {
      ...state.project,
      objects: state.project.objects.filter((item) => !removedIds.has(item.id))
    }
    get().commit(() => next)
    set({ clipboard, clipboardPasteSerial: 0, selectedId: 'base' })
    return true
  },

  pasteClipboard: () => {
    const state = get()
    if (!state.project || !state.clipboard || !state.manifest) return false
    const result = pasteObjectsFromClipboard(
      state.project,
      state.images,
      state.clipboard,
      state.clipboardPasteSerial,
      state.manifest.config.canvasWidth,
      state.manifest.config.canvasHeight
    )
    if (!result) return false
    get().commit(() => result.project)
    set({
      images: result.images,
      clipboardPasteSerial: state.clipboardPasteSerial + 1
    })
    get().setSelected(result.selectedId)
    return true
  }
}))
