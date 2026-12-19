import type { AssetManifest, ObjectType, Project, ProjectObject } from '@shared/types'
import { OBJECT_TYPE_LABEL } from '@shared/types'
import { isObjectLocked, isObjectVisible } from '@shared/project'
import { useEditorStore } from '../store/editorStore'

interface ObjectManagerProps {
  manifest: AssetManifest
  onRowContextMenu: (id: string, x: number, y: number) => void
  onAddUnitIcon: () => void
}

const TYPE_GLYPH: Record<ObjectType, string> = {
  arrow: '➤',
  shield: '◆',
  customImage: '▧',
  smallBox: '□',
  bigBox: '▣',
  preview: '▤',
  factionIcon: '✦',
  unitIcon: '▫'
}

function suffixOf(id: string): string {
  const idx = id.lastIndexOf('-')
  return idx >= 0 ? id.slice(idx + 1) : id
}

export function objectDisplayName(project: Project, object: Pick<ProjectObject, 'id' | 'type' | 'name'>): string {
  const custom = object.name?.trim()
  if (custom) return custom
  const sameType = project.objects.filter((item) => item.type === object.type)
  const index = sameType.findIndex((item) => item.id === object.id)
  return `${OBJECT_TYPE_LABEL[object.type]} ${index >= 0 ? index + 1 : suffixOf(object.id)}`
}

interface RowProps {
  id: string
  glyph: string
  name: string
  subtitle?: string
  active: boolean
  selected: boolean
  hidden?: boolean
  locked?: boolean
  onSelect: () => void
  onContextMenu: (event: React.MouseEvent) => void
  rightSlot?: React.ReactNode
}

function ObjectRow({
  id,
  glyph,
  name,
  subtitle,
  active,
  hidden = false,
  locked = false,
  onSelect,
  onContextMenu,
  rightSlot
}: RowProps): React.JSX.Element {
  return (
    <div
      className={`object-row${active ? ' active' : ''}${hidden ? ' is-hidden' : ''}${locked ? ' is-locked' : ''}`}
      data-hidden={hidden ? 'true' : 'false'}
      data-locked={locked ? 'true' : 'false'}
      role="button"
      tabIndex={0}
      data-testid={`object-row-${id}`}
      data-active={active ? 'true' : 'false'}
      onClick={onSelect}
      onContextMenu={onContextMenu}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onSelect()
        }
      }}
    >
      <span className="object-glyph" aria-hidden="true">
        {glyph}
      </span>
      <span className="object-row-text">
        <span className="object-row-name">{name}</span>
        {subtitle ? <span className="object-row-sub">{subtitle}</span> : null}
      </span>
      {rightSlot}
    </div>
  )
}

