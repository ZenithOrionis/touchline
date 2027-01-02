"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  LogOut,
  Menu,
  MessageSquare,
  ShieldCheck,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PushNotificationBanner } from "@/components/shared/PushNotificationBanner";
import { detachCurrentDevicePushOnLogout } from "@/lib/push-client";
import { cn } from "@/lib/utils";

export interface NavUserSummary {
  id: string;
  email: string;
  role: string;
  playerProfileId: string | null;
  consentStatus: string | null;
  clubSlug: string | null;
  clubName: string | null;
  clubVerified: boolean;
  canUseMessages: boolean;
}

export function NavbarClient({
  user,
  unreadNotifications,
  unreadMessages,
}: {
  user: NavUserSummary | null;
  unreadNotifications: number;
  unreadMessages: number;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [liveUnreadNotifs, setLiveUnreadNotifs] = React.useState(unreadNotifications);
  const [liveUnreadDms, setLiveUnreadDms] = React.useState(unreadMessages);

  React.useEffect(() => {
    setLiveUnreadNotifs(unreadNotifications);
    setLiveUnreadDms(unreadMessages);
  }, [unreadNotifications, unreadMessages]);

  React.useEffect(() => {
    function onDmRead(e: Event) {
      const detail = (e as CustomEvent<{ clearedCount?: number }>).detail;
      const cleared = detail?.clearedCount ?? 0;
      if (cleared > 0) {
        setLiveUnreadDms((prev) => Math.max(0, prev - cleared));
        setLiveUnreadNotifs((prev) => Math.max(0, prev - 1));
      }
    }
    window.addEventListener("touchline:dm-read", onDmRead);
    return () => window.removeEventListener("touchline:dm-read", onDmRead);
  }, []);

  const links: Array<{ href: string; label: string }> = [
    { href: "/trials", label: "Trials" },
    { href: "/clubs", label: "Clubs" },
  ];

  if (user) {
    if (user.role === "PLAYER") {
      links.unshift({ href: "/feed", label: "Feed" });
      if (user.playerProfileId) {
        links.push({ href: `/players/${user.playerProfileId}`, label: "My Card" });
      }
      links.push({ href: "/applications", label: "Applications" });
    } else if (user.role === "GUARDIAN") {
      links.unshift({ href: "/guardian", label: "Guardian Hub" });
    } else if (user.role === "CLUB_ADMIN") {
      links.unshift({ href: "/feed", label: "Feed" });
      if (user.clubSlug) {
        links.push({ href: `/clubs/${user.clubSlug}`, label: "My Club" });
      }
      links.push({ href: "/club/applicants", label: "Applicants" });
      if (user.clubVerified) {
        links.push({ href: "/players/search", label: "Scout Players" });
      }
    } else if (user.role === "PLATFORM_ADMIN") {
      links.unshift({ href: "/admin", label: "Admin Queue" });
    }
  }

  async function handleLogout() {
    await detachCurrentDevicePushOnLogout();
    await fetch("/api/auth/logout", { method: "POST" });
    setMobileOpen(false);
    router.push("/");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-40 border-b border-pitch-800 bg-pitch-900 text-chalk">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-6 sm:py-3">
        <div className="flex items-center gap-4 sm:gap-6 min-w-0">
          <Link
            href={user ? (user.role === "GUARDIAN" ? "/guardian" : user.role === "PLATFORM_ADMIN" ? "/admin" : "/feed") : "/"}
            className="flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt rounded shrink-0"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded bg-volt font-display text-lg font-extrabold text-volt-dark">
              TL
            </span>
            <span className="font-display text-xl sm:text-2xl font-bold tracking-wide uppercase">
              Touchline
            </span>
          </Link>

          <nav aria-label="Main navigation" className="hidden md:flex items-center gap-1">
            {links.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt",
                  pathname === item.href || pathname.startsWith(`${item.href}/`)
                    ? "bg-pitch-700 text-volt"
                    : "text-chalk/85 hover:bg-pitch-800 hover:text-chalk"
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {user ? (
            <>
              {user.canUseMessages && (
                <Link
                  href="/messages"
                  aria-label="Direct Messages"
                  className="relative rounded-md p-2 text-chalk/90 hover:bg-pitch-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt"
                >
                  <MessageSquare className="h-5 w-5" />
                  {liveUnreadDms > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-volt px-1 text-[10px] font-bold text-volt-dark">
                      {liveUnreadDms}
                    </span>
                  )}
                </Link>
              )}

              <Link
                href="/notifications"
                aria-label="Notifications"
                className="relative rounded-md p-2 text-chalk/90 hover:bg-pitch-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt"
              >
                <Bell className="h-5 w-5" />
                {liveUnreadNotifs > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-volt px-1 text-[10px] font-bold text-volt-dark">
                    {liveUnreadNotifs}
                  </span>
                )}
              </Link>

              <div className="hidden md:flex items-center gap-2 pl-1">
                <Badge variant="accent" className="text-[11px]">
                  {user.role.replace("_", " ")}
                </Badge>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleLogout}
                  className="text-chalk/85 hover:bg-pitch-800 hover:text-chalk"
                >
                  <LogOut className="h-4 w-4" />
                  <span className="sr-only sm:not-sr-only">Log out</span>
                </Button>
              </div>
            </>
          ) : (
            <>
              <Button
                asChild
                variant="accent"
                size="sm"
                className="h-8 px-2.5 text-xs md:hidden"
              >
                <Link href="/login">Log in</Link>
              </Button>
              <div className="hidden md:flex items-center gap-2">
                <Button asChild variant="ghost" size="sm" className="text-chalk hover:bg-pitch-800 hover:text-chalk">
                  <Link href="/login">Log in</Link>
                </Button>
                <Button asChild variant="accent" size="sm">
                  <Link href="/signup">Join Touchline</Link>
                </Button>
              </div>
            </>
          )}

          <button
            type="button"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="rounded-md p-2 text-chalk hover:bg-pitch-800 md:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Browser Push notification permission prompt for signed-in users */}
      {user && pathname !== "/messages" && <PushNotificationBanner variant="banner" />}

      {/* Pending guardian consent safeguard notice */}
      {user?.role === "PLAYER" && user.consentStatus === "PENDING" && (
        <div className="border-t border-amber-400/30 bg-amber-950/90 px-3 py-2 text-xs text-amber-100 sm:px-4">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <span className="flex items-start sm:items-center gap-1.5">
              <ShieldCheck className="mt-0.5 sm:mt-0 h-4 w-4 shrink-0 text-amber-300" />
              <span>
                Your account is in <strong>Pending Guardian Consent</strong>. Your profile is hidden and trial applications are locked until a guardian approves.
              </span>
            </span>
            <Link href="/profile/edit" className="underline font-semibold whitespace-nowrap text-amber-200">
              View invite code
            </Link>
          </div>
        </div>
      )}

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="border-t border-pitch-800 bg-pitch-900 px-4 py-3 md:hidden">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {links.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "rounded-md px-3 py-2 text-sm font-medium",
                  pathname === item.href
                    ? "bg-pitch-700 text-volt"
                    : "text-chalk/90 hover:bg-pitch-800"
                )}
              >
                {item.label}
              </Link>
            ))}
            {user?.canUseMessages && (
              <Link
                href="/messages"
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "rounded-md px-3 py-2 text-sm font-medium",
                  pathname === "/messages"
                    ? "bg-pitch-700 text-volt"
                    : "text-chalk/90 hover:bg-pitch-800"
                )}
              >
                Messages {liveUnreadDms > 0 ? `(${liveUnreadDms})` : ""}
              </Link>
            )}
            {user ? (
              <button
                type="button"
                onClick={handleLogout}
                className="mt-1 rounded-md px-3 py-2 text-left text-sm font-medium text-red-200 hover:bg-pitch-800"
              >
                Log out ({user.role})
              </button>
            ) : (
              <div className="mt-2 flex gap-2">
                <Button asChild variant="outline" size="sm" className="flex-1">
                  <Link href="/login" onClick={() => setMobileOpen(false)}>
                    Log in
                  </Link>
                </Button>
                <Button asChild variant="accent" size="sm" className="flex-1">
                  <Link href="/signup" onClick={() => setMobileOpen(false)}>
                    Join
                  </Link>
                </Button>
              </div>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
