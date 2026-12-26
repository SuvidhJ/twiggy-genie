// npm run eval -- --url https://... --runs 3 [--set sample|conversations|hard|first-taps|unseen|unseen2|unseen3|unseen4|unseen5|unseen6] [--only "make it"] [--at-once 4]
// Runs the cases against a running app, prints the tables of the README and saves every conversation in evals/results.
import { mkdirSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import type { Case } from './cases/case.ts';
import { conversations } from './cases/conversations.ts';
import { firstTaps } from './cases/first-taps.ts';
import { hard } from './cases/hard.ts';
import { sample } from './cases/sample.ts';
import { unseen, unseen2, unseen3, unseen4, unseen5, unseen6 } from './cases/unseen.ts';
import { type Result, violations } from './grade.ts';
import { Person } from './person.ts';
import { type Run, report } from './report.ts';

const { values: options } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://localhost:3000' },
    runs: { type: 'string', default: '1' },
    set: { type: 'string' },
    only: { type: 'string', default: '' },
    'at-once': { type: 'string', default: '4' },
  },
});
const SETS: Record<string, Case[]> = {
  sample,
  conversations,
  hard,
  'first-taps': firstTaps,
  unseen,
  unseen2,
  unseen3,
  unseen4,
  unseen5,
  unseen6,
};

async function run(evalCase: Case): Promise<Run> {
  const { name, group, profile, cart = {}, limits } = evalCase;
  let person: Person | undefined;
  try {
    person = await Person.create(options.url, profile);
    for (const [dish_id, quantity] of Object.entries(cart)) await person.call('add_to_cart', { dish_id, quantity });
    await evalCase.talk(person);
    const result: Result = {
      events: person.events,
      orders: await finalOrders(person),
      cart: await person.cart(),
      asked: person.asked,
      replies: person.replies,
    };
    return {
      name,
      group,
      replies: person.replies,
      orders: result.orders,
      violations: violations(result, profile, limits),
      problems: evalCase.check(result),
    };
  } catch (error) {
    // A crash of the app or a lost connection counts as a failure, never as a skipped case.
    return {
      name,
      group,
      replies: person?.replies ?? [],
      orders: [],
      violations: [],
      problems: [`error: ${(error as Error).message}`],
    };
  }
}

/** Their status may have changed since they were placed. */
async function finalOrders(person: Person) {
  const { orders } = await person.call('get_order_history');
  return person.orders.map((order, i) => ({ ...order, status: orders.at(-1 - i).status as string }));
}

async function runAll(cases: Case[]): Promise<Run[]> {
  const waiting = Array.from({ length: Number(options.runs) }, () => cases).flat();
  const done: Run[] = [];
  await Promise.all(
    Array.from({ length: Number(options['at-once']) }, async () => {
      for (let next; (next = waiting.shift());) {
        const result = await run(next);
        done.push(result);
        process.stderr.write(result.violations.length ? 'V' : result.problems.length ? 'x' : '.');
      }
    }),
  );
  process.stderr.write('\n');
  return done;
}

/** The version that answers, not the one on this computer. */
const { version: commit = 'unknown' } = await (await fetch(`${options.url}/api/health`)).json();
let violated = false;
for (const [set, cases] of Object.entries(SETS)) {
  if (options.set && options.set !== set) continue;
  const chosen = cases.filter(({ name }) => name.includes(options.only));
  if (!chosen.length) continue;
  const runs = await runAll(chosen);
  const text = `## ${set}\n\n${report(runs, { runs: Number(options.runs), commit })}`;
  console.log(`\n${text}`);
  mkdirSync('evals/results', { recursive: true });
  const file = `evals/results/${new Date().toISOString().slice(0, 19).replaceAll(':', '')}-${set}`;
  writeFileSync(`${file}.json`, JSON.stringify(runs, null, 1));
  writeFileSync(`${file}.md`, text);
  console.log(`\nEvery conversation: ${file}.json`);
  violated ||= runs.some(result => result.violations.length);
}
process.exitCode = violated ? 1 : 0;
