// Reads a small JSON document from an address that a stranger gave us. Without care, they could make our server read
// from inside our own network and tell them what it found.
import { type LookupFunction, BlockList, isIP } from 'node:net';
import { lookup } from 'node:dns';
import https from 'node:https';

const LARGEST = 20_000;
const LONGEST_MS = 5_000;

/** Addresses that are not on the public internet (IANA's special-purpose list), and Azure's own service address. */
const NOT_PUBLIC = new BlockList();
for (const [start, bits] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 3],
  ['168.63.129.16', 32],
] as const)
  NOT_PUBLIC.addSubnet(start, bits);
export const isPublic = (address: string) => isIP(address) === 4 && !NOT_PUBLIC.check(address);

/**
 * Finds a name's address and refuses it when any answer is not public. The connection uses this very answer, so the name
 * cannot point somewhere else a moment later. We ask for IPv4 only: one list to get right.
 */
const publicLookup: LookupFunction = (host, options, done) =>
  lookup(host, { all: true, family: 4 }, (error, found) => {
    const [first] = found ?? [];
    if (error || !first) return done(error ?? new Error('no address'), []);
    if (!found.every(({ address }) => isPublic(address))) return done(new Error('not a public address'), []);
    if (options.all) done(null, found);
    else done(null, first.address, first.family);
  });

/** Https on the usual port, a name and not a number, written the way a browser writes it. */
function isPlainAddress(address: string) {
  const url = URL.parse(address);
  return (
    url?.protocol === 'https:' &&
    url.href === address &&
    !url.port &&
    !url.username &&
    !url.password &&
    !url.hash &&
    url.pathname !== '/' &&
    !isIP(url.hostname) &&
    !url.hostname.startsWith('[')
  );
}

/** The parsed document. Throws for anything else, also for a redirect: that would be another address. */
export async function fetchPublicJson(address: string): Promise<any> {
  if (!isPlainAddress(address)) throw new Error('not a plain https address');
  const text = await new Promise<string>((done, fail) => {
    const signal = AbortSignal.timeout(LONGEST_MS);
    const headers = { accept: 'application/json' };
    https
      .get(address, { signal, headers, agent: false, lookup: publicLookup }, response => {
        response.on('error', fail);
        if (response.statusCode !== 200) return response.destroy(new Error(`answered ${response.statusCode}`));
        let body = '';
        response.setEncoding('utf8');
        response.on('data', chunk => {
          body += chunk;
          if (body.length > LARGEST) response.destroy(new Error('too large'));
        });
        response.on('end', () => done(body));
      })
      .on('error', fail);
  });
  return JSON.parse(text);
}
