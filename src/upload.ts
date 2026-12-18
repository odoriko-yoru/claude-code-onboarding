import multer from "multer";

/** Keep the upload in memory so it never touches disk before validation. */
export const createUpload = (maxFileBytes: number) =>
  multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxFileBytes, files: 1 },
  });
