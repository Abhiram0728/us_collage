"use client";

import { useEffect } from "react";
import { Camera, AlertCircle } from "lucide-react";

export type CameraPromptState =
  | "closed"
  | "preprompt"
  | "denied"
  | "no-camera"
  | "unsupported";

interface CameraPermissionModalProps {
  state: CameraPromptState;
  isLoading?: boolean;
  onAllow: () => void;
  onClose: () => void;
}

export function CameraPermissionModal({
  state,
  isLoading = false,
  onAllow,
  onClose,
}: CameraPermissionModalProps) {
  useEffect(() => {
    if (state === "closed") return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [state, onClose]);

  if (state === "closed") return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="camera-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-sm rounded-2xl border border-[#DCD7CC] bg-[#F8F6F1] p-6 text-[#121212] shadow-2xl">
        <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-[#121212] text-[#F8F6F1]">
          {state === "preprompt" ? (
            <Camera className="h-5 w-5" aria-hidden="true" />
          ) : (
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          )}
        </div>

        {state === "preprompt" && (
          <>
            <h2
              id="camera-modal-title"
              className="font-display text-3xl uppercase leading-[0.95]"
            >
              Allow Camera Access
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#545049]">
              We&apos;ll use your front camera for 4 black-and-white poses with a
              3-second timer. Photos are private to your shared link and expire
              after 7 days.
            </p>
            <div className="mt-6 flex items-center gap-4">
              <button
                type="button"
                onClick={onAllow}
                disabled={isLoading}
                className="inline-flex h-11 items-center justify-center rounded-full bg-[#121212] px-6 text-xs font-semibold uppercase tracking-wider text-[#F8F6F1] transition hover:bg-black disabled:opacity-50"
              >
                {isLoading ? "Starting..." : "Turn on camera"}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="text-xs font-medium uppercase tracking-wider text-[#121212] underline underline-offset-4 hover:opacity-70"
              >
                Cancel
              </button>
            </div>
          </>
        )}

        {state === "denied" && (
          <>
            <h2
              id="camera-modal-title"
              className="font-display text-3xl uppercase leading-[0.95]"
            >
              Camera Was Blocked
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#545049]">
              Your browser blocked camera access. To take photos:
            </p>
            <ul className="mt-2.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-[#545049]">
              <li>
                <strong>iPhone Safari:</strong> Tap <strong>aA</strong> or the
                camera icon in the address bar → Website Settings → Camera →
                Allow.
              </li>
              <li>
                <strong>Android / Desktop Chrome:</strong> Tap the lock or tune
                icon next to the URL → Permissions → Camera → Allow.
              </li>
            </ul>
            <div className="mt-6 flex items-center gap-4">
              <button
                type="button"
                onClick={onAllow}
                disabled={isLoading}
                className="inline-flex h-11 items-center justify-center rounded-full bg-[#121212] px-6 text-xs font-semibold uppercase tracking-wider text-[#F8F6F1] transition hover:bg-black disabled:opacity-50"
              >
                {isLoading ? "Checking..." : "Try again"}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="text-xs font-medium uppercase tracking-wider text-[#121212] underline underline-offset-4 hover:opacity-70"
              >
                Close
              </button>
            </div>
          </>
        )}

        {state === "no-camera" && (
          <>
            <h2
              id="camera-modal-title"
              className="font-display text-3xl uppercase leading-[0.95]"
            >
              No Camera Found
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#545049]">
              We couldn&apos;t detect a camera on this device. Connect a webcam or
              open this link on your phone to join the photobooth.
            </p>
            <div className="mt-6">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-11 items-center justify-center rounded-full bg-[#121212] px-6 text-xs font-semibold uppercase tracking-wider text-[#F8F6F1] transition hover:bg-black"
              >
                Got it
              </button>
            </div>
          </>
        )}

        {state === "unsupported" && (
          <>
            <h2
              id="camera-modal-title"
              className="font-display text-3xl uppercase leading-[0.95]"
            >
              Camera Unavailable
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#545049]">
              Camera access requires a secure HTTPS connection and a modern
              browser such as Safari or Chrome.
            </p>
            <div className="mt-6">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-11 items-center justify-center rounded-full bg-[#121212] px-6 text-xs font-semibold uppercase tracking-wider text-[#F8F6F1] transition hover:bg-black"
              >
                Close
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
