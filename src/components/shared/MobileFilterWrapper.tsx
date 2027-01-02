"use client";

import * as React from "react";
import { SlidersHorizontal, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Keeps search filter forms collapsed by default on mobile (< lg) so results stay above the fold,
 * while always keeping filters visible on desktop screens.
 */
export function MobileFilterWrapper({
  activeFilterCount,
  label = "Filters",
  children,
}: {
  activeFilterCount: number;
  label?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(activeFilterCount > 0);

  return (
    <div className="rounded-lg border bg-white">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between px-4 py-3 text-sm font-semibold text-pitch-900 lg:hidden"
      >
        <span className="inline-flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-pitch-700" />
          <span>{label}</span>
          {activeFilterCount > 0 && (
            <span className="rounded-full bg-pitch-900 px-2 py-0.5 text-[10px] font-bold text-chalk">
              {activeFilterCount}
            </span>
          )}
        </span>
        <ChevronDown
          className={cn("h-4 w-4 transition-transform", open && "rotate-180")}
        />
      </button>

      <div className={cn("p-3.5 sm:p-4 lg:block", open ? "block border-t lg:border-t-0" : "hidden")}>
        {children}
      </div>
    </div>
  );
}
