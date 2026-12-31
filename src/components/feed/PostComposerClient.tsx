"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function PostComposerClient({ label }: { label: string }) {
  const router = useRouter();
  const [body, setBody] = React.useState("");
  const [videoUrl, setVideoUrl] = React.useState("");
  const [imageUrl, setImageUrl] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [posting, setPosting] = React.useState(false);

  async function handleUpload(file: File) {
    setError(null);
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/upload", { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Upload failed");
      return;
    }
    setImageUrl(data.url);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPosting(true);
    setError(null);
    try {
      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body,
          imageUrl: imageUrl || null,
          videoUrl: videoUrl || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not publish post");
        return;
      }
      setBody("");
      setVideoUrl("");
      setImageUrl("");
      router.refresh();
    } finally {
      setPosting(false);
    }
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-lg uppercase text-pitch-900">
          Share an Update as {label}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-3">
          {error && (
            <div role="alert" className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
              {error}
            </div>
          )}
          <div className="space-y-1">
            <Label htmlFor="post-body" className="sr-only">
              Post message
            </Label>
            <Textarea
              id="post-body"
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Share match form, training updates, or trial announcements..."
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="post-video" className="text-xs">
                Optional Video Highlight Link (URL only)
              </Label>
              <Input
                id="post-video"
                type="url"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="https://..."
              />
            </div>
            <div className="flex items-end gap-2">
              <Label
                htmlFor="post-image"
                className="cursor-pointer inline-flex h-10 items-center gap-1.5 rounded-md border bg-white px-3 text-xs font-semibold hover:bg-pitch-50"
              >
                <Upload className="h-3.5 w-3.5" />
                {imageUrl ? "Photo attached" : "Attach Photo"}
              </Label>
              <input
                id="post-image"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleUpload(file);
                }}
              />
              <Button type="submit" variant="accent" disabled={posting} className="ml-auto">
                {posting ? "Posting..." : "Publish Post"}
              </Button>
            </div>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
