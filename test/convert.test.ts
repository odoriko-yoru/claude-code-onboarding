import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { checkSupported, isAnimation, toWebp, UnsupportedImageError } from "../src/convert.js";
import {
  animatedGif,
  animatedWebpRotated,
  avif,
  jpeg,
  jpegRotated,
  multiPageTiff,
  pngWithAlpha,
  truncatedJpeg,
  truncatedPng,
} from "./fixtures.js";

describe("toWebp", () => {
  it("converts PNG to WebP and keeps transparency", async () => {
    const out = await toWebp(await pngWithAlpha());
    const meta = await sharp(out.data).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.hasAlpha).toBe(true);
    expect([out.width, out.height]).toEqual([40, 20]);
  });

  it("applies EXIF orientation and strips metadata", async () => {
    const out = await toWebp(await jpegRotated());
    const meta = await sharp(out.data).metadata();
    expect([meta.width, meta.height]).toEqual([20, 40]);
    expect(meta.orientation).toBeUndefined();
    expect(meta.exif).toBeUndefined();
  });

  it("keeps animation frames", async () => {
    const out = await toWebp(await animatedGif());
    const meta = await sharp(out.data, { animated: true }).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.pages).toBe(3);
    expect([out.width, out.height]).toEqual([30, 30]);
  });

  it("shrinks large images to fit, but never enlarges", async () => {
    const big = await toWebp(await jpeg(400, 100), { maxDimension: 200 });
    expect([big.width, big.height]).toEqual([200, 50]);
    const small = await toWebp(await jpeg(40, 20), { maxDimension: 200 });
    expect([small.width, small.height]).toEqual([40, 20]);
  });

  it("rejects non-images", async () => {
    await expect(toWebp(Buffer.from("hello, not an image"))).rejects.toBeInstanceOf(
      UnsupportedImageError,
    );
  });

  it("rejects images over the pixel limit with a fixed message", async () => {
    await expect(toWebp(await jpeg(400, 100), { maxInputPixels: 1000 })).rejects.toThrow(
      new UnsupportedImageError("Image is too large"),
    );
  });

  it("counts every frame of an animation toward the pixel limit", async () => {
    // 3 frames of 30×30 = 2700 pixels; one frame alone (900) would pass.
    await expect(toWebp(await animatedGif(), { maxInputPixels: 2000 })).rejects.toBeInstanceOf(
      UnsupportedImageError,
    );
  });

  it("rejects an empty buffer as a client error", async () => {
    await expect(toWebp(Buffer.alloc(0))).rejects.toThrow(new UnsupportedImageError("Empty file"));
  });

  it.each([
    ["JPEG", truncatedJpeg],
    ["PNG", truncatedPng],
  ])("rejects a truncated %s without leaking libvips text", async (_name, make) => {
    const err = await toWebp(await make()).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(UnsupportedImageError);
    expect((err as Error).message).toBe("Could not decode the image");
    expect((err as Error).cause).toBeDefined();
  });

  it("converts AVIF", async () => {
    const out = await toWebp(await avif());
    expect((await sharp(out.data).metadata()).format).toBe("webp");
  });

  it("uses only the first page of a multi-page TIFF", async () => {
    const out = await toWebp(await multiPageTiff());
    const meta = await sharp(out.data, { animated: true }).metadata();
    expect(meta.pages ?? 1).toBe(1);
    expect([out.width, out.height]).toEqual([30, 20]);
  });

  it("converts an animated WebP with EXIF orientation 6 instead of failing", async () => {
    const out = await toWebp(await animatedWebpRotated());
    const meta = await sharp(out.data, { animated: true }).metadata();
    expect(meta.pages).toBe(3);
    expect(meta.orientation).toBeUndefined();
    expect([out.width, out.height]).toEqual([30, 20]);
  });

  it("treats bad options as a server error, not a client error", async () => {
    const err = await toWebp(await jpeg(), { quality: 150 }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err).not.toBeInstanceOf(UnsupportedImageError);
  });
});

describe("checkSupported", () => {
  it("rejects HEIC (HEVC) and accepts AVIF (AV1)", () => {
    expect(() => checkSupported({ format: "heif", compression: "hevc" })).toThrow(/HEIC/);
    expect(() => checkSupported({ format: "heif" })).toThrow(/HEIC/);
    expect(() => checkSupported({ format: "heif", compression: "av1" })).not.toThrow();
  });
});

describe("isAnimation", () => {
  it("is true only for multi-frame GIF and WebP", () => {
    expect(isAnimation({ format: "gif", pages: 3 })).toBe(true);
    expect(isAnimation({ format: "webp", pages: 2 })).toBe(true);
    expect(isAnimation({ format: "gif", pages: 1 })).toBe(false);
    expect(isAnimation({ format: "tiff", pages: 3 })).toBe(false);
    expect(isAnimation({ format: "heif", pages: 2 })).toBe(false);
  });

  it("rejects formats outside the allow-list", async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>');
    await expect(toWebp(svg)).rejects.toThrow(/Unsupported image format: svg/);
  });
});
