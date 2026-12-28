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

interface ProductPanelProps {
  look: LookStop;
  catalog: CatalogData;
  selectedSizes: Record<string, string>;
  openSizeProductId: string | null;
  highlightedProductId: string | null;
  bundlePromptStep: { active: boolean; missingIds: string[] } | null;
  isFavorite: boolean;
  feedbackMessage: string | null;
  onToggleSizeDrawer: (productId: string) => void;
  onSelectSize: (productId: string, size: string) => void;
  onAddSinglePiece: (product: CatalogProduct) => void;
  onAddFullLook: () => void;
  onToggleFavorite: () => void;
}

export function ProductPanel({
  look,
  catalog,
  selectedSizes,
  openSizeProductId,
  highlightedProductId,
  bundlePromptStep,
  isFavorite,
  feedbackMessage,
  onToggleSizeDrawer,
  onSelectSize,
  onAddSinglePiece,
  onAddFullLook,
  onToggleFavorite,
}: ProductPanelProps) {
  const products = getLookProducts(look, catalog);
  const purchasableCount = products.filter((p) => !isProductOutOfStock(p)).length;
  const { title: bundleTitle, originalTotal, discountedTotal, discountPercentage } =
    getBundlePricing(look, catalog);
  const pieceLabel = `${products.length} ${products.length === 1 ? "piece" : "pieces"}`;
  const hasDiscount = discountPercentage > 0 && discountedTotal < originalTotal;
  const rowRefs = useRef<Record<string, HTMLLIElement | null>>({});

  useEffect(() => {
    if (!highlightedProductId) return;
    const row = rowRefs.current[highlightedProductId];
    if (row) {
      row.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [highlightedProductId]);

  return (
    <aside
      aria-label="Products in this look"
      className="hidden min-[750px]:flex w-[340px] min-[960px]:w-[380px] shrink-0 border-l border-[#C8C8C8] bg-white flex-col min-h-0"
    >
      {/* Panel header */}
      <div className="px-6 pt-6 pb-4 border-b border-[#C8C8C8] flex items-baseline justify-between shrink-0">
        <h2 className="text-[16px] font-normal tracking-[-0.01em] text-[#151413]">
          In this look
        </h2>
        <span className="text-[12px] text-[#66625C]">{pieceLabel}</span>
      </div>

      {/* Product rows */}
      <ul className="flex-1 overflow-y-auto panel-scroll divide-y divide-[#C8C8C8] m-0 p-0 list-none">
        {products.length === 0 ? (
          <li className="px-6 py-10 text-[13px] text-[#66625C]">
            No active products assigned to this look.
          </li>
        ) : (
          products.map((product, idx) => {
            const pieceNumber = idx + 1;
            const isOpen = openSizeProductId === product.id;
            const isHighlighted = highlightedProductId === product.id;
            const chosenSize = selectedSizes[product.id];
            const outOfStock = isProductOutOfStock(product);
            const effectivePrice = getEffectiveProductPrice(product);
            const onSale = effectivePrice < product.price;
            const hasLink = Boolean(product.url && product.url !== "#");
            const isPromptedForBundle =
              bundlePromptStep?.active && bundlePromptStep.missingIds[0] === product.id;

            return (
              <li
                key={product.id}
                ref={(el) => {
                  rowRefs.current[product.id] = el;
                }}
                data-product-id={product.id}
                className={`px-6 py-5 transition-colors duration-200 ${
                  isHighlighted ? "bg-[#F7F6F4]" : "bg-white"
                }`}
              >
                <div className="flex items-start gap-4">
                  {/* 92 x 115 px product thumbnail */}
                  <div className="relative w-[92px] h-[115px] shrink-0 bg-[#F3F3F3] overflow-hidden flex items-center justify-center">
                    {product.thumbnail ? (
                      <img
                        src={withBasePath(product.thumbnail)}
                        alt={product.name}
                        className="w-full h-full object-contain p-1.5"
                      />
                    ) : null}
                    <span
                      aria-hidden="true"
                      className="absolute top-1.5 left-1.5 w-5 h-5 rounded-full bg-white border border-[#151413] text-[#151413] text-[10px] font-nav flex items-center justify-center tabular-nums"
                    >
                      {pieceNumber}
                    </span>
                  </div>

                  {/* Product metadata */}
                  <div className="flex-1 min-w-0 flex flex-col justify-between min-h-[115px]">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[10px] tracking-[0.08em] uppercase text-[#66625C]">
                          {product.vendor}
                        </div>
                        {hasLink ? (
                          <a
                            href={product.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 block text-[14px] leading-[1.3] text-[#151413] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#151413]"
                          >
                            {product.name}
                          </a>
                        ) : (
                          <div className="mt-1 text-[14px] leading-[1.3] text-[#151413]">
                            {product.name}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onToggleSizeDrawer(product.id)}
                        aria-expanded={isOpen}
                        aria-label={
                          isOpen
                            ? `Close sizes for ${product.name}`
                            : `Select size for ${product.name}`
                        }
                        className={`w-7 h-7 shrink-0 inline-flex items-center justify-center border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#151413] cursor-pointer ${
                          isOpen
                            ? "border-[#151413] bg-[#151413] text-white"
                            : "border-[#C8C8C8] text-[#151413] hover:border-[#151413]"
                        }`}
                      >
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 12 12"
                          fill="none"
                          aria-hidden="true"
                          className={`transition-transform duration-200 ${isOpen ? "rotate-45" : ""}`}
                        >
                          <path
                            d="M6 1.5V10.5M1.5 6H10.5"
                            stroke="currentColor"
                            strokeWidth="1.4"
                          />
                        </svg>
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2">
                      <div className="flex items-baseline gap-1.5 tabular-nums">
                        <span className="text-[14px] text-[#151413]">
                          {formatPrice(effectivePrice, catalog.currency)}
                        </span>
                        {onSale && (
                          <span className="text-[11px] text-[#66625C] line-through">
                            {formatPrice(product.price, catalog.currency)}
                          </span>
                        )}
                      </div>
                      {outOfStock ? (
                        <span className="text-[10px] px-2 py-0.5 border border-[#C8C8C8] text-[#66625C] uppercase tracking-[0.04em]">
                          Out of stock
                        </span>
                      ) : chosenSize ? (
                        <span className="text-[11px] px-2 py-0.5 border border-[#C8C8C8] text-[#151413]">
                          Size {chosenSize}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                {/* Inline size picker on desktop */}
                {isOpen && (
                  <div className="mt-4 pt-3 border-t border-[#E6E5E3]">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] text-[#66625C]">
                        {outOfStock
                          ? "Currently out of stock"
                          : isPromptedForBundle
                            ? `Select size for piece ${pieceNumber} to complete the look`
                            : "Select size"}
                      </span>
                    </div>

                    {product.sizes.length === 0 ? (
                      <p className="text-[11px] text-[#66625C]">No sizes available.</p>
                    ) : (
                      <div
                        className="flex flex-wrap gap-1.5"
                        role="group"
                        aria-label={`Sizes for ${product.name}`}
                      >
                        {product.sizes.map((size) => {
                          const active = chosenSize === size;
                          return (
                            <button
                              key={size}
                              type="button"
                              disabled={outOfStock}
                              onClick={() => onSelectSize(product.id, size)}
                              aria-pressed={active}
                              className={`px-2.5 h-7 text-[11px] border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#151413] ${
                                outOfStock
                                  ? "border-[#E6E5E3] bg-[#F5F5F5] text-[#66625C] cursor-not-allowed"
                                  : active
                                    ? "border-[#151413] bg-[#151413] text-white cursor-pointer"
                                    : "border-[#C8C8C8] bg-white text-[#151413] hover:border-[#151413] cursor-pointer"
                              }`}
                            >
                              {size}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={!chosenSize || outOfStock}
                        onClick={() => onAddSinglePiece(product)}
                        className={`px-3 h-8 text-[11px] font-nav tracking-[0.02em] border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#151413] ${
                          chosenSize && !outOfStock
                            ? "bg-[#000000] text-white border-[#000000] hover:opacity-85 cursor-pointer"
                            : "bg-white text-[#66625C] border-[#C8C8C8] cursor-not-allowed"
                        }`}
                      >
                        {outOfStock
                          ? "Out of stock"
                          : chosenSize
                            ? `Add piece · ${formatPrice(effectivePrice, catalog.currency)}`
                            : "Choose a size"}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })
        )}
      </ul>

      {/* Panel Footer */}
      <div className="px-6 pt-4 pb-6 border-t border-[#C8C8C8] bg-white shrink-0">
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="text-[14px] text-[#151413]">{bundleTitle}</div>
            <div className="text-[12px] text-[#66625C]">
              {hasDiscount && products.length > 1
                ? `Bundle all ${products.length} and save ${discountPercentage}%`
                : `Shop all ${pieceLabel} together`}
            </div>
          </div>

          <div className="text-right tabular-nums">
            {hasDiscount && (
              <span className="text-[12px] text-[#66625C] line-through mr-2">
                {formatPrice(originalTotal, catalog.currency)}
              </span>
            )}
            <span className="text-[15px] text-[#151413] font-medium">
              {formatPrice(discountedTotal, catalog.currency)}
            </span>
          </div>
        </div>

        {feedbackMessage && (
          <div
            role="status"
            aria-live="polite"
            className="mt-3 text-[11px] text-[#151413] bg-[#F5F5F5] px-2.5 py-1.5 border border-[#C8C8C8]"
          >
            {feedbackMessage}
          </div>
        )}

        <div className="mt-4 flex items-center gap-3">
          <button
            type="button"
            disabled={purchasableCount === 0}
            onClick={onAddFullLook}
            className={`purchase-btn flex-1 h-[46px] px-4 flex items-center justify-between text-[13px] font-nav transition-opacity ${
              purchasableCount === 0
                ? "opacity-40 cursor-not-allowed"
                : "cursor-pointer hover:opacity-90"
            }`}
          >
            <span>
              {purchasableCount === 0
                ? "Out of stock"
                : purchasableCount > 1
                  ? `Add all ${purchasableCount} to bag`
                  : "Add piece to bag"}
            </span>
            <svg
              width="18"
              height="18"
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

          <button
            type="button"
            onClick={onToggleFavorite}
            aria-pressed={isFavorite}
            aria-label={isFavorite ? `Remove Look ${look.stop} from favorites` : `Favorite Look ${look.stop}`}
            className={`w-[46px] h-[46px] shrink-0 inline-flex items-center justify-center border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#151413] cursor-pointer ${
              isFavorite
                ? "border-[#151413] bg-[#151413] text-white"
                : "border-[#C8C8C8] bg-white text-[#151413] hover:border-[#151413]"
            }`}
          >
            <svg
              width="18"
              height="18"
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
      </div>
    </aside>
  );
}
