import type { CatalogData, CatalogProduct, LookStop, PinSpec } from "./types";

const rawBasePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const BASE_PATH = rawBasePath
  ? `/${rawBasePath.replace(/^\/+|\/+$/g, "")}`
  : "";

const currencyFormatterCache = new Map<string, Intl.NumberFormat>();

export function withBasePath(assetPath: string): string {
  if (!assetPath) return assetPath;
  if (
    assetPath.startsWith("http://") ||
    assetPath.startsWith("https://") ||
    assetPath.startsWith("data:")
  ) {
    return assetPath;
  }
  const normalized = assetPath.startsWith("/") ? assetPath : `/${assetPath}`;
  if (BASE_PATH && normalized.startsWith(`${BASE_PATH}/`)) {
    return normalized;
  }
  return `${BASE_PATH}${normalized}`;
}

export function roundMoney(amount: number): number {
  return Math.round(amount * 100) / 100;
}

export function formatPrice(amount: number, currency = "USD"): string {
  const code = (currency || "USD").toUpperCase();
  let formatter = currencyFormatterCache.get(code);
  if (!formatter) {
    const locale = code === "INR" ? "en-IN" : "en-US";
    try {
      formatter = new Intl.NumberFormat(locale, {
        style: "currency",
        currency: code,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      currencyFormatterCache.set(code, formatter);
    } catch {
      return `${code} ${amount.toFixed(2)}`;
    }
  }
  return formatter.format(amount);
}

export function getEffectiveProductPrice(product: CatalogProduct): number {
  if (
    typeof product.salePrice === "number" &&
    Number.isFinite(product.salePrice) &&
    product.salePrice > 0 &&
    product.salePrice < product.price
  ) {
    return product.salePrice;
  }
  return product.price;
}

export function isProductOutOfStock(product: CatalogProduct): boolean {
  return typeof product.stock === "number" && product.stock <= 0;
}

export function isExternalUrl(url: string | undefined): boolean {
  if (!url) return false;
  return url.startsWith("http://") || url.startsWith("https://");
}

export async function fetchLiveCatalog(): Promise<CatalogData> {
  const res = await fetch(withBasePath("/api/store/lookbook"), {
    cache: "no-store",
  });
  if (!res.ok) {
    const payload = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payload?.error || `Failed to load lookbook (HTTP ${res.status})`);
  }
  const data = (await res.json()) as CatalogData;
  if (!data || !Array.isArray(data.looks) || !data.products) {
    throw new Error("Invalid lookbook response from server");
  }
  return data;
}

export function getLookProducts(
  look: LookStop,
  catalog: CatalogData
): CatalogProduct[] {
  if (Array.isArray(look.products) && look.products.length > 0) {
    const resolved: CatalogProduct[] = [];
    const ordered = [...look.products].sort(
      (a, b) => (a.position ?? 0) - (b.position ?? 0)
    );
    for (const item of ordered) {
      const fresh = catalog.products[item.id];
      resolved.push(fresh ?? item);
    }
    if (resolved.length > 0) return resolved;
  }

  const ids = [look.shoeId, look.bottomId, look.topId].filter(
    (id): id is string => typeof id === "string" && id.length > 0
  );
  const seen = new Set<string>();
  const legacy: CatalogProduct[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    const prod = catalog.products[id];
    if (prod) {
      seen.add(id);
      legacy.push(prod);
    }
  }
  return legacy;
}

export function getLookPins(
  look: LookStop,
  catalog: CatalogData
): PinSpec[] {
  if (Array.isArray(look.pins) && look.pins.length > 0) {
    const dynamicPins: PinSpec[] = [];
    for (const pin of look.pins) {
      const prod = catalog.products[pin.productId];
      if (!prod) continue;
      dynamicPins.push({
        index: pin.index,
        product: prod,
        xPercent: pin.xPercent,
        yPercent: pin.yPercent,
        label: pin.label,
      });
    }
    if (dynamicPins.length > 0) return dynamicPins;
  }

  const products = getLookProducts(look, catalog);
  const count = products.length;
  if (count === 0) return [];

  return products.map((product, idx) => {
    const cat = (product.categorySlug || product.category || "").toLowerCase();
    let xPercent = idx % 2 === 0 ? 48 : 44;
    let yPercent = count === 1 ? 50 : Math.round(90 - (idx / (count - 1)) * 60);

    if (cat.includes("shoe") || cat.includes("foot") || cat.includes("sneaker")) {
      xPercent = typeof look.shoeX === "number" ? look.shoeX : 36;
      yPercent = 92;
    } else if (cat.includes("bottom") || cat.includes("pant") || cat.includes("denim") || cat.includes("trouser")) {
      xPercent = 45;
      yPercent = 62;
    } else if (cat.includes("top") || cat.includes("shirt") || cat.includes("hoodie") || cat.includes("jacket") || cat.includes("tee") || cat.includes("crew")) {
      xPercent = 50;
      yPercent = 29;
    }

    return {
      index: idx + 1,
      product,
      xPercent,
      yPercent,
    };
  });
}

export function getBundlePricing(
  look: LookStop,
  catalog: CatalogData
): {
  title: string;
  originalTotal: number;
  discountedTotal: number;
  discountPercentage: number;
} {
  if (look.bundle) {
    return {
      title: look.bundle.title || "Complete the look",
      originalTotal: look.bundle.originalTotal,
      discountedTotal: look.bundle.bundlePrice,
      discountPercentage: look.bundle.discountPercentage,
    };
  }
  const products = getLookProducts(look, catalog);
  const originalTotal = roundMoney(
    products.reduce((sum, p) => sum + getEffectiveProductPrice(p), 0)
  );
  const rate = products.length > 1 ? catalog.bundleDiscountRate : 0;
  const discountedTotal = roundMoney(originalTotal * (1 - rate));
  return {
    title: "Complete the look",
    originalTotal,
    discountedTotal,
    discountPercentage: Math.round(rate * 100),
  };
}

export function computeBundleUnitPrices(
  products: CatalogProduct[],
  discountRate: number
): number[] {
  if (products.length === 0) return [];
  const effectivePrices = products.map((p) => getEffectiveProductPrice(p));
  const rawOriginal = effectivePrices.reduce((sum, p) => sum + p, 0);
  const clampedRate = Math.max(0, Math.min(1, discountRate));
  const targetDiscountedCents = Math.round(rawOriginal * (1 - clampedRate) * 100);
  const rawCents = effectivePrices.map((p) =>
    Math.round(p * (1 - clampedRate) * 100)
  );
  const diff = targetDiscountedCents - rawCents.reduce((s, c) => s + c, 0);
  rawCents[rawCents.length - 1] += diff;
  return rawCents.map((c) => c / 100);
}
