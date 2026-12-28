"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LookStop } from "@/lib/types";
import { withBasePath } from "@/lib/catalog";
import {
  getCachedCutoutMetrics,
  sampleCutoutBaseline,
  type CutoutMetrics,
} from "@/lib/baseline";

interface RunwayStageProps {
  looks: LookStop[];
  activeLookIndex: number;
  onActiveLookChange: (index: number) => void;
  isDetailOpen: boolean;
  isSuspended: boolean; // suspended when inspecting, picking size, or bag open
  isMobile: boolean;
  reducedMotion: boolean;
  resetSignal: number; // incremented when user clicks Home/Runway/Logo to return to slot 0
  onInspectLook: (lookIndex: number, sourceRect: DOMRect | null) => void;
  stageFocusRef: React.RefObject<HTMLDivElement | null>;
}

const SPRING_STIFFNESS = 95;
const SPRING_DAMPING = 19.49;
const RING_SLOTS = 12;
const ANGLE_STEP = (2 * Math.PI) / RING_SLOTS; // 30 degrees — consistent spacing for any look count
const REFERENCE_SUBJECT_RATIO = 0.856; // Matches original 864x1536 cutout subject height (~85.6%)
const P_MIN = 1.65 / (1.65 + 0.62 * 2); // back of ring p at a = PI

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

