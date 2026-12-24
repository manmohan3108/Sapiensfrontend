import { useRef, useState } from 'react';
import type { AddMember, Assignment, Member } from './register';

export function memberLabel(member: Member) {
  return [member.name, member.role, member.email || member.phone, '#' + member.id, member.archived && 'Archived']
    .filter(Boolean).join(' · ');
}

export function assignment(member?: Member): Assignment {
  return { member_id: member?.id ?? null, member_version: member?.version };
}

export function MemberPicker({ team, value, legacy, change, add }: {
  team: Member[]; value: number | null; legacy?: string; change: (member?: Member) => void; add: AddMember;
}) {
  const list = useRef<HTMLDetailsElement>(null);
  const [query, setQuery] = useState('');
  const selected = team.find(m => m.id === value);
  const matches = team.filter(m => !m.archived && memberLabel(m).toLowerCase().includes(query.trim().toLowerCase()));
  function choose(member?: Member) {
    change(member);
    setQuery('');
    if (list.current) {
      list.current.open = false;
      list.current.querySelector('summary')?.focus();
    }
  }
  return <details className="member-picker" ref={list}>
    <summary>Assigned to · {selected ? memberLabel(selected) : legacy ? legacy + ' (unlinked)' : 'Unassigned'}</summary>
    <input type="search" aria-label="Search team" placeholder="Search team…" value={query}
      onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }} onChange={e => setQuery(e.target.value)}/>
    <button type="button" onClick={() => choose()}>Unassigned</button>
    <div className="member-results">
      {query && !matches.length && <small role="status">No matching team member.</small>}
      {matches.map(m => <button type="button" key={m.id} onClick={() => choose(m)}>{memberLabel(m)}</button>)}
    </div>
    <button type="button" onClick={() => add(choose, query.trim())}>+ Add team member</button>
  </details>;
}
