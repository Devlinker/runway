"use client";

import React, { useEffect, useRef } from "react";
import type { BagRow, CatalogProduct } from "@/lib/types";
import { formatPrice, withBasePath } from "@/lib/catalog";
import { MAX_BAG_ROW_QUANTITY } from "@/lib/storage";

interface BagDialogProps {
  open: boolean;
  rows: BagRow[];
  products: Record<string, CatalogProduct>;
  currency: string;
  bundleDiscountRate?: number;
  onClose: () => void;
  onUpdateQuantity: (rowKey: string, delta: number) => void;
  onRemoveRow: (rowKey: string) => void;
}

export function BagDialog({
  open,
  rows,
  products,
  currency,
  bundleDiscountRate = 0,
  onClose,
  onUpdateQuantity,
  onRemoveRow,
}: BagDialogProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const visibleRows = rows.filter((row) => Boolean(products[row.productId]));
  const totalCount = visibleRows.reduce((sum, r) => sum + r.quantity, 0);
  const subtotal = visibleRows.reduce((sum, r) => sum + r.unitPrice * r.quantity, 0);
  const defaultDiscountPct = Math.round(bundleDiscountRate * 100);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bag-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-[#151413]/40 flex justify-end"
    >
      <div className="w-full max-w-[440px] h-full bg-white border-l border-[#C8C8C8] flex flex-col shadow-2xl pb-[env(safe-area-inset-bottom)]">
        {/* Header */}
        <div className="px-6 h-[68px] min-[750px]:h-[88px] border-b border-[#C8C8C8] flex items-center justify-between shrink-0">
          <div>
            <h2
              id="bag-dialog-title"
              className="text-[18px] font-normal tracking-[-0.01em] text-[#151413]"
            >
              Styling Bag ({totalCount})
            </h2>
            <p className="text-[11px] text-[#66625C] mt-0.5">
              Interactive styling demo · saved locally
            </p>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close styling bag"
            className="w-9 h-9 inline-flex items-center justify-center border border-[#C8C8C8] text-[#151413] hover:border-[#151413] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#151413] cursor-pointer"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path
                d="M2.5 2.5L11.5 11.5M11.5 2.5L2.5 11.5"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="square"
              />
            </svg>
          </button>
        </div>

        {/* Rows */}
        <div className="flex-1 overflow-y-auto panel-scroll">
          {visibleRows.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <p className="text-[14px] text-[#151413]">Your styling bag is empty.</p>
              <p className="mt-2 text-[12px] text-[#66625C]">
                {defaultDiscountPct > 0
                  ? `Select a size on any piece or bundle a complete look to save ${defaultDiscountPct}%.`
                  : "Select a size on any piece or add a complete look."}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#C8C8C8] m-0 p-0 list-none">
              {visibleRows.map((row) => {
                const product = products[row.productId];
                const lineTotal = row.unitPrice * row.quantity;
                const hasLink = Boolean(product.url && product.url !== "#");
                const discountPct =
                  typeof row.bundleDiscountPercentage === "number" &&
                  row.bundleDiscountPercentage > 0
                    ? row.bundleDiscountPercentage
                    : defaultDiscountPct;

                return (
                  <li key={row.key} className="px-6 py-5 flex gap-4">
                    <div className="w-[72px] h-[90px] shrink-0 bg-[#F3F3F3] overflow-hidden flex items-center justify-center">
                      {product.thumbnail ? (
                        <img
                          src={withBasePath(product.thumbnail)}
                          alt={product.name}
                          className="w-full h-full object-contain p-1"
                        />
                      ) : null}
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-[10px] tracking-[0.08em] uppercase text-[#66625C]">
                              {product.vendor}
                            </div>
                            {hasLink ? (
                              <a
                                href={product.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-0.5 block text-[14px] text-[#151413] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#151413]"
                              >
                                {product.name}
                              </a>
                            ) : (
                              <div className="mt-0.5 text-[14px] text-[#151413]">
                                {product.name}
                              </div>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => onRemoveRow(row.key)}
                            aria-label={`Remove ${product.name} size ${row.size}`}
                            className="text-[11px] text-[#66625C] hover:text-[#151413] underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#151413] cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>

                        <div className="mt-1 flex items-center gap-2 text-[12px] text-[#66625C]">
                          <span>Size {row.size}</span>
                          {row.isBundleItem && (
                            <span className="text-[10px] px-1.5 py-0.5 border border-[#C8C8C8] text-[#151413]">
                              {discountPct > 0 ? `Bundle -${discountPct}%` : "Bundle"}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-3">
                        <div className="inline-flex items-center border border-[#C8C8C8]">
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(row.key, -1)}
                            aria-label={`Decrease quantity for ${product.name}`}
                            className="w-7 h-7 inline-flex items-center justify-center text-[#151413] hover:bg-[#F5F5F5] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#151413] cursor-pointer"
                          >
                            −
                          </button>
                          <span className="w-8 text-center text-[12px] tabular-nums text-[#151413]">
                            {row.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={row.quantity >= MAX_BAG_ROW_QUANTITY}
                            onClick={() => onUpdateQuantity(row.key, 1)}
                            aria-label={`Increase quantity for ${product.name}`}
                            className={`w-7 h-7 inline-flex items-center justify-center text-[#151413] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#151413] ${
                              row.quantity >= MAX_BAG_ROW_QUANTITY
                                ? "opacity-35 cursor-not-allowed"
                                : "hover:bg-[#F5F5F5] cursor-pointer"
                            }`}
                          >
                            +
                          </button>
                        </div>

                        <div className="text-right tabular-nums">
                          <div className="text-[14px] text-[#151413]">
                            {formatPrice(lineTotal, currency)}
                          </div>
                          {row.quantity > 1 && (
                            <div className="text-[10px] text-[#66625C]">
                              {formatPrice(row.unitPrice, currency)} each
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer subtotal */}
        <div className="px-6 py-5 border-t border-[#C8C8C8] bg-white shrink-0">
          <div className="flex items-baseline justify-between">
            <span className="text-[13px] text-[#66625C]">Subtotal</span>
            <span
              className="text-[18px] text-[#151413] tabular-nums"
              data-testid="bag-subtotal"
            >
              {formatPrice(subtotal, currency)}
            </span>
          </div>
          <p className="mt-2 text-[11px] text-[#66625C]">
            Use product links above to view each piece on the retailer site.
          </p>
        </div>
      </div>
    </div>
  );
}
