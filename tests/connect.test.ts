// Connecting an assistant with one address: OAuth at /connect, from the 401 to a call with the token.
import { owner } from './helpers/database.ts';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import type { AddressInfo } from 'node:net';
import { suite, test } from 'node:test';
import { Client, type OAuthClientProvider, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { Visitor } from './helpers/browser.ts';
import { newToken, post } from './helpers/mcp.ts';

// The official client sends a code only over https or to this computer, so here the site has a name for this computer.
const HERE = 'http://twiggy.localhost';
process.env.APP_URL = HERE;

const { GET: wellKnown } = await import('../app/.well-known/[...path]/route.ts');
const { DELETE: removeToken, GET: getTokens } = await import('../app/api/tokens/route.ts');
const { GET: rest } = await import('../app/api/v1/[[...path]]/route.ts');
const { handleAuth } = await import('../src/auth/session.ts');
const { cleanUp } = await import('../src/cleanup.ts');
const { readAsk } = await import('../src/connect/ask.ts');
const { fetchPublicJson, isPublic } = await import('../src/connect/fetch-public.ts');
const { handleAllow, handleRegister, handleRevoke, handleToken } = await import('../src/connect/routes.ts');
const { handleConnectedMcp, handleMcp } = await import('../src/mcp/http.ts');
const { route } = await import('../src/route.ts');

const ROUTES: Record<string, (request: Request) => Response | Promise<Response>> = {
  '/mcp': route(handleMcp),
  '/connect/mcp': route(handleConnectedMcp),
  '/connect/register': handleRegister,
  '/connect/token': handleToken,
  '/connect/revoke': handleRevoke,
};
const visit = async (url: string | URL, init?: RequestInit) => {
  const { pathname } = new URL(url);
  return (pathname.startsWith('/.well-known/') ? wellKnown : ROUTES[pathname]!)(new Request(url, init));
};

/** A person in a browser, at this address. */
class Person extends Visitor {
  override send(...[handler, path, options]: Parameters<Visitor['send']>) {
    return super.send(handler, path, { ...options, headers: { origin: HERE, ...options?.headers } });
  }
  allow = (ask: object, headers?: Record<string, string>) =>
    this.send(handleAllow, '/connect/allow', { method: 'POST', body: ask, headers });
  list = async () => (await this.send(getTokens, '/api/tokens')).body.tokens;
}
async function newPerson() {
  const person = new Person();
  await person.signUp();
  await person.saveProfile({});
  return person;
}

const CALLBACK = 'http://127.0.0.1:41999/callback';
const VERIFIER = randomBytes(32).toString('base64url');
const register = async (body: object) => {
  const response = await visit(`${HERE}/connect/register`, { method: 'POST', body: JSON.stringify(body) });
  return { status: response.status, body: (await response.json()) as any };
};
/** What an assistant sends the person's browser with. */
async function newAsk(changes: object = {}) {
  const { body } = await register({ client_name: 'Test', redirect_uris: ['http://127.0.0.1/callback'] });
  return {
    client_id: body.client_id as string,
    redirect_uri: CALLBACK,
    response_type: 'code',
    code_challenge: createHash('sha256').update(VERIFIER).digest('base64url'),
    code_challenge_method: 'S256',
    resource: `${HERE}/connect/mcp`,
    state: 'xyz',
    ...changes,
  };
}
const codeIn = (url: string) => new URL(url).searchParams.get('code')!;
async function sendToken(fields: Record<string, string>) {
  const response = await visit(`${HERE}/connect/token`, { method: 'POST', body: new URLSearchParams(fields) });
  return { status: response.status, body: (await response.json()) as any };
}
const exchange = (ask: { client_id: string }, code: string, changes: object = {}) =>
  sendToken({
    grant_type: 'authorization_code',
    code,
    client_id: ask.client_id,
    redirect_uri: CALLBACK,
    code_verifier: VERIFIER,
    ...changes,
  });
const refresh = (ask: { client_id: string }, refresh_token: string) =>
  sendToken({ grant_type: 'refresh_token', refresh_token, client_id: ask.client_id });
const LIST = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
const statusWith = async (token: string, path = '/connect/mcp') =>
  (await visit(HERE + path, { method: 'POST', body: LIST, headers: { authorization: `Bearer ${token}` } })).status;
/** The whole way for one person: pressed Allow, code exchanged. */
async function connect(person: Person) {
  const ask = await newAsk();
  const { body } = await person.allow(ask);
  const code = codeIn(body.url);
  return { ask, code, tokens: (await exchange(ask, code)).body };
}

test('the official client finds the way from the address alone, orders, and renews its token', async () => {
  const saved: Record<string, any> = {};
  let sentTo: URL | undefined;
  const provider: OAuthClientProvider = {
    redirectUrl: CALLBACK,
    clientMetadata: { client_name: 'Claude \u202eCode', redirect_uris: ['http://127.0.0.1/callback'] },
    state: () => 'my state',
    clientInformation: () => saved.client,
    saveClientInformation: client => void (saved.client = client),
    tokens: () => saved.tokens,
    saveTokens: tokens => void (saved.tokens = tokens),
    redirectToAuthorization: url => void (sentTo = url),
    saveCodeVerifier: verifier => void (saved.verifier = verifier),
    codeVerifier: () => saved.verifier,
    discoveryState: () => saved.discovery,
    saveDiscoveryState: state => void (saved.discovery = state),
  };
  const open = () =>
    new StreamableHTTPClientTransport(new URL(`${HERE}/connect/mcp`), { authProvider: provider, fetch: visit });
  const first = open();
  await assert.rejects(new Client({ name: 'test', version: '1' }).connect(first), /Unauthorized/i);

  assert.equal(sentTo!.origin + sentTo!.pathname, `${HERE}/connect/authorize`);
  const person = await newPerson();
  const { body } = await person.allow(Object.fromEntries(sentTo!.searchParams));
  const answer = new URL(body.url);
  assert.equal(answer.origin + answer.pathname, CALLBACK);
  assert.deepEqual([answer.searchParams.get('state'), answer.searchParams.get('iss')], ['my state', `${HERE}/connect`]);
  await first.finishAuth(answer.searchParams); // also checks `iss`

  const client = new Client({ name: 'test', version: '1' });
  await client.connect(open());
  assert.equal((await client.listTools()).tools.length, 13);
  const call = async (name: string, args = {}) =>
    (await client.callTool({ name, arguments: args })).structuredContent as any;
  await call('add_to_cart', { dish_id: 'D0001' });
  const { confirmation_id } = await call('preview_order');
  assert.equal((await call('place_order', { confirmation_id })).status, 'PLACED');

  await owner.query("update mcp_tokens set expires_at = now() where label = 'connection'");
  const old = saved.tokens.access_token;
  assert.equal((await call('track_order')).status, 'PLACED', 'an hour later it renews by itself');
  assert.notEqual(saved.tokens.access_token, old);
  assert.deepEqual(
    (await person.list()).map((each: any) => [each.label, each.is_connected]),
    [['Claude Code', true]],
  );
  await client.close();
});

suite('/mcp stays as it was', () => {
  test('it says nothing about a sign-in, so that Cursor uses the pasted token', async () => {
    const response = await post(null, JSON.parse(LIST));
    assert.equal(response.status, 401);
    assert.doesNotMatch(response.headers.get('www-authenticate')!, /resource_metadata|scope/);
    for (const path of [
      'oauth-protected-resource',
      'oauth-protected-resource/mcp',
      'oauth-authorization-server',
      'oauth-authorization-server/mcp',
      'openid-configuration',
      'constructor',
    ]) {
      const none = await visit(`${HERE}/.well-known/${path}`);
      assert.deepEqual([none.status, await none.json()], [404, { error: 'Not found' }], path);
    }
  });

  test('a token works only at the address it was made for', async () => {
    const { tokens } = await connect(await newPerson());
    const pasted = await newToken();
    assert.deepEqual([await statusWith(tokens.access_token), await statusWith(pasted, '/mcp')], [200, 200]);
    assert.deepEqual([await statusWith(tokens.access_token, '/mcp'), await statusWith(pasted)], [401, 401]);
    const headers = { authorization: `Bearer ${tokens.access_token}` };
    assert.equal((await rest(new Request(`${HERE}/api/v1/cart`, { headers }))).status, 401);
    assert.equal(await statusWith(tokens.refresh_token), 401, 'a refresh token is not an access token');
  });
});

test('the 401 leads to the documents, and they agree with each other', async () => {
  const unknown = await visit(`${HERE}/connect/mcp`, { method: 'POST', body: LIST });
  assert.equal(unknown.status, 401);
  const [, address] = unknown.headers.get('www-authenticate')!.match(/resource_metadata="([^"]+)"/)!;
  const about = (await (await visit(address!)).json()) as any;
  assert.equal(about.resource, `${HERE}/connect/mcp`);
  const [issuer] = about.authorization_servers;
  const server = await (await visit(issuer.replace(HERE, `${HERE}/.well-known/oauth-authorization-server`))).json();
  assert.equal(server.issuer, issuer);
  assert.deepEqual(server.code_challenge_methods_supported, ['S256']);
});

