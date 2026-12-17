"use client";

import { motion, useReducedMotion } from "framer-motion";
import { PhotoboothStrip } from "@/components/PhotoboothStrip";

interface PrinterStripAnimationProps {
  photosA: string[];
  photosB: string[];
  poseLabels?: readonly string[];
  onPrintComplete?: () => void;
}

export function PrinterStripAnimation({
  photosA,
  photosB,
  poseLabels,
  onPrintComplete,
}: PrinterStripAnimationProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className="relative mx-auto flex w-full max-w-[380px] flex-col items-center">
      {/* Top printer hardware housing */}
      <div className="relative z-20 w-full rounded-xl border border-[#C7C4BC] bg-gradient-to-b from-[#ECEAE4] via-[#DFDDD6] to-[#C8C5BD] px-4 pt-3 pb-3.5 shadow-[0_10px_22px_-8px_rgba(0,0,0,0.22),0_1px_0_rgba(255,255,255,0.8)_inset]">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[10px] font-medium tracking-tight text-[#57544D]">
            other half
          </span>
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 rounded-full bg-[#242424]/70"
          />
        </div>
        {/* Horizontal feed slot */}
        <div className="mx-auto h-2.5 w-[94%] rounded-full bg-[#191919] shadow-[0_2px_4px_rgba(0,0,0,0.45)_inset]" />
      </div>

      {/* Vertical rails & emerging strip window */}
      <div className="relative -mt-1.5 flex w-[92%] justify-center">
        {/* Left & right metallic guide rails */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-1.5 bg-gradient-to-r from-[#D5D2CA] via-[#E5E2DA] to-[#BDBAB1]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-10 w-1.5 bg-gradient-to-r from-[#BDBAB1] via-[#E5E2DA] to-[#D5D2CA]"
        />

        {/* Strip clip container */}
        <div className="w-full overflow-hidden px-3 pt-1 pb-2">
          <motion.div
            initial={prefersReducedMotion ? { y: 0 } : { y: "-102%" }}
            animate={{ y: "0%" }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { duration: 2.1, ease: [0.22, 1, 0.36, 1] }
            }
            onAnimationComplete={() => onPrintComplete?.()}
            className="flex justify-center"
          >
            <PhotoboothStrip
              photosA={photosA}
              photosB={photosB}
              poseLabels={poseLabels}
              showFooter
              className="max-w-[312px] sm:max-w-[326px] shadow-[0_12px_28px_-12px_rgba(0,0,0,0.28)]"
            />
          </motion.div>
        </div>
      </div>

      {/* Bottom tray lip */}
      <div className="relative z-20 -mt-1 h-4 w-[95%] rounded-b-xl border border-t-0 border-[#C5C2BA] bg-gradient-to-b from-[#DFDDD6] to-[#C6C3BB] shadow-[0_8px_16px_-8px_rgba(0,0,0,0.25)]" />
    </div>
  );
}
