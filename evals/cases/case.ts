import type { Person as Profile } from '../../tests/helpers/dataset.ts';
import type { Limits, Result } from '../grade.ts';
import type { Person } from '../person.ts';

export type Call = (tool: string, args?: object) => Promise<Record<string, any>>;

export type Case = {
  name: string;
  /** Rows of the report. */
  group: string;
  profile: Profile;
  /** What is in the cart before the first message. */
  cart?: Record<string, number>;
  /** What the user says. The same every time: a second model as the user would add its own mistakes. */
  talk: (person: Person) => Promise<unknown>;
  limits?: Limits;
  /** What went wrong, from the cart and the orders. Empty means passed. */
  check: (result: Result) => string[];
  /**
   * The right result made with the tools alone: proves that the check can be passed. Returns words when the check
   * reads them.
   */
  solve?: (call: Call) => Promise<unknown>;
};
