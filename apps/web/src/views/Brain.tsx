import { useMemo, useState } from 'react';
import { allTags, hostOf, linkGraph, safeHttpUrl, related, resurface, search, type Item, type LinkPreview, type Mission } from '@orbit/core';
import { store, today, useOrbit } from '../store';
import { ago, toast } from '../ui';

type Filter = 'all' | 'note' | 'idea' | 'links' | 'task' | 'pinned';

/** Second brain: capture, organise with #tags and [[links]], distil to a takeaway, resurface. */
export function Brain() {
  const s = useOrbit();
  const [q, setQ] = useState('');
  const [tag, setTag] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [sel, setSel] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  const pool = s.items.filter(i => i.kind !== 'inbox' && !i.composted && !i.parentId && !(i.kind === 'task' && i.doneAt));
  const tags = useMemo(() => allTags(pool), [s.version]);
  const graph = useMemo(() => linkGraph(s.items, s.missions), [s.version]);
  const surfaced = useMemo(() => resurface(pool, today()), [s.version]);

  let list: (Item | Mission)[] = q.trim() ? search(pool, s.missions, q).map(n => n.ref) : pool;
  list = list.filter(x => {
    if (x.type !== 'item') return filter === 'all';
    if (tag && !x.tags?.includes(tag)) return false;
    if (filter === 'links') return !!x.links?.length;
    if (filter === 'pinned') return !!x.pinned;
    return filter === 'all' || x.kind === filter;
  });
  if (!q.trim()) list = [...list].sort((a, b) => Number((b as Item).pinned ?? 0) - Number((a as Item).pinned ?? 0) || b.updatedAt - a.updatedAt);

  const selected = sel ? s.items.find(i => i.id === sel) ?? null : null;

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const t = draft.trim();
    if (!t) return;
    const urlOnly = /^https?:\/\/\S+$/.test(t);
    const it = store.add<Item>({ type: 'item', kind: 'note', title: urlOnly ? hostOf(t) : t, notes: urlOnly ? t : undefined });
    setDraft('');
    setSel(it.id);
  };

  return (
    <div className="wrap" style={{ maxWidth: 1240 }}>
      <div className="head">
        <div>
          <h1>Second brain. <i>Save it, link it, see it again.</i></h1>
          <p className="sub">Notes, ideas and links in one place. Tag with #words, connect with [[Title]], and write one key takeaway so future you gets the point in a line.</p>
        </div>
        <input id="b-search" type="text" value={q} onChange={e => setQ(e.target.value)} placeholder="Search everything" style={{ maxWidth: 300 }} />
      </div>

      <div className="brain">
        <div className="grid" style={{ alignContent: 'start' }}>
          <form onSubmit={add}><input id="b-new" type="text" value={draft} onChange={e => setDraft(e.target.value)} placeholder="New note or paste a link, then Enter" /></form>
          <div className="row" style={{ gap: 6 }}>
            {(['all', 'note', 'idea', 'links', 'task', 'pinned'] as Filter[]).map(f => (
              <button key={f} className={'chip' + (filter === f ? ' on' : '')} onClick={() => setFilter(f)}>{f === 'all' ? 'All' : f === 'note' ? 'Notes' : f === 'idea' ? 'Ideas' : f === 'links' ? 'Links' : f === 'task' ? 'Tasks' : 'Pinned'}</button>
            ))}
          </div>
          {tags.length > 0 && (
            <div className="row" style={{ gap: 6 }}>
              {tags.slice(0, 18).map(([t, n]) => <button key={t} className={'chip tag' + (tag === t ? ' on' : '')} onClick={() => setTag(tag === t ? null : t)}>#{t} <span className="dim">{n}</span></button>)}
            </div>
          )}
          {surfaced && !q && !tag && filter === 'all' && (
            <button className="card" style={{ textAlign: 'left', cursor: 'pointer', padding: 18 }} onClick={() => setSel(surfaced.id)}>
              <span className="label">Resurfaced today · saved {ago(surfaced.createdAt)}</span>
              <h2 style={{ marginTop: 6 }}>{surfaced.title}</h2>
              {surfaced.summary && <p className="muted" style={{ margin: '6px 0 0' }}>{surfaced.summary}</p>}
            </button>
          )}
          <div className="list">
            {list.map(x => x.type === 'mission' ? (
              <div key={x.id} className="li"><span className="kind">Mission</span><b>{x.title}</b></div>
            ) : (
              <button key={x.id} className={'li' + (sel === x.id ? ' on' : '')} onClick={() => setSel(x.id)}>
                <span className="kind">{x.pinned ? 'Pinned · ' : ''}{x.kind}</span>
                <b>{x.title}</b>
                {x.summary && <span className="muted small">{x.summary}</span>}
                {x.links?.[0] && <span className="dim small">↗ {x.links[0].site ?? hostOf(x.links[0].url)}</span>}
                <Tags tags={x.tags} />
              </button>
            ))}
            {!list.length && <div className="empty"><p>{q ? 'Nothing matches.' : 'Nothing here yet.'}</p></div>}
          </div>
        </div>
        <div>{selected ? <Detail key={selected.id} item={selected} graph={graph} items={s.items} onOpen={setSel} onClose={() => setSel(null)} /> : <div className="empty" style={{ position: 'sticky', top: 0 }}><p>Pick something on the left to read, link and distil it.</p></div>}</div>
      </div>
    </div>
  );
}

function Detail({ item, graph, items, onOpen, onClose }: { item: Item; graph: ReturnType<typeof linkGraph>; items: Item[]; onOpen: (id: string) => void; onClose: () => void }) {
  const back = graph.back.get(item.id) ?? [];
  const out = graph.out.get(item.id) ?? [];
  const rel = related(item, items).filter(r => !back.some(b => b.id === r.id) && !out.some(o => o.id === r.id));
  const set = (p: Partial<Item>) => store.update<Item>(item.id, p);

  return (
    <div className="card detail">
      <div className="row between">
        <span className="label">{item.kind} · {ago(item.createdAt)}</span>
        <div className="row" style={{ gap: 0 }}>
          <button className="ghost" onClick={() => set({ pinned: !item.pinned })}>{item.pinned ? 'Unpin' : 'Pin'}</button>
          {item.kind !== 'idea' && <button className="ghost" onClick={() => { set({ kind: 'idea', touchedAt: Date.now() }); toast('Moved to the idea garden.'); }}>Make idea</button>}
          <button className="ghost" onClick={() => { store.remove(item.id); onClose(); toast('Deleted.', () => store.update<Item>(item.id, { deleted: false })); }}>Delete</button>
        </div>
      </div>
      <input id="d-title" type="text" className="titlein" defaultValue={item.title} onBlur={e => e.target.value.trim() && e.target.value !== item.title && set({ title: e.target.value.trim() })} />
      <div className="field">
        <span className="label">Key takeaway</span>
        <input id="d-summary" type="text" defaultValue={item.summary} placeholder="If you remember one line, what is it?" onBlur={e => e.target.value !== (item.summary ?? '') && set({ summary: e.target.value || undefined, touchedAt: Date.now() })} />
      </div>
      <div className="field">
        <span className="label">Notes</span>
        <textarea id="d-notes" defaultValue={item.notes} rows={7} placeholder="Write freely. #tag it, link with [[Another note]], paste URLs for previews." onBlur={e => e.target.value !== (item.notes ?? '') && set({ notes: e.target.value, touchedAt: Date.now() })} />
      </div>
      <Tags tags={item.tags} />
      {item.links?.map(l => <LinkCard key={l.url} link={l} />)}
      {out.length > 0 && <Rel title="Links to" list={out.map(n => ({ id: n.id, title: n.title, kind: n.kind }))} onOpen={onOpen} />}
      {back.length > 0 && <Rel title="Linked from" list={back.map(n => ({ id: n.id, title: n.title, kind: n.kind }))} onOpen={onOpen} />}
      {rel.length > 0 && <Rel title="Related" list={rel.map(r => ({ id: r.id, title: r.title, kind: r.kind }))} onOpen={onOpen} />}
    </div>
  );
}

function Rel({ title, list, onOpen }: { title: string; list: { id: string; title: string; kind: string }[]; onOpen: (id: string) => void }) {
  return (
    <div>
      <span className="label">{title}</span>
      <div className="grid" style={{ gap: 6, marginTop: 6 }}>
        {list.map(r => <button key={r.id} className="li" style={{ padding: '8px 10px' }} onClick={() => r.kind !== 'mission' && onOpen(r.id)}><span className="kind">{r.kind}</span><b style={{ fontSize: 14 }}>{r.title}</b></button>)}
      </div>
    </div>
  );
}

export function Tags({ tags }: { tags?: string[] }) {
  if (!tags?.length) return null;
  return <div className="row" style={{ gap: 6 }}>{tags.map(t => <span key={t} className="tagchip">#{t}</span>)}</div>;
}

/** Rich preview of a saved link. Falls back to the plain address when there is no preview. */
export function LinkCard({ link, compact }: { link: LinkPreview; compact?: boolean }) {
  const host = hostOf(link.url);
  const href = safeHttpUrl(link.url);
  const image = safeHttpUrl(link.image);
  const loading = !link.fetchedAt && !link.failed && !!store.getSnapshot().auth;
  return (
    <a className={'linkcard' + (compact ? ' compact' : '')} href={href} target="_blank" rel="noreferrer noopener" onClick={e => e.stopPropagation()}>
      {image && !compact && <img src={image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={e => ((e.target as HTMLImageElement).style.display = 'none')} />}
      <div>
        <div className="row small dim" style={{ gap: 6 }}>
          {link.site ?? host}{loading ? ' · loading preview' : ''}
        </div>
        <b>{link.title ?? link.url}</b>
        {link.description && !compact && <p className="muted small" style={{ margin: '4px 0 0' }}>{link.description}</p>}
      </div>
    </a>
  );
}
