export interface CutoutMetrics {
  bottomRatio: number; // Lowest non-transparent row / height (0..1)
  footCenterRatio: number; // Horizontal center of feet (0..1)
}

const DEFAULT_METRICS: CutoutMetrics = {
  bottomRatio: 0.946,
  footCenterRatio: 0.5,
};

const metricsCache = new Map<string, CutoutMetrics>();
const inflightMap = new Map<string, Promise<CutoutMetrics>>();

/**
 * Samples alpha channel from the bottom of a loaded transparent cutout image
 * using an offscreen canvas so all runway figures align their soles to a
 * shared floor baseline without cropping shoes.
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
        const w = Math.min(216, img.naturalWidth || 216);
        const h = Math.min(384, img.naturalHeight || 384);
        if (w <= 0 || h <= 0) {
          resolve(DEFAULT_METRICS);
          return;
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) {
          resolve(DEFAULT_METRICS);
          return;
        }
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const { data } = ctx.getImageData(0, 0, w, h);

        let bottomRow = h - 1;
        let found = false;
        for (let y = h - 1; y >= 0; y--) {
          for (let x = 0; x < w; x++) {
            const alpha = data[(y * w + x) * 4 + 3];
            if (alpha > 24) {
              bottomRow = y;
              found = true;
              break;
            }
          }
          if (found) break;
        }

        if (!found) {
          resolve(DEFAULT_METRICS);
          return;
        }

        // Sample the lowest ~4% of pixels above bottomRow to find shoe horizontal midpoint
        const bandTop = Math.max(0, bottomRow - Math.max(4, Math.round(h * 0.035)));
        let sumX = 0;
        let count = 0;
        for (let y = bandTop; y <= bottomRow; y++) {
          for (let x = 0; x < w; x++) {
            if (data[(y * w + x) * 4 + 3] > 28) {
              sumX += x;
              count++;
            }
          }
        }

        const metrics: CutoutMetrics = {
          bottomRatio: Math.min(1, (bottomRow + 1) / h),
          footCenterRatio: count > 0 ? sumX / (count * w) : 0.5,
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

