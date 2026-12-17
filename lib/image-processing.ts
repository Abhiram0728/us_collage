export interface CapturedPhoto {
  blob: Blob;
  previewUrl: string;
}

const TARGET_ASPECT = 4 / 3;
const MAX_OUTPUT_WIDTH = 900;
const JPEG_QUALITY = 0.82;

/**
 * Captures the current video frame, center-crops to 4:3, mirrors horizontally
 * to match the live front-camera preview, converts to high-contrast grayscale,
 * and exports a JPEG blob <= 900px wide.
 */
export async function captureVideoFrame(
  video: HTMLVideoElement
): Promise<CapturedPhoto> {
  const srcWidth = video.videoWidth;
  const srcHeight = video.videoHeight;

  if (!srcWidth || !srcHeight) {
    throw new Error("Camera stream is not ready yet.");
  }

  const srcAspect = srcWidth / srcHeight;
  let cropW = srcWidth;
  let cropH = srcHeight;
  let cropX = 0;
  let cropY = 0;

  if (srcAspect > TARGET_ASPECT) {
    // Video is wider than 4:3: crop left/right equally
    cropW = Math.round(srcHeight * TARGET_ASPECT);
    cropX = Math.round((srcWidth - cropW) / 2);
  } else if (srcAspect < TARGET_ASPECT) {
    // Video is taller than 4:3 (e.g. mobile portrait): crop top/bottom equally
    cropH = Math.round(srcWidth / TARGET_ASPECT);
    cropY = Math.round((srcHeight - cropH) / 2);
  }

  const outWidth = Math.min(MAX_OUTPUT_WIDTH, Math.max(480, cropW));
  const outHeight = Math.round(outWidth / TARGET_ASPECT);

  const canvas = document.createElement("canvas");
  canvas.width = outWidth;
  canvas.height = outHeight;

  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw new Error("Could not initialize image canvas.");
  }

  // Mirror horizontally to match the live front-camera preview
  ctx.save();
  ctx.translate(outWidth, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(
    video,
    cropX,
    cropY,
    cropW,
    cropH,
    0,
    0,
    outWidth,
    outHeight
  );
  ctx.restore();

  // Convert to high-contrast photobooth black & white
  const imageData = ctx.getImageData(0, 0, outWidth, outHeight);
  const data = imageData.data;
  const contrast = 1.28;
  const brightnessOffset = 4;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    // Apply S-curve / linear contrast around 128
    const contrasted = (lum - 128) * contrast + 128 + brightnessOffset;
    const clamped = contrasted < 0 ? 0 : contrasted > 255 ? 255 : contrasted;

    data[i] = clamped;
    data[i + 1] = clamped;
    data[i + 2] = clamped;
  }

  ctx.putImageData(imageData, 0, 0);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) {
          resolve(result);
        } else {
          reject(new Error("Failed to encode photo."));
        }
      },
      "image/jpeg",
      JPEG_QUALITY
    );
  });

  const previewUrl = URL.createObjectURL(blob);
  return { blob, previewUrl };
}

async function loadImageForCanvas(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = async () => {
      // Fallback: fetch as blob URL in case CDN cache lacked CORS header on first try
      try {
        const res = await fetch(src, { mode: "cors" });
        if (!res.ok) throw new Error("Image fetch failed");
        const blob = await res.blob();
        const objectUrl = URL.createObjectURL(blob);
        const retryImg = new Image();
        retryImg.onload = () => {
          URL.revokeObjectURL(objectUrl);
          resolve(retryImg);
        };
        retryImg.onerror = () => {
          URL.revokeObjectURL(objectUrl);
          reject(new Error("Could not load photo for export."));
        };
        retryImg.src = objectUrl;
      } catch (err) {
        reject(err);
      }
    };
    img.src = src;
  });
}

/**
 * Renders the finished 4x2 photobooth strip onto a cream paper PNG client-side,
 * complete with "other half" footer mark and date.
 */
export async function renderPrintableStripPng(
  photosA: string[],
  photosB: string[],
  dateString?: string
): Promise<Blob> {
  const cols = 2;
  const rows = 4;

  const slotW = 420;
  const slotH = 315; // 4:3
  const padX = 28;
  const padTop = 28;
  const colGap = 14;
  const rowGap = 14;
  const footerHeight = 76;

  const width = padX * 2 + slotW * cols + colGap;
  const height = padTop + rows * slotH + (rows - 1) * rowGap + footerHeight;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not initialize export canvas.");
  }

  // Cream paper background
  ctx.fillStyle = "#F7F5F0";
  ctx.fillRect(0, 0, width, height);

  // Subtle paper grain
  ctx.fillStyle = "rgba(18, 18, 18, 0.015)";
  for (let i = 0; i < 3200; i++) {
    const gx = Math.random() * width;
    const gy = Math.random() * height;
    ctx.fillRect(gx, gy, 1.5, 1.5);
  }

  // Subtle border around strip
  ctx.strokeStyle = "#E1DDD3";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  const [loadedA, loadedB] = await Promise.all([
    Promise.all(photosA.slice(0, 4).map(loadImageForCanvas)),
    Promise.all(photosB.slice(0, 4).map(loadImageForCanvas)),
  ]);

  for (let r = 0; r < rows; r++) {
    const y = padTop + r * (slotH + rowGap);

    for (let c = 0; c < cols; c++) {
      const x = padX + c * (slotW + colGap);
      const img = c === 0 ? loadedA[r] : loadedB[r];

      ctx.fillStyle = "#0D0D0D";
      ctx.fillRect(x, y, slotW, slotH);

      if (img) {
        // Center-crop cover draw in case aspect varies slightly
        const imgAspect = img.naturalWidth / img.naturalHeight;
        const slotAspect = slotW / slotH;
        let sx = 0;
        let sy = 0;
        let sw = img.naturalWidth;
        let sh = img.naturalHeight;

        if (imgAspect > slotAspect) {
          sw = img.naturalHeight * slotAspect;
          sx = (img.naturalWidth - sw) / 2;
        } else if (imgAspect < slotAspect) {
          sh = img.naturalWidth / slotAspect;
          sy = (img.naturalHeight - sh) / 2;
        }

        ctx.save();
        ctx.filter = "grayscale(100%) contrast(106%)";
        ctx.drawImage(img, sx, sy, sw, sh, x, y, slotW, slotH);
        ctx.restore();
      }
    }
  }

  // Footer text: "other half" + date
  const footerY = height - 28;
  const formattedDate =
    dateString ||
    new Date().toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });

  ctx.fillStyle = "#181818";
  ctx.font = "500 18px Inter, system-ui, -apple-system, sans-serif";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText("other half", padX, footerY);

  ctx.fillStyle = "#6B675F";
  ctx.font = "400 14px Inter, system-ui, -apple-system, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(formattedDate, width - padX, footerY);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("Could not export PNG."));
        }
      },
      "image/png",
      1.0
    );
  });
}
