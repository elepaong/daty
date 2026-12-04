/**
 * Files picked before their album existed (an album made from photos), handed to the album screen to upload.
 * Kept in memory only: File objects can't go through router state reliably, and a reload has lost the pick anyway.
 */
const pending = new Map<number, File[]>()

export function stashUploads(albumId: number, files: File[]) {
  pending.set(albumId, [...(pending.get(albumId) ?? []), ...files])
}

/** The files waiting for this album, once: they're removed as they're taken. */
export function takeUploads(albumId: number) {
  const files = pending.get(albumId) ?? []
  pending.delete(albumId)
  return files
}
