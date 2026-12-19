import { useSyncExternalStore } from 'react'

export type ToastKind = 'info' | 'success' | 'error'

export interface ToastItem {
  id: number
  message: string
  kind: ToastKind
}

let nextId = 1
let toasts: ToastItem[] = []
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

export function dismissToast(id: number): void {
  const next = toasts.filter((item) => item.id !== id)
  if (next.length === toasts.length) return
  toasts = next
  emit()
}

export function toast(message: string, kind: ToastKind = 'info', durationMs?: number): number {
  const id = nextId
  nextId += 1
  const item: ToastItem = { id, message, kind }
  toasts = [...toasts, item].slice(-5)
  emit()
  const ttl = durationMs ?? (kind === 'error' ? 7000 : 3800)
  window.setTimeout(() => dismissToast(id), ttl)
  return id
}

export function toastError(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error)
  toast(message || '操作失败', 'error')
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function getSnapshot(): ToastItem[] {
  return toasts
}

export function useToasts(): ToastItem[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}
