import { useEffect, useLayoutEffect, useRef, useState } from 'react'

export type ContextMenuEntry =
  | {
      label: string
      onClick: () => void
      testId?: string
      disabled?: boolean
      danger?: boolean
      hint?: string
    }
  | { separator: true }

interface ContextMenuProps {
  x: number
  y: number
  entries: ContextMenuEntry[]
  onClose: () => void
}

export function ContextMenu({ x, y, entries, onClose }: ContextMenuProps): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState({ left: x, top: y })

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const rect = element.getBoundingClientRect()
    const left = Math.max(6, Math.min(x, window.innerWidth - rect.width - 6))
    const top = Math.max(6, Math.min(y, window.innerHeight - rect.height - 6))
    setPosition({ left, top })
  }, [x, y, entries.length])

  useEffect(() => {
    const onPointerDown = (event: PointerEvent): void => {
      if (ref.current && !ref.current.contains(event.target as Node)) onClose()
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    const onResize = (): void => onClose()
    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', onResize)
    window.addEventListener('blur', onResize)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('blur', onResize)
    }
  }, [onClose])

  return (
    <div className="context-menu" ref={ref} style={position} role="menu" data-testid="context-menu">
      {entries.map((entry, index) => {
        if ('separator' in entry) {
          return <div className="context-separator" key={`sep-${index}`} role="separator" />
        }
        return (
          <button
            type="button"
            role="menuitem"
            key={`${entry.label}-${index}`}
            className={`context-item${entry.danger ? ' danger' : ''}`}
            disabled={entry.disabled}
            title={entry.hint}
            data-testid={entry.testId}
            onClick={() => {
              onClose()
              entry.onClick()
            }}
          >
            {entry.label}
          </button>
        )
      })}
    </div>
  )
}
