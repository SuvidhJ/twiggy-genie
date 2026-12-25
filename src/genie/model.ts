// Which model answers, and how we ask for it.
import type { LanguageModel } from 'ai';
import { createOpenRouter } from '@openrouter/ai-sdk-provider';

const MAIN = process.env.MODEL ?? 'z-ai/glm-5.3-flash';
const BACKUP = process.env.BACKUP_MODEL ?? 'deepseek/deepseek-v4.1-flash-1214';

const SETTINGS = {
  provider: {
    zdr: true, data_collection: 'deny',               // only hosts that keep nothing
    require_parameters: true,                         // only hosts that support tools and the rest of what we send
    max_price: { prompt: 0.3, completion: 1.5 },      // dollars per million tokens
  },
  reasoning: { effort: 'low' },
  usage: { include: true },
} as const;

export type Models = { main: LanguageModel; backup: LanguageModel };

/** `main` moves to the backup by itself when its hosts are down. `backup` is for when the main model answers badly. */
export function models(): Models {
  const openRouter = createOpenRouter({ apiKey: process.env.OPENROUTER_API_KEY ?? 'missing', baseURL: process.env.OPENROUTER_BASE_URL });
  return { main: openRouter(MAIN, { ...SETTINGS, models: [MAIN, BACKUP] }), backup: openRouter(BACKUP, SETTINGS) };
}

/** 402 and 403 mean our credit or daily cap is used up, so trying again would not help. */
export const troubleFrom = (error: any) => [402, 403].includes((error?.lastError ?? error)?.statusCode) ? 'limit' : 'failed';
