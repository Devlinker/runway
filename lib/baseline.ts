export interface CutoutMetrics {
  aspectRatio: number; // naturalWidth / naturalHeight
  topRatio: number; // Highest visible pixel row / height (0..1)
  bottomRatio: number; // Lowest visible pixel row / height (0..1)
  subjectHeightRatio: number; // Visible subject height / canvas height (0..1)
  footCenterRatio: number; // Horizontal center of feet (0..1)
  isOpaqueBg: boolean; // True if all 4 corners are opaque (solid background upload)
}

export const DEFAULT_METRICS: CutoutMetrics = {
  aspectRatio: 9 / 16,
  topRatio: 0.09,
  bottomRatio: 0.946,
  subjectHeightRatio: 0.856,
  footCenterRatio: 0.5,
  isOpaqueBg: false,
};

const metricsCache = new Map<string, CutoutMetrics>();
const inflightMap = new Map<string, Promise<CutoutMetrics>>();

function colorDist(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  return Math.max(Math.abs(r1 - r2), Math.abs(g1 - g2), Math.abs(b1 - b2));
}

/**
 * Samples a loaded cutout image proportionally using an offscreen canvas so
 * runway figures of ANY aspect ratio, padding, or background type normalize
 * to the same visual head-to-sole height on the shared floor baseline.
 */
export function sampleCutoutBaseline(
  src: string,
  imgEl?: HTMLImageElement | null
): Promise<CutoutMetrics> {
  const cached = metricsCache.get(src);
  if (cached) return Promise.resolve(cached);

  const pending = inflightMap.get(src);
  if (pending) return pending;

  const promise = new Promise<CutoutMetrics>((resolve) => {
    const computeFromImage = (img: HTMLImageElement) => {
      try {
        const natW = img.naturalWidth;
        const natH = img.naturalHeight;
        if (!natW || !natH) {
          resolve(DEFAULT_METRICS);
          return;
        }

        const aspectRatio = natW / natH;
        const maxDim = 320;
        const scale = Math.min(1, maxDim / Math.max(natW, natH));
        const w = Math.max(1, Math.round(natW * scale));
        const h = Math.max(1, Math.round(natH * scale));

        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) {
          resolve({ ...DEFAULT_METRICS, aspectRatio });
          return;
        }
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const { data } = ctx.getImageData(0, 0, w, h);

        // Inspect corners to distinguish transparent cutouts from opaque studio backgrounds
        const cornerCoords: Array<[number, number]> = [
          [0, 0],
          [w - 1, 0],
          [0, h - 1],
          [w - 1, h - 1],
        ];
        let opaqueCorners = 0;
        let bgR = 0;
        let bgG = 0;
        let bgB = 0;
        for (const [cx, cy] of cornerCoords) {
          const i = (cy * w + cx) * 4;
          if (data[i + 3] > 24) {
            opaqueCorners++;
            bgR += data[i];
            bgG += data[i + 1];
            bgB += data[i + 2];
          }
        }
        const isOpaqueBg = opaqueCorners === 4;
        if (isOpaqueBg) {
          bgR /= 4;
          bgG /= 4;
          bgB /= 4;
        }

        const isVisible = (pixelIdx: number, threshold = 24): boolean => {
          const a = data[pixelIdx + 3];
          if (isOpaqueBg) {
            return (
              a > 24 &&
              colorDist(data[pixelIdx], data[pixelIdx + 1], data[pixelIdx + 2], bgR, bgG, bgB) >
                threshold
            );
          }
          return a > threshold;
        };

        let topRow = 0;
        let foundTop = false;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            if (isVisible((y * w + x) * 4)) {
              topRow = y;
              foundTop = true;
              break;
            }
          }
          if (foundTop) break;
        }

        let bottomRow = h - 1;
        let foundBottom = false;
        for (let y = h - 1; y >= topRow; y--) {
          for (let x = 0; x < w; x++) {
            if (isVisible((y * w + x) * 4)) {
              bottomRow = y;
              foundBottom = true;
              break;
            }
          }
          if (foundBottom) break;
        }

        if (!foundTop || !foundBottom) {
          resolve({ ...DEFAULT_METRICS, aspectRatio, isOpaqueBg });
          return;
        }

        // Sample lowest ~3.5% band above bottomRow to find shoe horizontal midpoint
        const bandTop = Math.max(topRow, bottomRow - Math.max(4, Math.round(h * 0.035)));
        let sumX = 0;
        let count = 0;
        for (let y = bandTop; y <= bottomRow; y++) {
          for (let x = 0; x < w; x++) {
            if (isVisible((y * w + x) * 4, 28)) {
              sumX += x;
              count++;
            }
          }
        }

        const topRatio = Math.max(0, Math.min(0.95, topRow / h));
        const bottomRatio = Math.max(topRatio + 0.05, Math.min(1, (bottomRow + 1) / h));
        const subjectHeightRatio = Math.max(0.25, bottomRatio - topRatio);

        const metrics: CutoutMetrics = {
          aspectRatio,
          topRatio,
          bottomRatio,
          subjectHeightRatio,
          footCenterRatio: count > 0 ? sumX / (count * w) : 0.5,
          isOpaqueBg,
        };
        metricsCache.set(src, metrics);
        resolve(metrics);
      } catch {
        resolve(DEFAULT_METRICS);
      }
    };

    if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
      computeFromImage(imgEl);
      return;
    }

    const loader = new Image();
    loader.crossOrigin = "anonymous";
    loader.onload = () => computeFromImage(loader);
    loader.onerror = () => resolve(DEFAULT_METRICS);
    loader.src = src;
  }).finally(() => {
    inflightMap.delete(src);
  });

  inflightMap.set(src, promise);
  return promise;
}

export function getCachedCutoutMetrics(src: string): CutoutMetrics {
  return metricsCache.get(src) ?? DEFAULT_METRICS;
}