export function RunwayStage({
  looks,
  activeLookIndex,
  onActiveLookChange,
  isDetailOpen,
  isSuspended,
  isMobile,
  reducedMotion,
  resetSignal,
  onInspectLook,
  stageFocusRef,
}: RunwayStageProps) {
  const stageBoxRef = useRef<HTMLDivElement | null>(null);
  const frontImgRef = useRef<HTMLImageElement | null>(null);

  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({
    w: 1060,
    h: 720,
  });
  const [autoplay, setAutoplay] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [cursorBadge, setCursorBadge] = useState<{
    visible: boolean;
    x: number;
    y: number;
    label: "View" | "Drag";
  }>({ visible: false, x: 0, y: 0, label: "Drag" });

  // Alpha-sampled baseline metrics per figure path
  const [metricsBySrc, setMetricsBySrc] = useState<Record<string, CutoutMetrics>>({});

  // Continuous spring state
  const posRef = useRef<number>(reducedMotion ? 0 : -1.15);
  const velRef = useRef<number>(0);
  const targetRef = useRef<number>(0);
  const [renderPos, setRenderPos] = useState<number>(reducedMotion ? 0 : -1.15);

  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startPos: number;
    lastDx: number;
    movedPx: number;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startPos: 0,
    lastDx: 0,
    movedPx: 0,
  });

  // Measure stage dimensions via ResizeObserver
  useEffect(() => {
    const el = stageBoxRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ w: rect.width, h: rect.height });
      }
    };
    update();

    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Pre-sample alpha baseline for all 6 figure cutouts
  useEffect(() => {
    let cancelled = false;
    for (const look of looks) {
      const src = withBasePath(look.figure);
      sampleCutoutBaseline(src).then((m) => {
        if (cancelled) return;
        setMetricsBySrc((prev) => (prev[src] ? prev : { ...prev, [src]: m }));
      });
    }
    return () => {
      cancelled = true;
    };
  }, [looks]);

  // Reset to Look 01 smoothly when Home/Runway clicked
  const prevResetRef = useRef(resetSignal);
  useEffect(() => {
    if (resetSignal === prevResetRef.current || looks.length === 0) return;
    prevResetRef.current = resetSignal;
    const currentRounded = Math.round(targetRef.current);
    const modLen = mod(currentRounded, looks.length);
    const delta = modLen <= looks.length / 2 ? -modLen : looks.length - modLen;
    targetRef.current = currentRounded + delta;
    if (reducedMotion) {
      posRef.current = targetRef.current;
      velRef.current = 0;
      setRenderPos(targetRef.current);
    }
    onActiveLookChange(0);
  }, [resetSignal, looks.length, onActiveLookChange, reducedMotion]);

  // Critically damped spring animation loop
  useEffect(() => {
    if (reducedMotion) {
      posRef.current = targetRef.current;
      velRef.current = 0;
      setRenderPos(targetRef.current);
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (!dragStateRef.current.active) {
        const x = posRef.current;
        const target = targetRef.current;
        const v = velRef.current;
        const disp = x - target;
        const accel = -SPRING_STIFFNESS * disp - SPRING_DAMPING * v;
        const nextV = v + accel * dt;
        const nextX = x + nextV * dt;

        if (Math.abs(nextX - target) < 0.0005 && Math.abs(nextV) < 0.0005) {
          posRef.current = target;
          velRef.current = 0;
          setRenderPos(target);
        } else {
          posRef.current = nextX;
          velRef.current = nextV;
          setRenderPos(nextX);
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [reducedMotion]);

  // Step by continuous slot delta
  const stepBySlots = useCallback(
    (delta: number) => {
      if (looks.length <= 1) return;
      const nextTarget = Math.round(targetRef.current) + delta;
      targetRef.current = nextTarget;
      const nextLook = mod(nextTarget, looks.length);
      onActiveLookChange(nextLook);
      if (reducedMotion) {
        posRef.current = nextTarget;
        velRef.current = 0;
        setRenderPos(nextTarget);
      }
    },
    [looks.length, onActiveLookChange, reducedMotion]
  );

  const jumpToLook = useCallback(
    (lookIdx: number) => {
      const currentTarget = Math.round(targetRef.current);
      const currentLook = mod(currentTarget, looks.length);
      let delta = lookIdx - currentLook;
      if (delta > looks.length / 2) delta -= looks.length;
      if (delta < -looks.length / 2) delta += looks.length;
      if (delta === 0) return;
      stepBySlots(delta);
    },
    [looks.length, stepBySlots]
  );

  // 5-second autoplay suspended while dragging, inspecting, choosing size, bag open, hidden, reduced motion, or <= 1 look
  useEffect(() => {
    if (!autoplay || isSuspended || isDragging || reducedMotion || looks.length <= 1) return;

    let hidden = typeof document !== "undefined" ? document.hidden : false;
    const onVis = () => {
      hidden = document.hidden;
    };
    document.addEventListener("visibilitychange", onVis);

    const timer = window.setInterval(() => {
      if (!hidden) {
        stepBySlots(1);
      }
    }, 5000);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [autoplay, isSuspended, isDragging, reducedMotion, stepBySlots]);

  // 12-slot projected ring (desktop) or diagonal receding lineup (mobile), normalized to shared subject height
  const slots = useMemo(() => {
    const W = stageSize.w;
    const H = stageSize.h;
    if (looks.length === 0) return [];

    const items: Array<{
      slotIdx: number;
      lookIdx: number;
      look: LookStop;
      src: string;
      x: number;
      floorY: number;
      scale: number;
      subjectH: number;
      figW: number;
      figH: number;
      blurPx: number;
      opacity: number;
      zIndex: number;
      isFront: boolean;
      topRatio: number;
      bottomRatio: number;
      footCenterRatio: number;
      isOpaqueBg: boolean;
    }> = [];

    const fitMetricsToSubject = (subjectH: number, metrics: CutoutMetrics) => {
      const rawFigH = subjectH / metrics.subjectHeightRatio;
      const rawFigW = rawFigH * metrics.aspectRatio;
      const maxFigW = subjectH * 1.15;
      const clampScale = rawFigW > maxFigW ? maxFigW / rawFigW : 1;
      return {
        figW: rawFigW * clampScale,
        figH: rawFigH * clampScale,
      };
    };

    const centerSlot = Math.round(renderPos);

    if (isMobile) {
      // Mobile: front figure around 30% of stage width, receding diagonally right, scaling by 0.76 per step
      const frontX = W * 0.3;
      const baseFloor = H - 22;
      const baseFigH = Math.min(H * 0.78, Math.max(180, (baseFloor - 16) / 0.95));
      const baseSubjectH = baseFigH * REFERENCE_SUBJECT_RATIO;
      const stepDx = Math.max(72, W * 0.27);
      const visibleCount = Math.min(looks.length, 6);

      for (let step = 0; step < visibleCount; step++) {
        // Compute continuous fractional offset for smooth swipe on mobile
        const frac = renderPos - centerSlot;
        const effStep = step - frac;
        const lookIdx = mod(centerSlot + step, looks.length);
        const look = looks[lookIdx];
        const src = withBasePath(look.figure);
        const metrics = metricsBySrc[src] ?? getCachedCutoutMetrics(src);

        const scale = Math.pow(0.76, Math.max(0, effStep));
        const subjectH = baseSubjectH * scale;
        const { figW, figH } = fitMetricsToSubject(subjectH, metrics);
        const x = frontX + effStep * stepDx;
        const floorY = baseFloor - effStep * (H * 0.068);
        const blurPx = effStep <= 0.15 ? 0 : Math.min(6.5, effStep * 1.8);
        const opacity = effStep < -0.5 ? 0 : Math.max(0, Math.min(1, 1 - effStep * 0.18));

        items.push({
          slotIdx: centerSlot + step,
          lookIdx,
          look,
          src,
          x,
          floorY,
          scale,
          subjectH,
          figW,
          figH,
          blurPx,
          opacity,
          zIndex: Math.round(1000 - effStep * 100),
          isFront: step === 0,
          topRatio: metrics.topRatio,
          bottomRatio: metrics.bottomRatio,
          footCenterRatio: metrics.footCenterRatio,
          isOpaqueBg: metrics.isOpaqueBg,
        });
      }
      return items;
    }

    // Desktop / Tablet: virtual 12-slot ring (30° spacing) centered on active slot so ANY look count keeps Image 2 balance
    const floorBase = H - 34;
    const horizon = 0.36 * H;
    const baseHeight = Math.min(H * 0.74, Math.max(220, floorBase / (0.95 * 1.08)));
    const baseSubjectH = baseHeight * REFERENCE_SUBJECT_RATIO;
    const startOffset = looks.length === 1 ? 0 : -6;
    const endOffset = looks.length === 1 ? 0 : 5;

    for (let offset = startOffset; offset <= endOffset; offset++) {
      const slotIdx = centerSlot + offset;
      const rawAngle = (slotIdx - renderPos) * ANGLE_STEP;
      const a = mod(rawAngle + Math.PI, 2 * Math.PI) - Math.PI;
      const absA = Math.abs(a);
      const cosA = Math.cos(a);
      const p = 1.65 / (1.65 + 0.62 * (1 - cosA));
      const x = W * (0.5 + 0.62 * Math.sin(a) * p);

      const depthT = Math.max(0, Math.min(1, (p - P_MIN) / (1 - P_MIN)));
      const floorY = horizon + (floorBase - horizon) * depthT;
      const scale = 1.08 * Math.pow(p, 1.55);
      const subjectH = baseSubjectH * scale;

      let blurPx = 0;
      if (absA > 0.03) {
        if (absA <= ANGLE_STEP) {
          blurPx = (absA / ANGLE_STEP) * 1.8;
        } else {
          blurPx = Math.min(6.5, 1.8 + ((absA - ANGLE_STEP) / (Math.PI / 3)) * 4.7);
        }
      }

      // Fade back of ring smoothly
      const opacity = cosA >= 0.35 ? 1 : Math.max(0, (cosA + 0.35) / 0.7);
      const lookIdx = mod(slotIdx, looks.length);
      const look = looks[lookIdx];
      const src = withBasePath(look.figure);
      const metrics = metricsBySrc[src] ?? getCachedCutoutMetrics(src);
      const { figW, figH } = fitMetricsToSubject(subjectH, metrics);

      items.push({
        slotIdx,
        lookIdx,
        look,
        src,
        x,
        floorY,
        scale,
        subjectH,
        figW,
        figH,
        blurPx,
        opacity,
        zIndex: Math.round(p * 1000),
        isFront: slotIdx === centerSlot,
        topRatio: metrics.topRatio,
        bottomRatio: metrics.bottomRatio,
        footCenterRatio: metrics.footCenterRatio,
        isOpaqueBg: metrics.isOpaqueBg,
      });
    }

    return items;
  }, [stageSize.w, stageSize.h, renderPos, isMobile, looks, metricsBySrc]);

  const frontSlot = useMemo(() => slots.find((s) => s.isFront) ?? slots[0], [slots]);

  const isPointInFrontFigure = useCallback(
    (clientX: number, clientY: number): boolean => {
      const box = stageBoxRef.current;
      if (!box || !frontSlot) return false;
      const rect = box.getBoundingClientRect();
      const lx = clientX - rect.left;
      const ly = clientY - rect.top;
      const top = frontSlot.floorY - frontSlot.subjectH;
      const bottom = frontSlot.floorY + 6;
      const halfW = Math.max(frontSlot.figW * 0.46, frontSlot.subjectH * 0.18);
      return (
        lx >= frontSlot.x - halfW &&
        lx <= frontSlot.x + halfW &&
        ly >= top &&
        ly <= bottom
      );
    },
    [frontSlot]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDetailOpen || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startPos: posRef.current,
      lastDx: 0,
      movedPx: 0,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = stageBoxRef.current;
    if (box && e.pointerType === "mouse" && !isDetailOpen) {
      const rect = box.getBoundingClientRect();
      const overFront = isPointInFrontFigure(e.clientX, e.clientY);
      setCursorBadge({
        visible: true,
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        label: overFront ? "View" : "Drag",
      });
    }

    if (!dragStateRef.current.active || dragStateRef.current.pointerId !== e.pointerId) return;
    const dx = e.clientX - dragStateRef.current.startX;
    dragStateRef.current.lastDx = dx;
    dragStateRef.current.movedPx = Math.max(dragStateRef.current.movedPx, Math.abs(dx));

    const pxPerSlot = isMobile ? 120 : 185;
    const nextPos = dragStateRef.current.startPos - dx / pxPerSlot;
    posRef.current = nextPos;
    velRef.current = 0;
    setRenderPos(nextPos);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active || dragStateRef.current.pointerId !== e.pointerId) return;
    const dx = dragStateRef.current.lastDx;
    const moved = dragStateRef.current.movedPx;
    dragStateRef.current.active = false;
    setIsDragging(false);

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (Math.abs(dx) > 25) {
      // Release beyond 25 px moves one slot in drag direction, wrapping across look 6 <-> 1
      const step = dx < 0 ? 1 : -1;
      stepBySlots(step);
    } else if (moved <= 6 && isPointInFrontFigure(e.clientX, e.clientY)) {
      // Central click on front figure opens isolated detail view
      const rect = frontImgRef.current?.getBoundingClientRect() ?? null;
      onInspectLook(activeLookIndex, rect);
    } else {
      // Snap back to current target
      targetRef.current = Math.round(targetRef.current);
      if (reducedMotion) {
        posRef.current = targetRef.current;
        setRenderPos(targetRef.current);
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (isDetailOpen) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      stepBySlots(1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      stepBySlots(-1);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const rect = frontImgRef.current?.getBoundingClientRect() ?? null;
      onInspectLook(activeLookIndex, rect);
    }
  };

  // Guard against empty lookbooks
  if (looks.length === 0) {
    return <div className="relative flex-1 flex flex-col min-h-0 bg-white" />;
  }

  const activeLook = looks[activeLookIndex] ?? looks[0];

  return (
    <div className="relative flex-1 flex flex-col min-h-0 bg-white select-none">
      {/* Editorial title overlay */}
      <div
        className={`pointer-events-none absolute z-20 transition-opacity duration-300 ${
          isDetailOpen ? "opacity-0" : "opacity-100"
        } left-5 top-4 min-[750px]:left-[56px] min-[750px]:top-[44px]`}
      >
        <h1 className="text-[24px] min-[750px]:text-[46px] font-normal leading-none tracking-[-0.02em] text-[#151413]">
          Try the Look.
        </h1>
        <p className="mt-2 min-[750px]:mt-3 text-[12px] leading-[1.4] text-[#66625C] max-w-[260px]">
          {looks.length} {looks.length === 1 ? "look" : "looks"}, styled head to toe. Tap a pin to see the piece.
        </p>
      </div>

      {/* Interactive runway stage */}
      <div
        ref={(node) => {
          stageBoxRef.current = node;
          if (stageFocusRef && "current" in stageFocusRef) {
            (stageFocusRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
          }
        }}
        tabIndex={isDetailOpen ? -1 : 0}
        role="region"
        aria-roledescription="carousel"
        aria-label={`Runway lineup, currently showing Look ${activeLook.stop}: ${activeLook.label}. Use Left and Right arrows to browse, Enter to view outfit.`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onPointerLeave={() =>
          setCursorBadge((prev) => (prev.visible ? { ...prev, visible: false } : prev))
        }
        onKeyDown={handleKeyDown}
        className={`relative flex-1 min-h-0 overflow-hidden touch-pan-y outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#151413] ${
          isDetailOpen ? "pointer-events-none opacity-0" : "opacity-100"
        } transition-opacity duration-200`}
        style={{
          cursor: cursorBadge.visible
            ? "none"
            : isDragging
              ? "grabbing"
              : "grab",
        }}
      >
        {slots.map((slot) => {
          if (slot.opacity <= 0.01) return null;
          const imgTop = slot.floorY - slot.figH * slot.bottomRatio;
          const imgLeft = slot.x - slot.figW / 2;
          const shadowCenterOffset = (slot.footCenterRatio - 0.5) * slot.figW;
          const shadowW = Math.max(40, slot.subjectH * 0.25);
          const shadowH = Math.max(8, shadowW * 0.14);

          return (
            <div
              key={`${slot.slotIdx}-${slot.look.photoId}`}
              aria-hidden={!slot.isFront}
              className="absolute top-0 left-0 will-change-transform pointer-events-none"
              style={{
                zIndex: slot.zIndex,
                opacity: Number(slot.opacity.toFixed(3)),
              }}
            >
              {/* Subtle elliptical floor shadow under shoes */}
              <div
                style={{
                  position: "absolute",
                  left: `${(slot.x + shadowCenterOffset - shadowW / 2).toFixed(2)}px`,
                  top: `${(slot.floorY - shadowH * 0.42).toFixed(2)}px`,
                  width: `${shadowW.toFixed(2)}px`,
                  height: `${shadowH.toFixed(2)}px`,
                  borderRadius: "50%",
                  background:
                    "radial-gradient(ellipse at center, rgba(21,20,19,0.22) 0%, rgba(21,20,19,0.09) 48%, rgba(21,20,19,0) 76%)",
                  filter: slot.blurPx > 0 ? `blur(${(slot.blurPx * 0.7).toFixed(2)}px)` : undefined,
                }}
              />

              {/* Freestanding cutout model (preserves natural aspect ratio and shared subject height) */}
              <img
                ref={slot.isFront ? frontImgRef : undefined}
                src={slot.src}
                alt={slot.isFront ? `Look ${slot.look.stop}: ${slot.look.label}` : ""}
                draggable={false}
                onLoad={(e) => {
                  const img = e.currentTarget;
                  sampleCutoutBaseline(slot.src, img).then((m) => {
                    setMetricsBySrc((prev) => (prev[slot.src] ? prev : { ...prev, [slot.src]: m }));
                  });
                }}
                style={{
                  position: "absolute",
                  left: `${imgLeft.toFixed(2)}px`,
                  top: `${imgTop.toFixed(2)}px`,
                  width: `${slot.figW.toFixed(2)}px`,
                  height: `${slot.figH.toFixed(2)}px`,
                  maxWidth: "none",
                  objectFit: "contain",
                  mixBlendMode: slot.isOpaqueBg ? "multiply" : undefined,
                  filter: slot.blurPx > 0.05 ? `blur(${slot.blurPx.toFixed(2)}px)` : undefined,
                }}
              />
            </div>
          );
        })}

        {/* Fine-pointer custom cursor badge ("View" over front figure, "Drag" elsewhere) */}
        {cursorBadge.visible && !isDetailOpen && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute z-[1200] -translate-x-1/2 -translate-y-1/2 px-3 py-1 bg-[#151413] text-white text-[11px] font-nav tracking-[0.04em] uppercase"
            style={{
              left: cursorBadge.x,
              top: cursorBadge.y,
            }}
          >
            {cursorBadge.label}
          </div>
        )}
      </div>

      {/* Timeline controls */}
      {!isDetailOpen && (
        <div className="shrink-0 bg-white">
          {/* Desktop timeline: Prev/Next arrows, 6 numbered progress ticks (active expands with look name), autoplay toggle */}
          <div className="hidden min-[750px]:flex items-center justify-between px-[40px] h-[52px] border-t border-[#C8C8C8]">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => stepBySlots(-1)}
                aria-label="Previous look"
                className="w-8 h-8 inline-flex items-center justify-center border border-[#C8C8C8] text-[#151413] hover:border-[#151413] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#151413] cursor-pointer"
              >
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                  <path
                    d="M8.5 3L4.5 7L8.5 11"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="square"
                  />
                </svg>
              </button>

              <button
                type="button"
                onClick={() => stepBySlots(1)}
                aria-label="Next look"
                className="w-8 h-8 inline-flex items-center justify-center border border-[#C8C8C8] text-[#151413] hover:border-[#151413] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#151413] cursor-pointer"
              >
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                  <path
                    d="M5.5 3L9.5 7L5.5 11"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="square"
                  />
                </svg>
              </button>
            </div>

            <div
              className="flex items-center gap-2 overflow-x-auto max-w-full min-w-0 mx-3 panel-scroll"
              role="tablist"
              aria-label="Look stops"
            >
              {looks.map((look, idx) => {
                const isActive = idx === activeLookIndex;
                return (
                  <button
                    key={look.photoId}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => jumpToLook(idx)}
                    className={`h-7 inline-flex items-center gap-2 px-2.5 text-[11px] tracking-[0.04em] transition-all duration-300 border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#151413] cursor-pointer ${
                      isActive
                        ? "border-[#151413] bg-[#151413] text-white"
                        : "border-transparent text-[#66625C] hover:text-[#151413]"
                    }`}
                  >
                    <span className="tabular-nums">{look.stop}</span>
                    {isActive && <span className="whitespace-nowrap">{look.label}</span>}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setAutoplay((prev) => !prev)}
              aria-pressed={!autoplay}
              aria-label={autoplay ? "Pause runway autoplay" : "Resume runway autoplay"}
              className="inline-flex items-center gap-2 px-3 h-8 border border-[#C8C8C8] text-[11px] uppercase tracking-[0.06em] text-[#151413] hover:border-[#151413] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#151413] cursor-pointer"
            >
              {autoplay && !reducedMotion ? (
                <>
                  <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true">
                    <rect x="1.5" y="1.5" width="2.5" height="7" />
                    <rect x="6" y="1.5" width="2.5" height="7" />
                  </svg>
                  <span>Auto</span>
                </>
              ) : (
                <>
                  <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true">
                    <polygon points="2,1.5 9,5 2,8.5" />
                  </svg>
                  <span>Paused</span>
                </>
              )}
            </button>
          </div>

          {/* Mobile timeline: centered 140px progress line */}
          <div className="flex min-[750px]:hidden items-center justify-center py-3">
            <div
              className="relative w-[140px] h-[2px] bg-[#C8C8C8] overflow-hidden"
              role="progressbar"
              aria-valuemin={1}
              aria-valuemax={looks.length}
              aria-valuenow={activeLookIndex + 1}
              aria-label={`Look ${activeLook.stop} of ${String(looks.length).padStart(2, "0")}`}
            >
              <div
                className="absolute top-0 bottom-0 bg-[#151413] transition-all duration-300"
                style={{
                  width: `${100 / looks.length}%`,
                  left: `${(activeLookIndex / looks.length) * 100}%`,
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

