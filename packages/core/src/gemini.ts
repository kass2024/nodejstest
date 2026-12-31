import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

export interface GeminiConfig {
  apiKey: string;
  flashLiteModel: string;
  flashModel: string;
  proModel: string;
  embeddingModel: string;
  timeoutMs: number;
  maxRetries: number;
}

export interface AiUsage {
  task: string;
  model: string;
  promptVersion: string;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  durationMs: number;
  success: boolean;
  error?: string;
}

export interface AiProvider {
  readonly name: string;
  generateJson<T>(input: { task: string; prompt: string; schema: z.ZodType<T, any, any>; modelTier?: 'flash_lite' | 'flash' | 'pro'; files?: { mimeType: string; dataBase64: string }[]; promptVersion?: string }): Promise<{ data: T; usage: AiUsage }>;
  generateText(input: { task: string; prompt: string; modelTier?: 'flash_lite' | 'flash' | 'pro'; promptVersion?: string }): Promise<{ text: string; usage: AiUsage }>;
  embed(input: { task: string; text: string }): Promise<{ vector: number[]; usage: AiUsage }>;
  healthCheck(): Promise<boolean>;
}

// Approximate USD per 1M tokens (configurable in DB pricing records; these are fallbacks).
const PRICING: Record<string, { input: number; output: number }> = {
  'gemini-2.5-flash-lite': { input: 0.10, output: 0.40 },
  'gemini-2.5-flash': { input: 0.30, output: 2.50 },
  'gemini-2.5-pro': { input: 1.25, output: 10.0 },
  'gemini-embedding-001': { input: 0.15, output: 0 },
};

function cost(model: string, input: number, output: number): number {
  const p = PRICING[model] ?? { input: 0.3, output: 2.5 };
  return Math.round(((input / 1e6) * p.input + (output / 1e6) * p.output) * 1e6) / 1e6;
}

function stripJsonFences(text: string): string {
  let t = text.trim();
  if (t.startsWith('```')) {
    t = t.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  }
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  if (start >= 0 && end > start) return t.slice(start, end + 1);
  const s = t.indexOf('[');
  const e = t.lastIndexOf(']');
  if (s >= 0 && e > s) return t.slice(s, e + 1);
  return t;
}

export class GeminiProvider implements AiProvider {
  readonly name = 'gemini';
  private client: GoogleGenAI;
  private cfg: GeminiConfig;

  constructor(cfg: GeminiConfig) {
    this.cfg = cfg;
    this.client = new GoogleGenAI({ apiKey: cfg.apiKey });
  }

  private modelFor(tier: 'flash_lite' | 'flash' | 'pro' = 'flash'): string {
    if (tier === 'flash_lite') return this.cfg.flashLiteModel;
    if (tier === 'pro') return this.cfg.proModel;
    return this.cfg.flashModel;
  }

  private async withRetry<T>(fn: () => Promise<T>): Promise<T> {
    let lastErr: unknown;
    for (let attempt = 0; attempt <= this.cfg.maxRetries; attempt++) {
      try {
        return await fn();
      } catch (err) {
        lastErr = err;
        if (attempt < this.cfg.maxRetries) {
          await new Promise((r) => setTimeout(r, 800 * Math.pow(2, attempt)));
        }
      }
    }
    throw lastErr;
  }

  async generateJson<T>(input: { task: string; prompt: string; schema: z.ZodType<T, any, any>; modelTier?: 'flash_lite' | 'flash' | 'pro'; files?: { mimeType: string; dataBase64: string }[]; promptVersion?: string }): Promise<{ data: T; usage: AiUsage }> {
    const model = this.modelFor(input.modelTier ?? 'flash');
    const started = Date.now();
    const parts: Record<string, unknown>[] = [{ text: input.prompt }];
    for (const f of input.files ?? []) {
      parts.push({ inlineData: { mimeType: f.mimeType, data: f.dataBase64 } });
    }
    try {
      const response = await this.withRetry(() => this.client.models.generateContent({
        model,
        contents: [{ role: 'user', parts }],
        config: { responseMimeType: 'application/json', temperature: 0.1 },
      }));
      const text = response.text ?? '';
      const parsed = JSON.parse(stripJsonFences(text));
      const data = input.schema.parse(parsed);
      const meta = response.usageMetadata;
      const usage: AiUsage = {
        task: input.task, model, promptVersion: input.promptVersion ?? 'unknown',
        inputTokens: meta?.promptTokenCount ?? 0, outputTokens: meta?.candidatesTokenCount ?? 0,
        estimatedCostUsd: cost(model, meta?.promptTokenCount ?? 0, meta?.candidatesTokenCount ?? 0),
        durationMs: Date.now() - started, success: true,
      };
      return { data, usage };
    } catch (err) {
      const usage: AiUsage = {
        task: input.task, model, promptVersion: input.promptVersion ?? 'unknown',
        inputTokens: 0, outputTokens: 0, estimatedCostUsd: 0,
        durationMs: Date.now() - started, success: false, error: err instanceof Error ? err.message : String(err),
      };
      throw Object.assign(new Error(usage.error), { usage });
    }
  }

  async generateText(input: { task: string; prompt: string; modelTier?: 'flash_lite' | 'flash' | 'pro'; promptVersion?: string }): Promise<{ text: string; usage: AiUsage }> {
    const model = this.modelFor(input.modelTier ?? 'flash');
    const started = Date.now();
    const response = await this.withRetry(() => this.client.models.generateContent({
      model, contents: [{ role: 'user', parts: [{ text: input.prompt }] }],
    }));
    const meta = response.usageMetadata;
    return {
      text: response.text ?? '',
      usage: {
        task: input.task, model, promptVersion: input.promptVersion ?? 'unknown',
        inputTokens: meta?.promptTokenCount ?? 0, outputTokens: meta?.candidatesTokenCount ?? 0,
        estimatedCostUsd: cost(model, meta?.promptTokenCount ?? 0, meta?.candidatesTokenCount ?? 0),
        durationMs: Date.now() - started, success: true,
      },
    };
  }

  async embed(input: { task: string; text: string }): Promise<{ vector: number[]; usage: AiUsage }> {
    const model = this.cfg.embeddingModel;
    const started = Date.now();
    const response = await this.withRetry(() => this.client.models.embedContent({
      model, contents: [{ role: 'user', parts: [{ text: input.text }] }],
    }));
    const values = response.embeddings?.[0]?.values ?? [];
    return {
      vector: values,
      usage: {
        task: input.task, model, promptVersion: 'embedding', inputTokens: Math.ceil(input.text.length / 4),
        outputTokens: 0, estimatedCostUsd: 0, durationMs: Date.now() - started, success: true,
      },
    };
  }

  async healthCheck(): Promise<boolean> {
    try {
      await this.client.models.generateContent({ model: this.cfg.flashLiteModel, contents: 'ping', config: { maxOutputTokens: 4 } });
      return true;
    } catch {
      return false;
    }
  }
}
