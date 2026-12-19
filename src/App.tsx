import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { parseAssetsIni } from '@shared/ini'
import type { AssetManifest, BaseSource, Project, ProjectObject, SmallBoxObject, UserImage } from '@shared/types'
import { makeUserRef } from '@shared/types'
import { clamp, type Point } from '@shared/geometry'
import {
  applyThemeChoice,
  createBuiltinProject,
  createCustomProject,
  isObjectLocked,
  isObjectVisible,
  makeArrow,
  makeBigBoxForSmall,
  makeCustomImage,
  makePreview,
  makeShield,
  makeSmallBoxAt,
  makeUnitIcon,
  nextObjectId
} from '@shared/project'
import { getDeleteTargets } from '@shared/clipboard'
import { packFmt, unpackFmt } from '@shared/fmt'
import { useEditorStore } from './store/editorStore'
import { ImageRuntime } from './lib/imageRuntime'
import { loadImageMeta, pickLocalImage, userImageFromFile } from './lib/files'
import { toast, toastError } from './lib/toast'
import { TopBar } from './components/TopBar'
import { StartScreen } from './components/StartScreen'
import { NewProjectModal } from './components/NewProjectModal'
import { EditorStage } from './components/EditorStage'
import { ObjectManager, objectDisplayName } from './components/ObjectManager'
import { PropertyPanel } from './components/PropertyPanel'
import { ThemeModal } from './components/ThemeModal'
import { StylePickerModal } from './components/StylePickerModal'
import { UnitPickerModal, type UnitPickerSelection } from './components/UnitPickerModal'
import { ExportModal } from './components/ExportModal'
import { AssetManagerModal } from './components/AssetManagerModal'
import { PickSmallBoxModal, unpairedSmallBoxes } from './components/PickSmallBoxModal'
import { RenameModal } from './components/RenameModal'
import { ContextMenu, type ContextMenuEntry } from './components/ContextMenu'
import { Toaster } from './components/Toaster'
import { unitImageRef } from './lib/imageOptions'

interface StylePickerState {
  kind: 'arrow' | 'shield'
  mode: 'add' | 'replace'
  point?: Point
  objectId?: string
}

interface UnitPickerState {
  mode: 'add' | 'replace'
  objectId?: string
}

