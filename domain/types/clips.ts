export type ClipCollection = "clips" | "favorite" | "trash"
type ClipKind = "text" | "image"

export interface ClipItem {
  id: string
  kind: ClipKind
  text: string
  imagePath: string | null
  thumbnailPath: string | null
  collection: ClipCollection
  position: number
  tag: string | null
  createdAt: number
  updatedAt: number
}

/** Raw SQLite row shape for the `clips` table. */
export type ClipRow = {
  id: string
  kind: ClipKind
  text: string
  image_path: string | null
  thumbnail_path: string | null
  collection: ClipCollection
  position: number
  tag: string | null
  created_at: number
  updated_at: number
}
