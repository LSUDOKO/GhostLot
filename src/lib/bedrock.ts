import {
  BedrockRuntimeClient,
  ConverseCommand,
  type ContentBlock,
} from "@aws-sdk/client-bedrock-runtime";
import { UpstreamError } from "./http";

/** Thrown when the server has no Bedrock configuration. Maps to 503 ai_unavailable. */
export class NotConfiguredError extends Error {
  constructor(what: string) {
    super(`${what} is not configured on this server`);
    this.name = "NotConfiguredError";
  }
}

type BedrockEnv = {
  region: string;
  modelId: string;
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
};

/**
 * Bedrock settings from environment variables only (see .env.example).
 * Credentials are passed explicitly so the SDK never falls back to a local
 * ~/.aws profile, which may hold broader (even root) credentials.
 */
export function bedrockEnv(
  env: Record<string, string | undefined> = process.env,
): BedrockEnv | null {
  const aws = awsEnv(env);
  const modelId = env.BEDROCK_MODEL_ID;
  return aws && modelId ? { ...aws, modelId } : null;
}

/**
 * AWS credentials for Bedrock and Polly. Hosts such as Vercel reserve the
 * AWS_* names, so GHOSTLOT_AWS_* wins when set; plain AWS_* works locally.
 */
export function awsEnv(
  env: Record<string, string | undefined> = process.env,
): Omit<BedrockEnv, "modelId"> | null {
  const v = (k: string) => env[`GHOSTLOT_${k}`] || env[k] || undefined;
  const region = v("AWS_REGION");
  const accessKeyId = v("AWS_ACCESS_KEY_ID");
  const secretAccessKey = v("AWS_SECRET_ACCESS_KEY");
  if (!region || !accessKeyId || !secretAccessKey) return null;
  return { region, accessKeyId, secretAccessKey, sessionToken: v("AWS_SESSION_TOKEN") };
}

export function isBedrockConfigured(): boolean {
  return bedrockEnv() !== null;
}

/** Default Groq vision model; override with GROQ_MODEL_ID. */
export const GROQ_DEFAULT_MODEL = "qwen/qwen3.8-27b";

export type AiModel = { provider: "groq" | "bedrock"; modelId: string };

/** The model that reads map crops: Groq when GROQ_API_KEY is set, else Bedrock, else none. */
export function aiModel(
  env: Record<string, string | undefined> = process.env,
): AiModel | null {
  if (env.GROQ_API_KEY)
    return { provider: "groq", modelId: env.GROQ_MODEL_ID || GROQ_DEFAULT_MODEL };
  const b = bedrockEnv(env);
  return b && { provider: "bedrock", modelId: b.modelId };
}

/** Human-readable name for captions: "Qwen on Groq", "Claude on Amazon Bedrock". */
export function aiLabel(m: AiModel | null = aiModel()): string {
  if (!m) return "an AI model";
  return m.provider === "groq"
    ? `${m.modelId.split("/").pop()} on Groq`
    : "Claude on Amazon Bedrock";
}

let client: BedrockRuntimeClient | null = null;

/** Global cap on model calls per UTC day (per server instance). MODEL_DAILY_BUDGET, default 300. */
const usage = { day: "", calls: 0 };
function spendBudget() {
  const day = new Date().toISOString().slice(0, 10);
  if (usage.day !== day) Object.assign(usage, { day, calls: 0 });
  const max = Number(process.env.MODEL_DAILY_BUDGET ?? 300);
  if (usage.calls >= max)
    throw new UpstreamError("bedrock", "daily model budget reached");
  usage.calls++;
}

/** Send one JPEG and a prompt to the configured vision model; return its text reply. */
export async function readImage(jpeg: Uint8Array, prompt: string): Promise<string> {
  const m = aiModel();
  if (m?.provider === "groq") {
    spendBudget();
    return readImageGroq(jpeg, prompt, m.modelId);
  }
  const cfg = bedrockEnv();
  if (!cfg) throw new NotConfiguredError("Amazon Bedrock");
  spendBudget();
  client ??= new BedrockRuntimeClient({
    region: cfg.region,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
      sessionToken: cfg.sessionToken,
    },
  });
  const content: ContentBlock[] = [
    { image: { format: "jpeg", source: { bytes: jpeg } } },
    { text: prompt },
  ];
  try {
    const res = await client.send(
      new ConverseCommand({
        modelId: cfg.modelId,
        messages: [{ role: "user", content }],
        inferenceConfig: { maxTokens: 4096, temperature: 0 },
      }),
      { abortSignal: AbortSignal.timeout(60_000) },
    );
    const text = res.output?.message?.content
      ?.map((c) => ("text" in c ? c.text : ""))
      .join("");
    if (!text) throw new UpstreamError("bedrock", "empty response");
    return text;
  } catch (e) {
    if (e instanceof UpstreamError) throw e;
    // Log only the error name, never request details or credentials.
    throw new UpstreamError("bedrock", e instanceof Error ? e.name : "request failed");
  }
}

/** Groq's OpenAI-compatible chat API with one inline JPEG. */
async function readImageGroq(
  jpeg: Uint8Array,
  prompt: string,
  model: string,
): Promise<string> {
  const url = `data:image/jpeg;base64,${Buffer.from(jpeg).toString("base64")}`;
  const call = () =>
    fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        // Free tier allows 1,000 output tokens a minute; one crop reading is ~100-300.
        max_completion_tokens: 450,
        // Qwen 3 thinks by default; its reasoning would eat the output budget.
        reasoning_effort: "none",
        messages: [
          {
            role: "user",
            content: [
              { type: "image_url", image_url: { url } },
              { type: "text", text: prompt },
            ],
          },
        ],
      }),
      signal: AbortSignal.timeout(60_000),
    });
  try {
    let res = await call();
    // Rate limited (free tier: 1,000 output tokens a minute): wait once, for
    // Groq's retry-after when it sends one, else 30 s.
    const wait = Number(res.headers.get("retry-after")) || 30;
    if (res.status === 429 && wait <= 30) {
      await new Promise((r) => setTimeout(r, wait * 1000));
      res = await call();
    }
    // Log only the status, never the request or the key.
    if (!res.ok) throw new UpstreamError("groq", `HTTP ${res.status}`);
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const text = data.choices?.[0]?.message?.content;
    if (!text) throw new UpstreamError("groq", "empty response");
    return text;
  } catch (e) {
    if (e instanceof UpstreamError) throw e;
    throw new UpstreamError("groq", e instanceof Error ? e.name : "request failed");
  }
}
