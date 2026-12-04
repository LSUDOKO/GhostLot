import { z } from "zod";
import { HAZARD_CATEGORIES } from "@/core/hazard";

export const MATERIALS = ["brick", "frame", "stone", "iron", "unknown"] as const;
export type Material = (typeof MATERIALS)[number];

/** One labelled thing the model read on the crop. bbox is in crop pixels. */
export const ModelItemSchema = z.object({
  label: z.string().min(1).max(160),
  category: z.enum(HAZARD_CATEGORIES),
  material: z.enum(MATERIALS),
  stories: z.number().int().min(1).max(40).nullable(),
  bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  confidence: z.number().min(0).max(1),
});

export const ModelOutputSchema = z.object({
  items: z.array(ModelItemSchema).max(80),
});

export type ModelItem = z.infer<typeof ModelItemSchema>;
export type ModelOutput = z.infer<typeof ModelOutputSchema>;

/** Strip an optional ```json fence and parse. Returns null on any failure. */
export function parseModelOutput(text: string): ModelOutput | null {
  const m = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = (m ? m[1] : text).trim();
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  // Some models (Qwen on Groq) return the items array without its wrapper.
  const r = ModelOutputSchema.safeParse(Array.isArray(json) ? { items: json } : json);
  return r.success ? r.data : null;
}
