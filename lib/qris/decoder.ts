'use client';

import jsQR from 'jsqr';
import { parseQrisPayload, type ParsedQrisInfo } from './emvco';

function scanCanvas(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D
): string | null {
  const { width, height } = canvas;
  if (width <= 0 || height <= 0) return null;
  const imgData = ctx.getImageData(0, 0, width, height);
  const direct = jsQR(imgData.data, width, height, {
    inversionAttempts: 'attemptBoth',
  });
  if (direct?.data) return direct.data;

  // High-contrast binarization fallback for stylized/low-contrast QRIS posters
  const copy = new Uint8ClampedArray(imgData.data);
  for (let i = 0; i < copy.length; i += 4) {
    const gray = copy[i] * 0.299 + copy[i + 1] * 0.587 + copy[i + 2] * 0.114;
    const bw = gray > 155 ? 255 : 0;
    copy[i] = bw;
    copy[i + 1] = bw;
    copy[i + 2] = bw;
    copy[i + 3] = 255;
  }
  const binary = jsQR(copy, width, height, {
    inversionAttempts: 'attemptBoth',
  });
  return binary?.data ?? null;
}

function drawAndScan(
  img: HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  maxDim: number
): string | null {
  const ratio = Math.min(1, maxDim / Math.max(sw, sh));
  const dw = Math.max(1, Math.round(sw * ratio));
  const dh = Math.max(1, Math.round(sh * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = dw;
  canvas.height = dh;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, dw, dh);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);
  return scanCanvas(canvas, ctx);
}

/**
 * Decodes an uploaded QRIS image (PNG/JPG/WebP) in the browser using multi-scale
 * and center-crop fallbacks so full merchant QRIS posters work reliably.
 */
export function decodeQrisImageFile(file: File): Promise<{
  ok: boolean;
  rawPayload?: string;
  parsed?: ParsedQrisInfo;
  error?: string;
}> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;

        // Multi-pass scan: full frame at 3 scales + center/middle-lower poster crop
        const passes: Array<[number, number, number, number, number]> = [
          [0, 0, w, h, 1400],
          [0, 0, w, h, 850],
          [0, 0, w, h, 520],
          [w * 0.1, h * 0.15, w * 0.8, h * 0.72, 900],
          [w * 0.12, h * 0.22, w * 0.76, h * 0.68, 700],
        ];

        let decoded: string | null = null;
        for (const [sx, sy, sw, sh, maxDim] of passes) {
          decoded = drawAndScan(img, sx, sy, sw, sh, maxDim);
          if (decoded) break;
        }

        if (!decoded) {
          resolve({
            ok: false,
            error:
              'QR Code tidak terbaca di gambar ini. Pastikan foto QRIS jelas, tajam, dan tidak buram.',
          });
          return;
        }

        const parsed = parseQrisPayload(decoded);
        if (!parsed.valid) {
          resolve({
            ok: false,
            rawPayload: decoded,
            parsed,
            error:
              parsed.error ??
              'QR Code terbaca, tetapi bukan format QRIS pembayaran Indonesia.',
          });
          return;
        }

        resolve({
          ok: true,
          rawPayload: parsed.normalizedPayload ?? decoded,
          parsed,
        });
      };

      img.onerror = () => {
        resolve({
          ok: false,
          error: 'Gagal membaca file gambar. Coba gunakan format PNG atau JPG.',
        });
      };

      img.src = String(reader.result);
    };

    reader.onerror = () => {
      resolve({
        ok: false,
        error: 'Gagal membuka file gambar.',
      });
    };

    reader.readAsDataURL(file);
  });
}
