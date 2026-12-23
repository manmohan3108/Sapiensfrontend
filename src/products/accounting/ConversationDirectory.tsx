import type { Ref } from 'react';
import { Pin, Plus, Search } from 'lucide-react';
import { SapiensPresence } from '../../app/components/customer/SapiensPresence';

export function initials(client: { name: string }) {
  return client.name.trim().split(/\s+/).slice(0, 2).map(word => word.charAt(0)).join('').toUpperCase();
}

export function ConversationDirectory({ list, id, query, setQuery, add, select, people, children }: {
  list: Ref<HTMLButtonElement>; id?: number; query: string; setQuery: (value: string) => void;
  add: () => void; select: (id: number) => void;
  people: { id: number; name: string; preview: string; needs: boolean }[];
  children: React.ReactNode;
}) {
  return <aside className="thread-list" aria-label="Conversations">
      <div className="thread-heading"><h1>Conversations</h1><button aria-label="Add client" title="Add client" onClick={() => add()}><Plus size={21}/></button></div>
      <label className="thread-search"><Search size={17}/><input type="search" aria-label="Search clients" placeholder="Search clients…" value={query} onChange={e => setQuery(e.target.value)} /></label>
      <button className="thread" ref={list} aria-current={id === 0 ? 'page' : undefined} onClick={() => select(0)}>
        <SapiensPresence size={40} tone="orange"/><span><b>General · Sapien</b><small>Across all clients</small></span><Pin size={15}/>
      </button>
      <div className="thread-scroll">
        {!query && children}
        <h2>Clients · {people.length}</h2>
        {people.map(c => <button key={c.id} className="thread" aria-current={c.id === id ? 'page' : undefined} onClick={() => select(c.id)}>
          <span className="initials" aria-hidden="true">{initials(c)}</span>
          <span><b>{c.name}</b><small>{c.preview}</small></span>
          {c.needs && <span className="signal" role="img" aria-label="Needs attention"/>}
        </button>)}
        {!people.length && (query ? <button className="thread" onClick={() => setQuery('')}>No matches · Clear search</button>
          : <button className="thread" onClick={add}>Add your first client</button>)}
      </div>
    </aside>;
}
