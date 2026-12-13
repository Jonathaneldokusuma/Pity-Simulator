import { api } from './session'

const MAX_SIDE = 1600

/** Shrinks a picture in the browser, re-encodes it (dropping location data) and uploads it. */
export async function uploadImage(file: File): Promise<string> {
  if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) throw new Error('Only JPG, PNG, WebP or GIF pictures.')
  if (file.size > 15_000_000) throw new Error('That picture is over 15 MB.')
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  let quality = 0.85
  let blob: Blob | null = null
  while (quality > 0.4) {
    blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality))
    if (blob && blob.size < 2_000_000) break
    quality -= 0.15
  }
  if (!blob) throw new Error('Could not read that picture.')
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000))
  const result = await api<{ url: string }>('/api/upload', { data: btoa(binary) })
  return result.url
}
