import { lookup, type LookupAddress } from 'node:dns';
import http, { type IncomingHttpHeaders } from 'node:http';
import https from 'node:https';
import { BlockList, isIP } from 'node:net';

export interface Preview { title?: string; description?: string; image?: string; site?: string }

const MAX_BYTES = 1_000_000;
const TIMEOUT = 6000;

// Previews are for public sites only. Anything on the server's own machine or network is refused,
// including IPv6 forms that wrap an IPv4 address (::ffff:127.0.0.1, 64:ff9b::/96, 6to4, Teredo).
// two lists: Node matches IPv4 addresses against IPv6 rules too, through their ::ffff: form
const blocked4 = new BlockList();
const blocked6 = new BlockList();
for (const [net, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) blocked4.addSubnet(net, bits, 'ipv4');
// only global unicast (2000::/3) is allowed, minus the ranges that tunnel to IPv4 or are reserved
for (const [net, bits] of [
  ['::', 3], ['4000::', 2], ['8000::', 1], ['2001::', 32], ['2001:db8::', 32], ['2002::', 16],
] as const) blocked6.addSubnet(net, bits, 'ipv6');

export const isBlockedIp = (ip: string) => {
  const v = isIP(ip);
  return v === 0 || (v === 4 ? blocked4.check(ip, 'ipv4') : blocked6.check(ip, 'ipv6'));
};

/** Checked at connect time, so a DNS answer can't change between the check and the request. */
function safeLookup(
  hostname: string,
  options: { all?: boolean; family?: number | string },
  cb: (err: NodeJS.ErrnoException | null, address?: string | LookupAddress[], family?: number) => void,
) {
  lookup(hostname, { all: true }, (err, addrs) => {
    if (err) return cb(err);
    if (!addrs.length || addrs.some(a => isBlockedIp(a.address))) return cb(Object.assign(new Error('Private address'), { code: 'EPRIVATE' }));
    if (options.all) return cb(null, addrs);
    cb(null, addrs[0].address, addrs[0].family);
  });
}

function checkUrl(url: URL) {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('Only http and https links');
  if (url.username || url.password) throw new Error('No credentials in links');
  if (url.port && url.port !== '80' && url.port !== '443') throw new Error('Only standard ports');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host) && isBlockedIp(host)) throw new Error('Private address');
  if (/^(localhost|.*\.localhost|.*\.local|.*\.internal|.*\.lan|.*\.home\.arpa)$/i.test(host)) throw new Error('Private address');
}

interface Got { status: number; headers: IncomingHttpHeaders; body: string }

function get(url: URL): Promise<Got> {
  checkUrl(url);
  return new Promise((resolve, reject) => {
    const mod = url.protocol === 'https:' ? https : http;
    const req = mod.request(url, {
      method: 'GET',
      lookup: safeLookup as never,
      signal: AbortSignal.timeout(TIMEOUT),
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; OrbitLinkPreview/1.0)', accept: 'text/html,application/xhtml+xml', 'accept-encoding': 'identity' },
    }, res => {
      const status = res.statusCode ?? 0;
      const type = String(res.headers['content-type'] ?? '');
      if (status < 200 || status >= 300 || !type.includes('html')) { res.destroy(); return resolve({ status, headers: res.headers, body: '' }); }
      let body = '';
      let size = 0;
      const done = () => { res.destroy(); resolve({ status, headers: res.headers, body }); };
      res.setEncoding('utf8');
      res.on('data', (c: string) => {
        size += Buffer.byteLength(c);
        body += c;
        if (size >= MAX_BYTES || /<\/head>/i.test(body.slice(-c.length - 7))) done();
      });
      res.on('end', done);
      res.on('error', reject);
    });
    req.on('error', reject);
    req.end();
  });
}

const decode = (s: string) => s
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;|&apos;/g, "'")
  .replace(/&#(\d{1,7});/g, (m, n) => { const c = Number(n); return c <= 0x10ffff ? String.fromCodePoint(c) : m; })
  .replace(/\s+/g, ' ').trim();

function meta(html: string, keys: string[]): string | undefined {
  for (const k of keys) {
    const re = new RegExp(`<meta[^>]{1,1000}?(?:property|name)=["']${k}["'][^>]{0,1000}>`, 'i');
    const tag = html.match(re)?.[0];
    const content = tag?.match(/content=["']([^"']*)["']/i)?.[1] ?? tag?.match(/content=([^\s>]+)/i)?.[1];
    if (content) return decode(content);
  }
}

/** A picture the app will load: public http(s) only. */
function safeImage(raw: string | undefined, base: URL): string | undefined {
  if (!raw) return undefined;
  try {
    const u = new URL(raw, base);
    checkUrl(u);
    return u.href.length <= 2048 ? u.href : undefined;
  } catch { return undefined; }
}

export async function fetchPreview(raw: string): Promise<Preview> {
  let url = new URL(raw);
  let res: Got | undefined;
  for (let hop = 0; hop < 5; hop++) {
    res = await get(url);
    const loc = res.headers.location;
    if (res.status >= 300 && res.status < 400 && loc) { url = new URL(loc, url); continue; }
    break;
  }
  if (!res || res.status < 200 || res.status >= 300) throw new Error('Fetch failed');
  const type = String(res.headers['content-type'] ?? '');
  if (type.startsWith('image/')) return { title: url.pathname.split('/').pop(), image: safeImage(url.href, url), site: url.hostname };
  if (!type.includes('html')) return { title: url.pathname.split('/').pop() || url.hostname, site: url.hostname };

  // parse only the head, capped: regexes over a huge crafted page would block the whole server
  const end = res.body.search(/<\/head>/i);
  const html = res.body.slice(0, Math.min(end < 0 ? Infinity : end, 100_000));
  const t = html.match(/<title[^>]{0,200}>([^<]{0,1000})<\/title>/i)?.[1];
  const title = meta(html, ['og:title', 'twitter:title']) ?? (t ? decode(t) : undefined);
  const description = meta(html, ['og:description', 'twitter:description', 'description']);
  const image = safeImage(meta(html, ['og:image', 'og:image:url', 'twitter:image', 'twitter:image:src']), url);
  const site = meta(html, ['og:site_name']) ?? url.hostname.replace(/^www\./, '');
  return { title: title?.slice(0, 300), description: description?.slice(0, 500), image, site: site.slice(0, 100) };
}
