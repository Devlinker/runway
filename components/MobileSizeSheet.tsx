"use client";

import React, { useEffect, useRef } from "react";
import type { CatalogProduct } from "@/lib/types";
import { formatUsd, withBasePath } from "@/lib/catalog";

interface MobileSizeSheetProps {
  product: CatalogProduct | null;
  selectedSize?: string;
  bundlePromptText?: string | null;
  onClose: () => void;
  onSelectSize: (productId: string, size: string) => void;
  onAddSinglePiece: (product: CatalogProduct) => void;
}

export function MobileSizeSheet({
  product,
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
            <div className="w-[62px] h-[78px] shrink-0 bg-[#F5F5F5] overflow-hidden">
              <img
                src={withBasePath(product.thumbnail)}
                alt={product.name}
                width={62}
                height={78}
                className="w-full h-full object-cover"
              />
            </div>

            <div>
              <div className="text-[10px] tracking-[0.08em] uppercase text-[#66625C]">
                {product.vendor}
              </div>
              <h3 id="mobile-sheet-title" className="mt-0.5 text-[15px] font-normal text-[#151413]">
                {product.name}
              </h3>
              <div className="mt-1 text-[14px] text-[#151413] tabular-nums">
                {formatUsd(product.price)}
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
          {bundlePromptText ?? "Select your size"}
        </p>

        <div className="mt-2.5 flex flex-wrap gap-2">
          {product.sizes.map((size) => {
            const active = selectedSize === size;
            return (
              <button
                key={size}
                type="button"
                onClick={() => onSelectSize(product.id, size)}
                aria-pressed={active}
                className={`px-3.5 h-9 text-[12px] border transition-colors cursor-pointer ${
                  active
                    ? "border-[#151413] bg-[#151413] text-white"
                    : "border-[#C8C8C8] bg-white text-[#151413]"
                }`}
              >
                {size}
              </button>
            );
          })}
        </div>

        {!bundlePromptText && (
          <button
            type="button"
            disabled={!selectedSize}
            onClick={() => onAddSinglePiece(product)}
            className={`mt-5 w-full h-[44px] text-[13px] font-nav border transition-colors ${
              selectedSize
                ? "bg-[#000000] text-white border-[#000000] cursor-pointer"
                : "bg-white text-[#66625C] border-[#C8C8C8] cursor-not-allowed"
            }`}
          >
            {selectedSize ? `Add piece · ${formatUsd(product.price)}` : "Choose a size"}
          </button>
        )}
      </div>
    </div>
  );
}

