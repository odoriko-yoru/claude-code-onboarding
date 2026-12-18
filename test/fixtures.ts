import sharp from "sharp";

const solid = (width: number, height: number, alpha = 1) =>
  sharp({ create: { width, height, channels: 4, background: { r: 200, g: 40, b: 40, alpha } } });

/** 40×20 PNG with transparency. */
export const pngWithAlpha = () => solid(40, 20, 0.5).png().toBuffer();

/** JPEG stored as 40×20 pixels, with EXIF orientation 6 (display rotated 90° → 20×40). */
export const jpegRotated = () =>
  solid(40, 20).flatten().jpeg().withMetadata({ orientation: 6 }).toBuffer();

/** Plain JPEG of any size. */
export const jpeg = (width = 40, height = 20) => solid(width, height).flatten().jpeg().toBuffer();

/** Animated GIF, 3 frames of 30×30. */
export async function animatedGif(): Promise<Buffer> {
  const frames = await Promise.all(
    [0, 120, 240].map((r) =>
      sharp({ create: { width: 30, height: 30, channels: 3, background: { r, g: 0, b: 0 } } })
        .png()
        .toBuffer(),
    ),
  );
  return sharp(frames, { join: { animated: true } }).gif().toBuffer();
}

const frames = (width: number, height: number) =>
  Promise.all(
    [0, 120, 240].map((r) =>
      sharp({ create: { width, height, channels: 3, background: { r, g: 0, b: 0 } } }).png().toBuffer(),
    ),
  );

/** 3-page TIFF, pages of 30×20. */
export const multiPageTiff = async () =>
  sharp(await frames(30, 20), { join: { animated: true } }).tiff().toBuffer();

/** Animated WebP, 3 frames of 30×20, with EXIF orientation 6. */
export const animatedWebpRotated = async () =>
  sharp(await frames(30, 20), { join: { animated: true } }).webp().withMetadata({ orientation: 6 }).toBuffer();

/** 30×20 AVIF. */
export const avif = () =>
  sharp({ create: { width: 30, height: 20, channels: 3, background: "blue" } }).avif().toBuffer();

// Noise keeps the files large enough to cut in half; a solid-color JPEG is ~500 bytes.
const noise = () =>
  sharp({ create: { width: 200, height: 200, channels: 3, background: "black", noise: { type: "gaussian", mean: 128, sigma: 30 } } });
const half = (buf: Buffer) => buf.subarray(0, Math.floor(buf.length / 2));

/** A JPEG cut off partway through: the header reads fine, decoding the pixels fails. */
export const truncatedJpeg = async () => half(await noise().jpeg().toBuffer());

/** Same, for PNG. */
export const truncatedPng = async () => half(await noise().png().toBuffer());
