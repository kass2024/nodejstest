import { GeminiProvider, type AiProvider, type AiUsage } from '@parrot/core';
import { env } from '../config/env.js';
import { insert, nowIso, run } from '../db/index.js';

let provider: AiProvider | null = null;

export function getAiProvider(): AiProvider {
  if (provider) return provider;
  if (env.aiProvider !== 'gemini') throw new Error(`Unsupported AI provider: ${env.aiProvider}`);
  provider = new GeminiProvider({
    apiKey: env.geminiApiKey,
    flashLiteModel: env.geminiFlashLiteModel,
    flashModel: env.geminiFlashModel,
    proModel: env.geminiProModel,
    embeddingModel: env.geminiEmbeddingModel,
    timeoutMs: env.aiRequestTimeoutMs,
    maxRetries: env.aiMaxRetries,
  });
  return provider;
}

export function logUsage(usage: AiUsage, assessmentId?: string | null, documentId?: string | null): void {
  insert('ai_usage_logs', {
    organization_id: 'default', assessment_id: assessmentId ?? null, document_id: documentId ?? null,
    task: usage.task, model: usage.model, prompt_version: usage.promptVersion,
    input_tokens: usage.inputTokens, output_tokens: usage.outputTokens,
    estimated_cost_usd: usage.estimatedCostUsd, duration_ms: usage.durationMs,
    success: usage.success ? 1 : 0, error: usage.error ?? null, created_at: nowIso(),
  });
}

export function aiUsageSummary() {
  const totals = run('SELECT 1').changes; // no-op to keep connection warm
  return totals;
}
