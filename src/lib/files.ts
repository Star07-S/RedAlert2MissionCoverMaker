import type { UserImage } from '@shared/types'

/** 打开系统文件选择框（通过临时 input），取消时返回 null。 */
export function pickLocalImage(accept = 'image/png,image/jpeg'): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept
    input.style.position = 'fixed'
    input.style.left = '-10000px'
    input.style.top = '0'
    document.body.appendChild(input)

    let settled = false
    const finish = (file: File | null): void => {
      if (settled) return
      settled = true
      input.remove()
      resolve(file)
    }

    input.addEventListener('change', () => finish(input.files?.[0] ?? null))
    input.addEventListener('cancel', () => finish(null))
    window.addEventListener(
      'focus',
      () => {
        window.setTimeout(() => {
          if (!settled) finish(input.files?.[0] ?? null)
        }, 800)
      },
      { once: true }
    )
    input.click()
  })
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error(`读取文件失败：${file.name}`))
    reader.readAsDataURL(file)
  })
}

export function loadImageMeta(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight })
    image.onerror = () => reject(new Error('图片解码失败'))
    image.src = dataUrl
  })
}

export function newUserImageId(): string {
  const random = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`
  return `img-${random}`
}

/** 读取用户选择的文件为内嵌图片对象（保留原始格式与字节）。 */
export async function userImageFromFile(file: File): Promise<UserImage> {
  if (!file.type.startsWith('image/')) throw new Error(`不是支持的图片文件：${file.name}`)
  if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/bmp', 'image/gif'].includes(file.type)) {
    throw new Error(`不支持的图片格式：${file.type || file.name}`)
  }
  const dataUrl = await readFileAsDataUrl(file)
  let meta: { width: number; height: number }
  try {
    meta = await loadImageMeta(dataUrl)
  } catch {
    throw new Error(`图片无法解码：${file.name}`)
  }
  return {
    id: newUserImageId(),
    name: file.name,
    mime: file.type === 'image/jpg' ? 'image/jpeg' : file.type,
    dataUrl,
    width: meta.width,
    height: meta.height
  }
}

export function sanitizeDataUrlForImage(dataUrl: string): string {
  return dataUrl
}
