import { describe, expect, it } from "vitest";
import { sniffImageMimeType } from "@/lib/image-sniff";

describe("Magic-byte image type sniffing", () => {
  it("recognizes valid PNG, JPEG, and WebP signatures without altering quality", () => {
    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    expect(sniffImageMimeType(pngHeader)).toBe("image/png");

    const jpegHeader = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
    expect(sniffImageMimeType(jpegHeader)).toBe("image/jpeg");

    const webpHeader = Buffer.from([
      0x52, 0x49, 0x46, 0x46, // RIFF
      0x24, 0x00, 0x00, 0x00,
      0x57, 0x45, 0x42, 0x50, // WEBP
      0x56, 0x50, 0x38, 0x20,
    ]);
    expect(sniffImageMimeType(webpHeader)).toBe("image/webp");
  });

  it("rejects empty buffers, HTML, SVG XML, and spoofed binary headers", () => {
    expect(sniffImageMimeType(Buffer.alloc(0))).toBeNull();
    expect(sniffImageMimeType(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"))).toBeNull();
    expect(sniffImageMimeType(Buffer.from("<!DOCTYPE html><script>alert(1)</script>"))).toBeNull();
    expect(sniffImageMimeType(Buffer.from("RIFF\x00\x00\x00\x00AVI LIST"))).toBeNull();
  });
});
