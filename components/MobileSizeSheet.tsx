"use client";

import React, { useEffect, useRef } from "react";
import type { CatalogProduct } from "@/lib/types";
import {
  formatPrice,
  getEffectiveProductPrice,
  isProductOutOfStock,
  withBasePath,
} from "@/lib/catalog";

interface MobileSizeSheetProps {
  product: CatalogProduct | null;
  currency: string;
  selectedSize?: string;
  bundlePromptText?: string | null;
  onClose: () => void;
  onSelectSize: (productId: string, size: string) => void;
  onAddSinglePiece: (product: CatalogProduct) => void;
}

export function MobileSizeSheet({
  product,
  currency,
  selectedSize,
  bundlePromptText,
  onClose,
  onSelectSize,
  onAddSinglePiece,
}: MobileSizeSheetProps) {
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!product) return;
    closeRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [product, onClose]);

  if (!product) return null;

  const outOfStock = isProductOutOfStock(product);
  const effectivePrice = getEffectiveProductPrice(product);
  const onSale = effectivePrice < product.price;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mobile-sheet-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-[#151413]/45 flex items-end justify-center min-[750px]:hidden"
    >
      <div className="w-full bg-white rounded-t-[20px] border-t border-[#C8C8C8] px-5 pt-4 pb-[max(20px,env(safe-area-inset-bottom))] shadow-2xl">
        <div className="w-10 h-1 bg-[#C8C8C8] rounded-full mx-auto mb-4" aria-hidden="true" />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-[62px] h-[78px] shrink-0 bg-[#F3F3F3] overflow-hidden flex items-center justify-center">
              {product.thumbnail ? (
                <img
                  src={withBasePath(product.thumbnail)}
                  alt={product.name}
                  className="w-full h-full object-contain p-1"
                />
              ) : null}
            </div>

            <div>
              <div className="text-[10px] tracking-[0.08em] uppercase text-[#66625C]">
                {product.vendor}
              </div>
              <h3 id="mobile-sheet-title" className="mt-0.5 text-[15px] font-normal text-[#151413]">
                {product.name}
              </h3>
              <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                <span className="text-[14px] text-[#151413]">
                  {formatPrice(effectivePrice, currency)}
                </span>
                {onSale && (
                  <span className="text-[11px] text-[#66625C] line-through">
                    {formatPrice(product.price, currency)}
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close size selector"
            className="w-8 h-8 inline-flex items-center justify-center border border-[#C8C8C8] text-[#151413] cursor-pointer"
          >
            <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path
                d="M2.5 2.5L11.5 11.5M11.5 2.5L2.5 11.5"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="square"
              />
            </svg>
          </button>
        </div>

        <p className="mt-4 text-[12px] text-[#66625C]">
          {outOfStock
            ? "Currently out of stock"
            : bundlePromptText ?? "Select your size"}
        </p>

        {product.sizes.length === 0 ? (
          <p className="mt-2.5 text-[12px] text-[#66625C]">No sizes available.</p>
        ) : (
          <div className="mt-2.5 flex flex-wrap gap-2">
            {product.sizes.map((size) => {
              const active = selectedSize === size;
              return (
                <button
                  key={size}
                  type="button"
                  disabled={outOfStock}
                  onClick={() => onSelectSize(product.id, size)}
                  aria-pressed={active}
                  className={`px-3.5 h-9 text-[12px] border transition-colors ${
                    outOfStock
                      ? "border-[#E6E5E3] bg-[#F5F5F5] text-[#66625C] cursor-not-allowed"
                      : active
                        ? "border-[#151413] bg-[#151413] text-white cursor-pointer"
                        : "border-[#C8C8C8] bg-white text-[#151413] cursor-pointer"
                  }`}
                >
                  {size}
                </button>
              );
            })}
          </div>
        )}

        {!bundlePromptText && (
          <button
            type="button"
            disabled={!selectedSize || outOfStock}
            onClick={() => onAddSinglePiece(product)}
            className={`mt-5 w-full h-[44px] text-[13px] font-nav border transition-colors ${
              selectedSize && !outOfStock
                ? "bg-[#000000] text-white border-[#000000] cursor-pointer"
                : "bg-white text-[#66625C] border-[#C8C8C8] cursor-not-allowed"
            }`}
          >
            {outOfStock
              ? "Out of stock"
              : selectedSize
                ? `Add piece · ${formatPrice(effectivePrice, currency)}`
                : "Choose a size"}
          </button>
        )}
      </div>
    </div>
  );
}
