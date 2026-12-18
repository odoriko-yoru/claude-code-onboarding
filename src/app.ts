import express, { type ErrorRequestHandler, type RequestHandler } from "express";
import multer from "multer";
import { config } from "./config.js";
import { toWebp, UnsupportedImageError, type ConvertOptions } from "./convert.js";
import { saveFile } from "./storage.js";
import { createUpload } from "./upload.js";

/** The request itself was malformed (→ 400). The message is safe to show to the client. */
class BadRequestError extends Error {}

export interface AppOptions extends ConvertOptions {
  uploadDir?: string;
  maxFileBytes?: number;
}

export function createApp(opts: AppOptions = {}) {
  const uploadDir = opts.uploadDir ?? config.uploadDir;
  const upload = createUpload(opts.maxFileBytes ?? config.maxFileBytes).single("file");

  // Multer reports limits as MulterError; anything else it passes on comes from parsing the
  // client's multipart body (e.g. "Multipart: Boundary not found", "Unexpected end of form").
  const receive: RequestHandler = (req, res, next) => {
    upload(req, res, (err?: unknown) => {
      if (!err || err instanceof multer.MulterError) return next(err);
      next(new BadRequestError("Malformed multipart request", { cause: err }));
    });
  };
  const app = express();

  app.use("/uploads", express.static(uploadDir, { immutable: true, maxAge: "365d" }));

  // receive → validate + convert to WebP → save → respond
  app.post("/upload", receive, async (req, res, next) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'No file in form field "file"' });
        return;
      }
      const { data, width, height } = await toWebp(req.file.buffer, opts);
      const name = await saveFile(uploadDir, data, "webp");
      res.status(201).json({ url: `/uploads/${name}`, width, height, bytes: data.length });
    } catch (err) {
      next(err);
    }
  });

  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof multer.MulterError) {
      const status = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
      res.status(status).json({ error: err.message });
      return;
    }
    if (err instanceof UnsupportedImageError || err instanceof BadRequestError) {
      if (err.cause) console.warn(`400: ${err.message}:`, err.cause);
      res.status(400).json({ error: err.message });
      return;
    }
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  };
  app.use(onError);

  return app;
}
