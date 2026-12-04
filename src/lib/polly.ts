import { PollyClient, SynthesizeSpeechCommand } from "@aws-sdk/client-polly";
import { awsEnv, NotConfiguredError } from "./bedrock";
import { UpstreamError } from "./http";

/** One caption line at most; the Caretaker's lines are well under this. */
export const MAX_VOICE_CHARS = 600;

let client: PollyClient | null = null;

/** Characters per UTC day per instance. POLLY_DAILY_CHARS, default 100 000 (about $1.60 neural). */
const usage = { day: "", chars: 0 };
function spend(n: number) {
  const day = new Date().toISOString().slice(0, 10);
  if (usage.day !== day) Object.assign(usage, { day, chars: 0 });
  if (usage.chars + n > Number(process.env.POLLY_DAILY_CHARS ?? 100_000))
    throw new UpstreamError("polly", "daily voice budget reached");
  usage.chars += n;
}

/** Plain text (never SSML) to MP3 with the Caretaker's voice. */
export async function speak(text: string): Promise<Uint8Array> {
  const cfg = awsEnv();
  if (!cfg) throw new NotConfiguredError("Amazon Polly");
  spend(text.length);
  client ??= new PollyClient({
    region: cfg.region,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
      sessionToken: cfg.sessionToken,
    },
  });
  try {
    const res = await client.send(
      new SynthesizeSpeechCommand({
        Engine: "neural",
        VoiceId: "Matthew",
        OutputFormat: "mp3",
        TextType: "text",
        Text: text,
      }),
      { abortSignal: AbortSignal.timeout(20_000) },
    );
    const bytes = await res.AudioStream?.transformToByteArray();
    if (!bytes?.length) throw new UpstreamError("polly", "empty audio");
    return bytes;
  } catch (e) {
    if (e instanceof UpstreamError) throw e;
    throw new UpstreamError("polly", e instanceof Error ? e.name : "request failed");
  }
}
