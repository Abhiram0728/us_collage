import { Redis } from "@upstash/redis";
import { put, del } from "@vercel/blob";
import { nanoid } from "nanoid";
import fs from "node:fs/promises";
import path from "node:path";
import {
  PhotoboothSession,
  SESSION_TTL_SECONDS,
  Side,
} from "@/lib/types";

const LOCAL_STORAGE_ROOT = path.join(process.cwd(), ".local-storage");
const LOCAL_SESSIONS_DIR = path.join(LOCAL_STORAGE_ROOT, "sessions");
const LOCAL_BLOBS_DIR = path.join(LOCAL_STORAGE_ROOT, "blobs");

function getRedisCredentials(): { url: string; token: string } | null {
  const url =
    process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "";
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "";

  if (url && token) {
    return { url, token };
  }
  return null;
}

let cachedRedis: Redis | null = null;

function getRedisClient(): Redis | null {
  if (cachedRedis) return cachedRedis;
  const creds = getRedisCredentials();
  if (!creds) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "Missing Redis credentials (UPSTASH_REDIS_REST_URL/TOKEN or KV_REST_API_URL/TOKEN)."
      );
    }
    return null;
  }
  cachedRedis = new Redis({ url: creds.url, token: creds.token });
  return cachedRedis;
}

function hasBlobToken(): boolean {
  if (process.env.BLOB_READ_WRITE_TOKEN) return true;
  if (process.env.NODE_ENV === "production") {
    throw new Error("Missing BLOB_READ_WRITE_TOKEN environment variable.");
  }
  return false;
}

function sessionKey(id: string): string {
  return `session:${id}`;
}

export async function getSession(
  id: string
): Promise<PhotoboothSession | null> {
  const redis = getRedisClient();
  if (redis) {
    const data = await redis.get<PhotoboothSession>(sessionKey(id));
    if (!data) return null;
    if (new Date(data.expiresAt).getTime() <= Date.now()) {
      await redis.del(sessionKey(id));
      return null;
    }
    return data;
  }

  // Local dev fallback
  try {
    const filePath = path.join(LOCAL_SESSIONS_DIR, `${id}.json`);
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as PhotoboothSession;
    if (new Date(parsed.expiresAt).getTime() <= Date.now()) {
      await fs.unlink(filePath).catch(() => undefined);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function saveSession(session: PhotoboothSession): Promise<void> {
  const remainingSeconds = Math.max(
    60,
    Math.ceil((new Date(session.expiresAt).getTime() - Date.now()) / 1000)
  );
  const ttl = Math.min(SESSION_TTL_SECONDS, remainingSeconds);

  const redis = getRedisClient();
  if (redis) {
    await redis.set(sessionKey(session.id), session, { ex: ttl });
    return;
  }

  await fs.mkdir(LOCAL_SESSIONS_DIR, { recursive: true });
  await fs.writeFile(
    path.join(LOCAL_SESSIONS_DIR, `${session.id}.json`),
    JSON.stringify(session, null, 2),
    "utf8"
  );
}

export async function deleteSessionRecord(id: string): Promise<void> {
  const redis = getRedisClient();
  if (redis) {
    await redis.del(sessionKey(id));
    return;
  }

  await fs
    .unlink(path.join(LOCAL_SESSIONS_DIR, `${id}.json`))
    .catch(() => undefined);
}

function extensionForMime(mimeType: string): string {
  if (mimeType === "image/webp") return "webp";
  if (mimeType === "image/png") return "png";
  return "jpg";
}

export async function uploadSessionPhoto(
  sessionId: string,
  side: Side,
  index: number,
  buffer: Buffer,
  contentType: string
): Promise<string> {
  const ext = extensionForMime(contentType);
  const filename = `strips/${sessionId}/${side.toLowerCase()}-${index}-${nanoid(6)}.${ext}`;

  if (hasBlobToken()) {
    const blob = await put(filename, buffer, {
      access: "public",
      contentType,
      addRandomSuffix: false,
    });
    return blob.url;
  }

  // Local dev fallback
  const localFile = path.join(LOCAL_BLOBS_DIR, filename);
  await fs.mkdir(path.dirname(localFile), { recursive: true });
  await fs.writeFile(localFile, buffer);
  return `/api/local-blob/${filename}`;
}

export async function deleteSessionBlobs(urls: string[]): Promise<void> {
  if (urls.length === 0) return;

  const remoteUrls = urls.filter((u) => u.startsWith("http"));
  const localUrls = urls.filter((u) => u.startsWith("/api/local-blob/"));

  if (remoteUrls.length > 0 && hasBlobToken()) {
    await del(remoteUrls).catch(() => undefined);
  }

  for (const localUrl of localUrls) {
    const rel = localUrl.replace("/api/local-blob/", "");
    const resolved = path.resolve(LOCAL_BLOBS_DIR, rel);
    if (resolved.startsWith(path.resolve(LOCAL_BLOBS_DIR))) {
      await fs.unlink(resolved).catch(() => undefined);
    }
  }
}

// In-memory rate limit fallback for local dev without Redis
const localRateMap = new Map<string, { count: number; resetAt: number }>();

export async function checkRateLimit(
  ip: string,
  bucket: string,
  limit: number,
  windowSeconds: number
): Promise<{ allowed: boolean; remaining: number }> {
  const key = `ratelimit:${bucket}:${ip}`;
  const redis = getRedisClient();

  if (redis) {
    const count = await redis.incr(key);
    if (count === 1) {
      await redis.expire(key, windowSeconds);
    }
    return {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
    };
  }

  const now = Date.now();
  const entry = localRateMap.get(key);
  if (!entry || entry.resetAt <= now) {
    localRateMap.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    return { allowed: true, remaining: limit - 1 };
  }
  entry.count += 1;
  return {
    allowed: entry.count <= limit,
    remaining: Math.max(0, limit - entry.count),
  };
}
