// Which model answers, and how we ask for it. Any host with an OpenAI-style API works: ours is Azure.
import { type LanguageModel, type LanguageModelUsage, defaultSettingsMiddleware, wrapLanguageModel } from 'ai';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';

/** Dollars for a million tokens (Azure price list, 26 December 2026), and what else a model wants to be told. */
const KNOWN: Record<
  string,
  { input: number; cached: number; output: number; reasoningEffort?: string; oneCallAtATime?: boolean }
> = {
  'gpt-oss-120b': { input: 0.15, cached: 0.15, output: 0.6, reasoningEffort: 'low' },
  // gpt-oss cannot read a history in which two calls were sent together, so its stand-in must not send any.
  'gpt-4.1-mini': { input: 0.4, cached: 0.1, output: 1.6, oneCallAtATime: true },
};
const MAIN = process.env.MODEL ?? 'gpt-oss-120b';
const BACKUP = process.env.BACKUP_MODEL ?? 'gpt-4.1-mini';

export type Models = { main: LanguageModel; backup: LanguageModel };

/** `main` moves to the backup by itself when it cannot start. `backup` is for when the main model answers badly. */
export function models(): Models {
  const host = createOpenAICompatible({
    name: 'genie',
    baseURL: process.env.AI_URL ?? 'http://missing-AI_URL',
    apiKey: process.env.AI_KEY,
    includeUsage: true,
  });
  const model = (id: string) => {
    const { reasoningEffort, oneCallAtATime } = KNOWN[id] ?? {};
    const genie = {
      ...(reasoningEffort && { reasoningEffort }),
      ...(oneCallAtATime && { parallel_tool_calls: false }),
    };
    return wrapLanguageModel({
      model: host(id),
      middleware: defaultSettingsMiddleware({ settings: { providerOptions: { genie } } }),
    });
  };
  const main = model(MAIN);
  const backup = model(BACKUP);
  return {
    main: wrapLanguageModel({
      model: main,
      middleware: {
        specificationVersion: 'v4',
        wrapStream: async ({ doStream, params }) => {
          try {
            return await doStream();
          } catch (error) {
            if (params.abortSignal?.aborted) throw error;
            console.error(`${MAIN} did not start, using ${BACKUP}:`, String((error as Error).message).slice(0, 300));
            return backup.doStream(params);
          }
        },
      },
    }),
    backup,
  };
}

/** In dollars. A host may name the exact version: "gpt-4.1-mini-2025-04-14". */
export function costOf(modelId: string, usage: LanguageModelUsage) {
  const price = Object.entries(KNOWN).find(([id]) => modelId.startsWith(id))?.[1];
  if (!price) return 0;
  const cached = usage.inputTokenDetails?.cacheReadTokens ?? 0;
  const fresh = (usage.inputTokens ?? 0) - cached;
  return (fresh * price.input + cached * price.cached + (usage.outputTokens ?? 0) * price.output) / 1e6;
}

/** 402 and 403 mean our credit or daily cap is used up, so trying again would not help. */
export const troubleFrom = (error: any) =>
  [402, 403].includes((error?.lastError ?? error)?.statusCode) ? 'limit' : 'failed';
