export type SessionStatus = "waiting_for_a" | "waiting_for_b" | "complete";

export type Side = "A" | "B";

export interface PhotoboothSession {
  id: string;
  photosA: string[];
  photosB: string[];
  status: SessionStatus;
  createdAt: string;
  expiresAt: string;
}

export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days
export const MAX_PHOTOS_PER_SIDE = 4;
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024; // 2 MB per image
export const MAX_TOTAL_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB total request
export const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/webp",
  "image/png",
]);