export function ObjectManager({ manifest, onRowContextMenu, onAddUnitIcon }: ObjectManagerProps): React.JSX.Element | null {
  const project = useEditorStore((state) => state.project)
  const selectedId = useEditorStore((state) => state.selectedId)
  const setSelected = useEditorStore((state) => state.setSelected)
  const commit = useEditorStore((state) => state.commit)
  if (!project) return null

  const theme = manifest.themes[project.themeId] ?? manifest.themes[manifest.config.defaultTheme]
  const sourceName =
    project.baseMap.source === 'custom' ? '自定义底图' : manifest.baseMaps[project.baseMap.source]?.name ?? project.baseMap.source

  const rowMenu = (event: React.MouseEvent, id: string): void => {
    event.preventDefault()
    event.stopPropagation()
    onRowContextMenu(id, event.clientX, event.clientY)
  }

  return (
    <section className="sidebar-section object-manager" aria-label="对象管理栏">
      <header className="sidebar-heading">
        <h2>对象管理</h2>
        <span className="sidebar-count">{3 + project.objects.length} 项</span>
      </header>
      <div className="object-list" data-testid="object-list">
        <ObjectRow
          id="base"
          glyph="▣"
          name="底图"
          subtitle={`${sourceName} · ${theme?.name ?? project.themeId}`}
          active={selectedId === 'base'}
          selected={selectedId === 'base'}
          onSelect={() => setSelected('base')}
          onContextMenu={(event) => rowMenu(event, 'base')}
        />
        <ObjectRow
          id="border"
          glyph="▢"
          name="总边框"
          subtitle="固定覆盖层"
          active={selectedId === 'border'}
          selected={selectedId === 'border'}
          onSelect={() => setSelected('border')}
          onContextMenu={(event) => rowMenu(event, 'border')}
          rightSlot={
            <button
              type="button"
              className={`eye-button${project.borderVisible ? ' on' : ''}`}
              title={project.borderVisible ? '隐藏总边框' : '显示总边框'}
              aria-label={project.borderVisible ? '隐藏总边框' : '显示总边框'}
              data-testid="toggle-border-visible"
              onClick={(event) => {
                event.stopPropagation()
                commit((current) => ({ ...current, borderVisible: !current.borderVisible }))
              }}
            >
              {project.borderVisible ? '◉' : '○'}
            </button>
          }
        />
        <ObjectRow
          id="decoration"
          glyph="▦"
          name="主题装饰"
          subtitle={theme?.mode === 'gray' ? '灰色 · 无主题' : `随主题 · ${theme?.name ?? ''}`}
          active={selectedId === 'decoration'}
          selected={selectedId === 'decoration'}
          onSelect={() => setSelected('decoration')}
          onContextMenu={(event) => rowMenu(event, 'decoration')}
          rightSlot={
            <button
              type="button"
              className={`eye-button${project.decorationVisible ? ' on' : ''}`}
              title={project.decorationVisible ? '隐藏主题装饰' : '显示主题装饰'}
              aria-label={project.decorationVisible ? '隐藏主题装饰' : '显示主题装饰'}
              data-testid="toggle-decoration-visible"
              onClick={(event) => {
                event.stopPropagation()
                commit((current) => ({ ...current, decorationVisible: !current.decorationVisible }))
              }}
            >
              {project.decorationVisible ? '◉' : '○'}
            </button>
          }
        />
        {project.objects.map((object) => {
          const visible = isObjectVisible(object)
          const locked = isObjectLocked(object)
          let baseSubtitle: string | undefined
          if (object.type === 'arrow') baseSubtitle = manifest.arrows[object.styleId]?.name ?? object.styleId
          else if (object.type === 'shield') baseSubtitle = manifest.shields[object.styleId]?.name ?? object.styleId
          else if (object.type === 'smallBox') baseSubtitle = `${Math.round(object.w)}×${Math.round(object.h)} 选区`
          else if (object.type === 'bigBox') {
            baseSubtitle = `${Math.round(object.w)}×${Math.round(object.h)} 框体 · ${object.zoom.toFixed(1)}× 放大`
          } else if (object.type === 'unitIcon') baseSubtitle = '76×60'
          else if (object.type === 'factionIcon') baseSubtitle = object.themeManaged ? '主题标识' : '自定义标识'
          const status = [visible ? '' : '已隐藏', locked ? '已锁定' : ''].filter(Boolean).join(' · ')
          const subtitle = [baseSubtitle, status].filter(Boolean).join(' · ') || undefined
          return (
            <ObjectRow
              key={object.id}
              id={object.id}
              glyph={TYPE_GLYPH[object.type]}
              name={objectDisplayName(project, object)}
              subtitle={subtitle}
              active={selectedId === object.id}
              selected={selectedId === object.id}
              hidden={!visible}
              locked={locked}
              onSelect={() => setSelected(object.id)}
              onContextMenu={(event) => rowMenu(event, object.id)}
              rightSlot={
                <span className="row-controls">
                  <button
                    type="button"
                    className={`lock-button${locked ? ' on' : ''}`}
                    title={locked ? '解除锁定 (Shift+C)' : '锁定对象，锁定后不可编辑 (Shift+C)'}
                    aria-label={locked ? '解除锁定' : '锁定对象'}
                    aria-pressed={locked}
                    data-testid={`toggle-lock-${object.id}`}
                    onClick={(event) => {
                      event.stopPropagation()
                      commit((current) => ({
                        ...current,
                        objects: current.objects.map((item) =>
                          item.id === object.id ? ({ ...item, locked: !locked } as ProjectObject) : item
                        )
                      }))
                    }}
                  >
                    {locked ? '🔒' : '🔓'}
                  </button>
                  <button
                    type="button"
                    className={`eye-button${visible ? ' on' : ''}`}
                    title={visible ? '隐藏对象 (Shift+V)' : '显示对象 (Shift+V)'}
                    aria-label={visible ? '隐藏对象' : '显示对象'}
                    aria-pressed={!visible}
                    data-testid={`toggle-visible-${object.id}`}
                    onClick={(event) => {
                      event.stopPropagation()
                      commit((current) => ({
                        ...current,
                        objects: current.objects.map((item) =>
                          item.id === object.id ? ({ ...item, visible: !visible } as ProjectObject) : item
                        )
                      }))
                    }}
                  >
                    {visible ? '◉' : '○'}
                  </button>
                </span>
              }
            />
          )
        })}
      </div>
      <div className="object-manager-footer">
        <button type="button" className="toolbar-button small" onClick={onAddUnitIcon} data-testid="add-unit-button">
          ＋ 添加单位图标
        </button>
        <span
          className="manager-hint"
          title="单击或 Ctrl+单击切换对象；右键：删除/命名/锁定/显隐/更换；Ctrl+C/V/X 复制/粘贴/剪切；Shift+C 锁定/解锁 · Shift+X 删除 · Shift+V 显示/隐藏"
        >
          右键：删除/命名/锁定/显隐 · Ctrl+C/V/X · Shift+C/X/V
        </span>
      </div>
    </section>
  )
}