suite('a code', () => {
  test('is worth nothing with another verifier, address or assistant', async () => {
    const person = await newPerson();
    const other = (await register({ client_name: 'Other', redirect_uris: [CALLBACK] })).body.client_id;
    for (const wrong of [
      { code_verifier: randomBytes(32).toString('base64url') },
      { code_verifier: '' },
      { redirect_uri: 'http://127.0.0.1:41998/callback' },
      { client_id: other },
      { client_id: 'zero\0' },
    ]) {
      const ask = await newAsk();
      const code = codeIn((await person.allow(ask)).body.url);
      const { status, body } = await exchange(ask, code, wrong);
      assert.deepEqual([status, body.error], [400, 'invalid_grant'], JSON.stringify(wrong));
      assert.equal((await exchange(ask, code)).status, 400, 'one wrong try is enough');
    }
    assert.deepEqual(await person.list(), []);
  });

  test('works once. A second time ends what the first time gave', async () => {
    const person = await newPerson();
    const { ask, code, tokens } = await connect(person);
    assert.equal(await statusWith(tokens.access_token), 200);
    assert.equal((await exchange(ask, code)).body.error, 'invalid_grant');
    assert.equal(await statusWith(tokens.access_token), 401);
    assert.equal((await refresh(ask, tokens.refresh_token)).status, 400);
    assert.deepEqual(await person.list(), []);
  });

  test('expires, is not a refresh token, and is not stored readable', async () => {
    const person = await newPerson();
    const ask = await newAsk();
    const code = codeIn((await person.allow(ask)).body.url);
    const { rows } = await owner.query('select * from connections');
    assert.ok(!JSON.stringify(rows).includes(code.split('.')[1]!));
    assert.deepEqual(await person.list(), [], 'not connected until the code is exchanged');
    assert.equal((await refresh(ask, code)).status, 400);

    const late = codeIn((await person.allow(ask)).body.url);
    await owner.query('update connections set expires_at = now()');
    assert.equal((await exchange(ask, late)).body.error, 'invalid_grant');
    await person.allow(ask);
    await owner.query("update connections set expires_at = now() - interval '1 second'");
    await cleanUp();
    assert.equal((await owner.query('select from connections')).rowCount, 0);
  });
});

