import catalogJson from "@/app/catalog.json";
import type { CatalogData, CatalogProduct, LookStop, PinSpec } from "./types";

export const CATALOG: CatalogData = catalogJson as CatalogData;

const rawBasePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const BASE_PATH = rawBasePath
  ? `/${rawBasePath.replace(/^\/+|\/+$/g, "")}`
  : "";

export function withBasePath(assetPath: string): string {
  if (!assetPath) return assetPath;
  if (assetPath.startsWith("http://") || assetPath.startsWith("https://")) {
    return assetPath;
  }
  const normalized = assetPath.startsWith("/") ? assetPath : `/${assetPath}`;
  if (BASE_PATH && normalized.startsWith(`${BASE_PATH}/`)) {
    return normalized;
  }
  return `${BASE_PATH}${normalized}`;
}

export function formatUsd(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

export function getLookProducts(look: LookStop): [CatalogProduct, CatalogProduct, CatalogProduct] {
  const shoe = CATALOG.products[look.shoeId];
  const bottom = CATALOG.products[look.bottomId];
  const top = CATALOG.products[look.topId];
  return [shoe, bottom, top];
}

export function getLookPins(look: LookStop): [PinSpec, PinSpec, PinSpec] {
  const [shoe, bottom, top] = getLookProducts(look);
  return [
    { index: 1, product: shoe, xPercent: look.shoeX, yPercent: 95 },
    { index: 2, product: bottom, xPercent: 44, yPercent: 63 },
    { index: 3, product: top, xPercent: 50, yPercent: 29 },
  ];
}

export function getBundlePricing(look: LookStop): {
  originalTotal: number;
  discountedTotal: number;
} {
  const products = getLookProducts(look);
  const originalTotal = products.reduce((sum, p) => sum + p.price, 0);
  const discountedTotal = Math.round(originalTotal * (1 - CATALOG.bundleDiscountRate) * 100) / 100;
  return { originalTotal, discountedTotal };
}

export function computeBundleUnitPrices(
  products: [CatalogProduct, CatalogProduct, CatalogProduct],
  discountRate: number
): [number, number, number] {
  const rawOriginal = products.reduce((sum, p) => sum + p.price, 0);
  const targetDiscountedCents = Math.round(rawOriginal * (1 - discountRate) * 100);
  const rawCents = products.map((p) => Math.round(p.price * (1 - discountRate) * 100));
  const diff = targetDiscountedCents - rawCents.reduce((s, c) => s + c, 0);
  rawCents[2] += diff;
  return [rawCents[0] / 100, rawCents[1] / 100, rawCents[2] / 100];
}

