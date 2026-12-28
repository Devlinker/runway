"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CatalogData, LookStop } from "@/lib/types";
import {
  formatPrice,
  getEffectiveProductPrice,
  getLookPins,
  withBasePath,
} from "@/lib/catalog";
import {
  getCachedCutoutMetrics,
  sampleCutoutBaseline,
  type CutoutMetrics,
} from "@/lib/baseline";

interface LookDetailOverlayProps {
  look: LookStop;
  catalog: CatalogData;
  sourceRect: DOMRect | null;
  reducedMotion: boolean;
  activeProductId: string | null;
  onSelectPin: (productId: string) => void;
  onRequestClose: () => void;
  onCloseComplete: () => void;
  isClosing: boolean;
}

export function LookDetailOverlay({
  look,
  catalog,
  sourceRect,
  reducedMotion,
  activeProductId,
  onSelectPin,
  onRequestClose,
  onCloseComplete,
  isClosing,
}: LookDetailOverlayProps) {
  const figureBoxRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const [hoveredPin, setHoveredPin] = useState<number | null>(null);
  const [chromeVisible, setChromeVisible] = useState<boolean>(reducedMotion);
  const [transformStyle, setTransformStyle] = useState<{
    transform: string;
    transition: string;
  }>({
    transform: "translate(0px, 0px) scale(1)",
    transition: "none",
  });

  const pins = getLookPins(look, catalog);
  const figureSrc = withBasePath(look.figure);
  const [figureMetrics, setFigureMetrics] = useState<CutoutMetrics>(() =>
    getCachedCutoutMetrics(figureSrc)
  );

  useEffect(() => {
    let cancelled = false;
    setFigureMetrics(getCachedCutoutMetrics(figureSrc));
    sampleCutoutBaseline(figureSrc).then((m) => {
      if (!cancelled) setFigureMetrics(m);
    });
    return () => {
      cancelled = true;
    };
  }, [figureSrc]);

  const computeDeltaTransform = useCallback((): string => {
    const targetEl = figureBoxRef.current;
    if (!targetEl || !sourceRect || sourceRect.height <= 0) {
      return "translate(0px, 0px) scale(1)";
    }
    const targetRect = targetEl.getBoundingClientRect();
    if (targetRect.height <= 0) {
      return "translate(0px, 0px) scale(1)";
    }
    // Transform about bottom-left corner
    const dx = sourceRect.left - targetRect.left;
    const dy = sourceRect.bottom - targetRect.bottom;
    const s = sourceRect.height / targetRect.height;
    return `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px) scale(${s.toFixed(4)})`;
  }, [sourceRect]);

  // Enter animation: active image bounds -> larger isolated figure over 950 ms about bottom-left
  useLayoutEffect(() => {
    if (reducedMotion || !sourceRect) {
      setTransformStyle({
        transform: "translate(0px, 0px) scale(1)",
        transition: "none",
      });
      setChromeVisible(true);
      closeBtnRef.current?.focus();
      return;
    }

    const startTransform = computeDeltaTransform();
    setTransformStyle({
      transform: startTransform,
      transition: "none",
    });

    const raf1 = requestAnimationFrame(() => {
      const raf2 = requestAnimationFrame(() => {
        setTransformStyle({
          transform: "translate(0px, 0px) scale(1)",
          transition: "transform 950ms cubic-bezier(0.22, 1, 0.36, 1)",
        });
        setChromeVisible(true);
      });
      return () => cancelAnimationFrame(raf2);
    });

    const focusTimer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 80);

    return () => {
      cancelAnimationFrame(raf1);
      window.clearTimeout(focusTimer);
    };
  }, [computeDeltaTransform, reducedMotion, sourceRect]);

  // Exit animation: return figure to stage over 700 ms
  useEffect(() => {
    if (!isClosing) return;
    setChromeVisible(false);

    if (reducedMotion || !sourceRect) {
      onCloseComplete();
      return;
    }

    const endTransform = computeDeltaTransform();
    setTransformStyle({
      transform: endTransform,
      transition: "transform 700ms cubic-bezier(0.22, 1, 0.36, 1)",
    });

    const timer = window.setTimeout(() => {
      onCloseComplete();
    }, 700);

    return () => window.clearTimeout(timer);
  }, [isClosing, computeDeltaTransform, onCloseComplete, reducedMotion, sourceRect]);

  // Escape closes detail view
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onRequestClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onRequestClose]);

  return (
    <div
      role="region"
      aria-label={`Look ${look.stop}: ${look.label} detail view`}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onRequestClose();
        }
      }}
      className="absolute inset-0 z-25 bg-white flex flex-col items-center justify-center overflow-hidden"
    >
      {/* Top editorial look bar */}
      <div
        className={`absolute top-4 left-5 right-5 min-[750px]:top-8 min-[750px]:left-[56px] min-[750px]:right-[40px] z-20 flex items-start justify-between pointer-events-none transition-opacity duration-300 ${
          chromeVisible ? "opacity-100" : "opacity-0"
        }`}
      >
        <div>
          <div className="text-[11px] tracking-[0.12em] uppercase text-[#66625C]">
            LOOK {look.stop}
          </div>
          <h2 className="mt-1 text-[22px] min-[750px]:text-[28px] font-normal leading-tight tracking-[-0.015em] text-[#151413]">
            {look.label}
          </h2>
          {look.description && (
            <p className="mt-1 text-[12px] text-[#66625C] max-w-[300px]">
              {look.description}
            </p>
          )}
        </div>

        <button
          ref={closeBtnRef}
          type="button"
          onClick={onRequestClose}
          aria-label={`Close Look ${look.stop} detail view`}
          className="pointer-events-auto w-9 h-9 inline-flex items-center justify-center border border-[#C8C8C8] bg-white text-[#151413] hover:border-[#151413] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#151413] cursor-pointer"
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

      {/* 9:16 portrait container with translate-and-scale transform about bottom-left */}
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            onRequestClose();
          }
        }}
        className="w-full h-full flex items-end justify-center pt-16 pb-4 min-[750px]:pt-14 min-[750px]:pb-6 px-4"
      >
        <div
          ref={figureBoxRef}
          className="relative h-full max-h-[820px] max-w-full origin-bottom-left will-change-transform"
          style={{
            aspectRatio: `${Math.max(0.25, Math.min(1.5, figureMetrics.aspectRatio)).toFixed(4)}`,
            transformOrigin: "bottom left",
            transform: transformStyle.transform,
            transition: transformStyle.transition,
          }}
        >
          <img
            src={figureSrc}
            alt={`Look ${look.stop}: ${look.label}`}
            draggable={false}
            onLoad={(e) => {
              const img = e.currentTarget;
              sampleCutoutBaseline(figureSrc, img).then((m) => setFigureMetrics(m));
            }}
            className="w-full h-full object-contain select-none pointer-events-none"
            style={{
              mixBlendMode: figureMetrics.isOpaqueBg ? "multiply" : undefined,
            }}
          />

          {/* Interactive pins over the 9:16 rectangle */}
          {pins.map((pin) => {
            const isSelected = activeProductId === pin.product.id;
            const showTooltip = hoveredPin === pin.index || isSelected;
            const tooltipOnLeft = pin.xPercent > 46;
            const effectivePrice = getEffectiveProductPrice(pin.product);
            const hasSale = effectivePrice < pin.product.price;

            return (
              <div
                key={`${pin.index}-${pin.product.id}`}
                className={`absolute -translate-x-1/2 -translate-y-1/2 transition-opacity duration-300 ${
                  chromeVisible ? "opacity-100" : "opacity-0 pointer-events-none"
                }`}
                style={{
                  left: `${pin.xPercent}%`,
                  top: `${pin.yPercent}%`,
                  zIndex: showTooltip ? 30 : 20,
                }}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectPin(pin.product.id);
                  }}
                  onMouseEnter={() => setHoveredPin(pin.index)}
                  onMouseLeave={() => setHoveredPin((curr) => (curr === pin.index ? null : curr))}
                  onFocus={() => setHoveredPin(pin.index)}
                  onBlur={() => setHoveredPin((curr) => (curr === pin.index ? null : curr))}
                  aria-label={`Pin ${pin.index}: ${pin.product.name} (${formatPrice(effectivePrice, catalog.currency)})`}
                  aria-pressed={isSelected}
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-nav tabular-nums transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#151413] cursor-pointer ${
                    isSelected
                      ? "bg-[#000000] text-white scale-110 ring-4 ring-[#151413]/15"
                      : "bg-white text-[#151413] border border-[#151413] shadow-[0_2px_8px_rgba(21,20,19,0.18)] hover:scale-110"
                  }`}
                >
                  {pin.index}
                </button>

                {showTooltip && (
                  <div
                    role="tooltip"
                    className={`pointer-events-none absolute top-1/2 -translate-y-1/2 whitespace-nowrap px-2.5 py-1.5 bg-[#151413] text-white text-[11px] leading-tight shadow-md ${
                      tooltipOnLeft ? "right-9" : "left-9"
                    }`}
                  >
                    <div className="text-[9px] uppercase tracking-[0.08em] text-white/75">
                      {pin.product.vendor}
                    </div>
                    <div className="font-normal">
                      {pin.product.name} ·{" "}
                      {hasSale && (
                        <span className="line-through text-white/60 mr-1">
                          {formatPrice(pin.product.price, catalog.currency)}
                        </span>
                      )}
                      {formatPrice(effectivePrice, catalog.currency)}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