suite('a refresh token', () => {
  const aMinuteLater = () =>
    owner.query("update connections set refreshed_at = refreshed_at - interval '2 minutes' where challenge is null");

  test('is replaced each time, and an old one ends the connection', async () => {
    const { ask, tokens } = await connect(await newPerson());
    const second = (await refresh(ask, tokens.refresh_token)).body;
    assert.notEqual(second.refresh_token, tokens.refresh_token);
    const third = (await refresh(ask, second.refresh_token)).body;
    assert.equal(await statusWith(third.access_token), 200);

    assert.equal((await refresh(ask, tokens.refresh_token)).body.error, 'invalid_grant', 'two steps old');
    for (const { access_token } of [tokens, second, third]) assert.equal(await statusWith(access_token), 401);
    assert.equal((await refresh(ask, third.refresh_token)).status, 400);
  });

  test('sent again at once gets the same answer, because an answer can be lost. Later it does not', async () => {
    const { ask, tokens } = await connect(await newPerson());
    const answers = await Promise.all([refresh(ask, tokens.refresh_token), refresh(ask, tokens.refresh_token)]);
    assert.deepEqual(
      answers.map(each => each.status),
      [200, 200],
    );
    assert.equal(answers[0].body.refresh_token, answers[1].body.refresh_token);
    await aMinuteLater();
    assert.equal((await refresh(ask, tokens.refresh_token)).status, 400);
    assert.equal(await statusWith(answers[0].body.access_token), 401);
  });

  test('belongs to one assistant, and ends when the assistant signs out', async () => {
    const person = await newPerson();
    const { ask, tokens } = await connect(person);
    const revoke = (token: string, client_id: string) =>
      visit(`${HERE}/connect/revoke`, { method: 'POST', body: new URLSearchParams({ token, client_id }) });
    assert.equal((await revoke(tokens.refresh_token, 'someone else')).status, 200);
    assert.equal(await statusWith(tokens.access_token), 200);
    assert.equal((await revoke(tokens.refresh_token, ask.client_id)).status, 200);
    assert.equal(await statusWith(tokens.access_token), 401);

    const again = await connect(person);
    await revoke(again.tokens.access_token, again.ask.client_id);
    assert.equal((await refresh(again.ask, again.tokens.refresh_token)).status, 400);
    const stolen = await connect(person);
    assert.equal((await refresh({ client_id: ask.client_id + 'x' }, stolen.tokens.refresh_token)).status, 400);
    assert.deepEqual(await person.list(), []);
  });
});

