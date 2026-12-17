import { PhotoboothApp } from "@/components/PhotoboothApp";
import { getSession } from "@/lib/storage";
import { isValidSessionId } from "@/lib/validation";
import { PhotoboothSession } from "@/lib/types";

export const dynamic = "force-dynamic";

interface HomePageProps {
  searchParams: Promise<{ t?: string | string[] }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = await searchParams;
  const rawToken = Array.isArray(params.t) ? params.t[0] : params.t;
  const sessionId = rawToken?.trim() || null;

  let initialSession: PhotoboothSession | null = null;
  let initialError: string | null = null;

  if (sessionId) {
    if (!isValidSessionId(sessionId)) {
      initialError = "This photobooth link looks invalid.";
    } else {
      try {
        initialSession = await getSession(sessionId);
        if (!initialSession) {
          initialError =
            "This photobooth strip has expired or been deleted.";
        }
      } catch (err) {
        console.error("Failed to load session on SSR:", err);
        initialError =
          "Unable to load this photobooth strip right now. Please try again.";
      }
    }
  }

  return (
    <PhotoboothApp
      initialSessionId={sessionId}
      initialSession={initialSession}
      initialError={initialError}
    />
  );
}
