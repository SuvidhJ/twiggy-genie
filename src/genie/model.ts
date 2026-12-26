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

type Streamed = Awaited<ReturnType<ReturnType<ReturnType<typeof createOpenAICompatible>>['doStream']>>;
type Model = ReturnType<typeof wrapLanguageModel>;
type Part = Streamed['stream'] extends ReadableStream<infer P> ? P : never;
/** Passes a stream on. When it ends without a word or a call, another one takes its place. */
const orElse = (stream: Streamed['stream'], instead: () => PromiseLike<{ stream: Streamed['stream'] }>) => {
  let hasAnswered = false;
  return stream.pipeThrough(
    new TransformStream<Part, Part>({
      async transform(part, out) {
        if (part.type === 'tool-call' || part.type === 'error' || (part.type === 'text-delta' && part.delta.trim()))
          hasAnswered = true;
        if (part.type !== 'finish' || hasAnswered) return out.enqueue(part);
        for await (const other of (await instead()).stream) if (other.type !== 'stream-start') out.enqueue(other);
      },
    }),
  );
};

/** Holds the words of a step back until its end. When it made no call, `instead` may make one, and the words go. */
const orCall = (stream: Streamed['stream'], instead: () => PromiseLike<{ stream: Streamed['stream'] }>) => {
  let hasCalled = false;
  let words: Part[] = [];
  const callInstead = async () => {
    const parts: Part[] = [];
    for await (const part of (await instead()).stream) if (part.type !== 'stream-start') parts.push(part);
    return parts.some(({ type }) => type === 'tool-call') ? parts : null;
  };
  return stream.pipeThrough(
    new TransformStream<Part, Part>({
      async transform(part, out) {
        const release = (parts: Part[]) => parts.forEach(next => out.enqueue(next));
        if (part.type.startsWith('text-')) return void words.push(part);
        if (part.type === 'tool-call') hasCalled = true;
        if (part.type === 'error') release(words.splice(0));
        if (part.type !== 'finish') return out.enqueue(part);
        const call = hasCalled ? [part] : await callInstead().catch(() => null);
        release(call ?? [...words, part]);
        words = [];
      },
      flush: out => words.forEach(word => out.enqueue(word)), // it broke off
    }),
  );
};

/**
 * For a first step that must look at the menu. Asked for "jain food, gluten free", the main model sometimes says "any
 * dish in mind?". It cannot be made to call a tool, but the backup can, so then the backup takes this one step.
 */
export const looksFirst = ({ main, backup }: Models): LanguageModel =>
  wrapLanguageModel({
    model: main as Model,
    middleware: {
      specificationVersion: 'v4',
      wrapStream: async ({ doStream, params }) => {
        const result = await doStream();
        const instead = () => (backup as Model).doStream({ ...params, toolChoice: { type: 'required' } });
        return { ...result, stream: orCall(result.stream, instead) };
      },
    },
  });

/** `main` moves to the backup by itself when it cannot start, or writes nothing. `backup` is for when the main model answers badly. */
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
            const result = await doStream();
            const instead = () => {
              console.error(`${MAIN} wrote nothing, using ${BACKUP}`);
              return backup.doStream(params);
            };
            return { ...result, stream: orElse(result.stream, instead) };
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