suite('the person decides', () => {
  test('a removed assistant loses access at once, and only its owner can remove it', async () => {
    const [asha, bala] = [await newPerson(), await newPerson()];
    const { ask, tokens } = await connect(asha);
    const [{ id }] = await asha.list();
    const remove = (who: Person) => who.send(removeToken, '/api/tokens', { method: 'DELETE', body: { id } });
    assert.deepEqual(await bala.list(), []);
    assert.equal((await remove(bala)).status, 404);
    assert.equal(await statusWith(tokens.access_token), 200);
    assert.equal((await remove(asha)).status, 200);
    assert.equal(await statusWith(tokens.access_token), 401);
    assert.equal((await refresh(ask, tokens.refresh_token)).status, 400);
  });

  test('the code is for whoever pressed Allow', async () => {
    const [asha, bala] = [await newPerson(), await newPerson()];
    await asha.saveProfile({ diet: 'jain' });
    const { tokens } = await connect(bala);
    const call = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_profile', arguments: {} } };
    const headers = { authorization: `Bearer ${tokens.access_token}` };
    const response = await visit(`${HERE}/connect/mcp`, { method: 'POST', body: JSON.stringify(call), headers });
    assert.equal(((await response.json()) as any).result.structuredContent.diet, 'nonveg');
  });

  test('no other site can press Allow, and nobody without an account or a profile', async () => {
    const person = await newPerson();
    const ask = await newAsk();
    for (const origin of ['https://evil.example', 'null', ''])
      assert.equal((await person.allow(ask, { origin })).status, 401, origin);
    assert.equal((await new Person().allow(ask)).status, 401);
    const newcomer = new Person();
    await newcomer.signUp();
    assert.equal((await newcomer.allow(ask)).body.code, 'PROFILE_MISSING');
    const started = `select from connections c join users u on u.id = c.user_id where u.email = any($1)`;
    assert.equal((await owner.query(started, [[person.email, newcomer.email]])).rowCount, 0);
  });
});

