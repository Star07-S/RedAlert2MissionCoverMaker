import { dismissToast, useToasts } from '../lib/toast'

export function Toaster(): React.JSX.Element {
  const toasts = useToasts()
  return (
    <div className="toaster" aria-live="polite">
      {toasts.map((item) => (
        <div key={item.id} className={`toast toast-${item.kind}`} role="status">
          <span className="toast-message">{item.message}</span>
          <button type="button" className="toast-close" aria-label="关闭提示" onClick={() => dismissToast(item.id)}>
            ×
          </button>
        </div>
      ))}
    </div>
  )
}
