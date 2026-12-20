import { z } from 'zod';

// Every field is required and nullable instead of optional: Groq's strict JSON mode demands that.
export const RawFinding = z.object({
  file: z.string(),
  line: z.number(),
  severity: z.enum(['blocker', 'major', 'minor', 'nit']),
  category: z.string(),
  title: z.string(),
  body: z.string(),
  suggestedFix: z.string().nullable(),
  /** Ids of memory items (E1, B2...) that made the model raise this. */
  memoryIds: z.array(z.string()),
  /** Id of a rejected-as-noise item (R1...) this comment would have been, if the team had not rejected it. */
  suppressedBy: z.string().nullable(),
});
export type RawFinding = z.infer<typeof RawFinding>;

export const LlmFindings = z.object({ findings: z.array(RawFinding) });

const schema: Record<string, unknown> = z.toJSONSchema(LlmFindings);
delete schema.$schema; // Groq wants the bare schema
export const llmFindingsJsonSchema = schema;
