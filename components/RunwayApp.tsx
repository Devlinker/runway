"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  computeBundleUnitPrices,
  fetchLiveCatalog,
  getBundlePricing,
  getEffectiveProductPrice,
  getLookProducts,
  isProductOutOfStock,
} from "@/lib/catalog";
import {
  loadBagRows,
  loadFavorites,
  MAX_BAG_ROW_QUANTITY,
  saveBagRows,
  saveFavorites,
  upsertBagRows,
} from "@/lib/storage";
import type { BagRow, CatalogData, CatalogProduct } from "@/lib/types";
import { Header } from "./Header";
import { RunwayStage } from "./RunwayStage";
import { LookDetailOverlay } from "./LookDetailOverlay";
import { ProductPanel } from "./ProductPanel";
import { MobileDock } from "./MobileDock";
import { MobileSizeSheet } from "./MobileSizeSheet";
import { BagDialog } from "./BagDialog";

interface RunwayAppProps {
  initialCatalog: CatalogData | null;
  initialError?: string | null;
}

export function RunwayApp({
  initialCatalog,
  initialError = null,
}: RunwayAppProps) {
  const [catalog, setCatalog] = useState<CatalogData | null>(initialCatalog);
  const [loadError, setLoadError] = useState<string | null>(initialError);
  const [isRefreshing, setIsRefreshing] = useState(false);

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

  const looks = catalog?.looks ?? [];
  const activeLook = looks[activeLookIndex] ?? looks[0] ?? null;
  const activeLookProducts = useMemo(
    () => (catalog && activeLook ? getLookProducts(activeLook, catalog) : []),
    [activeLook, catalog]
  );
  const purchasableLookProducts = useMemo(
    () => activeLookProducts.filter((p) => !isProductOutOfStock(p)),
    [activeLookProducts]
  );
  const selectedSizesForActive = activeLook
    ? selectedSizesByLook[activeLook.photoId] ?? {}
    : {};

  const refreshCatalog = useCallback(async (silent = false) => {
    if (!silent) setIsRefreshing(true);
    try {
      const live = await fetchLiveCatalog();
      setCatalog(live);
      setLoadError(null);
      setActiveLookIndex((prev) =>
        live.looks.length === 0 ? 0 : Math.min(prev, live.looks.length - 1)
      );
    } catch (err) {
      if (!silent) {
        setLoadError(
          err instanceof Error
            ? err.message
            : "Failed to load products from MongoDB."
        );
      }
    } finally {
      if (!silent) setIsRefreshing(false);
    }
  }, []);

  // Re-sync live catalog when returning to this browser tab so MongoDB edits appear immediately
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void refreshCatalog(true);
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [refreshCatalog]);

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

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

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
      const eligible = purchasableLookProducts.filter((p) => p.sizes.length > 0);
      if (!catalog || !activeLook || eligible.length === 0) return;
      const pricing = getBundlePricing(activeLook, catalog);
      const isBundle = eligible.length > 1 && pricing.discountPercentage > 0;
      const rate = isBundle ? pricing.discountPercentage / 100 : 0;
      const unitPrices = computeBundleUnitPrices(eligible, rate);
      const additions = eligible.map((prod, idx) => ({
        productId: prod.id,
        size: sizesMap[prod.id],
        unitPrice: unitPrices[idx],
        originalUnitPrice: getEffectiveProductPrice(prod),
        quantity: 1,
        isBundleItem: isBundle,
        bundleDiscountPercentage: isBundle ? pricing.discountPercentage : undefined,
      }));
      setBagRows((prev) => upsertBagRows(prev, additions));
      setBundlePromptQueue(null);
      setOpenSizeProductId(null);
      setMobileSheetProductId(null);

      const count = eligible.length;
      if (isBundle) {
        showFeedback(
          `Added ${count}-piece bundle from ${activeLook.label} (${pricing.discountPercentage}% off)`
        );
      } else {
        showFeedback(
          `Added ${count} ${count === 1 ? "piece" : "pieces"} from ${activeLook.label} to bag`
        );
      }
    },
    [activeLook, catalog, purchasableLookProducts, showFeedback]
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
      if (!activeLook) return;
      const nextLookSizes = {
        ...(selectedSizesByLook[activeLook.photoId] ?? {}),
        [productId]: size,
      };
      setSelectedSizesByLook((prev) => ({
        ...prev,
        [activeLook.photoId]: nextLookSizes,
      }));

      // Advance to next missing piece in the look or commit bundle when all sizes are selected
      if (bundlePromptQueue && bundlePromptQueue.includes(productId)) {
        const remaining = purchasableLookProducts
          .filter((p) => p.sizes.length > 0)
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
      activeLook,
      bundlePromptQueue,
      commitBundleToBag,
      isMobile,
      purchasableLookProducts,
      selectedSizesByLook,
    ]
  );

  const handleAddSinglePiece = useCallback(
    (product: CatalogProduct) => {
      if (isProductOutOfStock(product)) return;
      const size = selectedSizesForActive[product.id];
      if (!size) return;

      const unitPrice = getEffectiveProductPrice(product);
      setBagRows((prev) =>
        upsertBagRows(prev, [
          {
            productId: product.id,
            size,
            unitPrice,
            originalUnitPrice: product.price,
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
    const eligible = purchasableLookProducts.filter((p) => p.sizes.length > 0);
    if (eligible.length === 0) return;

    const missingIds = eligible
      .map((p) => p.id)
      .filter((id) => !selectedSizesForActive[id]);

    if (missingIds.length === 0) {
      commitBundleToBag(selectedSizesForActive);
      return;
    }

    setBundlePromptQueue(missingIds);
    const firstMissing = missingIds[0];
    setHighlightedProductId(firstMissing);
    if (isMobile) {
      setMobileSheetProductId(firstMissing);
    } else {
      setOpenSizeProductId(firstMissing);
    }
  }, [commitBundleToBag, isMobile, purchasableLookProducts, selectedSizesForActive]);

  const handleToggleFavorite = useCallback(() => {
    if (!activeLook) return;
    const photoId = activeLook.photoId;
    setFavorites((prev) =>
      prev.includes(photoId) ? prev.filter((id) => id !== photoId) : [...prev, photoId]
    );
  }, [activeLook]);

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

  const productsDict = catalog?.products ?? {};
  const bagCount = bagRows.reduce(
    (sum, r) => (productsDict[r.productId] ? sum + r.quantity : sum),
    0
  );

  if (!catalog || !activeLook) {
    return (
      <div className="min-h-dvh w-full bg-white text-[#151413] flex flex-col">
        <Header
          bagCount={0}
          storeName={catalog?.storeName}
          onReturnEntry={handleReturnEntry}
          onOpenBag={() => setIsBagOpen(true)}
        />
        <main className="w-full max-w-[1220px] mx-auto flex-1 flex items-center justify-center px-6 py-16">
          <div className="max-w-[420px] text-center">
            <h1 className="text-[28px] font-normal tracking-[-0.02em] text-[#151413]">
              {loadError ? "Catalog unavailable" : "No active looks"}
            </h1>
            <p className="mt-3 text-[13px] leading-[1.5] text-[#66625C]">
              {loadError ||
                "No active lookbooks were found in MongoDB. Add or activate a lookbook to display products here."}
            </p>
            <button
              type="button"
              disabled={isRefreshing}
              onClick={() => void refreshCatalog(false)}
              className="purchase-btn mt-6 px-6 h-[42px] text-[13px] font-nav cursor-pointer disabled:opacity-50"
            >
              {isRefreshing ? "Loading..." : "Retry"}
            </button>
          </div>
        </main>
      </div>
    );
  }

  const isFavorite = favorites.includes(activeLook.photoId);
  const isSuspended =
    detailState.open ||
    openSizeProductId !== null ||
    mobileSheetProductId !== null ||
    isBagOpen;

  const mobileSheetProduct = mobileSheetProductId
    ? catalog.products[mobileSheetProductId] ?? null
    : null;
  const totalEligibleCount = purchasableLookProducts.filter(
    (p) => p.sizes.length > 0
  ).length;
  const mobilePromptText =
    bundlePromptQueue &&
    mobileSheetProductId &&
    bundlePromptQueue[0] === mobileSheetProductId
      ? `Select size (${totalEligibleCount - bundlePromptQueue.length + 1} of ${totalEligibleCount}) to complete the look`
      : null;

  return (
    <div className="h-dvh min-h-[468px] w-full bg-white text-[#151413] flex flex-col overflow-hidden">
      <Header
        bagCount={bagCount}
        storeName={catalog.storeName}
        onReturnEntry={handleReturnEntry}
        onOpenBag={() => setIsBagOpen(true)}
      />

      {/* Main page below header: max-width 1220 px centered, remaining viewport height */}
      <main className="w-full max-w-[1220px] mx-auto flex-1 min-h-0 flex flex-col min-[750px]:flex-row overflow-hidden bg-white">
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
              catalog={catalog}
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

        {/* Desktop right product panel */}
        <ProductPanel
          look={activeLook}
          catalog={catalog}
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
          catalog={catalog}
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
        currency={catalog.currency}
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
        products={catalog.products}
        currency={catalog.currency}
        bundleDiscountRate={catalog.bundleDiscountRate}
        onClose={() => setIsBagOpen(false)}
        onUpdateQuantity={handleUpdateBagQuantity}
        onRemoveRow={handleRemoveBagRow}
      />
    </div>
  );
}
