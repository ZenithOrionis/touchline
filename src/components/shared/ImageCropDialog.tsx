"use client";

import * as React from "react";
import { Crop, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export type CropAspectPreset = "free" | "1:1" | "4:5" | "16:9" | "4:3" | "3:4";

const PRESET_INFO: Record<
  CropAspectPreset,
  { label: string; ratio: number | null }
> = {
  free: { label: "Free / Original", ratio: null },
  "1:1": { label: "1:1 Square", ratio: 1 },
  "4:5": { label: "4:5 Portrait", ratio: 4 / 5 },
  "3:4": { label: "3:4 Portrait", ratio: 3 / 4 },
  "4:3": { label: "4:3 Landscape", ratio: 4 / 3 },
  "16:9": { label: "16:9 Wide", ratio: 16 / 9 },
};

interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

type DragMode = "move" | "nw" | "ne" | "sw" | "se";

const MIN_NORM_SIZE = 0.08;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function computePresetCrop(
  natW: number,
  natH: number,
  preset: CropAspectPreset
): CropRect {
  const ratio = PRESET_INFO[preset].ratio;
  if (!ratio || natW <= 0 || natH <= 0) {
    return { x: 0, y: 0, width: 1, height: 1 };
  }

  const imgAspect = natW / natH;
  if (imgAspect > ratio) {
    const height = 1;
    const width = clamp(ratio / imgAspect, MIN_NORM_SIZE, 1);
    return { x: (1 - width) / 2, y: 0, width, height };
  }
  const width = 1;
  const height = clamp(imgAspect / ratio, MIN_NORM_SIZE, 1);
  return { x: 0, y: (1 - height) / 2, width, height };
}

export function ImageCropDialog({
  file,
  title = "Crop Photo",
  defaultPreset = "free",
  presets = ["free", "1:1", "4:5", "3:4", "4:3", "16:9"],
  circularPreview = false,
  onCancel,
  onConfirm,
}: {
  file: File | null;
  title?: string;
  defaultPreset?: CropAspectPreset;
  presets?: readonly CropAspectPreset[];
  circularPreview?: boolean;
  onCancel: () => void;
  onConfirm: (croppedFile: File) => void;
}) {
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [natSize, setNatSize] = React.useState<{ w: number; h: number } | null>(null);
  const [preset, setPreset] = React.useState<CropAspectPreset>(defaultPreset);
  const [crop, setCrop] = React.useState<CropRect>({ x: 0, y: 0, width: 1, height: 1 });
  const [processing, setProcessing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const stageRef = React.useRef<HTMLDivElement>(null);
  const imgRef = React.useRef<HTMLImageElement>(null);
  const dragRef = React.useRef<{
    mode: DragMode;
    startClientX: number;
    startClientY: number;
    startCrop: CropRect;
    stageW: number;
    stageH: number;
  } | null>(null);

  React.useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      setNatSize(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setPreset(defaultPreset);
    setError(null);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file, defaultPreset]);

  function handleImageLoad(e: React.SyntheticEvent<HTMLImageElement>) {
    const img = e.currentTarget;
    const dims = { w: img.naturalWidth, h: img.naturalHeight };
    setNatSize(dims);
    setCrop(computePresetCrop(dims.w, dims.h, preset));
  }

  function applyPreset(nextPreset: CropAspectPreset) {
    setPreset(nextPreset);
    if (natSize) {
      setCrop(computePresetCrop(natSize.w, natSize.h, nextPreset));
    }
  }

  function startDrag(mode: DragMode, e: React.PointerEvent<HTMLElement>) {
    e.preventDefault();
    e.stopPropagation();
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      mode,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCrop: crop,
      stageW: rect.width,
      stageH: rect.height,
    };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLElement>) {
    const d = dragRef.current;
    if (!d) return;

    const dx = (e.clientX - d.startClientX) / d.stageW;
    const dy = (e.clientY - d.startClientY) / d.stageH;
    const sc = d.startCrop;

    if (d.mode === "move") {
      setCrop({
        x: clamp(sc.x + dx, 0, 1 - sc.width),
        y: clamp(sc.y + dy, 0, 1 - sc.height),
        width: sc.width,
        height: sc.height,
      });
      return;
    }

    const ratio = PRESET_INFO[preset].ratio;
    const imgRatio = natSize ? natSize.w / natSize.h : 1;

    // Anchor opposite corner during corner resize
    const anchorX = d.mode === "nw" || d.mode === "sw" ? sc.x + sc.width : sc.x;
    const anchorY = d.mode === "nw" || d.mode === "ne" ? sc.y + sc.height : sc.y;

    const rawRight = d.mode === "ne" || d.mode === "se" ? sc.x + sc.width + dx : sc.x + dx;
    const rawBottom = d.mode === "sw" || d.mode === "se" ? sc.y + sc.height + dy : sc.y + dy;

    const signX = d.mode === "ne" || d.mode === "se" ? 1 : -1;
    const signY = d.mode === "sw" || d.mode === "se" ? 1 : -1;

    const maxAvailW = signX > 0 ? 1 - anchorX : anchorX;
    const maxAvailH = signY > 0 ? 1 - anchorY : anchorY;

    let newW = clamp(Math.abs(rawRight - anchorX), MIN_NORM_SIZE, maxAvailW);
    let newH = clamp(Math.abs(rawBottom - anchorY), MIN_NORM_SIZE, maxAvailH);

    if (ratio) {
      // Normalized box ratio in pixel coordinates: (newW * natW) / (newH * natH) = ratio => newW / newH = ratio / imgRatio
      const normRatio = ratio / imgRatio;
      newH = newW / normRatio;
      if (newH > maxAvailH) {
        newH = maxAvailH;
        newW = newH * normRatio;
      }
      if (newH < MIN_NORM_SIZE) {
        newH = Math.min(MIN_NORM_SIZE, maxAvailH);
        newW = Math.min(newH * normRatio, maxAvailW);
      }
    }

    const nextX = signX > 0 ? anchorX : anchorX - newW;
    const nextY = signY > 0 ? anchorY : anchorY - newH;

    setCrop({
      x: clamp(nextX, 0, 1 - newW),
      y: clamp(nextY, 0, 1 - newH),
      width: newW,
      height: newH,
    });
  }

  function handlePointerUp(e: React.PointerEvent<HTMLElement>) {
    if (dragRef.current) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if capture already released
      }
      dragRef.current = null;
    }
  }

  async function handleConfirmCrop() {
    if (!file || !imgRef.current || !natSize) return;
    setProcessing(true);
    setError(null);

    try {
      const isFullImage =
        crop.x < 0.002 &&
        crop.y < 0.002 &&
        crop.width > 0.996 &&
        crop.height > 0.996;

      if (isFullImage && file.size <= 2 * 1024 * 1024) {
        onConfirm(file);
        return;
      }

      const sx = Math.max(0, Math.round(crop.x * natSize.w));
      const sy = Math.max(0, Math.round(crop.y * natSize.h));
      const sw = Math.max(1, Math.min(natSize.w - sx, Math.round(crop.width * natSize.w)));
      const sh = Math.max(1, Math.min(natSize.h - sy, Math.round(crop.height * natSize.h)));

      const MAX_DIM = 1600;
      const scale = Math.min(1, MAX_DIM / Math.max(sw, sh));
      const outW = Math.max(1, Math.round(sw * scale));
      const outH = Math.max(1, Math.round(sh * scale));

      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        setError("Browser canvas is unavailable for cropping.");
        return;
      }

      ctx.drawImage(imgRef.current, sx, sy, sw, sh, 0, 0, outW, outH);

      const targetMime =
        file.type === "image/png" || file.type === "image/webp" ? file.type : "image/jpeg";

      const encode = (mime: string, quality?: number) =>
        new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality));

      let blob = await encode(targetMime, targetMime === "image/png" ? undefined : 0.92);
      if (blob && blob.size > 2 * 1024 * 1024) {
        blob = await encode("image/jpeg", 0.85);
      }

      if (!blob) {
        setError("Failed to export cropped image.");
        return;
      }

      const finalMime = blob.type || "image/jpeg";
      const ext =
        finalMime === "image/png"
          ? ".png"
          : finalMime === "image/webp"
            ? ".webp"
            : ".jpg";
      const baseName = file.name.replace(/\.[^.]+$/, "") || "cropped";
      const croppedFile = new File([blob], `${baseName}-cropped${ext}`, {
        type: finalMime,
      });
      onConfirm(croppedFile);
    } catch {
      setError("Could not crop image.");
    } finally {
      setProcessing(false);
    }
  }

  if (!file || !previewUrl) return null;

  const cropPxW = natSize ? Math.round(crop.width * natSize.w) : 0;
  const cropPxH = natSize ? Math.round(crop.height * natSize.h) : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="crop-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-4"
    >
      <div className="w-full max-w-2xl rounded-xl border bg-white shadow-xl">
        <div className="flex items-center justify-between border-b px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2">
            <Crop className="h-4 w-4 text-pitch-700" />
            <h2 id="crop-dialog-title" className="font-display text-xl font-bold uppercase text-pitch-900">
              {title}
            </h2>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close crop dialog"
            onClick={onCancel}
            disabled={processing}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="space-y-4 p-4 sm:p-5">
          {/* Aspect Ratio Presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            {presets.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => applyPreset(p)}
                className={
                  preset === p
                    ? "rounded-md bg-pitch-900 px-2.5 py-1 text-xs font-bold text-chalk"
                    : "rounded-md border bg-white px-2.5 py-1 text-xs font-semibold text-pitch-800 hover:bg-pitch-50"
                }
              >
                {PRESET_INFO[p].label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => applyPreset(preset)}
              className="ml-auto inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-pitch-50"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          </div>

          {/* Interactive Crop Stage */}
          <div className="flex max-h-[55vh] justify-center overflow-hidden rounded-lg border bg-pitch-950/90 p-2 select-none">
            <div
              ref={stageRef}
              className="relative inline-block max-h-[52vh] max-w-full"
            >
              <img
                ref={imgRef}
                src={previewUrl}
                alt="Crop preview"
                onLoad={handleImageLoad}
                draggable={false}
                className="block max-h-[52vh] max-w-full w-auto h-auto select-none"
              />

              {/* Darkened Outside Regions */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 bg-black/55"
                style={{ height: `${crop.y * 100}%` }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/55"
                style={{ height: `${Math.max(0, 1 - crop.y - crop.height) * 100}%` }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-0 bg-black/55"
                style={{
                  top: `${crop.y * 100}%`,
                  height: `${crop.height * 100}%`,
                  width: `${crop.x * 100}%`,
                }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute right-0 bg-black/55"
                style={{
                  top: `${crop.y * 100}%`,
                  height: `${crop.height * 100}%`,
                  width: `${Math.max(0, 1 - crop.x - crop.width) * 100}%`,
                }}
              />

              {/* Draggable Crop Selection Box */}
              <div
                role="application"
                aria-label="Drag to reposition crop area"
                onPointerDown={(e) => startDrag("move", e)}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="absolute cursor-move border-2 border-volt touch-none shadow-[0_0_0_1px_rgba(0,0,0,0.4)]"
                style={{
                  left: `${crop.x * 100}%`,
                  top: `${crop.y * 100}%`,
                  width: `${crop.width * 100}%`,
                  height: `${crop.height * 100}%`,
                }}
              >
                {circularPreview && (
                  <div className="pointer-events-none h-full w-full rounded-full border border-dashed border-white/75" />
                )}

                {/* Corner Resize Handles */}
                {(
                  [
                    { mode: "nw", pos: "-left-2 -top-2 cursor-nwse-resize" },
                    { mode: "ne", pos: "-right-2 -top-2 cursor-nesw-resize" },
                    { mode: "sw", pos: "-left-2 -bottom-2 cursor-nesw-resize" },
                    { mode: "se", pos: "-right-2 -bottom-2 cursor-nwse-resize" },
                  ] as const
                ).map((handle) => (
                  <div
                    key={handle.mode}
                    onPointerDown={(e) => startDrag(handle.mode, e)}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    aria-label={`Resize ${handle.mode} corner`}
                    className={`absolute h-4 w-4 rounded-sm border border-pitch-950 bg-volt shadow touch-none ${handle.pos}`}
                  />
                ))}
              </div>
            </div>
          </div>

          {error && (
            <div role="alert" className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs text-muted-foreground tabular-nums">
              {natSize ? `Crop output: ${cropPxW} × ${cropPxH} px` : "Loading image..."}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onCancel}
                disabled={processing}
              >
                Cancel
              </Button>
              {file.size <= 2 * 1024 * 1024 && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => onConfirm(file)}
                  disabled={processing}
                >
                  Use Original
                </Button>
              )}
              <Button
                type="button"
                variant="accent"
                size="sm"
                onClick={() => void handleConfirmCrop()}
                disabled={processing || !natSize}
              >
                {processing ? "Cropping..." : "Crop & Upload"}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
