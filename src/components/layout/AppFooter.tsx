"use client";

import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function AppFooter() {
  const pathname = usePathname();
  const isMessages =
    pathname === "/messages" || pathname?.startsWith("/messages/");

  return (
    <footer
      className={cn(
        "border-t bg-pitch-950 py-6 text-xs text-chalk/75",
        isMessages && "hidden lg:block"
      )}
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="font-medium text-chalk">
          Touchline: Association Football Trials & Player Network
        </p>
        <p>
          Safeguarding notice: Never pay anyone to attend a football trial listed on Touchline.
        </p>
      </div>
    </footer>
  );
}
