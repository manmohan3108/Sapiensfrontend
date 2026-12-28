import type { Ref } from 'react';
import { Plus, Search } from 'lucide-react';
import { SapiensPresence } from '../../app/components/customer/SapiensPresence';

export function initials(client: { name: string }) {
  return client.name.trim().split(/\s+/).slice(0, 2).map(word => word.charAt(0)).join('').toUpperCase();
}

export function ConversationDirectory({ list, id, query, setQuery, add, select, people }: {
  list: Ref<HTMLButtonElement>; id?: number; query: string; setQuery: (value: string) => void;
  add: () => void; select: (id: number) => void;
  people: { id: number; name: string; preview: string; needs: boolean }[];
}) {
  return <aside className="thread-list" aria-label="Conversations">
      <h1>Conversations</h1>
      <label className="thread-search"><Search size={17}/><input type="search" aria-label="Search clients" placeholder="Search clients…" value={query} onChange={e => setQuery(e.target.value)} /></label>
      <button className="thread" ref={list} aria-current={id === 0 ? 'page' : undefined} onClick={() => select(0)}>
        <SapiensPresence size={40} tone="orange"/><span><b>General</b><small>All clients</small></span>
      </button>
      <div className="thread-heading">
        <h2>Clients · {people.length}</h2>
        <button type="button" onClick={add}><Plus size={16} aria-hidden="true"/>Add client</button>
      </div>
      <div className="thread-scroll">
        {people.map(c => <button key={c.id} className="thread" aria-current={c.id === id ? 'page' : undefined} onClick={() => select(c.id)}>
          <span className="initials" aria-hidden="true">{initials(c)}</span>
          <span><b>{c.name}</b><small>{c.preview}</small></span>
          {c.needs && <span className="signal" role="img" aria-label="Needs attention"/>}
        </button>)}
        {!people.length && <button className="thread" onClick={() => setQuery('')}>No matches · Clear search</button>}
      </div>
    </aside>;
}
