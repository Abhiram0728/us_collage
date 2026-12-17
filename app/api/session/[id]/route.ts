import { NextRequest, NextResponse } from "next/server";
import {
  checkRateLimit,
  deleteSessionBlobs,
  deleteSessionRecord,
  getSession,
} from "@/lib/storage";
import { getClientIp, isValidSessionId } from "@/lib/validation";

export const runtime = "nodejs";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isValidSessionId(id)) {
    return NextResponse.json(
      {
        error: "invalid_id",
        message: "This photobooth link looks invalid.",
      },
      { status: 400 }
    );
  }

  try {
    const session = await getSession(id);
    if (!session) {
      return NextResponse.json(
        {
          error: "not_found",
          message: "This photobooth strip has expired or been deleted.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { session },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (err) {
    console.error("GET /api/session/[id] error:", err);
    return NextResponse.json(
      {
        error: "server_error",
        message: "Could not load this photobooth strip. Please retry.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isValidSessionId(id)) {
    return NextResponse.json(
      { error: "invalid_id", message: "Invalid strip link." },
      { status: 400 }
    );
  }

  try {
    const ip = getClientIp(request);
    const rate = await checkRateLimit(ip, "delete_session", 30, 600);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "rate_limited", message: "Too many requests. Please wait." },
        { status: 429 }
      );
    }

    const session = await getSession(id);
    if (!session) {
      return NextResponse.json({ deleted: true }, { status: 200 });
    }

    await deleteSessionBlobs([...session.photosA, ...session.photosB]);
    await deleteSessionRecord(id);

    return NextResponse.json({ deleted: true }, { status: 200 });
  } catch (err) {
    console.error("DELETE /api/session/[id] error:", err);
    return NextResponse.json(
      {
        error: "server_error",
        message: "Could not delete this strip. Please try again.",
      },
      { status: 500 }
    );
  }
}
