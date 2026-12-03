import { z } from "zod";
import { apiError, handleError } from "@/lib/api";
import { NotConfiguredError } from "@/lib/bedrock";
import { MAX_VOICE_CHARS, speak } from "@/lib/polly";
import { rateLimited } from "@/lib/ratelimit";

const Body = z.object({ text: z.string().trim().min(1).max(MAX_VOICE_CHARS) });

/** A tour is about ten lines; this allows a few replays, not a TTS service. */
const VOICE_LIMIT = { capacity: 30, perSec: 0.5 };

/**
 * POST /api/v1/voice {text}: one Caretaker caption line as MP3 (Amazon Polly).
 * 503 voice_unavailable when Polly is not configured; the page then uses the
 * browser's own speech.
 */
export async function POST(request: Request) {
  const limited = rateLimited(request, "voice", VOICE_LIMIT);
  if (limited) return limited;
  try {
    const { text } = Body.parse(await request.json().catch(() => ({})));
    const mp3 = await speak(text);
    return new Response(mp3 as BodyInit, {
      headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" },
    });
  } catch (e) {
    if (e instanceof NotConfiguredError)
      return apiError(503, "voice_unavailable", "Amazon Polly is not configured.");
    return handleError(e);
  }
}
