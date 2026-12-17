# other half

A long-distance black-and-white photobooth. Person A takes 4 poses and shares a link; Person B opens the link, matches each pose side-by-side, and prints the finished 4×2 strip.

## Stack

- **Framework:** Next.js (App Router) + TypeScript + Tailwind CSS + Framer Motion
- **Camera & Processing:** `navigator.mediaDevices.getUserMedia` + HTML5 Canvas (4:3 center-crop, mirrored to match live preview, high-contrast B&W, ≤ 900px JPEG)
- **Storage:** Vercel Blob (photos) + Upstash Redis / Vercel KV (session state with 7-day TTL and IP rate limiting)

## Customizing Pose Captions

Edit the 4 pose strings (and countdown duration) in [`config/poses.ts`](./config/poses.ts):

```ts
export const POSES: readonly [string, string, string, string] = [
  "Pose 1: look at the camera",
  "Pose 2: hold up a heart",
  "Pose 3: lean in and smile",
  "Pose 4: strike a peace sign",
];
```

## Environment Variables

Copy `.env.example` to `.env.local` for local development with remote stores (or run `npm run dev` without them to use the local `.local-storage/` dev fallback):

| Variable | Purpose |
| --- | --- |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob read/write token for storing strip JPEG photos |
| `KV_REST_API_URL` / `UPSTASH_REDIS_REST_URL` | Redis REST endpoint for session records, 7-day TTL, and rate limits |
| `KV_REST_API_TOKEN` / `UPSTASH_REDIS_REST_TOKEN` | Redis REST auth token |
| `NEXT_PUBLIC_SITE_URL` | Optional canonical public URL for Open Graph metadata |

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Note: mobile devices on a local network require HTTPS (`vercel dev` or a tunnel) for `getUserMedia` camera access.

## Verification

```bash
npm run lint
npm run build
```

## Redeploying to Vercel

```bash
npx vercel --prod
```
# us_collage
