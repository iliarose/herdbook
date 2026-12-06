"use client"

const MAX_EDGE = 1600

export function PhotoFileInput({ name = "photo" }: { name?: string }) {
  return (
    <input
      name={name}
      type="file"
      accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp,.heic,.heif"
      aria-label="Photo"
      className="text-sm"
      onChange={(event) => {
        void shrinkPhoto(event.currentTarget)
      }}
    />
  )
}

async function shrinkPhoto(input: HTMLInputElement) {
  const file = input.files?.[0]
  if (!file) return
  if (/hei[cf]$/i.test(file.name) || file.type === "image/heic" || file.type === "image/heif") return
  if (!file.type.startsWith("image/")) return
  const bitmap = await createImageBitmap(file).catch(() => null)
  if (!bitmap) return
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height))
  if (scale === 1 && file.size < 400_000) return
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext("2d")
  if (!context) return
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82))
  if (!blob) return
  const resized = new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" })
  const transfer = new DataTransfer()
  transfer.items.add(resized)
  input.files = transfer.files
}
