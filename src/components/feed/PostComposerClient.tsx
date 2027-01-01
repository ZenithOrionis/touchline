"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Crop, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fetchImageUrlAsFile, uploadImageFile } from "@/lib/upload-client";
import { ImageCropDialog } from "@/components/shared/ImageCropDialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { FeedPostItem } from "@/lib/feed-posts";

export function PostComposerClient({
  label,
  onPostCreated,
}: {
  label: string;
  onPostCreated?: (post: FeedPostItem) => void;
}) {
  const router = useRouter();
  const [body, setBody] = React.useState("");
  const [videoUrl, setVideoUrl] = React.useState("");
  const [imageUrl, setImageUrl] = React.useState("");
  const [cropFile, setCropFile] = React.useState<File | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = React.useState(false);
  const [posting, setPosting] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  async function handleUpload(file: File) {
    setError(null);
    setCropFile(null);
    setUploadingImage(true);
    try {
      const result = await uploadImageFile(file);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setImageUrl(result.url);
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (posting || uploadingImage) return;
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
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      if (data.post) {
        onPostCreated?.(data.post as FeedPostItem);
      }
      router.refresh();
    } finally {
      setPosting(false);
    }
  }

  return (
    <>
      <ImageCropDialog
        file={cropFile}
        title="Crop Post Photo"
        defaultPreset="free"
        onCancel={() => {
          setCropFile(null);
          if (fileInputRef.current) fileInputRef.current.value = "";
        }}
        onConfirm={(croppedFile) => {
          void handleUpload(croppedFile);
        }}
      />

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
                  {uploadingImage ? "Uploading..." : imageUrl ? "Change Photo" : "Attach Photo"}
                </Label>
                <input
                  ref={fileInputRef}
                  id="post-image"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setError(null);
                      setCropFile(file);
                    }
                  }}
                />
                <Button type="submit" variant="accent" disabled={posting || uploadingImage} className="ml-auto">
                  {posting ? "Posting..." : "Publish Post"}
                </Button>
              </div>
            </div>
            {imageUrl && (
              <div className="space-y-2">
                <img
                  src={imageUrl}
                  alt="Attached post preview"
                  className="block h-auto w-auto max-h-72 max-w-full rounded-md border"
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      const f = await fetchImageUrlAsFile(imageUrl, "post-photo");
                      if (f) setCropFile(f);
                    }}
                    className="h-7 gap-1 text-xs"
                  >
                    <Crop className="h-3.5 w-3.5" />
                    Crop photo
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setImageUrl("");
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }}
                    className="h-7 gap-1 text-xs"
                  >
                    <X className="h-3.5 w-3.5" />
                    Remove photo
                  </Button>
                </div>
              </div>
            )}
          </form>
        </CardContent>
      </Card>
    </>
  );
}
