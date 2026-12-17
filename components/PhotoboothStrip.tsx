"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { RotateCcw } from "lucide-react";
import { Side } from "@/lib/types";

interface PhotoboothStripProps {
  photosA: (string | null)[];
  photosB: (string | null)[];
  activeSlot?: { side: Side; row: number } | null;
  videoRef?: React.RefObject<HTMLVideoElement | null>;
  countdown?: number | null;
  flashingSlot?: { side: Side; row: number } | null;
  onRetakeSlot?: (row: number) => void;
  canRetakeSlot?: (side: Side, row: number) => boolean;
  poseLabels?: readonly string[];
  showFooter?: boolean;
  className?: string;
}

export function PhotoboothStrip({
  photosA,
  photosB,
  activeSlot = null,
  videoRef,
  countdown = null,
  flashingSlot = null,
  onRetakeSlot,
  canRetakeSlot,
  poseLabels = [],
  showFooter = false,
  className = "",
}: PhotoboothStripProps) {
  const rows = [0, 1, 2, 3];

  const renderSlot = (side: Side, row: number) => {
    const photoUrl = side === "A" ? photosA[row] : photosB[row];
    const isActive = activeSlot?.side === side && activeSlot?.row === row;
    const isFlashing =
      flashingSlot?.side === side && flashingSlot?.row === row;
    const allowRetake =
      onRetakeSlot &&
      (isActive || (canRetakeSlot ? canRetakeSlot(side, row) : false));

    const label = poseLabels[row] || `Pose ${row + 1}`;
    const altText =
      side === "A"
        ? `First person — ${label}`
        : `Second person — ${label}`;

    return (
      <div
        key={`${side}-${row}`}
        className="relative aspect-[4/3] w-full overflow-hidden bg-[#0D0D0D]"
      >
        {/* Live camera preview inside the active slot */}
        {isActive && (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              aria-label={`Live camera preview for pose ${row + 1} of 4`}
              className="h-full w-full object-cover scale-x-[-1] grayscale contrast-125"
            />

            {/* Slot counter top-right */}
            <div className="pointer-events-none absolute right-2 top-2 rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-white/95">
              {row + 1}/4
            </div>

            {/* Countdown number pop */}
            <AnimatePresence mode="wait">
              {countdown !== null && countdown > 0 && (
                <motion.div
                  key={countdown}
                  initial={{ scale: 1.45, opacity: 0.35 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.85, opacity: 0 }}
                  transition={{ duration: 0.22, ease: "easeOut" }}
                  className="pointer-events-none absolute inset-0 flex items-center justify-center"
                >
                  <span
                    className="font-display text-5xl sm:text-6xl text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]"
                    aria-live="polite"
                  >
                    {countdown}
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}

        {/* Captured or stored photo */}
        {!isActive && photoUrl && (
          <motion.img
            key={photoUrl}
            src={photoUrl}
            alt={altText}
            crossOrigin="anonymous"
            initial={{ opacity: 0, scale: 1.03 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.28, ease: "easeOut" }}
            className="h-full w-full object-cover grayscale contrast-105"
          />
        )}

        {/* Subtle retake button on active or recently captured slot */}
        {allowRetake && (
          <button
            type="button"
            onClick={() => onRetakeSlot(row)}
            aria-label={`Retake pose ${row + 1}`}
            className="absolute bottom-1.5 right-1.5 z-10 inline-flex items-center gap-1 rounded-full bg-white/92 px-2 py-0.5 text-[10px] font-medium text-[#121212] shadow-sm backdrop-blur-xs transition hover:bg-white active:scale-95"
          >
            <RotateCcw className="h-2.5 w-2.5" aria-hidden="true" />
            <span>retake</span>
          </button>
        )}

        {/* Shutter flash overlay */}
        <AnimatePresence>
          {isFlashing && (
            <motion.div
              initial={{ opacity: 0.96 }}
              animate={{ opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.35, ease: "easeOut" }}
              className="pointer-events-none absolute inset-0 z-20 bg-white"
            />
          )}
        </AnimatePresence>
      </div>
    );
  };

  return (
    <div
      className={`paper-strip relative w-full max-w-[340px] sm:max-w-[360px] rounded-[3px] border border-[#E0DCD1] p-2.5 sm:p-3 ${className}`}
    >
      {/* Subtle paper grain overlay */}
      <div
        aria-hidden="true"
        className="paper-noise pointer-events-none absolute inset-0 rounded-[3px]"
      />

      <div className="relative z-10 grid grid-cols-2 gap-[6px] sm:gap-[8px]">
        {rows.map((row) => (
          <React.Fragment key={row}>
            {renderSlot("A", row)}
            {renderSlot("B", row)}
          </React.Fragment>
        ))}
      </div>

      {showFooter && (
        <div className="relative z-10 mt-2.5 flex items-center justify-between px-0.5 text-[10px] tracking-tight text-[#5F5B53]">
          <span className="font-medium text-[#121212]">other half</span>
          <span>
            {new Date().toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </span>
        </div>
      )}
    </div>
  );
}
