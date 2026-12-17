import { NextRequest, NextResponse } from "next/server";
import { nanoid } from "nanoid";
import { PhotoboothSession, SESSION_TTL_SECONDS } from "@/lib/types";
import { checkRateLimit, saveSession } from "@/lib/storage";
import { getClientIp } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request);
    const rate = await checkRateLimit(ip, "create_session", 20, 600);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: "rate_limited",
          message: "Too many strips started recently. Please wait a few minutes.",
        },
        { status: 429 }
      );
    }

    const now = Date.now();
    const session: PhotoboothSession = {
      id: nanoid(12),
      photosA: [],
      photosB: [],
      status: "waiting_for_a",
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + SESSION_TTL_SECONDS * 1000).toISOString(),
    };

    await saveSession(session);

    return NextResponse.json({ session }, { status: 201 });
  } catch (err) {
    console.error("POST /api/session error:", err);
    return NextResponse.json(
      {
        error: "server_error",
        message: "Could not start a new photobooth session. Please try again.",
      },
      { status: 500 }
    );
  }
}
