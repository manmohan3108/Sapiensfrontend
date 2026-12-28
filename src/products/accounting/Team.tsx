import { useState } from 'react';
import { AccountingDialog } from './EntryDialog';
import { isOpenWork } from './workGroups';
import { assignment, memberLabel } from './MemberPicker';
import type { Client, Item, Member, MemberChange, Register } from './register';

export type MemberEditor = {
  member?: Member; archive?: boolean; revision?: string; name?: string; select?: (member: Member) => void;
};

export function Team({ register, edit, openClient, openItem }: {
  register: Register; edit: (editor: MemberEditor) => void;
  openClient: (client: Client) => void; openItem: (item: Item) => void;
}) {
  const [query, setQuery] = useState('');
  const [archived, setArchived] = useState(false);
  const { team, clients, items, stages } = register;
  const members = team.filter(m => m.archived === archived &&
    [m.name, m.role, m.phone, m.email].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  return <section className="case-pane ca-team">
    <div className="ca-toolbar">
      <label><input type="search" aria-label="Search team" placeholder="Search team…" value={query}
        onChange={e => setQuery(e.target.value)}/></label>
      <select aria-label="Member status" value={archived ? 'past' : 'active'} onChange={e => setArchived(e.target.value === 'past')}>
        <option value="active">Active</option><option value="past">Archived</option>
      </select>
      <button className="ca-primary" onClick={() => edit({})}>Add team member</button>
    </div>
    <p>Internal assignments only. Members do not receive a login or invitation.</p>
    {!members.length && <p role="status">{query ? 'No matches.' : archived ? 'No archived members.' : 'No team members yet.'}</p>}
    {members.map(member => {
      const assigned = clients.filter(c => c.member_id === member.id);
      const work = items.filter(i => i.member_id === member.id && isOpenWork(i, stages));
      return <details key={member.id}>
        <summary>{memberLabel(member)}
          {!archived && <small>{assigned.length} clients · {work.length} open items across all periods</small>}
        </summary>
        {member.phone && <p>{member.phone}</p>}
        {!archived && <div className="ca-toolbar">
          <button onClick={() => edit({ member })}>Edit member</button>
          <button onClick={() => edit({ member, archive: true, revision: register.revision })}>Archive</button>
        </div>}
        {assigned.map(c => <button key={c.id} onClick={() => openClient(c)}>{c.name}</button>)}
        {work.map(i => <button key={i.id} onClick={() => openItem(i)}>
          {clients.find(c => c.id === i.client_id)?.name} · {i.title} · {i.status}</button>)}
      </details>;
    })}
  </section>;
}

export function MemberDialog({ editor, register, save, close, busy, error }: {
  editor: MemberEditor; register: Register; save: (change: MemberChange) => void;
  close: () => void; busy: boolean; error: string;
}) {
  const { member, archive, revision } = editor;
  const title = archive ? 'Archive ' + member?.name : member ? 'Edit team member' : 'Add team member';
  return <AccountingDialog title={title} busy={busy} close={close}>
    <form onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const read = (key: string) => String(data.get(key) || '').trim();
      if (member && archive && revision) {
        const replacement = register.team.find(m => m.id === Number(read('replacement')));
        if (read('replacement') !== 'none' && !replacement) return;
        save({ action: 'archive_member', id: member.id, revision, ...assignment(replacement) });
      } else {
        save({ action: 'member', id: member?.id, version: member?.version,
          name: read('name'), role: read('role'), email: read('email'), phone: read('phone') });
      }
    }}>
      <fieldset disabled={busy}>
        {archive ? <>
          <p>Closed work keeps its original assignment. Choose what happens to all clients and open work.</p>
          <label>Transfer assignments<select required name="replacement" defaultValue="">
            <option value="" disabled>Choose an option</option>
            <option value="none">Leave unassigned</option>
            {register.team.filter(m => !m.archived && m.id !== member?.id).map(m =>
              <option key={m.id} value={m.id}>{memberLabel(m)}</option>)}
          </select></label>
        </> : <>
          <label>Name<input required name="name" maxLength={160} defaultValue={member?.name ?? editor.name}/></label>
          <label>Role<input name="role" maxLength={80} defaultValue={member?.role}/></label>
          <label>Email<input type="email" name="email" maxLength={254} defaultValue={member?.email}/></label>
          <label>Phone<input type="tel" name="phone" maxLength={32} defaultValue={member?.phone}/></label>
          {editor.select && <small>Saving adds this person to Team even if you cancel the assignment later.</small>}
        </>}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <footer><button type="button" disabled={busy} onClick={close}>Cancel</button>
        <button className="ca-primary" disabled={busy}>{busy ? 'Saving…' : archive ? 'Archive member' : 'Save member'}</button>
      </footer>
    </form>
  </AccountingDialog>;
}
