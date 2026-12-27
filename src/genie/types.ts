import type { UIMessage } from 'ai';

/** What a reply cost, saved with it. */
export type Spent = {
  models: string[];
  steps: number;
  input_tokens: number;
  cached_tokens: number;
  output_tokens: number;
  cost: number;
};

/** The order the user is asked to confirm. */
export type ConfirmCard = {
  confirmation_id: string;
  /** 2 means the second yes, for orders above ₹2,000. */
  step: 1 | 2;
  restaurant: string;
  /** `by` is the friend who added it. The model never sees this card, so a name can do no harm. */
  items: { name: string; quantity: number; price: number; by: string | null }[];
  total: number;
  address: string;
  eta_minutes: number;
  /** The restaurant's, when the user has moved to another one since. */
  other_city: string | null;
};

export type GenieMessage = UIMessage<
  Spent,
  {
    /** Written by our code under every reply, from the database: whatever the model claims, this line is true. */
    status: string;
    /** A tool our own code called, shown in the trace like the model's calls. */
    step: { tool: string; outcome: string };
    /** An order was placed: the page shows its live progress here. */
    order: { order_id: string };
    confirm: ConfirmCard | null;
    ask: string[] | null;
  }
>;

/** Calls one MCP tool and returns its JSON. A refusal has a `code`. */
export type CallTool = (name: string, args?: Record<string, unknown>) => Promise<Record<string, any>>;