interface MenuState {
  x: number
  y: number
  entries: ContextMenuEntry[]
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function nextUnitIconPosition(project: Project, manifest: AssetManifest): [number, number] {
  const positions = manifest.config.unitDefaultPositions
  const count = project.objects.filter((object) => object.type === 'unitIcon').length
  const columns = Math.max(1, positions.length)
  const row = Math.floor(count / columns)
  const col = count % columns
  const start = positions[0]
  const gapX = columns > 1 ? Math.abs(positions[1][0] - positions[0][0]) : 94
  const gapY = 70
  return [start[0] + col * gapX, start[1] + row * gapY]
}

type AssetRefreshMode = 'boot' | 'reload'

export function App(): React.JSX.Element {
  const manifest = useEditorStore((state) => state.manifest)
  const assetInfo = useEditorStore((state) => state.assetInfo)
  const project = useEditorStore((state) => state.project)
  const projectPath = useEditorStore((state) => state.projectPath)
  const dirty = useEditorStore((state) => state.dirty)
  const past = useEditorStore((state) => state.past)
  const future = useEditorStore((state) => state.future)
  const setAssets = useEditorStore((state) => state.setAssets)

  const [bootLoading, setBootLoading] = useState(true)
  const [bootError, setBootError] = useState<string | null>(null)
  const [newProjectOpen, setNewProjectOpen] = useState(false)
  const [themeOpen, setThemeOpen] = useState(false)
  const [stylePicker, setStylePicker] = useState<StylePickerState | null>(null)
  const [unitPicker, setUnitPicker] = useState<UnitPickerState | null>(null)
  const [exportOpen, setExportOpen] = useState(false)
  const [assetsOpen, setAssetsOpen] = useState(false)
  const [smallPicker, setSmallPicker] = useState<{ point: Point } | null>(null)
  const [renameTarget, setRenameTarget] = useState<string | null>(null)
  const [menu, setMenu] = useState<MenuState | null>(null)

  const saveRef = useRef<() => void>(() => undefined)

  const runtime = useMemo(
    () => (manifest ? new ImageRuntime(manifest, (id) => useEditorStore.getState().images[id]) : null),
    [manifest]
  )

  const refreshAssets = useCallback(
    async (mode: AssetRefreshMode): Promise<boolean> => {
      if (mode === 'boot') {
        setBootLoading(true)
        setBootError(null)
      }
      try {
        const info = await window.ra2.getAssetManifest()
        const parsed = parseAssetsIni(info.manifestText)
        setAssets(parsed, info)
        if (mode === 'boot') setBootError(null)
        return true
      } catch (error) {
        const message = errorMessage(error)
        if (mode === 'boot') setBootError(message)
        else toastError(error)
        return false
      } finally {
        if (mode === 'boot') setBootLoading(false)
      }
    },
    [setAssets]
  )

  useEffect(() => {
    void refreshAssets('boot')
  }, [refreshAssets])

  const confirmDiscard = (): boolean => {
    const state = useEditorStore.getState()
    if (!state.project || !state.dirty) return true
    return window.confirm('当前工程有未保存的修改。继续操作将丢失这些修改，是否继续？')
  }

  const handleNewProject = (): void => {
    if (!confirmDiscard()) return
    setMenu(null)
    setNewProjectOpen(true)
  }

  const handleCreateBuiltin = (source: Exclude<BaseSource, 'custom'>): void => {
    const state = useEditorStore.getState()
    if (!state.manifest) return
    const next = createBuiltinProject(state.manifest, source)
    state.startNewProject(next, {})
    setNewProjectOpen(false)
  }

  const handleCreateCustom = async (file: File): Promise<void> => {
    try {
      const image = await userImageFromFile(file)
      const state = useEditorStore.getState()
      if (!state.manifest) return
      const next = createCustomProject(state.manifest, makeUserRef(image.id), image.width, image.height)
      state.startNewProject(next, { [image.id]: image })
      setNewProjectOpen(false)
    } catch (error) {
      toastError(error)
    }
  }

  const handleOpenProject = async (): Promise<void> => {
    if (!confirmDiscard()) return
    try {
      const filePath = await window.ra2.showOpenProjectDialog()
      if (!filePath) return
      const bytes = await window.ra2.readProjectFile(filePath)
      const unpacked = unpackFmt(bytes)
      const nextImages: Record<string, UserImage> = {}
      for (const image of unpacked.images) {
        let { width, height } = image
        if (!width || !height) {
          const meta = await loadImageMeta(image.dataUrl)
          width = meta.width
          height = meta.height
        }
        nextImages[image.id] = { ...image, width, height }
      }
      useEditorStore.getState().loadProject(unpacked.project, nextImages, filePath)
      setMenu(null)
      toast('已打开工程', 'success')
    } catch (error) {
      toastError(error)
    }
  }

  const handleSave = async (saveAs: boolean): Promise<void> => {
    const state = useEditorStore.getState()
    if (!state.project) return
    let bytes: Uint8Array
    try {
      bytes = packFmt(state.project, state.images)
    } catch (error) {
      toastError(error)
      return
    }
    try {
      let target = ''
      if (!saveAs && state.projectPath) {
        target = state.projectPath
      } else {
        const picked = await window.ra2.showSaveProjectDialog(state.projectPath)
        if (!picked) return
        target = picked
      }
      await window.ra2.writeProjectFile(target, bytes)
      useEditorStore.getState().markSaved(target)
      toast('工程已保存为 .fmt', 'success')
    } catch (error) {
      toastError(error)
    }
  }

  saveRef.current = () => {
    void handleSave(false)
  }

  const addArrowAt = (styleId: string, point: Point): void => {
    const state = useEditorStore.getState()
    if (!state.project || !state.manifest) return
    const allocated = nextObjectId(state.project, 'arrow')
    const arrow = makeArrow(state.manifest, allocated.id, styleId, point.x, point.y)
    state.commit(() => ({ ...allocated.project, objects: [...allocated.project.objects, arrow] }))
    state.setSelected(arrow.id)
  }

  const addShieldAt = (styleId: string, point: Point): void => {
    const state = useEditorStore.getState()
    if (!state.project || !state.manifest) return
    const allocated = nextObjectId(state.project, 'shield')
    const shield = makeShield(state.manifest, allocated.id, styleId, point.x, point.y)
    state.commit(() => ({ ...allocated.project, objects: [...allocated.project.objects, shield] }))
    state.setSelected(shield.id)
  }

  const addSmallBoxAt = (point: Point): void => {
    const state = useEditorStore.getState()
    if (!state.project || !state.manifest) return
    const allocated = nextObjectId(state.project, 'smallBox')
    const box = makeSmallBoxAt(allocated.id, point.x, point.y)
    box.x = clamp(box.x, 0, state.manifest.config.canvasWidth - box.w)
    box.y = clamp(box.y, 0, state.manifest.config.canvasHeight - box.h)
    state.commit(() => ({ ...allocated.project, objects: [...allocated.project.objects, box] }))
    state.setSelected(box.id)
  }

  const createBigBoxFor = (point: Point, smallId: string): void => {
    const state = useEditorStore.getState()
    if (!state.project || !state.manifest) return
    const small = state.project.objects.find((item) => item.id === smallId && item.type === 'smallBox') as SmallBoxObject | undefined
    if (!small) return
    const allocated = nextObjectId(state.project, 'bigBox')
    const big = makeBigBoxForSmall(state.manifest, allocated.id, small, point.x, point.y, state.manifest.config.bigZoomDefault)
    state.commit(() => ({ ...allocated.project, objects: [...allocated.project.objects, big] }))
    state.setSelected(big.id)
  }

  const beginAddBigBox = (point: Point): void => {
    const state = useEditorStore.getState()
    if (!state.project) return
    const candidates = unpairedSmallBoxes(state.project)
    if (candidates.length === 0) {
      toast('请先新建小框，再新建大框', 'info')
      return
    }
    const selected = state.project.objects.find((item) => item.id === state.selectedId)
    if (selected && selected.type === 'smallBox' && candidates.some((item) => item.id === selected.id)) {
      createBigBoxFor(point, selected.id)
      return
    }
    if (candidates.length === 1) {
      createBigBoxFor(point, candidates[0].id)
      return
    }
    setSmallPicker({ point })
  }

  const pickUserImage = async (): Promise<UserImage | null> => {
    const file = await pickLocalImage('image/png,image/jpeg')
    if (!file) return null
    const image = await userImageFromFile(file)
    useEditorStore.getState().upsertUserImage(image)
    return image
  }

  const addCustomImageAt = async (point: Point): Promise<void> => {
    try {
      const image = await pickUserImage()
      if (!image) return
      const state = useEditorStore.getState()
      if (!state.project) return
      const allocated = nextObjectId(state.project, 'customImage')
      const object = makeCustomImage(allocated.id, makeUserRef(image.id), point.x, point.y)
      state.commit(() => ({ ...allocated.project, objects: [...allocated.project.objects, object] }))
      state.setSelected(object.id)
    } catch (error) {
      toastError(error)
    }
  }

  const addPreviewAt = async (point: Point): Promise<void> => {
    try {
      const image = await pickUserImage()
      if (!image) return
      const state = useEditorStore.getState()
      if (!state.project || !state.manifest) return
      const allocated = nextObjectId(state.project, 'preview')
      const w = state.manifest.config.previewDefaultWidth
      const h = state.manifest.config.previewDefaultHeight
      const x = clamp(point.x - w / 2, 0, state.manifest.config.canvasWidth - w)
      const y = clamp(point.y - h / 2, 0, state.manifest.config.canvasHeight - h)
      const object = makePreview(state.manifest, allocated.id, x, y, makeUserRef(image.id), w, h)
      state.commit(() => ({ ...allocated.project, objects: [...allocated.project.objects, object] }))
      state.setSelected(object.id)
    } catch (error) {
      toastError(error)
    }
  }

  const handleThemeApply = (options: { themeId: string; addEmblem: boolean; addUnits: boolean }): void => {
    const state = useEditorStore.getState()
    if (!state.project || !state.manifest) return
    const manifestForApply = state.manifest
    state.commit((current) => applyThemeChoice(current, manifestForApply, options))
    setThemeOpen(false)
  }

  const handleStylePick = (styleId: string): void => {
    const picker = stylePicker
    if (!picker) return
    if (picker.mode === 'add') {
      if (picker.kind === 'arrow') addArrowAt(styleId, picker.point as Point)
      else addShieldAt(styleId, picker.point as Point)
      setStylePicker(null)
      return
    }
    if (!picker.objectId) return
    const state = useEditorStore.getState()
    const lockedTarget = state.project?.objects.find((item) => item.id === picker.objectId)
    if (lockedTarget && isObjectLocked(lockedTarget)) {
      toast('对象已锁定，请先解除锁定', 'error')
      setStylePicker(null)
      return
    }
    state.commit((current) => ({
      ...current,
      objects: current.objects.map((item) => {
        if (item.id !== picker.objectId) return item
        if (picker.kind === 'arrow' && item.type === 'arrow') return { ...item, styleId }
        if (picker.kind === 'shield' && item.type === 'shield') return { ...item, styleId }
        return item
      })
    }))
    setStylePicker(null)
  }

  const handleChooseStyle = (kind: 'arrow' | 'shield', objectId: string): void => {
    setStylePicker({ kind, mode: 'replace', objectId })
  }

  const handleUnitPick = async (selection: UnitPickerSelection): Promise<void> => {
    const picker = unitPicker
    if (!picker) return
    const state = useEditorStore.getState()
    if (!state.project || !state.manifest) return
    if (picker.mode === 'replace' && picker.objectId) {
      const target = state.project.objects.find((item) => item.id === picker.objectId)
      if (target && isObjectLocked(target)) {
        toast('对象已锁定，请先解除锁定', 'error')
        setUnitPicker(null)
        return
      }
    }
    const manifestForPick = state.manifest

    let imageRef: string
    try {
      if (selection.kind === 'file') {
        const image = await userImageFromFile(selection.file)
        useEditorStore.getState().upsertUserImage(image)
        imageRef = makeUserRef(image.id)
      } else {
        imageRef = unitImageRef(selection.unit)
      }
    } catch (error) {
      toastError(error)
      return
    }

    const live = useEditorStore.getState()
    if (!live.project) return
    if (picker.mode === 'add') {
      const [x, y] = nextUnitIconPosition(live.project, manifestForPick)
      const allocated = nextObjectId(live.project, 'unitIcon')
      const object = makeUnitIcon(allocated.id, x, y, imageRef, false)
      live.commit(() => ({ ...allocated.project, objects: [...allocated.project.objects, object] }))
      live.setSelected(object.id)
    } else if (picker.objectId) {
      live.commit((current) => ({
        ...current,
        objects: current.objects.map((item) =>
          item.id === picker.objectId && item.type === 'unitIcon' ? { ...item, imageRef } : item
        )
      }))
    }
    setUnitPicker(null)
  }

  const handleReplacePreviewImage = async (objectId: string): Promise<void> => {
    const target = useEditorStore.getState().project?.objects.find((item) => item.id === objectId)
    if (target && isObjectLocked(target)) {
      toast('对象已锁定，请先解除锁定', 'error')
      return
    }
    try {
      const image = await pickUserImage()
      if (!image) return
      const state = useEditorStore.getState()
      state.commit((current) => ({
        ...current,
        objects: current.objects.map((item) =>
          item.id === objectId && item.type === 'preview' ? { ...item, imageRef: makeUserRef(image.id) } : item
        )
      }))
    } catch (error) {
      toastError(error)
    }
  }

  const handleReplaceCustomImage = async (objectId: string): Promise<void> => {
    const target = useEditorStore.getState().project?.objects.find((item) => item.id === objectId)
    if (target && isObjectLocked(target)) {
      toast('对象已锁定，请先解除锁定', 'error')
      return
    }
    try {
      const image = await pickUserImage()
      if (!image) return
      const state = useEditorStore.getState()
      state.commit((current) => ({
        ...current,
        objects: current.objects.map((item) =>
          item.id === objectId && item.type === 'customImage' ? { ...item, imageRef: makeUserRef(image.id) } : item
        )
      }))
    } catch (error) {
      toastError(error)
    }
  }

  const handleReplaceFactionImage = async (objectId: string): Promise<void> => {
    const target = useEditorStore.getState().project?.objects.find((item) => item.id === objectId)
    if (target && isObjectLocked(target)) {
      toast('对象已锁定，请先解除锁定', 'error')
      return
    }
    try {
      const image = await pickUserImage()
      if (!image) return
      const state = useEditorStore.getState()
      state.commit((current) => ({
        ...current,
        objects: current.objects.map((item) =>
          item.id === objectId && item.type === 'factionIcon'
            ? { ...item, imageRef: makeUserRef(image.id), themeManaged: false }
            : item
        )
      }))
    } catch (error) {
      toastError(error)
    }
  }

  const selectedUserObject = (): ProjectObject | null => {
    const state = useEditorStore.getState()
    if (!state.project || !state.selectedId) return null
    if (state.selectedId === 'base' || state.selectedId === 'border' || state.selectedId === 'decoration') return null
    return state.project.objects.find((item) => item.id === state.selectedId) ?? null
  }

  const openRename = (id: string): void => {
    const state = useEditorStore.getState()
    const object = state.project?.objects.find((item) => item.id === id)
    if (!object) return
    if (isObjectLocked(object)) {
      toast('对象已锁定，请先解除锁定', 'error')
      return
    }
    setMenu(null)
    setRenameTarget(id)
  }

  const applyRename = (id: string, name: string | undefined): void => {
    const state = useEditorStore.getState()
    const object = state.project?.objects.find((item) => item.id === id)
    if (!object) return
    if (isObjectLocked(object)) {
      toast('对象已锁定，请先解除锁定', 'error')
      return
    }
    const nextName = name && name.trim().length > 0 ? name.trim() : undefined
    state.commit((current) => ({
      ...current,
      objects: current.objects.map((item) =>
        item.id === id ? ({ ...item, name: nextName } as ProjectObject) : item
      )
    }))
  }

  const toggleObjectLock = (id: string): void => {
    useEditorStore.getState().commit((current) => ({
      ...current,
      objects: current.objects.map((item) =>
        item.id === id ? ({ ...item, locked: !isObjectLocked(item) } as ProjectObject) : item
      )
    }))
  }

  const toggleObjectVisibility = (id: string): void => {
    useEditorStore.getState().commit((current) => ({
      ...current,
      objects: current.objects.map((item) =>
        item.id === id ? ({ ...item, visible: !isObjectVisible(item) } as ProjectObject) : item
      )
    }))
  }

  const executeDelete = (id: string): void => {
    const state = useEditorStore.getState()
    if (!state.project) return
    const targets = getDeleteTargets(state.project, id)
    if (targets.blockedReason) {
      toast(targets.blockedReason, 'error')
      return
    }
    state.setSelected(id)
    state.deleteSelection()
  }

  const buildObjectMenuEntries = (id: string): ContextMenuEntry[] | null => {
    const state = useEditorStore.getState()
    const object = state.project?.objects.find((item) => item.id === id)
    if (!state.project || !object) return null
    const locked = isObjectLocked(object)
    const lockHint = locked ? '对象已锁定，请先解除锁定' : undefined
    const targets = getDeleteTargets(state.project, id)
    const entries: ContextMenuEntry[] = [
      {
        label: '删除',
        testId: 'row-delete',
        danger: true,
        disabled: Boolean(targets.blockedReason),
        hint: targets.blockedReason ?? undefined,
        onClick: () => executeDelete(id)
      },
      {
        label: '命名',
        testId: 'row-rename',
        disabled: locked,
        hint: lockHint,
        onClick: () => openRename(id)
      },
      { separator: true },
      {
        label: locked ? '解除锁定' : '锁定对象',
        testId: 'row-toggle-lock',
        onClick: () => toggleObjectLock(id)
      },
      {
        label: isObjectVisible(object) ? '隐藏对象' : '显示对象',
        testId: 'row-toggle-visible',
        onClick: () => toggleObjectVisibility(id)
      }
    ]

    const actions: ContextMenuEntry[] = []
    if (object.type === 'arrow' || object.type === 'shield') {
      actions.push({
        label: '更换样式…',
        testId: 'row-replace-style',
        disabled: locked,
        hint: lockHint,
        onClick: () =>
          setStylePicker({
            kind: object.type as 'arrow' | 'shield',
            mode: 'replace',
            objectId: id
          })
      })
    } else if (object.type === 'preview') {
      actions.push({
        label: '更换图片…',
        testId: 'row-replace-image',
        disabled: locked,
        hint: lockHint,
        onClick: () => void handleReplacePreviewImage(id)
      })
    } else if (object.type === 'customImage') {
      actions.push({
        label: '更换图片…',
        testId: 'row-replace-image',
        disabled: locked,
        hint: lockHint,
        onClick: () => void handleReplaceCustomImage(id)
      })
    } else if (object.type === 'factionIcon') {
      actions.push({
        label: '更换图片…',
        testId: 'row-replace-image',
        disabled: locked,
        hint: lockHint,
        onClick: () => void handleReplaceFactionImage(id)
      })
    } else if (object.type === 'unitIcon') {
      actions.push({
        label: '选择图标…',
        testId: 'row-replace-icon',
        disabled: locked,
        hint: lockHint,
        onClick: () => setUnitPicker({ mode: 'replace', objectId: id })
      })
    }
    if (actions.length > 0) entries.push({ separator: true }, ...actions)
    return entries
  }

  const openCanvasMenu = (request: { point: Point; clientX: number; clientY: number; hitId: string | null }): void => {
    const state = useEditorStore.getState()
    if (!state.project) return
    const point = request.point

    if (request.hitId) {
      const hit = state.project.objects.find((item) => item.id === request.hitId)
      if (hit) {
        const entries = buildObjectMenuEntries(hit.id)
        if (entries) {
          state.setSelected(hit.id)
          setMenu({ x: request.clientX, y: request.clientY, entries })
          return
        }
      }
    }

    const unpaired = unpairedSmallBoxes(state.project).length
    const creation: ContextMenuEntry[] = [
      {
        label: '增加箭头…',
        testId: 'ctx-add-arrow',
        onClick: () => setStylePicker({ kind: 'arrow', mode: 'add', point })
      },
      {
        label: '增加防御…',
        testId: 'ctx-add-shield',
        onClick: () => setStylePicker({ kind: 'shield', mode: 'add', point })
      },
      {
        label: '导入自定义图片…',
        testId: 'ctx-import-image',
        onClick: () => void addCustomImageAt(point)
      },
      { separator: true },
      { label: '新建小框', testId: 'ctx-new-small', onClick: () => addSmallBoxAt(point) },
      {
        label: '新建预览图…',
        testId: 'ctx-new-preview',
        onClick: () => void addPreviewAt(point)
      },
      {
        label: '新建大框',
        testId: 'ctx-new-big',
        disabled: unpaired === 0,
        hint: unpaired === 0 ? '需要先新建小框' : undefined,
        onClick: () => beginAddBigBox(point)
      },
      { separator: true },
      { label: '编辑主题…', testId: 'ctx-edit-theme', onClick: () => setThemeOpen(true) }
    ]

    const selected = selectedUserObject()
    const entries: ContextMenuEntry[] = []
    if (selected) {
      const targets = getDeleteTargets(state.project, selected.id)
      const locked = isObjectLocked(selected)
      entries.push(
        {
          label: '删除',
          testId: 'ctx-selected-delete',
          danger: true,
          disabled: Boolean(targets.blockedReason),
          hint: targets.blockedReason ?? undefined,
          onClick: () => executeDelete(selected.id)
        },
        {
          label: '命名',
          testId: 'ctx-selected-rename',
          disabled: locked,
          hint: locked ? '对象已锁定，请先解除锁定' : undefined,
          onClick: () => openRename(selected.id)
        },
        { separator: true }
      )
    }
    entries.push(...creation)
    setMenu({ x: request.clientX, y: request.clientY, entries })
  }

  const openRowMenu = (id: string, x: number, y: number): void => {
    const state = useEditorStore.getState()
    if (!state.project) return
    const toggleFixed = (): void => {
      useEditorStore.getState().commit((current) =>
        id === 'border'
          ? { ...current, borderVisible: !current.borderVisible }
          : { ...current, decorationVisible: !current.decorationVisible }
      )
    }

    if (id === 'base') {
      state.setSelected('base')
      setMenu({ x, y, entries: [{ label: '编辑主题…', testId: 'row-edit-theme', onClick: () => setThemeOpen(true) }] })
    } else if (id === 'border' || id === 'decoration') {
      state.setSelected(id)
      const visible = id === 'border' ? state.project.borderVisible : state.project.decorationVisible
      setMenu({
        x,
        y,
        entries: [
          {
            label: visible ? '隐藏该固定层' : '显示该固定层',
            testId: 'row-toggle-fixed',
            onClick: toggleFixed
          }
        ]
      })
    } else {
      const entries = buildObjectMenuEntries(id)
      if (!entries) return
      state.setSelected(id)
      setMenu({ x, y, entries })
    }
  }

  const modalOpen =
    newProjectOpen ||
    themeOpen ||
    stylePicker !== null ||
    unitPicker !== null ||
    exportOpen ||
    assetsOpen ||
    smallPicker !== null ||
    renameTarget !== null

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (modalOpen) return
      const target = event.target as HTMLElement | null
      const tag = target?.tagName?.toLowerCase()
      const inputType = tag === 'input' ? (target as HTMLInputElement).type : ''
      // 文本/数字输入中保留原生编辑与剪贴板行为；复选框、颜色、滑块等控件不阻挡对象快捷键。
      const textEntry =
        tag === 'textarea' ||
        tag === 'select' ||
        Boolean(target?.isContentEditable) ||
        (tag === 'input' &&
          !['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'color', 'range'].includes(inputType))
      const ctrl = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()

      if (ctrl && key === 's') {
        event.preventDefault()
        saveRef.current()
        return
      }
      if (textEntry) return

      const store = useEditorStore.getState()
      if (!store.project) return

      if (ctrl && key === 'z') {
        event.preventDefault()
        if (event.shiftKey) store.redo()
        else store.undo()
        return
      }
      if (ctrl && key === 'y') {
        event.preventDefault()
        store.redo()
        return
      }

      // 对象剪贴板：Ctrl+C / Ctrl+X / Ctrl+V
      if (ctrl && key === 'c') {
        if (!selectedUserObject()) return
        event.preventDefault()
        if (store.copySelection()) toast('已复制对象', 'info')
        return
      }
      if (ctrl && key === 'x') {
        const object = selectedUserObject()
        if (!object) return
        event.preventDefault()
        const targets = getDeleteTargets(store.project, object.id)
        if (targets.blockedReason) {
          toast(targets.blockedReason, 'error')
          return
        }
        if (store.cutSelection()) toast('已剪切对象', 'info')
        return
      }
      if (ctrl && key === 'v') {
        if (!store.clipboard) return
        event.preventDefault()
        if (store.pasteClipboard()) toast('已粘贴对象', 'info')
        return
      }

      // 快捷对象操作：Shift+C 锁定/解锁，Shift+X 删除，Shift+V 显示/隐藏
      if (event.shiftKey && !ctrl && !event.altKey) {
        const object = selectedUserObject()
        if (key === 'c' && object) {
          event.preventDefault()
          toggleObjectLock(object.id)
          return
        }
        if (key === 'x' && object) {
          event.preventDefault()
          executeDelete(object.id)
          return
        }
        if (key === 'v') {
          if (object) {
            event.preventDefault()
            toggleObjectVisibility(object.id)
            return
          }
          if (store.selectedId === 'border' || store.selectedId === 'decoration') {
            event.preventDefault()
            const selected = store.selectedId
            store.commit((current) =>
              selected === 'border'
                ? { ...current, borderVisible: !current.borderVisible }
                : { ...current, decorationVisible: !current.decorationVisible }
            )
            return
          }
        }
      }

      if (event.key === 'Delete' || event.key === 'Backspace') {
        const object = selectedUserObject()
        if (!object) return
        event.preventDefault()
        executeDelete(object.id)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [modalOpen])

  if (bootLoading && !manifest) {
    return (
      <div className="boot-screen">
        <div className="boot-card">
          <span className="boot-mark">RA2</span>
          <p>正在载入素材清单…</p>
        </div>
      </div>
    )
  }

  if (bootError && !manifest) {
    return (
      <div className="boot-screen">
        <div className="boot-card error">
          <span className="boot-mark">RA2</span>
          <h1>素材载入失败</h1>
          <p>{bootError}</p>
          <button type="button" className="hero-button primary" onClick={() => void refreshAssets('boot')}>
            重试
          </button>
        </div>
      </div>
    )
  }

  if (!manifest || !assetInfo || !runtime) {
    return (
      <div className="boot-screen">
        <div className="boot-card">
          <span className="boot-mark">RA2</span>
          <p>准备素材…</p>
        </div>
      </div>
    )
  }

  const hasProject = project !== null
  const selectedObject = project && stylePicker?.objectId ? project.objects.find((item) => item.id === stylePicker.objectId) : undefined
  const currentStyleId =
    selectedObject && (selectedObject.type === 'arrow' || selectedObject.type === 'shield') ? selectedObject.styleId : undefined
  const renameObject = renameTarget && project ? project.objects.find((item) => item.id === renameTarget) : undefined

  return (
    <div className="app">
      <TopBar
        hasProject={hasProject}
        projectPath={projectPath}
        dirty={dirty}
        canUndo={past.length > 0}
        canRedo={future.length > 0}
        onNew={handleNewProject}
        onOpen={() => void handleOpenProject()}
        onSave={() => void handleSave(false)}
        onSaveAs={() => void handleSave(true)}
        onUndo={() => useEditorStore.getState().undo()}
        onRedo={() => useEditorStore.getState().redo()}
        onExport={() => {
          if (!useEditorStore.getState().project) return
          setExportOpen(true)
        }}
        onAssets={() => setAssetsOpen(true)}
      />

      {hasProject && project ? (
        <main className="workspace">
          <EditorStage manifest={manifest} runtime={runtime} onContextMenu={openCanvasMenu} />
          <aside className="sidebar" aria-label="对象管理与属性">
            <ObjectManager
              manifest={manifest}
              onRowContextMenu={openRowMenu}
              onAddUnitIcon={() => setUnitPicker({ mode: 'add' })}
            />
            <PropertyPanel
              manifest={manifest}
              onOpenTheme={() => setThemeOpen(true)}
              onOpenStylePicker={handleChooseStyle}
              onPickPreviewImage={(id) => void handleReplacePreviewImage(id)}
              onPickCustomImage={(id) => void handleReplaceCustomImage(id)}
              onPickFactionImage={(id) => void handleReplaceFactionImage(id)}
              onChooseUnitImage={(id) => setUnitPicker({ mode: 'replace', objectId: id })}
            />
          </aside>
        </main>
      ) : (
        <StartScreen onNew={handleNewProject} onOpen={() => void handleOpenProject()} />
      )}

      {menu ? <ContextMenu x={menu.x} y={menu.y} entries={menu.entries} onClose={() => setMenu(null)} /> : null}

      {newProjectOpen ? (
        <NewProjectModal
          manifest={manifest}
          onClose={() => setNewProjectOpen(false)}
          onCreateBuiltin={handleCreateBuiltin}
          onCreateCustom={handleCreateCustom}
        />
      ) : null}

      {themeOpen && project ? (
        <ThemeModal
          manifest={manifest}
          currentThemeId={project.themeId}
          onClose={() => setThemeOpen(false)}
          onApply={handleThemeApply}
        />
      ) : null}

      {stylePicker ? (
        <StylePickerModal
          kind={stylePicker.kind}
          manifest={manifest}
          runtime={runtime}
          currentStyleId={stylePicker.mode === 'replace' ? currentStyleId : undefined}
          onSelect={handleStylePick}
          onClose={() => setStylePicker(null)}
        />
      ) : null}

      {unitPicker ? (
        <UnitPickerModal
          manifest={manifest}
          runtime={runtime}
          title={unitPicker.mode === 'add' ? '添加单位图标' : '选择单位图标'}
          onSelect={(selection) => void handleUnitPick(selection)}
          onClose={() => setUnitPicker(null)}
        />
      ) : null}

      {smallPicker && project ? (
        <PickSmallBoxModal
          project={project}
          onPick={(smallId) => {
            const picker = smallPicker
            setSmallPicker(null)
            createBigBoxFor(picker.point, smallId)
          }}
          onClose={() => setSmallPicker(null)}
        />
      ) : null}

      {renameTarget && project && renameObject ? (
        <RenameModal
          initialName={renameObject.name ?? objectDisplayName(project, renameObject)}
          autoName={objectDisplayName(project, { ...renameObject, name: undefined })}
          onApply={(name) => {
            setRenameTarget(null)
            applyRename(renameObject.id, name)
          }}
          onClose={() => setRenameTarget(null)}
        />
      ) : null}

      {assetsOpen ? (
        <AssetManagerModal
          manifest={manifest}
          assetInfo={assetInfo}
          onReload={() => {
            void refreshAssets('reload').then((ok) => {
              if (ok) toast('素材清单已重新读取', 'success')
            })
          }}
          onClose={() => setAssetsOpen(false)}
        />
      ) : null}

      {exportOpen && project ? (
        <ExportModal project={project} manifest={manifest} runtime={runtime} onClose={() => setExportOpen(false)} />
      ) : null}

      <Toaster />
    </div>
  )
}