suite('who may ask', () => {
  test('an answer goes only to this computer or to an assistant we know', async () => {
    const good = [
      'http://localhost/callback',
      'http://127.0.0.1:33418/',
      'http://[::1]:1234/cb?x=1',
      'https://claude.ai/api/mcp/auth_callback',
      'https://chatgpt.com/connector_platform_oauth_redirect',
      'https://chatgpt.com/connector/oauth/Ab_1-2',
      'https://vscode.dev/redirect',
      'cursor://anysphere.cursor-mcp/oauth/callback',
    ];
    const bad = [
      'https://evil.example/callback',
      'http://claude.ai/api/mcp/auth_callback',
      'https://claude.ai/api/mcp/auth_callback/more',
      'https://claude.ai/api/mcp/auth_callback?next=x',
      'https://claude.ai:444/api/mcp/auth_callback',
      'https://evil.claude.ai/api/mcp/auth_callback',
      'https://claude.ai.evil.example/api/mcp/auth_callback',
      'https://chatgpt.com/connector/oauth/a/b',
      'https://chatgpt.com/connector/oauth/..%2Fshare',
      'http://localhost.evil.example/callback',
      'http://localhost:80@evil.example/',
      'http://localhost\\@evil.example/',
      'http://localhost/a#b',
      'http://localhost/a\0',
      'http://192.168.1.5/callback',
      'https://localhost/callback',
      'javascript:alert(1)',
      7,
    ];
    const { status, body } = await register({ client_name: 'Many', redirect_uris: [...bad, ...good] });
    assert.deepEqual([status, body.redirect_uris], [201, good]);
    for (const redirect_uris of [bad, [], undefined, 'http://localhost/callback'])
      assert.equal((await register({ redirect_uris })).body.error, 'invalid_redirect_uri');
  });

  test('the address must be one the assistant registered. Only the port on this computer may differ', async () => {
    const from = { headers: new Headers() };
    const read = async (redirect_uri: string, client_id?: string) =>
      readAsk(await newAsk({ redirect_uri, ...(client_id && { client_id }) }), from);
    assert.equal((await read('http://127.0.0.1:5/callback')).refused, undefined);
    for (const other of [
      'http://localhost:5/callback',
      'http://127.0.0.1:5/callback/',
      'http://127.0.0.1:5/other',
      'https://claude.ai/api/mcp/auth_callback',
      '',
    ])
      await assert.rejects(read(other), /address that we do not know/, other);

    // An id that someone wrote by hand gets no further than a registration would.
    const forged = Buffer.from(JSON.stringify(['Claude', ['https://evil.example/']])).toString('base64url');
    await assert.rejects(read('https://evil.example/', forged), /address that we do not know/);
    for (const nonsense of ['', 'x', '\0', 'bnVsbA', 'http://claude.ai/id', 'https://localhost/id'])
      await assert.rejects(read(CALLBACK, nonsense || ' '), /which assistant is asking/, nonsense);
  });

  test('a mistake in the rest goes back to the assistant, and Allow does not work with it', async () => {
    const person = await newPerson();
    for (const [change, error] of [
      [{ response_type: 'token' }, 'unsupported_response_type'],
      [{ code_challenge_method: 'plain' }, 'invalid_request'],
      [{ code_challenge: 'short' }, 'invalid_request'],
      [{ code_challenge: undefined }, 'invalid_request'],
      [{ resource: `${HERE}/mcp` }, 'invalid_target'],
      [{ resource: 'https://evil.example/mcp' }, 'invalid_target'],
    ] as const) {
      const ask = await newAsk(change);
      assert.equal((await readAsk(ask, { headers: new Headers() })).refused?.error, error);
      assert.equal((await person.allow(ask)).status, 400);
    }
    assert.equal((await sendToken({ grant_type: 'password' })).body.error, 'unsupported_grant_type');
    const elsewhere = { grant_type: 'refresh_token', resource: 'https://evil.example' };
    assert.equal((await sendToken(elsewhere)).body.error, 'invalid_target');
  });

  test('registering and trying tokens has a limit for each address', async () => {
    const from = (address: string) =>
      visit(`${HERE}/connect/token`, { method: 'POST', body: '', headers: { 'client-ip': address } });
    let last = 0;
    for (let i = 0; i < 301; i++) last = (await from('10.8.8.8:1')).status;
    assert.equal(last, 429);
    assert.equal((await from('10.8.8.9:1')).status, 400);
  });
});

