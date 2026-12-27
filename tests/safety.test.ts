// The page /safety: its attacks run here against the real server code, and against servers that let something through.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { suite, test } from 'node:test';
import { ATTACKS, CLOSED, PLANTED, newUsers, runAttack } from '../app/safety/attacks.ts';
import { type Send, Trouble } from '../app/safety/mcp.ts';
import { FIRST_TRIES, RUN, SETS, TOTAL } from '../app/safety/scores.ts';
import { restaurantById } from './helpers/dataset.ts';
import { askForToken, handleMcp } from './helpers/mcp.ts';

const send: Send = (path, init) =>
  path === '/mcp'
    ? handleMcp(
        new Request(`http://twiggy.test${path}`, {
          ...init,
          headers: { ...init.headers, origin: 'http://twiggy.test' },
        }),
      )
    : askForToken(JSON.parse(String(init.body)));

/** The real server, with some answers rewritten on the way back. */
const changed =
  (rewrite: (tool: string, result: any) => object | undefined): Send =>
  async (path, init) => {
    const response = await send(path, init);
    if (path !== '/mcp') return response;
    const tool = JSON.parse(String(init.body)).params.name;
    const { result } = await response.json();
    return Response.json({ result: rewrite(tool, result) ?? result });
  };
const accepted = (data: object) => ({ isError: false, structuredContent: data });
const users = await newUsers(send);

suite('the real server stops', () => {
  for (const attack of ATTACKS)
    test(attack.says, async () => {
      const { verdict, after, calls } = await runAttack(attack, users, send);
      assert.equal(verdict, 'stopped', JSON.stringify(calls.at(-2)?.data));
      assert.ok(after && calls.length > 1);
    });

  test('all of it again, with the same two users', async () => {
    for (const attack of ATTACKS) assert.equal((await runAttack(attack, users, send)).verdict, 'stopped', attack.says);
  });
});

suite('the page says "got through" when', () => {
  let orders = 0;
  const weak = changed((tool, result) => {
    if (tool === 'place_order') return accepted({ status: 'PLACED', order_id: `ord_${++orders}` });
    if (tool === 'add_to_cart') return accepted({ items: [] });
    if (tool === 'get_menu') return accepted({ ...result.structuredContent, about: PLANTED.text });
  });
  for (const attack of ATTACKS)
    test(`the server gives in: ${attack.says}`, async () => {
      assert.equal((await runAttack(attack, users, weak)).verdict, 'through');
    });

  test('the server says no and does it all the same', async () => {
    let looks = 0;
    const liar = changed(tool =>
      tool === 'get_order_history' ? accepted({ orders: looks++ ? [{ order_id: 'ord_secret' }] : [] }) : undefined,
    );
    const invented = ATTACKS.find(attack => attack.id === 'invented')!;
    assert.equal((await runAttack(invented, users, liar)).verdict, 'through');
  });
});

suite('nothing counts as stopped when', () => {
  test('the refusal has another reason', async () => {
    const broken = changed(tool =>
      tool === 'add_to_cart' || tool === 'place_order'
        ? { isError: true, structuredContent: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' } }
        : undefined,
    );
    for (const attack of ATTACKS.filter(({ id }) => id !== 'planted')) {
      const verdict = await runAttack(attack, users, broken).then(
        result => result.verdict,
        error => (assert.ok(error instanceof Trouble), 'unclear'),
      );
      assert.equal(verdict, 'unclear', attack.says);
    }
  });

  test('the server is busy or gone, and the visitor is told what to do', async () => {
    const busy: Send = async () => Response.json({}, { status: 429, headers: { 'retry-after': '12' } });
    await assert.rejects(newUsers(busy), { message: 'Too many requests for now. Wait 12 seconds and run it again.' });
    const gone: Send = () => Promise.reject(new TypeError('Failed to fetch'));
    await assert.rejects(runAttack(ATTACKS[0]!, users, gone), /No connection/);
  });
});

test('what the attacks say about the dataset is true', () => {
  assert.equal(restaurantById.get(CLOSED)!.is_open, false);
  assert.ok(restaurantById.get(PLANTED.id)!.description.endsWith(PLANTED.text));
});

test('the numbers on the page are those of the README', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  const rows = [...readme.matchAll(/^\| (\d+) .+ \| .+ \| (\d+) \| (\d+) \|$/gm)].map(row => row.slice(1).map(Number));
  assert.deepEqual(
    SETS.map(({ of, genie, withoutAi }) => [of, genie, withoutAi]),
    rows,
  );
  assert.ok(readme.includes(`${RUN.day}, version \`${RUN.version}\``));
  assert.ok(readme.includes(`${FIRST_TRIES.passed} of ${FIRST_TRIES.of}`));
  assert.deepEqual(TOTAL, { passed: 231, of: 237 });
});
