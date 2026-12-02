// Shrinks receipt photos before upload so scans are quick and stay under free-tier limits.
export const MAX_SIDE = 1600
export const JPEG_QUALITY = 0.8

// New size that fits inside max x max and keeps the shape. Never makes an image bigger.
export function fitWithin(width, height, max = MAX_SIDE) {
  const longest = Math.max(width, height)
  if (!longest || longest <= max) return { width, height }
  const scale = max / longest
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

// Returns a smaller JPEG File (longest side 1600px, quality 0.8). If anything goes wrong, returns the original file.
export async function resizeReceiptImage(file) {
  try {
    const bitmap = await createImageBitmap(file)
    const { width, height } = fitWithin(bitmap.width, bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff' // PNGs may be transparent, and JPEG has no transparency
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(bitmap, 0, 0, width, height)
    bitmap.close?.()
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY))
    if (!blob) return file
    const name = file.name.replace(/\.[^.]+$/, '') || 'receipt'
    return new File([blob], `${name}.jpg`, { type: 'image/jpeg' })
  } catch {
    return file
  }
}
