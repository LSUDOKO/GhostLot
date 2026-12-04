import { afterEach, describe, expect, it, vi } from "vitest";
import { aiLabel, aiModel, bedrockEnv, GROQ_DEFAULT_MODEL } from "./bedrock";
import { historyAt, lotCrop } from "./history-service";
import { loadSheetIndex } from "./sheet-index";

const HIGH_AND_BROAD: [number, number] = [-83.000704785988, 39.96216079065];
const sheet = (id: string) => loadSheetIndex().sheets.find((s) => s.id === id)!;

afterEach(() => vi.unstubAllEnvs());

describe("bedrockEnv", () => {
  it("needs region, model and explicit keys; never falls back to a profile", () => {
    expect(bedrockEnv({})).toBeNull();
    expect(bedrockEnv({ AWS_REGION: "us-east-1", BEDROCK_MODEL_ID: "m" })).toBeNull();
    expect(
      bedrockEnv({
        AWS_REGION: "us-east-1",
        BEDROCK_MODEL_ID: "m",
        AWS_ACCESS_KEY_ID: "a",
        AWS_SECRET_ACCESS_KEY: "b",
      }),
    ).toMatchObject({ region: "us-east-1", modelId: "m" });
  });

  it("prefers GHOSTLOT_AWS_* (hosts like Vercel reserve AWS_*)", () => {
    const env = {
      BEDROCK_MODEL_ID: "m",
      AWS_REGION: "ap-south-1",
      AWS_ACCESS_KEY_ID: "plain",
      AWS_SECRET_ACCESS_KEY: "plain",
      GHOSTLOT_AWS_REGION: "us-east-1",
      GHOSTLOT_AWS_ACCESS_KEY_ID: "app",
      GHOSTLOT_AWS_SECRET_ACCESS_KEY: "app",
    };
    expect(bedrockEnv(env)).toMatchObject({ region: "us-east-1", accessKeyId: "app" });
  });
});

describe("lotCrop (real Columbus sheets)", () => {
  it("crops around High & Broad on 1921 p21 (checked against the LoC image)", () => {
    // These pixels were fetched from tile.loc.gov and show the corner bank and cistern.
    expect(lotCrop(sheet("oim-layer-6155"), HIGH_AND_BROAD)).toEqual([
      4739, 497, 1771, 2001,
    ]);
  });

  it("returns null when the point is in a sheet's bbox but off its image (1921 p22)", () => {
    expect(lotCrop(sheet("oim-layer-6152"), HIGH_AND_BROAD)).toBeNull();
  });
});

describe("historyAt without Bedrock", () => {
  it("returns real crops, makes no claims", async () => {
    vi.stubEnv("BEDROCK_MODEL_ID", "");
    const h = await historyAt(HIGH_AND_BROAD);
    expect(h.aiConfigured).toBe(false);
    expect(h.uses).toEqual([]);
    expect(h.sheets.length).toBeGreaterThan(0);
    for (const s of h.sheets) {
      expect(s.status).toBe("not_configured");
      expect(s.cropUrl.startsWith("https://tile.loc.gov/image-services/iiif/")).toBe(
        true,
      );
      expect(s.year).toBeLessThanOrEqual(1930);
    }
  });
});

describe("aiModel", () => {
  const aws = {
    AWS_REGION: "us-east-1",
    AWS_ACCESS_KEY_ID: "a",
    AWS_SECRET_ACCESS_KEY: "s",
    BEDROCK_MODEL_ID: "m",
  };
  it("prefers Groq when GROQ_API_KEY is set, with a default vision model", () => {
    expect(aiModel({ ...aws, GROQ_API_KEY: "k" })).toEqual({
      provider: "groq",
      modelId: GROQ_DEFAULT_MODEL,
    });
    expect(aiModel({ GROQ_API_KEY: "k", GROQ_MODEL_ID: "x/y" })?.modelId).toBe("x/y");
  });
  it("falls back to Bedrock, then to none", () => {
    expect(aiModel(aws)).toEqual({ provider: "bedrock", modelId: "m" });
    expect(aiModel({})).toBeNull();
  });
  it("names the reader for captions", () => {
    expect(aiLabel({ provider: "groq", modelId: "qwen/qwen3.8-27b" })).toBe(
      "qwen3.8-27b on Groq",
    );
    expect(aiLabel(null)).toBe("an AI model");
  });
});
