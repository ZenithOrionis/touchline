"use client";

import * as React from "react";
import { ExternalLink, Image as ImageIcon, Link2, Star, X } from "lucide-react";
import { ZoomableImage } from "@/components/shared/ZoomableImage";
import {
  extractSafeUrlsFromText,
  type DirectMessageDTO,
} from "@/lib/direct-messages-shared";
import { cn, formatDateShort } from "@/lib/utils";

type DrawerTab = "starred" | "media" | "links";

export function ThreadInfoDrawer({
  openTab,
  friendName,
  messages,
  onClose,
  onJumpToMessage,
  onToggleStar,
}: {
  openTab: DrawerTab | null;
  friendName: string;
  messages: DirectMessageDTO[];
  onClose: () => void;
  onJumpToMessage: (messageId: string) => void;
  onToggleStar: (messageId: string, nextStar: boolean) => void;
}) {
  const [tab, setTab] = React.useState<DrawerTab>(openTab ?? "starred");

  React.useEffect(() => {
    if (openTab) setTab(openTab);
  }, [openTab]);

  if (!openTab) return null;

  const starredMsgs = messages.filter((m) => !m.deleted && m.starred);
  const mediaMsgs = messages.filter((m) => !m.deleted && Boolean(m.imageUrl));
  const linkItems = messages
    .filter((m) => !m.deleted && Boolean(m.body))
    .flatMap((m) =>
      extractSafeUrlsFromText(m.body).map((url) => ({
        messageId: m.id,
        url,
        createdAt: m.createdAt,
        isMine: m.isMine,
      }))
    );

  return (
    <div className="border-b bg-white px-4 py-3 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-1.5">
          {(
            [
              { key: "starred", label: `Starred (${starredMsgs.length})`, icon: Star },
              { key: "media", label: `Media (${mediaMsgs.length})`, icon: ImageIcon },
              { key: "links", label: `Links (${linkItems.length})`, icon: Link2 },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors",
                  tab === item.key
                    ? "bg-pitch-900 text-chalk"
                    : "bg-pitch-50 text-pitch-800 hover:bg-pitch-100"
                )}
              >
                <Icon className="h-3 w-3" />
                {item.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          aria-label="Close chat info panel"
          onClick={onClose}
          className="rounded p-1 text-muted-foreground hover:bg-pitch-50 hover:text-pitch-900"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
        {tab === "starred" &&
          (starredMsgs.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              No starred messages in your chat with {friendName} yet.
            </p>
          ) : (
            starredMsgs.map((msg) => (
              <div
                key={msg.id}
                className="flex items-start justify-between gap-2 rounded-md border bg-pitch-50/40 p-2.5 text-xs"
              >
                <button
                  type="button"
                  onClick={() => onJumpToMessage(msg.id)}
                  className="min-w-0 flex-1 text-left hover:underline"
                >
                  <p className="font-semibold text-pitch-900">
                    {msg.isMine ? "You" : friendName} · {formatDateShort(msg.createdAt)}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-muted-foreground">
                    {msg.body || "Photo attachment"}
                  </p>
                </button>
                <button
                  type="button"
                  aria-label="Unstar message"
                  onClick={() => onToggleStar(msg.id, false)}
                  className="shrink-0 rounded p-1 text-amber-500 hover:bg-amber-50"
                >
                  <Star className="h-3.5 w-3.5 fill-amber-400" />
                </button>
              </div>
            ))
          ))}

        {tab === "media" &&
          (mediaMsgs.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              No photos shared in this chat yet.
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {mediaMsgs.map((msg) => (
                <div key={msg.id} className="overflow-hidden rounded-md border bg-chalk">
                  <ZoomableImage
                    src={msg.imageUrl!}
                    alt="Shared chat photo"
                    className="h-24 w-full object-cover"
                  />
                </div>
              ))}
            </div>
          ))}

        {tab === "links" &&
          (linkItems.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              No links shared in this chat yet.
            </p>
          ) : (
            linkItems.map((link, idx) => (
              <div
                key={`${link.messageId}-${idx}`}
                className="flex items-center justify-between gap-2 rounded-md border bg-pitch-50/40 px-2.5 py-2 text-xs"
              >
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 min-w-0 flex-1 text-pitch-800 hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{link.url}</span>
                </a>
                <button
                  type="button"
                  onClick={() => onJumpToMessage(link.messageId)}
                  className="shrink-0 text-[10px] font-semibold text-pitch-700 hover:underline"
                >
                  Jump
                </button>
              </div>
            ))
          ))}
      </div>
    </div>
  );
}
