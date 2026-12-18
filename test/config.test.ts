import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";

describe("loadConfig", () => {
  it("uses defaults when nothing is set", () => {
    expect(loadConfig({})).toMatchObject({ port: 3000, maxDimension: 2560, webpQuality: 80 });
  });

  it.each([
    ["WEBP_QUALITY", "90.5"],
    ["WEBP_QUALITY", "120"],
    ["WEBP_QUALITY", "0"],
    ["MAX_DIMENSION", "20000"],
    ["MAX_DIMENSION", "1000.5"],
    ["PORT", "abc"],
    ["MAX_FILE_BYTES", "-1"],
  ])("rejects %s=%s", (name, value) => {
    expect(() => loadConfig({ [name]: value })).toThrow(name);
  });

  it("accepts valid values", () => {
    expect(loadConfig({ WEBP_QUALITY: "100", MAX_DIMENSION: "16383" })).toMatchObject({
      webpQuality: 100,
      maxDimension: 16383,
    });
  });
});
