import OpenAI from 'openai';
import type { z } from 'zod';

export type LlmUse = { model: string; mode: 'schema' | 'object'; ms: number };

// Groq's free tier is about 8K tokens/minute, so the answer is capped well below that.
const MAX_OUT = 3000;

/** JSON object out of model text: drops <think> blocks and ``` fences, takes the outermost {...}. */
export function parseJson(text: string): unknown {
  const clean = text
    .replace(/<think>[\s\S]*?<\/think>/g, '')
    .replace(/<think>[\s\S]*$/, '')
    .replace(/```(?:json)?/gi, '');
  const a = clean.indexOf('{');
  const b = clean.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('no JSON object in model output');
  return JSON.parse(clean.slice(a, b + 1));
}

/**
 * Ask Groq for JSON. Per model: strict schema first, plain JSON mode if the schema is refused or the
 * answer is unusable. A missing model (404) or a rate limit (429) moves on to the next model.
 */
export async function askJson<T>(
  system: string,
  user: string,
  schema: z.ZodType<T>,
  jsonSchema: Record<string, unknown>,
): Promise<{ data: T } & LlmUse> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error('GROQ_API_KEY is missing. Put it in .env.');
  const client = new OpenAI({
    apiKey,
    baseURL: process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1',
  });
  const models = [
    ...new Set([
      process.env.GROQ_PRIMARY_MODEL || 'openai/gpt-oss-120b',
      process.env.GROQ_FALLBACK_MODEL || 'qwen/qwen3.8-27b',
    ]),
  ];

  const failures: string[] = [];
  for (const model of models) {
    for (const mode of ['schema', 'object'] as const) {
      const t = Date.now();
      try {
        const res = await client.chat.completions.create({
          model,
          temperature: 0.2,
          max_completion_tokens: MAX_OUT,
          response_format:
            mode === 'schema'
              ? { type: 'json_schema', json_schema: { name: 'review', strict: true, schema: jsonSchema } }
              : { type: 'json_object' },
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
        });
        const data = schema.parse(parseJson(res.choices[0]?.message?.content ?? ''));
        return { data, model, mode, ms: Date.now() - t };
      } catch (err) {
        const e = err as { status?: number; message?: string };
        if (e.status === 401) throw new Error('Groq rejected the API key (401). Check GROQ_API_KEY in .env.');
        failures.push(`${model} (${mode}): ${e.status ?? ''} ${(e.message ?? String(err)).slice(0, 160)}`);
        if (e.status === 404 || e.status === 429) break; // model gone or rate limited: next model
      }
    }
  }
  throw new Error('Every Groq attempt failed:\n  ' + failures.join('\n  '));
}
