"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CATALOG,
  computeBundleUnitPrices,
  getLookProducts,
} from "@/lib/catalog";
import {
  loadBagRows,
  loadFavorites,
  MAX_BAG_ROW_QUANTITY,
  saveBagRows,
  saveFavorites,
  upsertBagRows,
} from "@/lib/storage";
import type { BagRow, CatalogProduct } from "@/lib/types";
import { Header } from "./Header";
import { RunwayStage } from "./RunwayStage";
import { LookDetailOverlay } from "./LookDetailOverlay";
import { ProductPanel } from "./ProductPanel";
import { MobileDock } from "./MobileDock";
import { MobileSizeSheet } from "./MobileSizeSheet";
import { BagDialog } from "./BagDialog";

export function RunwayApp() {
  const looks = CATALOG.looks;
  const stageFocusRef = useRef<HTMLDivElement | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  const [activeLookIndex, setActiveLookIndex] = useState(0);
  const [isMobile, setIsMobile] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);

  // Detail isolation state
  const [detailState, setDetailState] = useState<{
    open: boolean;
    closing: boolean;
    sourceRect: DOMRect | null;
  }>({ open: false, closing: false, sourceRect: null });

  // Product panel / size picker / pin highlight state
  const [selectedSizesByLook, setSelectedSizesByLook] = useState<
    Record<string, Record<string, string>>
  >({});
  const [openSizeProductId, setOpenSizeProductId] = useState<string | null>(null);
  const [mobileSheetProductId, setMobileSheetProductId] = useState<string | null>(null);
  const [highlightedProductId, setHighlightedProductId] = useState<string | null>(null);
  const [bundlePromptQueue, setBundlePromptQueue] = useState<string[] | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  // Bag & favorites persisted in localStorage
  const [bagRows, setBagRows] = useState<BagRow[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [isBagOpen, setIsBagOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const activeLook = looks[activeLookIndex] ?? looks[0];
  const activeLookProducts = useMemo(() => getLookProducts(activeLook), [activeLook]);
  const selectedSizesForActive = selectedSizesByLook[activeLook.photoId] ?? {};

  // Detect viewport breakpoint (<= 749 px) and prefers-reduced-motion
  useEffect(() => {
    const mobileMq = window.matchMedia("(max-width: 749px)");
    const motionMq = window.matchMedia("(prefers-reduced-motion: reduce)");

    const syncMobile = () => setIsMobile(mobileMq.matches);
    const syncMotion = () => setReducedMotion(motionMq.matches);

    syncMobile();
    syncMotion();

    mobileMq.addEventListener("change", syncMobile);
    motionMq.addEventListener("change", syncMotion);
    return () => {
      mobileMq.removeEventListener("change", syncMobile);
      motionMq.removeEventListener("change", syncMotion);
    };
  }, []);

  // Load persisted bag & favorites on mount
  useEffect(() => {
    setBagRows(loadBagRows());
    setFavorites(loadFavorites());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    saveBagRows(bagRows);
  }, [bagRows, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    saveFavorites(favorites);
  }, [favorites, hydrated]);

  const showFeedback = useCallback((msg: string) => {
    setFeedbackMessage(msg);
    if (feedbackTimerRef.current) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedbackMessage(null);
    }, 2800);
  }, []);

  const handleActiveLookChange = useCallback((nextIdx: number) => {
    setActiveLookIndex(nextIdx);
    setOpenSizeProductId(null);
    setMobileSheetProductId(null);
    setHighlightedProductId(null);
    setBundlePromptQueue(null);
  }, []);

  const handleReturnEntry = useCallback(() => {
    setIsBagOpen(false);
    setOpenSizeProductId(null);
    setMobileSheetProductId(null);
    setHighlightedProductId(null);
    setBundlePromptQueue(null);
    setDetailState({ open: false, closing: false, sourceRect: null });
    setResetSignal((s) => s + 1);
    window.setTimeout(() => {
      stageFocusRef.current?.focus();
    }, 30);
  }, []);

  const handleInspectLook = useCallback((lookIndex: number, sourceRect: DOMRect | null) => {
    setActiveLookIndex(lookIndex);
    setDetailState({ open: true, closing: false, sourceRect });
  }, []);

  const handleRequestCloseDetail = useCallback(() => {
    setDetailState((prev) => {
      if (!prev.open || prev.closing) return prev;
      return { ...prev, closing: true };
    });
  }, []);

  const handleDetailCloseComplete = useCallback(() => {
    setDetailState({ open: false, closing: false, sourceRect: null });
    setHighlightedProductId(null);
    window.setTimeout(() => {
      stageFocusRef.current?.focus();
    }, 20);
  }, []);

  const handleSelectPin = useCallback((productId: string) => {
    setHighlightedProductId(productId);
  }, []);

  const commitBundleToBag = useCallback(
    (sizesMap: Record<string, string>) => {
      const unitPrices = computeBundleUnitPrices(
        activeLookProducts,
        CATALOG.bundleDiscountRate
      );
      const additions = activeLookProducts.map((prod, idx) => ({
        productId: prod.id,
        size: sizesMap[prod.id],
        unitPrice: unitPrices[idx],
        quantity: 1,
        isBundleItem: true,
      }));
      setBagRows((prev) => upsertBagRows(prev, additions));
      setBundlePromptQueue(null);
      setOpenSizeProductId(null);
      setMobileSheetProductId(null);
      showFeedback(`Added 3-piece bundle from ${activeLook.label} (10% off)`);
    },
    [activeLook.label, activeLookProducts, showFeedback]
  );

  const handleToggleSizeDrawer = useCallback((productId: string) => {
    setBundlePromptQueue(null);
    setOpenSizeProductId((curr) => (curr === productId ? null : productId));
  }, []);

  const handleOpenMobileSizeSheet = useCallback((productId: string) => {
    setBundlePromptQueue(null);
    setMobileSheetProductId(productId);
  }, []);

  const handleSelectSize = useCallback(
    (productId: string, size: string) => {
      const nextLookSizes = {
        ...(selectedSizesByLook[activeLook.photoId] ?? {}),
        [productId]: size,
      };
      setSelectedSizesByLook((prev) => ({
        ...prev,
        [activeLook.photoId]: nextLookSizes,
      }));

      // If user is mid-flow completing the 3-piece look, advance to next missing piece or commit bundle!
      if (bundlePromptQueue && bundlePromptQueue.includes(productId)) {
        const remaining = activeLookProducts
          .map((p) => p.id)
          .filter((id) => !nextLookSizes[id]);

        if (remaining.length === 0) {
          commitBundleToBag(nextLookSizes);
        } else {
          setBundlePromptQueue(remaining);
          if (isMobile) {
            setMobileSheetProductId(remaining[0]);
          } else {
            setOpenSizeProductId(remaining[0]);
            setHighlightedProductId(remaining[0]);
          }
        }
      }
    },
    [
      activeLook.photoId,
      activeLookProducts,
      bundlePromptQueue,
      commitBundleToBag,
      isMobile,
      selectedSizesByLook,
    ]
  );

  const handleAddSinglePiece = useCallback(
    (product: CatalogProduct) => {
      const size = selectedSizesForActive[product.id];
      if (!size) return;

      setBagRows((prev) =>
        upsertBagRows(prev, [
          {
            productId: product.id,
            size,
            unitPrice: product.price,
            quantity: 1,
            isBundleItem: false,
          },
        ])
      );
      setOpenSizeProductId(null);
      setMobileSheetProductId(null);
      showFeedback(`Added ${product.name} (${size}) to bag`);
    },
    [selectedSizesForActive, showFeedback]
  );

  const handleAddFullLook = useCallback(() => {
    const missingIds = activeLookProducts
      .map((p) => p.id)
      .filter((id) => !selectedSizesForActive[id]);

    if (missingIds.length === 0) {
      commitBundleToBag(selectedSizesForActive);
      return;
    }

    // Prompt for missing sizes in product order (shoe -> bottom -> top)
    setBundlePromptQueue(missingIds);
    const firstMissing = missingIds[0];
    setHighlightedProductId(firstMissing);
    if (isMobile) {
      setMobileSheetProductId(firstMissing);
    } else {
      setOpenSizeProductId(firstMissing);
    }
  }, [activeLookProducts, commitBundleToBag, isMobile, selectedSizesForActive]);

  const handleToggleFavorite = useCallback(() => {
    const photoId = activeLook.photoId;
    setFavorites((prev) =>
      prev.includes(photoId) ? prev.filter((id) => id !== photoId) : [...prev, photoId]
    );
  }, [activeLook.photoId]);

  const handleUpdateBagQuantity = useCallback((rowKey: string, delta: number) => {
    setBagRows((prev) =>
      prev
        .map((row) => {
          if (row.key !== rowKey) return row;
          const nextQty = Math.min(MAX_BAG_ROW_QUANTITY, row.quantity + delta);
          return nextQty <= 0 ? null : { ...row, quantity: nextQty };
        })
        .filter((r): r is BagRow => r !== null)
    );
  }, []);

  const handleRemoveBagRow = useCallback((rowKey: string) => {
    setBagRows((prev) => prev.filter((row) => row.key !== rowKey));
  }, []);

  const bagCount = bagRows.reduce((sum, r) => sum + r.quantity, 0);
  const isFavorite = favorites.includes(activeLook.photoId);
  const isSuspended =
    detailState.open ||
    openSizeProductId !== null ||
    mobileSheetProductId !== null ||
    isBagOpen;

  const mobileSheetProduct = mobileSheetProductId
    ? CATALOG.products[mobileSheetProductId] ?? null
    : null;
  const mobilePromptText =
    bundlePromptQueue && mobileSheetProductId && bundlePromptQueue[0] === mobileSheetProductId
      ? `Select size (${4 - bundlePromptQueue.length} of 3) to complete the look`
      : null;

  return (
    <div className="min-h-dvh w-full bg-white text-[#151413] flex flex-col">
      <Header
        bagCount={bagCount}
        onReturnEntry={handleReturnEntry}
        onOpenBag={() => setIsBagOpen(true)}
      />

      {/* Main page below header: max-width 1220 px centered, remaining viewport height with 380 px minimum */}
      <main className="w-full max-w-[1220px] mx-auto flex-1 min-h-[380px] h-[calc(100dvh-68px)] min-[750px]:h-[calc(100dvh-88px)] flex flex-col min-[750px]:flex-row overflow-hidden bg-white">
        {/* Runway column */}
        <div className="relative flex-1 min-w-0 min-h-0 flex flex-col bg-white">
          <RunwayStage
            looks={looks}
            activeLookIndex={activeLookIndex}
            onActiveLookChange={handleActiveLookChange}
            isDetailOpen={detailState.open}
            isSuspended={isSuspended}
            isMobile={isMobile}
            reducedMotion={reducedMotion}
            resetSignal={resetSignal}
            onInspectLook={handleInspectLook}
            stageFocusRef={stageFocusRef}
          />

          {detailState.open && (
            <LookDetailOverlay
              look={activeLook}
              sourceRect={detailState.sourceRect}
              reducedMotion={reducedMotion}
              activeProductId={highlightedProductId}
              onSelectPin={handleSelectPin}
              onRequestClose={handleRequestCloseDetail}
              onCloseComplete={handleDetailCloseComplete}
              isClosing={detailState.closing}
            />
          )}
        </div>

        {/* Desktop 380 px right product panel */}
        <ProductPanel
          look={activeLook}
          selectedSizes={selectedSizesForActive}
          openSizeProductId={openSizeProductId}
          highlightedProductId={highlightedProductId}
          bundlePromptStep={
            bundlePromptQueue
              ? { active: true, missingIds: bundlePromptQueue }
              : null
          }
          isFavorite={isFavorite}
          feedbackMessage={feedbackMessage}
          onToggleSizeDrawer={handleToggleSizeDrawer}
          onSelectSize={handleSelectSize}
          onAddSinglePiece={handleAddSinglePiece}
          onAddFullLook={handleAddFullLook}
          onToggleFavorite={handleToggleFavorite}
        />

        {/* Mobile stacked bottom product dock */}
        <MobileDock
          look={activeLook}
          selectedSizes={selectedSizesForActive}
          highlightedProductId={highlightedProductId}
          isFavorite={isFavorite}
          feedbackMessage={feedbackMessage}
          onOpenSizeSheet={handleOpenMobileSizeSheet}
          onAddFullLook={handleAddFullLook}
          onToggleFavorite={handleToggleFavorite}
        />
      </main>

      {/* Mobile size bottom sheet */}
      <MobileSizeSheet
        product={mobileSheetProduct}
        selectedSize={
          mobileSheetProduct ? selectedSizesForActive[mobileSheetProduct.id] : undefined
        }
        bundlePromptText={mobilePromptText}
        onClose={() => {
          setMobileSheetProductId(null);
          setBundlePromptQueue(null);
        }}
        onSelectSize={handleSelectSize}
        onAddSinglePiece={handleAddSinglePiece}
      />

      {/* Local styling bag dialog */}
      <BagDialog
        open={isBagOpen}
        rows={bagRows}
        products={CATALOG.products}
        onClose={() => setIsBagOpen(false)}
        onUpdateQuantity={handleUpdateBagQuantity}
        onRemoveRow={handleRemoveBagRow}
      />
    </div>
  );
}

