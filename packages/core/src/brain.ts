import type { Item, LinkPreview, Mission } from './types.ts';

const URL_RE = /\bhttps?:\/\/[^\s<>"')\]]+[^\s<>"')\].,;:!?]/gi;
const TAG_RE = /(^|\s)#([\p{L}\p{N}_-]{2,40})/gu;
const WIKI_RE = /\[\[([^\]\n]{1,120})\]\]/g;

/** Only plain web links are ever opened or loaded; anything else (javascript:, file:, intent:) is dropped. */
export function safeHttpUrl(u?: string): string | undefined {
  if (!u || u.length > 2048) return undefined;
  try {
    const x = new URL(u);
    return x.protocol === 'http:' || x.protocol === 'https:' ? x.href : undefined;
  } catch { return undefined; }
}

export const extractUrls = (text = '') => [...new Set(text.match(URL_RE) ?? [])];
export const extractTags = (text = '') => [...new Set([...text.matchAll(TAG_RE)].map(m => m[2].toLowerCase()))];
export const extractWikiLinks = (text = '') => [...new Set([...text.matchAll(WIKI_RE)].map(m => m[1].trim()))];

/** Merge newly found URLs into an item's link list, keeping previews already fetched. */
export function mergeLinks(existing: LinkPreview[] = [], text: string): LinkPreview[] {
  const urls = extractUrls(text);
  const kept = existing.filter(l => urls.includes(l.url));
  for (const u of urls) if (!kept.some(l => l.url === u)) kept.push({ url: u });
  return kept;
}

/** Fields to set whenever an item's text changes: tags and links stay in step with what was written. */
export function deriveFromText(item: Pick<Item, 'title' | 'notes' | 'links'>) {
  const text = `${item.title} ${item.notes ?? ''}`;
  const tags = extractTags(text);
  const links = mergeLinks(item.links, text);
  return { tags: tags.length ? tags : undefined, links: links.length ? links : undefined };
}

export const hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
const words = (s: string) => new Set(norm(s).match(/[\p{L}\p{N}]{4,}/gu) ?? []);

export type Node = { id: string; title: string; kind: string; ref: Item | Mission };

/** Everything linkable: items that are not inbox, plus missions. */
export function nodes(items: Item[], missions: Mission[]): Node[] {
  return [
    ...items.filter(i => i.kind !== 'inbox' && !i.composted && !i.parentId).map(i => ({ id: i.id, title: i.title, kind: i.kind, ref: i })),
    ...missions.filter(m => !m.archived).map(m => ({ id: m.id, title: m.title, kind: 'mission', ref: m })),
  ];
}

/** [[Title]] links out of each node, and who links back to it. */
export function linkGraph(items: Item[], missions: Mission[]) {
  const all = nodes(items, missions);
  const byTitle = new Map(all.map(n => [norm(n.title), n]));
  const out = new Map<string, Node[]>();
  const back = new Map<string, Node[]>();
  for (const n of all) {
    const text = 'notes' in n.ref ? n.ref.notes ?? '' : (n.ref as Mission).why ?? '';
    for (const t of extractWikiLinks(text)) {
      const target = byTitle.get(norm(t));
      if (!target || target.id === n.id) continue;
      (out.get(n.id) ?? out.set(n.id, []).get(n.id)!).push(target);
      (back.get(target.id) ?? back.set(target.id, []).get(target.id)!).push(n);
    }
  }
  return { all, out, back, byTitle };
}

/** Related by shared tags first, then by shared words. No model needed. */
export function related(target: Item, items: Item[], limit = 5): Item[] {
  const tw = words(`${target.title} ${target.notes ?? ''}`);
  const tt = new Set(target.tags ?? []);
  return items
    .filter(i => i.id !== target.id && i.kind !== 'inbox' && !i.composted && !i.parentId)
    .map(i => {
      const shared = (i.tags ?? []).filter(t => tt.has(t)).length;
      const w = words(`${i.title} ${i.notes ?? ''}`);
      let overlap = 0;
      for (const x of w) if (tw.has(x)) overlap++;
      return { i, score: shared * 3 + overlap };
    })
    .filter(x => x.score >= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(x => x.i);
}

/** One older note, idea or link resurfaces each day, so saved things get seen again. */
export function resurface(items: Item[], date: string): Item | null {
  const pool = items.filter(i => (i.kind === 'note' || i.kind === 'idea' || i.links?.length) && !i.composted && Date.now() - (i.touchedAt ?? i.createdAt) > 7 * 86400000);
  if (!pool.length) return null;
  let h = 0;
  for (const c of date) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return pool[h % pool.length];
}

export function search(items: Item[], missions: Mission[], q: string): Node[] {
  const terms = norm(q).split(' ').filter(Boolean);
  if (!terms.length) return [];
  return nodes(items, missions)
    .map(n => {
      const r = n.ref as Item;
      const hay = norm([n.title, r.notes, r.summary, (r.tags ?? []).join(' '), ...(r.links ?? []).map(l => `${l.title ?? ''} ${l.description ?? ''} ${l.url}`), (n.ref as Mission).why].filter(Boolean).join(' '));
      if (!terms.every(t => hay.includes(t))) return null;
      return { n, score: terms.reduce((a, t) => a + (norm(n.title).includes(t) ? 3 : 1), 0) };
    })
    .filter((x): x is { n: Node; score: number } => !!x)
    .sort((a, b) => b.score - a.score)
    .map(x => x.n);
}

export function allTags(items: Item[]) {
  const c = new Map<string, number>();
  for (const i of items) if (!i.composted) for (const t of i.tags ?? []) c.set(t, (c.get(t) ?? 0) + 1);
  return [...c].sort((a, b) => b[1] - a[1]);
}