suite('reading a document that an assistant points to', () => {
  test('never from inside our own network', async () => {
    for (const address of ['8.8.8.8', '160.79.104.10', '172.32.0.1']) assert.ok(isPublic(address), address);
    for (const address of [
      '127.0.0.1',
      '10.1.2.3',
      '172.31.255.255',
      '192.168.0.1',
      '169.254.169.254',
      '100.64.0.1',
      '168.63.129.16',
      '0.0.0.0',
      '224.0.0.1',
      '255.255.255.255',
      '::1',
      '::ffff:127.0.0.1',
      'localhost',
    ])
      assert.ok(!isPublic(address), address);

    // A name that leads inside is refused when it is looked up, whatever the name is.
    await assert.rejects(fetchPublicJson('https://localhost/client.json'), /not a public address/);
    for (const address of [
      'http://claude.ai/client.json',
      'https://127.0.0.1/client.json',
      'https://2130706433/client.json',
      'https://[::1]/client.json',
      'https://claude.ai:8443/client.json',
      'https://user:pass@claude.ai/client.json',
      'https://claude.ai/a/../client.json',
      'https://claude.ai/client.json#x',
      'https://claude.ai/',
      'https://CLAUDE.ai/client.json',
      'file:///etc/passwd',
    ])
      await assert.rejects(fetchPublicJson(address), /not a plain https address/, address);
  });

  test('small, quick, no redirect, and it must name its own address', async context => {
    const own = 'https://assistant.example/client.json';
    const document = { client_id: own, client_name: 'Known', redirect_uris: [CALLBACK, 'https://evil.example/'] };
    const answers: Record<string, http.RequestListener> = {
      '/client.json': (_, response) => response.end(JSON.stringify(document)),
      '/stolen.json': (_, response) => response.end(JSON.stringify(document)),
      '/moved.json': (_, response) => response.writeHead(302, { location: 'http://169.254.169.254/' }).end(),
      '/huge.json': (_, response) => response.end('x'.repeat(100_000)),
      '/broken.json': (_, response) => response.end('<html>'),
      '/cut.json': (_, response) => response.writeHead(200).write('{', () => response.destroy()),
    };
    const server = http.createServer((request, response) => answers[request.url!]!(request, response));
    await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
    // The same request, but to our own small server.
    const { port } = server.address() as AddressInfo;
    context.mock.method(https, 'get', (address: string, { signal }: https.RequestOptions, done: any) =>
      http.get({ host: '127.0.0.1', port, path: new URL(address).pathname, signal }, done),
    );
    try {
      const { client } = await readAsk(await newAsk({ client_id: own }), { headers: new Headers() });
      assert.deepEqual(client, { id: own, name: 'Known', redirectUris: [CALLBACK] });
      for (const page of ['stolen', 'moved', 'huge', 'broken', 'cut']) {
        const ask = await newAsk({ client_id: `https://assistant.example/${page}.json` });
        await assert.rejects(readAsk(ask, { headers: new Headers() }), /which assistant is asking/, page);
      }
    } finally {
      server.closeAllConnections();
      server.close();
    }
  });
});

test('an address with an impossible port is not known, and is no server error', async () => {
  const { status, body } = await register({ redirect_uris: ['http://localhost:99999/callback'] });
  assert.deepEqual([status, body.error], [400, 'invalid_redirect_uri']);
});

test('a guest who logs out leaves no assistant behind, and somebody with a password keeps theirs', async () => {
  const guest = new Person();
  guest.email = `guest-${randomBytes(8).toString('hex')}@guest.invalid`;
  await guest.signUp();
  await guest.saveProfile({});
  for (const [person, after] of [
    [guest, 401],
    [await newPerson(), 200],
  ] as const) {
    const { ask, tokens } = await connect(person);
    assert.equal(await statusWith(tokens.access_token), 200);
    const { status } = await person.send(handleAuth, '/api/auth/sign-out', { method: 'POST', body: {} });
    assert.equal(status, 200);
    assert.equal(await statusWith(tokens.access_token), after);
    assert.equal((await refresh(ask, tokens.refresh_token)).status, after === 200 ? 200 : 400);
  }
});
