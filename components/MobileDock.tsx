"use client";

import React, { useEffect, useRef } from "react";
import type { CatalogData, CatalogProduct, LookStop } from "@/lib/types";
import {
  formatPrice,
  getBundlePricing,
  getEffectiveProductPrice,
  getLookProducts,
  isProductOutOfStock,
  withBasePath,
} from "@/lib/catalog";

interface MobileDockProps {
  look: LookStop;
  catalog: CatalogData;
  selectedSizes: Record<string, string>;
  highlightedProductId: string | null;
  isFavorite: boolean;
  feedbackMessage: string | null;
  onOpenSizeSheet: (productId: string) => void;
  onAddFullLook: () => void;
  onToggleFavorite: () => void;
}

export function MobileDock({
  look,
  catalog,
  selectedSizes,
  highlightedProductId,
  isFavorite,
  feedbackMessage,
  onOpenSizeSheet,
  onAddFullLook,
  onToggleFavorite,
}: MobileDockProps) {
  const products = getLookProducts(look, catalog);
  const purchasableCount = products.filter((p) => !isProductOutOfStock(p)).length;
  const { originalTotal, discountedTotal, discountPercentage } =
    getBundlePricing(look, catalog);
  const pieceLabel = `${products.length} ${products.length === 1 ? "piece" : "pieces"}`;
  const hasDiscount = discountPercentage > 0 && discountedTotal < originalTotal;
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    if (!highlightedProductId) return;
    const card = cardRefs.current[highlightedProductId];
    if (card) {
      card.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }, [highlightedProductId]);

  return (
    <section
      aria-label={`Look ${look.stop}: ${look.label} products`}
      className="min-[750px]:hidden shrink-0 bg-white rounded-t-[20px] border-t border-[#C8C8C8] shadow-[0_-6px_22px_rgba(21,20,19,0.06)] px-4 pt-4 pb-[max(16px,env(safe-area-inset-bottom))] z-20 relative"
    >
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h2 className="text-[16px] font-normal tracking-[-0.01em] text-[#151413] truncate">
            {look.label}
          </h2>
          <span className="text-[12px] text-[#66625C] shrink-0">{pieceLabel}</span>
        </div>

        <button
          type="button"
          onClick={onToggleFavorite}
          aria-pressed={isFavorite}
          aria-label={isFavorite ? `Remove Look ${look.stop} from favorites` : `Favorite Look ${look.stop}`}
          className={`w-8 h-8 shrink-0 inline-flex items-center justify-center border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#151413] cursor-pointer ${
            isFavorite
              ? "border-[#151413] bg-[#151413] text-white"
              : "border-[#C8C8C8] bg-white text-[#151413]"
          }`}
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 18 18"
            fill={isFavorite ? "currentColor" : "none"}
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <path
              d="M9 15.25L7.9125 14.26C4.05 10.7575 1.5 8.4475 1.5 5.625C1.5 3.315 3.315 1.5 5.625 1.5C6.93 1.5 8.1825 2.1075 9 3.0675C9.8175 2.1075 11.07 1.5 12.375 1.5C14.685 1.5 16.5 3.315 16.5 5.625C16.5 8.4475 13.95 10.7575 10.0875 14.2675L9 15.25Z"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>

      {/* Horizontally snapping product strip with 62 px thumbnails */}
      <div className="flex gap-2.5 overflow-x-auto snap-x snap-mandatory panel-scroll pb-2">
        {products.map((product: CatalogProduct, idx: number) => {
          const pieceNum = idx + 1;
          const chosenSize = selectedSizes[product.id];
          const isHighlighted = highlightedProductId === product.id;
          const outOfStock = isProductOutOfStock(product);
          const effectivePrice = getEffectiveProductPrice(product);
          const onSale = effectivePrice < product.price;
          const hasLink = Boolean(product.url && product.url !== "#");

          return (
            <div
              key={product.id}
              ref={(el) => {
                cardRefs.current[product.id] = el;
              }}
              className={`snap-start shrink-0 w-[238px] p-2.5 border transition-colors flex items-center gap-3 ${
                isHighlighted
                  ? "border-[#151413] bg-[#F7F6F4]"
                  : "border-[#C8C8C8] bg-white"
              }`}
            >
              <div className="relative w-[62px] h-[78px] shrink-0 bg-[#F3F3F3] overflow-hidden flex items-center justify-center">
                {product.thumbnail ? (
                  <img
                    src={withBasePath(product.thumbnail)}
                    alt={product.name}
                    className="w-full h-full object-contain p-1"
                  />
                ) : null}
                <span
                  aria-hidden="true"
                  className="absolute top-1 left-1 w-4 h-4 rounded-full bg-white border border-[#151413] text-[#151413] text-[9px] font-nav flex items-center justify-center tabular-nums"
                >
                  {pieceNum}
                </span>
              </div>

              <div className="flex-1 min-w-0">
                <div className="text-[9px] tracking-[0.08em] uppercase text-[#66625C] truncate">
                  {product.vendor}
                </div>
                {hasLink ? (
                  <a
                    href={product.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-0.5 block text-[12px] leading-[1.25] text-[#151413] truncate hover:underline"
                  >
                    {product.name}
                  </a>
                ) : (
                  <div className="mt-0.5 text-[12px] leading-[1.25] text-[#151413] truncate">
                    {product.name}
                  </div>
                )}
                <div className="mt-1 flex items-center justify-between gap-1.5">
                  <div className="flex items-baseline gap-1 tabular-nums truncate">
                    <span className="text-[12px] text-[#151413]">
                      {formatPrice(effectivePrice, catalog.currency)}
                    </span>
                    {onSale && (
                      <span className="text-[10px] text-[#66625C] line-through">
                        {formatPrice(product.price, catalog.currency)}
                      </span>
                    )}
                  </div>
                  {outOfStock ? (
                    <span className="text-[9px] px-1 py-0.5 border border-[#C8C8C8] text-[#66625C] uppercase shrink-0">
                      Sold out
                    </span>
                  ) : chosenSize ? (
                    <span className="text-[10px] px-1.5 py-0.5 border border-[#C8C8C8] text-[#151413] shrink-0">
                      {chosenSize}
                    </span>
                  ) : null}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenSizeSheet(product.id)}
                aria-label={`Select size for ${product.name}`}
                className="w-7 h-7 shrink-0 inline-flex items-center justify-center border border-[#C8C8C8] text-[#151413] hover:border-[#151413] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#151413] cursor-pointer"
              >
                <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                  <path d="M6 1.5V10.5M1.5 6H10.5" stroke="currentColor" strokeWidth="1.4" />
                </svg>
              </button>
            </div>
          );
        })}
      </div>

      {feedbackMessage && (
        <div
          role="status"
          aria-live="polite"
          className="mt-2 text-[11px] text-[#151413] bg-[#F5F5F5] px-2.5 py-1 border border-[#C8C8C8]"
        >
          {feedbackMessage}
        </div>
      )}

      {/* Mobile purchase button showing discounted price */}
      <div className="mt-3 flex items-center justify-between text-[11px] text-[#66625C] mb-2">
        <span>
          {hasDiscount && products.length > 1
            ? `Bundle all ${products.length} and save ${discountPercentage}%`
            : `Shop all ${pieceLabel} together`}
        </span>
        {hasDiscount && (
          <span className="line-through tabular-nums">
            {formatPrice(originalTotal, catalog.currency)}
          </span>
        )}
      </div>

      <button
        type="button"
        disabled={purchasableCount === 0}
        onClick={onAddFullLook}
        className={`purchase-btn w-full h-[44px] px-4 flex items-center justify-between text-[13px] font-nav ${
          purchasableCount === 0 ? "opacity-40 cursor-not-allowed" : "cursor-pointer"
        }`}
      >
        <span>
          {purchasableCount === 0
            ? "Out of stock"
            : purchasableCount > 1
              ? `Add all ${purchasableCount} · ${formatPrice(discountedTotal, catalog.currency)}`
              : `Add piece · ${formatPrice(discountedTotal, catalog.currency)}`}
        </span>
        <svg
          width="17"
          height="17"
          viewBox="0 0 18 18"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path
            d="M2.5 5.5H13.5L12.75 15.75H3.25L2.5 5.5Z"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <path
            d="M5.5 5.5V4.25C5.5 2.86929 6.61929 1.75 8 1.75C9.38071 1.75 10.5 2.86929 10.5 4.25V5.5"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
          <path
            d="M14.5 1.75V5.75M12.5 3.75H16.5"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinecap="square"
          />
        </svg>
      </button>
    </section>
  );
}
