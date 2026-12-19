import { useEffect, type ReactNode } from 'react'

interface ModalProps {
  title: string
  onClose?: () => void
  children: ReactNode
  width?: number | string
  className?: string
  testId?: string
  closeOnBackdrop?: boolean
}

export function Modal({ title, onClose, children, width = 560, className, testId, closeOnBackdrop = true }: ModalProps): React.JSX.Element {
  useEffect(() => {
    if (!onClose) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onPointerDown={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) onClose?.()
      }}
    >
      <section
        className={`modal-panel${className ? ` ${className}` : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{ width }}
        data-testid={testId}
      >
        <header className="modal-header">
          <h2>{title}</h2>
          {onClose ? (
            <button type="button" className="icon-button modal-close" aria-label="关闭" onClick={onClose} data-testid="modal-close">
              ×
            </button>
          ) : null}
        </header>
        <div className="modal-body">{children}</div>
      </section>
    </div>
  )
}
