"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { MotionConfig, AnimatePresence, motion } from "framer-motion";
import { Check, Share2, Download, Trash2, RefreshCw } from "lucide-react";
import { COUNTDOWN_SECONDS, POSES } from "@/config/poses";
import { PhotoboothSession, Side } from "@/lib/types";
import {
  CapturedPhoto,
  captureVideoFrame,
  renderPrintableStripPng,
} from "@/lib/image-processing";
import { StarIcon } from "@/components/StarIcon";
import { PhotoboothStrip } from "@/components/PhotoboothStrip";
import { PrinterStripAnimation } from "@/components/PrinterStripAnimation";
import {
  CameraPermissionModal,
  CameraPromptState,
} from "@/components/CameraPermissionModal";

type ViewMode =
  | "landing_a"
  | "capturing"
  | "review_b"
  | "uploading"
  | "ready_a"
  | "waiting_b_landing"
  | "waiting_a_reopened"
  | "complete"
  | "deleted"
  | "error";

interface PhotoboothAppProps {
  initialSessionId: string | null;
  initialSession: PhotoboothSession | null;
  initialError: string | null;
}

function creatorStorageKey(id: string) {
  return `other-half:creator:${id}`;
}

export function PhotoboothApp({
  initialSessionId,
  initialSession,
  initialError,
}: PhotoboothAppProps) {
  const [session, setSession] = useState<PhotoboothSession | null>(
    initialSession
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError);

  const [mode, setMode] = useState<ViewMode>(() => {
    if (initialError) return "error";
    if (!initialSession) return "landing_a";
    if (initialSession.status === "complete") return "complete";
    if (initialSession.status === "waiting_for_b") return "waiting_b_landing";
    return "landing_a";
  });

  // Capture state
  const [captureSide, setCaptureSide] = useState<Side>("A");
  const [capturedPhotos, setCapturedPhotos] = useState<(CapturedPhoto | null)[]>([
    null,
    null,
    null,
    null,
  ]);
  const capturedRef = useRef<(CapturedPhoto | null)[]>([
    null,
    null,
    null,
    null,
  ]);
  const [activeRow, setActiveRow] = useState<number>(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [flashingSlot, setFlashingSlot] = useState<{
    side: Side;
    row: number;
  } | null>(null);
  const [captureTick, setCaptureTick] = useState(0);

  // Camera state
  const [cameraModal, setCameraModal] = useState<CameraPromptState>("closed");
  const [isStartingCamera, setIsStartingCamera] = useState(false);
  const streamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [streamReadyId, setStreamReadyId] = useState(0);

  // Friend B landing caption cycling
  const [cyclingPoseIndex, setCyclingPoseIndex] = useState(0);

  // Upload & actions state
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [copiedToast, setCopiedToast] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [printFinished, setPrintFinished] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Keep ref in sync with state
  useEffect(() => {
    capturedRef.current = capturedPhotos;
  }, [capturedPhotos]);

  const isCreatorStored = useSyncExternalStore(
    useCallback(() => () => {}, []),
    () => {
      if (!initialSessionId) return false;
      try {
        return window.localStorage.getItem(creatorStorageKey(initialSessionId)) === "1";
      } catch {
        return false;
      }
    },
    () => false
  );

  const effectiveMode: ViewMode =
    mode === "waiting_b_landing" && isCreatorStored
      ? "waiting_a_reopened"
      : mode;

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const revokeCapturedUrls = useCallback((items: (CapturedPhoto | null)[]) => {
    items.forEach((item) => {
      if (item?.previewUrl) {
        URL.revokeObjectURL(item.previewUrl);
      }
    });
  }, []);

  // Cleanup camera and object URLs on unmount
  useEffect(() => {
    return () => {
      stopCamera();
      revokeCapturedUrls(capturedRef.current);
    };
  }, [stopCamera, revokeCapturedUrls]);

  // Poll every ~10 seconds when Person A is waiting for Person B
  useEffect(() => {
    if (
      (effectiveMode !== "ready_a" && effectiveMode !== "waiting_a_reopened") ||
      !session?.id
    ) {
      return;
    }

    const interval = window.setInterval(async () => {
      try {
        const res = await fetch(`/api/session/${session.id}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as { session: PhotoboothSession };
        if (data.session?.status === "complete") {
          setSession(data.session);
          setPrintFinished(false);
          setMode("complete");
        }
      } catch {
        // Silent retry on next poll interval
      }
    }, 10000);

    return () => window.clearInterval(interval);
  }, [effectiveMode, session?.id]);

  // Cycle pose captions on Friend B's waiting screen
  useEffect(() => {
    if (mode !== "waiting_b_landing") return;
    const timer = window.setInterval(() => {
      setCyclingPoseIndex((prev) => (prev + 1) % POSES.length);
    }, 2600);
    return () => window.clearInterval(timer);
  }, [mode]);

  const shareUrl = useMemo(() => {
    if (!session?.id) return "";
    if (typeof window !== "undefined") {
      return `${window.location.origin}/?t=${session.id}`;
    }
    return `/?t=${session.id}`;
  }, [session?.id]);

  // Attach MediaStream whenever active video slot mounts
  useEffect(() => {
    if (mode !== "capturing") return;
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream) return;

    if (video.srcObject !== stream) {
      video.srcObject = stream;
    }
    video.play().catch(() => {
      // Autoplay with muted+playsInline succeeds on iOS/Android/Desktop
    });
  }, [mode, activeRow, streamReadyId]);

  const uploadCapturedSide = useCallback(
    async (side: Side, photosToUpload: CapturedPhoto[]) => {
      setMode("uploading");
      setUploadError(null);

      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 30000);

      try {
        let targetSessionId = session?.id;

        if (side === "A" && !targetSessionId) {
          const createRes = await fetch("/api/session", {
            method: "POST",
            signal: controller.signal,
          });
          const createJson = await createRes.json().catch(() => ({}));
          if (!createRes.ok || !createJson.session?.id) {
            throw new Error(
              createJson.message || "Could not create photobooth session."
            );
          }
          targetSessionId = createJson.session.id as string;
        }

        if (!targetSessionId) {
          throw new Error("Missing session identifier.");
        }

        const formData = new FormData();
        formData.append("side", side);
        photosToUpload.forEach((photo, idx) => {
          formData.append("photos", photo.blob, `pose-${idx + 1}.jpg`);
        });

        const uploadRes = await fetch(
          `/api/session/${targetSessionId}/photos`,
          {
            method: "POST",
            body: formData,
            signal: controller.signal,
          }
        );

        const uploadJson = await uploadRes.json().catch(() => ({}));
        if (!uploadRes.ok || !uploadJson.session) {
          throw new Error(
            uploadJson.message || "Upload failed. Please check your connection."
          );
        }

        const updatedSession = uploadJson.session as PhotoboothSession;
        setSession(updatedSession);

        if (side === "A") {
          try {
            window.localStorage.setItem(
              creatorStorageKey(updatedSession.id),
              "1"
            );
            window.history.replaceState(null, "", `/?t=${updatedSession.id}`);
          } catch {
            // Ignore history/storage restrictions
          }
          setMode("ready_a");
        } else {
          setPrintFinished(false);
          setMode("complete");
        }
      } catch (err) {
        const message =
          err instanceof DOMException && err.name === "AbortError"
            ? "Upload timed out on a slow connection. Your photos are still safe — tap Retry."
            : err instanceof Error
              ? err.message
              : "Upload failed. Please try again.";
        setUploadError(message);
      } finally {
        window.clearTimeout(timeout);
      }
    },
    [session]
  );

  // Countdown + shutter + auto-advance loop during capture
  useEffect(() => {
    if (mode !== "capturing") return;

    let cancelled = false;
    let remaining = COUNTDOWN_SECONDS;

    const timeouts: number[] = [];
    const initTimeout = window.setTimeout(() => {
      if (!cancelled) setCountdown(remaining);
    }, 0);
    timeouts.push(initTimeout);

    const interval = window.setInterval(() => {
      if (cancelled) return;
      remaining -= 1;

      if (remaining > 0) {
        setCountdown(remaining);
        return;
      }

      window.clearInterval(interval);
      setCountdown(null);

      const video = videoRef.current;
      if (!video || video.readyState < 2) {
        // Video not ready yet, retry tick for same slot
        const retryTimeout = window.setTimeout(() => {
          if (!cancelled) setCaptureTick((t) => t + 1);
        }, 400);
        timeouts.push(retryTimeout);
        return;
      }

      setFlashingSlot({ side: captureSide, row: activeRow });
      const flashTimeout = window.setTimeout(() => {
        if (!cancelled) setFlashingSlot(null);
      }, 360);
      timeouts.push(flashTimeout);

      captureVideoFrame(video)
        .then((photo) => {
          if (cancelled) {
            URL.revokeObjectURL(photo.previewUrl);
            return;
          }

          const nextPhotos = [...capturedRef.current];
          const previous = nextPhotos[activeRow];
          if (previous?.previewUrl) {
            URL.revokeObjectURL(previous.previewUrl);
          }
          nextPhotos[activeRow] = photo;
          capturedRef.current = nextPhotos;
          setCapturedPhotos(nextPhotos);

          const advanceTimeout = window.setTimeout(() => {
            if (cancelled) return;

            const nextEmptyIndex = nextPhotos.findIndex((p) => p === null);
            if (nextEmptyIndex === -1) {
              // All 4 captured!
              stopCamera();
              const valid = nextPhotos.filter(
                (p): p is CapturedPhoto => p !== null
              );
              if (captureSide === "A") {
                uploadCapturedSide("A", valid);
              } else {
                setMode("review_b");
              }
            } else {
              setActiveRow(nextEmptyIndex);
              setCaptureTick((t) => t + 1);
            }
          }, 950);
          timeouts.push(advanceTimeout);
        })
        .catch(() => {
          if (!cancelled) {
            const retryTimeout = window.setTimeout(() => {
              if (!cancelled) setCaptureTick((t) => t + 1);
            }, 600);
            timeouts.push(retryTimeout);
          }
        });
    }, 1000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      timeouts.forEach((id) => window.clearTimeout(id));
    };
  }, [
    mode,
    activeRow,
    captureSide,
    captureTick,
    stopCamera,
    uploadCapturedSide,
  ]);

  const requestCameraAndStart = useCallback(
    async (side: Side, startAtRow = 0) => {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraModal("unsupported");
        return;
      }

      setIsStartingCamera(true);
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: "user",
              width: { ideal: 1280 },
              height: { ideal: 960 },
            },
            audio: false,
          });
        } catch (primaryErr) {
          // Fallback without resolution hints if hardware rejects ideal constraints
          if (
            primaryErr instanceof DOMException &&
            (primaryErr.name === "OverconstrainedError" ||
              primaryErr.name === "ConstraintNotSatisfiedError")
          ) {
            stream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: "user" },
              audio: false,
            });
          } else {
            throw primaryErr;
          }
        }

        stopCamera();
        streamRef.current = stream;
        setStreamReadyId((id) => id + 1);
        setCameraModal("closed");
        setCaptureSide(side);
        setActiveRow(startAtRow);
        setMode("capturing");
        setCaptureTick((t) => t + 1);
      } catch (err) {
        if (err instanceof DOMException) {
          if (
            err.name === "NotAllowedError" ||
            err.name === "PermissionDeniedError"
          ) {
            setCameraModal("denied");
          } else if (
            err.name === "NotFoundError" ||
            err.name === "DevicesNotFoundError"
          ) {
            setCameraModal("no-camera");
          } else {
            setCameraModal("unsupported");
          }
        } else {
          setCameraModal("denied");
        }
      } finally {
        setIsStartingCamera(false);
      }
    },
    [stopCamera]
  );

  const handleOpenCameraPrompt = (side: Side) => {
    setCaptureSide(side);
    setCameraModal("preprompt");
  };

  const handleRetakeSingleSlot = async (row: number) => {
    const next = [...capturedRef.current];
    if (next[row]?.previewUrl) {
      URL.revokeObjectURL(next[row]!.previewUrl);
    }
    next[row] = null;
    capturedRef.current = next;
    setCapturedPhotos(next);

    if (!streamRef.current) {
      await requestCameraAndStart(captureSide, row);
    } else {
      setActiveRow(row);
      setMode("capturing");
      setCaptureTick((t) => t + 1);
    }
  };

  const handleRetakeWholeStrip = async (side: Side) => {
    revokeCapturedUrls(capturedRef.current);
    const empty: (CapturedPhoto | null)[] = [null, null, null, null];
    capturedRef.current = empty;
    setCapturedPhotos(empty);
    setUploadError(null);
    await requestCameraAndStart(side, 0);
  };

  const handleSendOrShareLink = async () => {
    if (!shareUrl) return;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: "other half",
          text: "Your half of our photobooth strip is waiting.",
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedToast(true);
      window.setTimeout(() => setCopiedToast(false), 2400);
    } catch {
      // Fallback selection copy
      const input = document.createElement("input");
      input.value = shareUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      document.body.removeChild(input);
      setCopiedToast(true);
      window.setTimeout(() => setCopiedToast(false), 2400);
    }
  };

  const handleDownloadStrip = async () => {
    if (!session || session.photosA.length < 4 || session.photosB.length < 4) {
      return;
    }
    setIsDownloading(true);
    try {
      const dateStr = new Date(session.createdAt).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
      const pngBlob = await renderPrintableStripPng(
        session.photosA,
        session.photosB,
        dateStr
      );
      const url = URL.createObjectURL(pngBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `other-half-${session.id}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      setErrorMessage("Could not generate PNG download. Please try again.");
    } finally {
      setIsDownloading(false);
    }
  };

  const handleDeleteStrip = async () => {
    if (!session?.id) return;
    setIsDeleting(true);
    try {
      await fetch(`/api/session/${session.id}`, { method: "DELETE" });
      try {
        window.localStorage.removeItem(creatorStorageKey(session.id));
        window.history.replaceState(null, "", "/");
      } catch {
        // Ignore
      }
      setSession(null);
      setConfirmDelete(false);
      setMode("deleted");
    } catch {
      setUploadError("Could not delete strip right now. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleMakeAnother = () => {
    stopCamera();
    revokeCapturedUrls(capturedRef.current);
    const empty: (CapturedPhoto | null)[] = [null, null, null, null];
    capturedRef.current = empty;
    setCapturedPhotos(empty);
    setSession(null);
    setErrorMessage(null);
    setUploadError(null);
    setConfirmDelete(false);
    setPrintFinished(false);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", "/");
    }
    setMode("landing_a");
  };

  // Compute the 4x2 photos arrays to display in the strip
  const displayPhotosA: (string | null)[] = useMemo(() => {
    if (mode === "capturing" && captureSide === "A") {
      return capturedPhotos.map((p) => p?.previewUrl ?? null);
    }
    if (mode === "uploading" && captureSide === "A") {
      return capturedPhotos.map((p) => p?.previewUrl ?? null);
    }
    if (session?.photosA?.length) {
      return [0, 1, 2, 3].map((i) => session.photosA[i] ?? null);
    }
    return [null, null, null, null];
  }, [mode, captureSide, capturedPhotos, session]);

  const displayPhotosB: (string | null)[] = useMemo(() => {
    if (
      (mode === "capturing" || mode === "review_b" || mode === "uploading") &&
      captureSide === "B"
    ) {
      return capturedPhotos.map((p) => p?.previewUrl ?? null);
    }
    if (session?.photosB?.length) {
      return [0, 1, 2, 3].map((i) => session.photosB[i] ?? null);
    }
    return [null, null, null, null];
  }, [mode, captureSide, capturedPhotos, session]);

  const rightCaptionIndex =
    mode === "capturing"
      ? activeRow
      : effectiveMode === "waiting_b_landing"
        ? cyclingPoseIndex
        : null;

  const canRetakeSlot = (side: Side, row: number) => {
    if (mode === "capturing" && side === captureSide) {
      return capturedPhotos[row] !== null;
    }
    if (mode === "review_b" && side === "B") {
      return capturedPhotos[row] !== null;
    }
    return false;
  };

  return (
    <MotionConfig reducedMotion="user">
      <main className="mx-auto flex min-h-dvh w-full max-w-[1220px] flex-col justify-center px-5 py-6 sm:px-8 lg:px-12">
        {/* Mobile wordmark at top */}
        <div className="mb-4 flex items-center justify-between lg:hidden">
          <span className="text-sm font-normal tracking-tight text-[#121212]">
            other half
          </span>
        </div>

        {/* Deleted or Error full-card views */}
        {(effectiveMode === "error" || effectiveMode === "deleted") && (
          <div className="mx-auto max-w-md text-center lg:text-left">
            <StarIcon className="mx-auto mb-4 h-7 w-7 text-[#121212] lg:mx-0" />
            <h1 className="font-display text-5xl uppercase leading-[0.94] sm:text-6xl">
              {effectiveMode === "deleted" ? "Strip Deleted" : "Link Unavailable"}
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-[#524E47]">
              {effectiveMode === "deleted"
                ? "All photos from this strip have been permanently removed."
                : errorMessage ||
                  "This photobooth link doesn't exist, was deleted, or expired after 7 days."}
            </p>
            <div className="mt-7">
              <button
                type="button"
                onClick={handleMakeAnother}
                className="inline-flex h-11 items-center justify-center rounded-full bg-[#121212] px-7 text-xs font-semibold uppercase tracking-wider text-[#F8F6F1] transition hover:bg-black"
              >
                Start a new strip
              </button>
            </div>
          </div>
        )}

        {/* Complete / Printing view */}
        {effectiveMode === "complete" && session && (
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-[minmax(260px,1fr)_auto_minmax(220px,1fr)] lg:gap-12">
            {/* Left column */}
            <div className="order-2 flex flex-col items-start lg:order-1">
              <span className="mb-5 hidden text-sm font-normal tracking-tight text-[#121212] lg:block">
                other half
              </span>
              <StarIcon className="mb-4 h-7 w-7 text-[#121212]" />
              <h1 className="font-display text-5xl uppercase leading-[0.93] sm:text-6xl">
                {printFinished ? (
                  <>
                    Your Strip
                    <br />
                    Is Ready
                  </>
                ) : (
                  <>
                    Printing
                    <br />
                    Your Strip
                  </>
                )}
              </h1>
              <p className="mt-4 max-w-[300px] text-sm leading-relaxed text-[#524E47]">
                4 poses, 2 cities. Download your strip or send the finished link
                to your friend.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleDownloadStrip}
                  disabled={isDownloading}
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-[#121212] px-6 text-xs font-semibold uppercase tracking-wider text-[#F8F6F1] transition hover:bg-black disabled:opacity-60"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {isDownloading ? "Preparing..." : "DOWNLOAD STRIP"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleSendOrShareLink}
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-[#121212] px-5 text-xs font-semibold uppercase tracking-wider text-[#121212] transition hover:bg-[#121212]/5"
                >
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>SHARE</span>
                </button>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={handleMakeAnother}
                  className="text-xs font-semibold uppercase tracking-wider text-[#121212] underline underline-offset-4 hover:opacity-70"
                >
                  MAKE ANOTHER
                </button>

                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1 text-xs text-[#6B675F] underline underline-offset-4 hover:text-[#121212]"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    <span>Delete my strip</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={handleDeleteStrip}
                      disabled={isDeleting}
                      className="font-semibold text-red-700 underline underline-offset-4"
                    >
                      {isDeleting ? "Deleting..." : "Confirm delete"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="text-[#5F5B53] underline underline-offset-4"
                    >
                      Cancel
                    </button>
                  </span>
                )}
              </div>
            </div>

            {/* Center printer animation */}
            <div className="order-1 flex justify-center lg:order-2">
              <PrinterStripAnimation
                photosA={session.photosA}
                photosB={session.photosB}
                poseLabels={POSES}
                onPrintComplete={() => setPrintFinished(true)}
              />
            </div>

            {/* Right balancing column on desktop */}
            <div className="order-3 hidden lg:block" aria-hidden="true" />
          </div>
        )}

        {/* Active 3-column photobooth layout (Landing, Capture, Review, Uploading, Ready A, Waiting B) */}
        {effectiveMode !== "error" &&
          effectiveMode !== "deleted" &&
          effectiveMode !== "complete" && (
          <div className="grid grid-cols-1 items-center gap-7 lg:grid-cols-[minmax(260px,1fr)_auto_minmax(240px,1fr)] lg:gap-12">
            {/* LEFT COLUMN: Wordmark, Star, Headline, Buttons */}
            <div className="order-3 flex flex-col items-start lg:order-1">
              <span className="mb-5 hidden text-sm font-normal tracking-tight text-[#121212] lg:block">
                other half
              </span>

              <StarIcon className="mb-4 h-7 w-7 text-[#121212]" />

              {/* Headlines per screen */}
              {((effectiveMode === "landing_a") ||
                (effectiveMode === "capturing" && captureSide === "A") ||
                (effectiveMode === "uploading" && captureSide === "A")) && (
                <h1 className="font-display text-5xl uppercase leading-[0.93] sm:text-6xl">
                  4 POSES
                  <br />
                  1 SONG
                  <br />2 CITIES
                </h1>
              )}

              {effectiveMode === "ready_a" && (
                <h1 className="font-display text-5xl uppercase leading-[0.93] sm:text-6xl">
                  YOUR HALF
                  <br />
                  IS READY
                </h1>
              )}

              {(effectiveMode === "waiting_b_landing" ||
                effectiveMode === "waiting_a_reopened" ||
                ((effectiveMode === "capturing" ||
                  effectiveMode === "review_b" ||
                  effectiveMode === "uploading") &&
                  captureSide === "B")) && (
                <h1 className="font-display text-5xl uppercase leading-[0.93] sm:text-6xl">
                  YOUR HALF
                  <br />
                  IS WAITING
                </h1>
              )}

              {/* Contextual Copy & Actions */}
              {effectiveMode === "landing_a" && (
                <>
                  <div className="mt-6">
                    <button
                      type="button"
                      onClick={() => handleOpenCameraPrompt("A")}
                      className="inline-flex h-11 items-center justify-center rounded-full bg-[#121212] px-8 text-xs font-semibold uppercase tracking-wider text-[#F8F6F1] transition hover:bg-black active:scale-[0.98]"
                    >
                      START
                    </button>
                  </div>
                  <p className="mt-4 max-w-[270px] text-xs leading-relaxed text-[#646058]">
                    Photos are stored for 7 days so your friend can join.
                    Nothing is public.
                  </p>
                </>
              )}

              {mode === "capturing" && (
                <div className="mt-5 flex flex-col items-start gap-2">
                  <p className="text-xs leading-relaxed text-[#524E47]">
                    {captureSide === "A"
                      ? `Capturing pose ${activeRow + 1} of 4.`
                      : `Match your friend's pose on the left (${activeRow + 1}/4).`}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleRetakeWholeStrip(captureSide)}
                    className="text-xs font-semibold uppercase tracking-wider text-[#121212] underline underline-offset-4 hover:opacity-70"
                  >
                    RESTART STRIP
                  </button>
                </div>
              )}

              {mode === "review_b" && (
                <>
                  <p className="mt-4 max-w-[280px] text-sm leading-relaxed text-[#524E47]">
                    All 4 poses captured. Print the finished strip or retake
                    before locking it in.
                  </p>
                  <div className="mt-6 flex items-center gap-5">
                    <button
                      type="button"
                      onClick={() => {
                        const valid = capturedPhotos.filter(
                          (p): p is CapturedPhoto => p !== null
                        );
                        if (valid.length === 4) {
                          uploadCapturedSide("B", valid);
                        }
                      }}
                      className="inline-flex h-11 items-center justify-center rounded-full bg-[#121212] px-7 text-xs font-semibold uppercase tracking-wider text-[#F8F6F1] transition hover:bg-black"
                    >
                      PRINT STRIP
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRetakeWholeStrip("B")}
                      className="text-xs font-semibold uppercase tracking-wider text-[#121212] underline underline-offset-4 hover:opacity-70"
                    >
                      RETAKE
                    </button>
                  </div>
                </>
              )}

              {mode === "uploading" && (
                <div className="mt-5">
                  {!uploadError ? (
                    <div className="flex items-center gap-2.5 text-sm text-[#4A463F]">
                      <RefreshCw
                        className="h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                      <span>Developing your photos...</span>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <p className="max-w-[280px] text-sm text-red-700">
                        {uploadError}
                      </p>
                      <div className="flex items-center gap-5">
                        <button
                          type="button"
                          onClick={() => {
                            const valid = capturedPhotos.filter(
                              (p): p is CapturedPhoto => p !== null
                            );
                            if (valid.length === 4) {
                              uploadCapturedSide(captureSide, valid);
                            }
                          }}
                          className="inline-flex h-11 items-center justify-center rounded-full bg-[#121212] px-7 text-xs font-semibold uppercase tracking-wider text-[#F8F6F1] transition hover:bg-black"
                        >
                          RETRY UPLOAD
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRetakeWholeStrip(captureSide)}
                          className="text-xs font-semibold uppercase tracking-wider text-[#121212] underline underline-offset-4 hover:opacity-70"
                        >
                          RETAKE
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {(effectiveMode === "ready_a" ||
                effectiveMode === "waiting_a_reopened") && (
                <>
                  <p className="mt-4 max-w-[300px] text-sm leading-relaxed text-[#524E47]">
                    {effectiveMode === "ready_a"
                      ? "Send this link to your friend. They'll see the pose you left them and finish each photo from their room."
                      : "Waiting for your friend to finish their half. This page updates automatically."}
                  </p>

                  <div className="mt-6 flex items-center gap-5">
                    <button
                      type="button"
                      onClick={handleSendOrShareLink}
                      className="inline-flex h-11 items-center justify-center rounded-full bg-[#121212] px-7 text-xs font-semibold uppercase tracking-wider text-[#F8F6F1] transition hover:bg-black active:scale-[0.98]"
                    >
                      SEND THE LINK
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRetakeWholeStrip("A")}
                      className="text-xs font-semibold uppercase tracking-wider text-[#121212] underline underline-offset-4 hover:opacity-70"
                    >
                      RETAKE
                    </button>
                  </div>

                  {shareUrl && (
                    <p className="mt-3 max-w-[300px] break-all text-[11px] leading-snug text-[#6A665E]">
                      {shareUrl}
                    </p>
                  )}

                  <div className="mt-4">
                    {!confirmDelete ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="inline-flex items-center gap-1 text-[11px] text-[#6A665E] underline underline-offset-4 hover:text-[#121212]"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                        <span>Delete my strip</span>
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-2 text-xs">
                        <button
                          type="button"
                          onClick={handleDeleteStrip}
                          disabled={isDeleting}
                          className="font-semibold text-red-700 underline underline-offset-4"
                        >
                          {isDeleting ? "Deleting..." : "Confirm delete"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="text-[#5F5B53] underline underline-offset-4"
                        >
                          Cancel
                        </button>
                      </span>
                    )}
                  </div>
                </>
              )}

              {effectiveMode === "waiting_b_landing" && (
                <>
                  <p className="mt-4 max-w-[290px] text-sm leading-relaxed text-[#524E47]">
                    Your friend already shot their half. Match each pose in the
                    right column to complete the strip.
                  </p>
                  <div className="mt-6">
                    <button
                      type="button"
                      onClick={() => handleOpenCameraPrompt("B")}
                      className="inline-flex h-11 items-center justify-center rounded-full bg-[#121212] px-8 text-xs font-semibold uppercase tracking-wider text-[#F8F6F1] transition hover:bg-black active:scale-[0.98]"
                    >
                      JOIN IN
                    </button>
                  </div>
                  <p className="mt-4 max-w-[270px] text-xs leading-relaxed text-[#646058]">
                    Photos are stored for 7 days. Nothing is public.
                  </p>
                </>
              )}
            </div>

            {/* CENTER COLUMN: Photobooth Strip */}
            <div className="order-1 flex justify-center lg:order-2">
              <PhotoboothStrip
                photosA={displayPhotosA}
                photosB={displayPhotosB}
                activeSlot={
                  mode === "capturing"
                    ? { side: captureSide, row: activeRow }
                    : null
                }
                videoRef={videoRef}
                countdown={mode === "capturing" ? countdown : null}
                flashingSlot={flashingSlot}
                onRetakeSlot={handleRetakeSingleSlot}
                canRetakeSlot={canRetakeSlot}
                poseLabels={POSES}
              />
            </div>

            {/* RIGHT COLUMN: Pose Caption + Progress Dash */}
            <div className="order-2 flex min-h-[76px] flex-col items-start justify-center lg:order-3">
              <AnimatePresence mode="wait">
                {rightCaptionIndex !== null && (
                  <motion.div
                    key={rightCaptionIndex}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.24, ease: "easeOut" }}
                    className="w-full max-w-[270px]"
                  >
                    <p
                      className="font-display text-2xl uppercase leading-[1.02] text-[#121212] sm:text-3xl"
                      aria-live="polite"
                    >
                      {POSES[rightCaptionIndex]}
                    </p>
                    <div
                      aria-hidden="true"
                      className="mt-3 h-[2.5px] w-7 bg-[#121212]"
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        )}

        {/* Copied! Toast */}
        <AnimatePresence>
          {copiedToast && (
            <motion.div
              role="status"
              aria-live="polite"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className="fixed bottom-6 left-1/2 z-50 inline-flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#121212] px-5 py-2.5 text-xs font-medium text-[#F8F6F1] shadow-lg"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copied!</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Camera permission pre-prompt & error modal */}
        <CameraPermissionModal
          state={cameraModal}
          isLoading={isStartingCamera}
          onAllow={() => requestCameraAndStart(captureSide, 0)}
          onClose={() => setCameraModal("closed")}
        />
      </main>
    </MotionConfig>
  );
}
