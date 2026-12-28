import type { BagRow } from "./types";

const BAG_STORAGE_KEY = "runway_styling_bag_v1";
const FAVORITES_STORAGE_KEY = "runway_favorites_v1";
export const MAX_BAG_ROW_QUANTITY = 20;

export function makeBagRowKey(productId: string, size: string, unitPrice: number): string {
  return `${productId}__${size}__${unitPrice.toFixed(2)}`;
}

export function loadBagRows(): BagRow[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(BAG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is BagRow =>
          item &&
          typeof item.productId === "string" &&
          typeof item.size === "string" &&
          typeof item.unitPrice === "number" &&
          typeof item.quantity === "number"
      )
      .map((item) => ({
        ...item,
        key: makeBagRowKey(item.productId, item.size, item.unitPrice),
        quantity: Math.max(1, Math.min(MAX_BAG_ROW_QUANTITY, Math.round(item.quantity))),
      }));
  } catch {
    return [];
  }
}

export function saveBagRows(rows: BagRow[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(BAG_STORAGE_KEY, JSON.stringify(rows));
  } catch {
    // Ignore storage quota errors
  }
}

export function upsertBagRows(existing: BagRow[], additions: Omit<BagRow, "key">[]): BagRow[] {
  const next = existing.map((row) => ({ ...row }));
  for (const add of additions) {
    const key = makeBagRowKey(add.productId, add.size, add.unitPrice);
    const found = next.find((r) => r.key === key);
    if (found) {
      found.quantity = Math.min(MAX_BAG_ROW_QUANTITY, found.quantity + add.quantity);
    } else {
      next.push({
        key,
        productId: add.productId,
        size: add.size,
        unitPrice: add.unitPrice,
        originalUnitPrice: add.originalUnitPrice,
        quantity: Math.max(1, Math.min(MAX_BAG_ROW_QUANTITY, add.quantity)),
        isBundleItem: add.isBundleItem,
        bundleDiscountPercentage: add.bundleDiscountPercentage,
      });
    }
  }
  return next;
}

export function loadFavorites(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === "string");
  } catch {
    return [];
  }
}

export function saveFavorites(photoIds: string[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(photoIds));
  } catch {
    // Ignore storage quota errors
  }
}

