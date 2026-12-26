// The host of the model, played by a small server: what we send, what we do when it refuses, and what it costs.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { streamText } from 'ai';

const asked: any[] = [];
let isFull = false;
/** Models that think and then write nothing. */
let silent: string[] = [];
const host = createServer(async (request, response) => {
  let body = '';
  for await (const part of request) body += part;
  const sent = JSON.parse(body);
  asked.push(sent);
  if (isFull && sent.model === 'gpt-oss-120b') {
    response.writeHead(429, { 'content-type': 'application/json' });
    return response.end('{"error":{"message":"rate limit"}}');
  }
  const chunk = (more: object) =>
    `data: ${JSON.stringify({ id: 'x', created: 0, model: `${sent.model}-2025`, choices: [], ...more })}\n\n`;
  response.writeHead(200, { 'content-type': 'text/event-stream' });
  const delta = silent.includes(sent.model) ? { reasoning_content: 'Hm.' } : { content: 'Hello' };
  response.write(chunk({ choices: [{ index: 0, delta, finish_reason: 'stop' }] }));
  response.write(chunk({ usage: { prompt_tokens: 1000, completion_tokens: 100, total_tokens: 1100 } }));
  response.end('data: [DONE]\n\n');
});

before(async () => {
  await new Promise<void>(done => host.listen(0, '127.0.0.1', done));
  process.env.AI_URL = `http://127.0.0.1:${(host.address() as AddressInfo).port}`;
  process.env.AI_KEY = 'secret';
});
after(() => host.close());

const { costOf, models } = await import('../src/genie/model.ts');
const ask = async () => {
  asked.length = 0;
  const result = streamText({ model: models().main, prompt: 'Hi', maxRetries: 0 });
  return { text: await result.text, model: (await result.response).modelId, usage: await result.usage };
};

test('the main model answers, thinks little and tells us what it used', async () => {
  const { text, model, usage } = await ask();
  assert.equal(text, 'Hello');
  assert.equal(asked[0].reasoning_effort, 'low');
  assert.equal(costOf(model, usage), (1000 * 0.15 + 100 * 0.6) / 1e6);
});

test('when it writes nothing, the backup answers in its place', async context => {
  context.mock.method(console, 'error', () => {});
  silent = ['gpt-oss-120b'];
  const { text, model } = await ask();
  assert.equal(text, 'Hello');
  assert.match(model, /^gpt-4\.1-mini/);
  assert.deepEqual(asked[1].messages, asked[0].messages);

  silent = ['gpt-oss-120b', 'gpt-4.1-mini'];
  assert.equal((await ask()).text, '');
  assert.equal(asked.length, 2, 'and only once');
  silent = [];
});

test('when it is full, the backup answers the same question, without the setting it does not know', async context => {
  context.mock.method(console, 'error', () => {});
  isFull = true;
  const { text, model } = await ask();
  assert.equal(text, 'Hello');
  assert.match(model, /^gpt-4\.1-mini/);
  assert.deepEqual(asked[1].messages, asked[0].messages);
  assert.equal('reasoning_effort' in asked[1], false);
});
