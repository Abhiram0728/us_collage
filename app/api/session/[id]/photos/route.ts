import { NextRequest, NextResponse } from "next/server";
import {
  ALLOWED_MIME_TYPES,
  MAX_PHOTO_BYTES,
  MAX_PHOTOS_PER_SIDE,
  MAX_TOTAL_UPLOAD_BYTES,
  Side,
} from "@/lib/types";
import {
  checkRateLimit,
  deleteSessionBlobs,
  getSession,
  saveSession,
  uploadSessionPhoto,
} from "@/lib/storage";
import {
  getClientIp,
  hasValidImageSignature,
  isValidSessionId,
} from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isValidSessionId(id)) {
    return NextResponse.json(
      { error: "invalid_id", message: "Invalid photobooth link." },
      { status: 400 }
    );
  }

  try {
    const ip = getClientIp(request);
    const rate = await checkRateLimit(ip, "upload_photos", 30, 600);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: "rate_limited",
          message: "Too many uploads from this connection. Please wait a bit.",
        },
        { status: 429 }
      );
    }

    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader) {
      const length = Number(contentLengthHeader);
      if (Number.isFinite(length) && length > MAX_TOTAL_UPLOAD_BYTES) {
        return NextResponse.json(
          {
            error: "payload_too_large",
            message: "Photos are too large to upload together.",
          },
          { status: 413 }
        );
      }
    }

    const formData = await request.formData();
    const rawSide = formData.get("side");
    if (rawSide !== "A" && rawSide !== "B") {
      return NextResponse.json(
        { error: "invalid_side", message: "Side must be A or B." },
        { status: 400 }
      );
    }
    const side: Side = rawSide;

    const entries = formData.getAll("photos");
    if (entries.length !== MAX_PHOTOS_PER_SIDE) {
      return NextResponse.json(
        {
          error: "invalid_count",
          message: `Expected exactly ${MAX_PHOTOS_PER_SIDE} photos.`,
        },
        { status: 400 }
      );
    }

    const validatedFiles: Array<{ buffer: Buffer; mimeType: string }> = [];
    let totalBytes = 0;

    for (const entry of entries) {
      if (!(entry instanceof File)) {
        return NextResponse.json(
          { error: "invalid_file", message: "Invalid photo payload." },
          { status: 400 }
        );
      }

      if (!ALLOWED_MIME_TYPES.has(entry.type)) {
        return NextResponse.json(
          {
            error: "invalid_mime",
            message: "Only JPEG, WebP, or PNG photos are supported.",
          },
          { status: 400 }
        );
      }

      if (entry.size === 0 || entry.size > MAX_PHOTO_BYTES) {
        return NextResponse.json(
          {
            error: "file_too_large",
            message: "Each photo must be under 2 MB.",
          },
          { status: 413 }
        );
      }

      totalBytes += entry.size;
      if (totalBytes > MAX_TOTAL_UPLOAD_BYTES) {
        return NextResponse.json(
          {
            error: "payload_too_large",
            message: "Total upload size exceeds limit.",
          },
          { status: 413 }
        );
      }

      const arrayBuffer = await entry.arrayBuffer();
      const uint8 = new Uint8Array(arrayBuffer);
      if (!hasValidImageSignature(uint8, entry.type)) {
        return NextResponse.json(
          {
            error: "invalid_image_data",
            message: "One of the uploaded files is not a valid image.",
          },
          { status: 400 }
        );
      }

      validatedFiles.push({
        buffer: Buffer.from(arrayBuffer),
        mimeType: entry.type,
      });
    }

    const session = await getSession(id);
    if (!session) {
      return NextResponse.json(
        {
          error: "not_found",
          message: "This photobooth link has expired or been deleted.",
        },
        { status: 404 }
      );
    }

    if (side === "A") {
      if (session.status === "complete" || session.photosB.length > 0) {
        return NextResponse.json(
          {
            error: "already_complete",
            message: "This strip has already been completed.",
          },
          { status: 409 }
        );
      }

      if (session.photosA.length > 0) {
        await deleteSessionBlobs(session.photosA);
      }

      const urls = await Promise.all(
        validatedFiles.map((file, index) =>
          uploadSessionPhoto(id, "A", index, file.buffer, file.mimeType)
        )
      );

      session.photosA = urls;
      session.status = "waiting_for_b";
      await saveSession(session);
      return NextResponse.json({ session }, { status: 200 });
    }

    // Side B
    if (session.photosA.length !== MAX_PHOTOS_PER_SIDE) {
      return NextResponse.json(
        {
          error: "waiting_for_a",
          message: "The first half hasn't been captured yet.",
        },
        { status: 409 }
      );
    }

    if (session.status === "complete" || session.photosB.length > 0) {
      return NextResponse.json(
        {
          error: "already_complete",
          message: "This strip has already been finished.",
        },
        { status: 409 }
      );
    }

    const urls = await Promise.all(
      validatedFiles.map((file, index) =>
        uploadSessionPhoto(id, "B", index, file.buffer, file.mimeType)
      )
    );

    session.photosB = urls;
    session.status = "complete";
    await saveSession(session);

    return NextResponse.json({ session }, { status: 200 });
  } catch (err) {
    console.error("POST /api/session/[id]/photos error:", err);
    return NextResponse.json(
      {
        error: "upload_failed",
        message: "Upload failed. Check your connection and try again.",
      },
      { status: 500 }
    );
  }
}
