import path from "node:path";

/** WebP cannot encode images wider or taller than this. */
export const WEBP_MAX_DIMENSION = 16383;

function int(name: string, raw: string | number | undefined, fallback: number, min: number, max: number): number {
  if (raw === undefined || raw === "") return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new Error(`${name} must be an integer from ${min} to ${max} (got ${JSON.stringify(raw)})`);
  }
  return n;
}

export interface ConvertOptions {
  maxInputPixels?: number;
  maxDimension?: number;
  quality?: number;
}

/** Throws a plain Error (→ 500) for bad options: they come from us, not the client. */
export function validateConvertOptions(opts: ConvertOptions): Required<ConvertOptions> {
  return {
    maxInputPixels: int("maxInputPixels", opts.maxInputPixels, config.maxInputPixels, 1, Number.MAX_SAFE_INTEGER),
    maxDimension: int("maxDimension", opts.maxDimension, config.maxDimension, 1, WEBP_MAX_DIMENSION),
    quality: int("quality", opts.quality, config.webpQuality, 1, 100),
  };
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env) {
  return {
    port: int("PORT", env.PORT, 3000, 1, 65535),
    uploadDir: path.resolve(env.UPLOAD_DIR || "uploads"),
    maxFileBytes: int("MAX_FILE_BYTES", env.MAX_FILE_BYTES, 10 * 1024 * 1024, 1, Number.MAX_SAFE_INTEGER),
    maxInputPixels: int("MAX_INPUT_PIXELS", env.MAX_INPUT_PIXELS, 40_000_000, 1, Number.MAX_SAFE_INTEGER),
    maxDimension: int("MAX_DIMENSION", env.MAX_DIMENSION, 2560, 1, WEBP_MAX_DIMENSION),
    webpQuality: int("WEBP_QUALITY", env.WEBP_QUALITY, 80, 1, 100),
  };
}

export const config = loadConfig();
