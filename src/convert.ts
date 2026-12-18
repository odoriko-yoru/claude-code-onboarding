import sharp, { type Metadata } from "sharp";
import { validateConvertOptions, type ConvertOptions } from "./config.js";

export type { ConvertOptions };

/** Input formats we accept, as reported by sharp (not by the client). */
const ALLOWED_FORMATS = new Set(["jpeg", "png", "gif", "webp", "heif", "tiff"]);
/** Formats whose extra frames are an animation (for TIFF/HEIF they are separate pages). */
const ANIMATED_FORMATS = new Set(["gif", "webp"]);

/** Libvips messages that mean the client's file could not be decoded. Anything else is our fault (→ 500). */
const DECODE_ERROR =
  /corrupt|unsupported image format|exceeds pixel limit|Vips\w*Load|VipsJpeg|VipsPng|VipsGif|VipsWebp|VipsTiff|heif/i;

/** The client sent something we will not convert (→ 400). The message is safe to show to the client. */
export class UnsupportedImageError extends Error {}

export interface WebpResult {
  data: Buffer;
  width: number;
  height: number;
}

/** Throws UnsupportedImageError unless metadata describes a format we can decode. */
export function checkSupported(meta: Pick<Metadata, "format" | "compression">): void {
  const { format } = meta;
  if (!format || !ALLOWED_FORMATS.has(format)) {
    throw new UnsupportedImageError(`Unsupported image format: ${format ?? "unknown"}`);
  }
  // The prebuilt libvips decodes AVIF (AV1) but not HEIC (HEVC).
  if (format === "heif" && meta.compression !== "av1") {
    throw new UnsupportedImageError("HEIC (HEVC) images are not supported; please upload JPEG, PNG or AVIF");
  }
}

/** True when the image should be loaded and encoded as an animation. */
export const isAnimation = (meta: Pick<Metadata, "format" | "pages">): boolean =>
  ANIMATED_FORMATS.has(meta.format ?? "") && (meta.pages ?? 1) > 1;

/**
 * Validate an uploaded image and convert it to WebP.
 * - Detects the real format from the bytes; rejects anything not allowed.
 * - Animated GIF/WebP stay animated; for multi-page TIFF/HEIF only the first page is used.
 * - Applies EXIF orientation (still images only), then drops all metadata.
 * - Shrinks to fit within maxDimension × maxDimension; never enlarges.
 */
export async function toWebp(input: Buffer, opts: ConvertOptions = {}): Promise<WebpResult> {
  const { maxInputPixels, maxDimension, quality } = validateConvertOptions(opts);

  if (input.length === 0) throw new UnsupportedImageError("Empty file");

  let meta: Metadata;
  try {
    meta = await sharp(input).metadata();
  } catch (cause) {
    throw new UnsupportedImageError("Could not read the file as an image", { cause });
  }
  checkSupported(meta);

  const animated = isAnimation(meta);
  const frames = animated ? (meta.pages ?? 1) : 1;
  const pixels = (meta.width ?? 0) * (meta.pageHeight ?? meta.height ?? 0) * frames;
  if (pixels > maxInputPixels) throw new UnsupportedImageError("Image is too large");

  // Without `animated`, sharp reads only the first page/frame.
  let pipeline = sharp(input, { animated, limitInputPixels: maxInputPixels });
  // Sharp cannot rotate multi-frame images; animations keep their pixels as stored.
  if (!animated) pipeline = pipeline.rotate();

  try {
    const { data, info } = await pipeline
      .resize({ width: maxDimension, height: maxDimension, fit: "inside", withoutEnlargement: true })
      .webp({ quality, effort: 4 })
      .toBuffer({ resolveWithObject: true });
    // For animations info.height is the total of all frames; report one frame.
    return { data, width: info.width, height: info.pageHeight ?? info.height };
  } catch (cause) {
    if (cause instanceof Error && DECODE_ERROR.test(cause.message)) {
      throw new UnsupportedImageError("Could not decode the image", { cause });
    }
    throw cause;
  }
}
