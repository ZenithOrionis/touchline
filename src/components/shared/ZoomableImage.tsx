"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { ExternalLink, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";
import { cn } from "@/lib/utils";

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 4;

export function ZoomableImage({
  src,
  alt,
  className,
  buttonClassName,
  loading = "lazy",
  decoding = "async",
}: {
  src: string;
  alt: string;
  className?: string;
  buttonClassName?: string;
  loading?: "lazy" | "eager";
  decoding?: "async" | "auto" | "sync";
}) {
  const [open, setOpen] = React.useState(false);
  const [zoom, setZoom] = React.useState(1);
  const [pan, setPan] = React.useState({ x: 0, y: 0 });
  const [dragging, setDragging] = React.useState(false);

  const dragStartRef = React.useRef({ x: 0, y: 0, panX: 0, panY: 0 });
  const movedRef = React.useRef(false);

  const resetView = React.useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const closeModal = React.useCallback(() => {
    setOpen(false);
    resetView();
  }, [resetView]);

  React.useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        closeModal();
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        setZoom((z) => Math.min(MAX_ZOOM, Number((z + 0.5).toFixed(2))));
      } else if (e.key === "-") {
        e.preventDefault();
        setZoom((z) => {
          const next = Math.max(MIN_ZOOM, Number((z - 0.5).toFixed(2)));
          if (next <= 1) setPan({ x: 0, y: 0 });
          return next;
        });
      } else if (e.key === "0") {
        e.preventDefault();
        resetView();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, closeModal, resetView]);

  function handleStepZoom(delta: number) {
    setZoom((prev) => {
      const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number((prev + delta).toFixed(2))));
      if (next <= 1) setPan({ x: 0, y: 0 });
      return next;
    });
  }

  function handleWheel(e: React.WheelEvent) {
    const step = e.deltaY < 0 ? 0.25 : -0.25;
    handleStepZoom(step);
  }

  function handlePointerDown(e: React.PointerEvent<HTMLImageElement>) {
    if (zoom <= 1) return;
    e.preventDefault();
    movedRef.current = false;
    setDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLImageElement>) {
    if (!dragging) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      movedRef.current = true;
    }
    setPan({
      x: dragStartRef.current.panX + dx,
      y: dragStartRef.current.panY + dy,
    });
  }

  function handlePointerUp(e: React.PointerEvent<HTMLImageElement>) {
    if (!dragging) return;
    setDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }

  function handleImageClick(e: React.MouseEvent) {
    e.stopPropagation();
    if (movedRef.current) {
      movedRef.current = false;
      return;
    }
    if (zoom > 1) {
      resetView();
    } else {
      setZoom(2);
    }
  }

  const modal =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Image preview: ${alt}`}
            onClick={closeModal}
            onWheel={handleWheel}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/88 p-4 backdrop-blur-sm"
          >
            {/* Close Button */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                closeModal();
              }}
              aria-label="Close image preview"
              className="fixed right-4 top-4 z-50 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/70 text-white ring-1 ring-white/20 transition hover:bg-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt"
            >
              <X className="h-5 w-5" />
            </button>

            {/* Stage */}
            <div className="relative flex flex-1 w-full items-center justify-center overflow-hidden">
              <img
                src={src}
                alt={alt}
                draggable={false}
                onClick={handleImageClick}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                style={{
                  transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
                }}
                className={cn(
                  "max-h-[80vh] max-w-[92vw] rounded-lg object-contain shadow-2xl select-none touch-none transition-transform duration-150",
                  dragging && "transition-none cursor-grabbing",
                  !dragging && (zoom > 1 ? "cursor-grab" : "cursor-zoom-in")
                )}
              />
            </div>

            {/* Bottom Controls Bar */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="z-50 mb-2 flex flex-wrap items-center gap-1.5 rounded-full bg-zinc-900/95 px-3 py-1.5 text-xs text-white shadow-lg ring-1 ring-white/15"
            >
              <button
                type="button"
                onClick={() => handleStepZoom(-0.5)}
                disabled={zoom <= MIN_ZOOM}
                aria-label="Zoom out"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full hover:bg-white/15 disabled:opacity-40"
              >
                <ZoomOut className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={resetView}
                title="Reset zoom to 100%"
                className="min-w-[3.2rem] rounded px-1.5 py-0.5 text-center font-mono text-[11px] font-semibold hover:bg-white/15"
              >
                {Math.round(zoom * 100)}%
              </button>

              <button
                type="button"
                onClick={() => handleStepZoom(0.5)}
                disabled={zoom >= MAX_ZOOM}
                aria-label="Zoom in"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full hover:bg-white/15 disabled:opacity-40"
              >
                <ZoomIn className="h-4 w-4" />
              </button>

              {(zoom !== 1 || pan.x !== 0 || pan.y !== 0) && (
                <button
                  type="button"
                  onClick={resetView}
                  aria-label="Reset view"
                  className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium hover:bg-white/15"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
              )}

              <span className="mx-1 h-4 w-px bg-white/20" aria-hidden="true" />

              <a
                href={src}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold text-volt hover:bg-white/15"
              >
                <span>Open original</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          resetView();
          setOpen(true);
        }}
        aria-label={`Expand ${alt}`}
        className={cn(
          "group relative inline-block max-w-full cursor-zoom-in rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt",
          buttonClassName
        )}
      >
        <img
          src={src}
          alt={alt}
          loading={loading}
          decoding={decoding}
          className={className}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-black/65 px-2 py-1 text-[11px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100"
        >
          <ZoomIn className="h-3 w-3" />
          Zoom
        </span>
      </button>
      {modal}
    </>
  );
}
