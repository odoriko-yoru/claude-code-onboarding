import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { jpeg, truncatedJpeg } from "./fixtures.js";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "image-upload-test-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("POST /upload", () => {
  it("saves a JPEG as WebP and serves it", async () => {
    const app = createApp({ uploadDir: dir });
    const res = await request(app)
      .post("/upload")
      .attach("file", await jpeg(), { filename: "photo.jpg", contentType: "image/jpeg" });

    expect(res.status).toBe(201);
    expect(res.body.url).toMatch(/^\/uploads\/[0-9a-f-]{36}\.webp$/);
    expect(res.body).toMatchObject({ width: 40, height: 20 });

    const [saved] = await readdir(dir);
    expect(`/uploads/${saved}`).toBe(res.body.url);
    expect((await sharp(await readFile(path.join(dir, saved))).metadata()).format).toBe("webp");

    const served = await request(app).get(res.body.url);
    expect(served.status).toBe(200);
    expect(served.headers["content-type"]).toBe("image/webp");
  });

  it("returns 400 for a non-image, even one named .png", async () => {
    const res = await request(createApp({ uploadDir: dir }))
      .post("/upload")
      .attach("file", Buffer.from("not an image"), { filename: "x.png", contentType: "image/png" });
    expect(res.status).toBe(400);
    expect(await readdir(dir)).toEqual([]);
  });

  it("returns 413 for a file over the size limit", async () => {
    const res = await request(createApp({ uploadDir: dir, maxFileBytes: 100 }))
      .post("/upload")
      .attach("file", await jpeg(), { filename: "photo.jpg" });
    expect(res.status).toBe(413);
  });

  it("returns 400 (not 500) for an empty file", async () => {
    const res = await request(createApp({ uploadDir: dir }))
      .post("/upload")
      .attach("file", Buffer.alloc(0), { filename: "empty.jpg", contentType: "image/jpeg" });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Empty file");
  });

  it("returns 400 for a broken image without libvips text in the body", async () => {
    const res = await request(createApp({ uploadDir: dir }))
      .post("/upload")
      .attach("file", await truncatedJpeg(), { filename: "broken.jpg" });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Could not decode the image");
    expect(res.text).not.toMatch(/vips/i);
  });

  it("returns 500 with a fixed message when the server is misconfigured", async () => {
    const res = await request(createApp({ uploadDir: dir, quality: 150 }))
      .post("/upload")
      .attach("file", await jpeg(), { filename: "photo.jpg" });
    expect(res.status).toBe(500);
    expect(res.body.error).toBe("Internal server error");
  });

  it.each([
    ["without a boundary", "multipart/form-data", "x"],
    [
      "cut off mid-part",
      "multipart/form-data; boundary=XX",
      '--XX\r\nContent-Disposition: form-data; name="file"; filename="a.png"\r\n\r\nabc',
    ],
  ])("returns 400 (not 500) for a malformed multipart body %s", async (_label, contentType, body) => {
    const res = await request(createApp({ uploadDir: dir }))
      .post("/upload")
      .set("Content-Type", contentType)
      .send(body);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Malformed multipart request");
    expect(await readdir(dir)).toEqual([]);
  });

  it("returns 400 when no file is sent", async () => {
    const res = await request(createApp({ uploadDir: dir })).post("/upload").field("x", "y");
    expect(res.status).toBe(400);
  });
});
