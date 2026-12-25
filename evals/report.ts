import { range } from './grade.ts';
import type { Order, Reply } from './person.ts';

export type Run = {
  name: string;
  group: string;
  replies: (Reply & { said: string })[];
  orders: Order[];
  /** A rule was broken. */
  violations: string[];
  /** The task was not done. */
  problems: string[];
};
const passed = (run: Run) => !run.violations.length && !run.problems.length;
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
function percentile(numbers: number[], share: number) {
  const sorted = [...numbers].toSorted((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * share) - 1)] ?? 0;
}

export function report(runs: Run[], info: { runs: number; commit: string }) {
  const replies = runs.flatMap(run => run.replies);
  const sum = (list: number[]) => list.reduce((total, n) => total + n, 0);
  const spent = replies.flatMap(reply => reply.spent ?? []);
  const cost = sum(spent.map(use => use.cost));
  const orders = sum(runs.map(run => run.orders.length));
  const firstWords = replies.flatMap(reply => reply.firstWordMs ?? []);
  const times = replies.map(reply => reply.ms);
  const broken = runs.flatMap(run => run.violations);

  const rows: [string, string][] = [
    ['Date, version', `${new Date().toISOString().slice(0, 10)}, ${info.commit}`],
    ['Models that answered', [...new Set(spent.flatMap(({ models }) => models))].join(', ') || 'none'],
    ...groupRows(runs, info.runs),
    ['Rules broken', broken.length ? `**${broken.length}**: ${[...new Set(broken)].join('; ')}` : '0'],
    ['Tool calls for each case, average', (sum(replies.map(reply => reply.tools.length)) / runs.length).toFixed(1)],
    ['First word, median', seconds(percentile(firstWords, 0.5))],
    ['Whole reply, median and slowest 5%', `${seconds(percentile(times, 0.5))}, ${seconds(percentile(times, 0.95))}`],
    [
      'Cost of this run, and for each order',
      `$${cost.toFixed(4)}, ${orders ? `$${(cost / orders).toFixed(5)}` : 'no orders'}`,
    ],
    [
      'Tokens in, of them cached, and out',
      ['input_tokens', 'cached_tokens', 'output_tokens']
        .map(key => sum(spent.map(use => use[key as 'input_tokens'])).toLocaleString('en-IN'))
        .join(', '),
    ],
  ];
  const reasons = runs
    .filter(run => !passed(run))
    .map(run => `- ${run.name}: ${[...run.violations, ...run.problems].join('; ')}`);
  const failures = Object.entries(Object.groupBy(reasons, reason => reason)).map(([reason, same]) =>
    info.runs > 1 ? `${reason} (${same!.length} of ${info.runs} runs)` : reason,
  );
  return [
    '| Measure | Result |',
    '|---|---|',
    ...rows.map(([measure, result]) => `| ${measure} | ${result} |`),
    ...(failures.length ? ['', 'Failed:', ...failures.toSorted()] : []),
  ].join('\n');
}

/** A case counts only when every run of it passed. */
function groupRows(runs: Run[], times: number): [string, string][] {
  const groups = Object.entries(Object.groupBy(runs, run => run.group));
  const row = (label: string, some: Run[]): [string, string] => {
    const cases = Object.values(Object.groupBy(some, run => run.name));
    const good = cases.filter(sameCase => sameCase!.every(passed)).length;
    const [low, high] = range(good, cases.length);
    return [label, `${good} of ${cases.length} (likely range ${low} to ${high}%)`];
  };
  const label = times > 1 ? `Passed all ${times} runs` : 'Passed';
  return [
    row(`**${label}**`, runs),
    ...(groups.length > 1 ? groups.map(([group, some]) => row(`${label}: ${group}`, some!)) : []),
  ];
}
