import { useState, type FormEvent } from 'react';
import { Plus, X } from 'lucide-react';
import { AccountingDialog } from './EntryDialog';
import { profileFields, type AddMember, type Member, type Change, type Client, type ClientInput, type ReviewSeed, type Service } from './register';
import { assignment, MemberPicker } from './MemberPicker';

const empty: ClientInput = {
  name: '', phone: '', email: '', member_id: null, metadata: {}, assigned_to: '', contact_person: '', services: [], bank_accounts: [],
};
export const serviceNames: Record<Service, string> = { bookkeeping: 'Bookkeeping', gst: 'GST' };

function OptionalFields({ value, change }: { value: ClientInput; change: (patch: Partial<ClientInput>) => void }) {
  const accounts = value.bank_accounts;
  const services = value.services;
  return <>
    <div className="review-grid">
      <label>Contact person<input maxLength={160} value={value.contact_person} autoComplete="name"
        onChange={e => change({ contact_person: e.target.value })} /></label>
      <label>Contact email<input type="email" maxLength={254} value={value.email} autoComplete="email"
        onChange={e => change({ email: e.target.value })} /></label>
      <label>Phone<input type="tel" maxLength={32} value={value.phone} autoComplete="tel"
        onChange={e => change({ phone: e.target.value })} /></label>
    </div>
    <details>
      <summary>Business, tax and billing details</summary>
      <div className="review-grid">{profileFields.map(([key, label, limit]) =>
        <label key={key}>{label}<input type={key === 'whatsapp' ? 'tel' : 'text'} maxLength={limit}
          value={value.metadata?.[key] ?? ''} onChange={e => change({ metadata: { ...value.metadata, [key]: e.target.value } })}/></label>
      )}</div>
    </details>
    <fieldset className="review-services"><legend>Services</legend>
      {(Object.keys(serviceNames) as Service[]).map(code => <label key={code}>
        <input type="checkbox" checked={services.includes(code)}
          onChange={e => change({ services: e.target.checked ? [...services, code] : services.filter(s => s !== code) })} />
        {serviceNames[code]}</label>)}
    </fieldset>
    {accounts.map((account, index) => {
      const update = (patch: Partial<typeof account>) => change({
        bank_accounts: accounts.map((a, i) => i === index ? { ...a, ...patch } : a),
      });
      return <div className="review-account" key={index}>
        <label>Bank label<input required maxLength={80} value={account.bank} placeholder="HDFC"
          onChange={e => update({ bank: e.target.value })} /></label>
        <label>Last 4 digits<input required inputMode="numeric" pattern="[0-9]{4}" maxLength={4}
          autoComplete="off" value={account.last4} onChange={e => update({ last4: e.target.value })} /></label>
        <button type="button" aria-label={'Remove account ' + (index + 1)}
          onClick={() => change({ bank_accounts: accounts.filter((_, i) => i !== index) })}><X size={16}/></button>
      </div>;
    })}
    {accounts.length < 8 && <button type="button" onClick={() => change({ bank_accounts: [...accounts, { bank: '', last4: '' }] })}>
      <Plus size={16}/> Add bank account</button>}
  </>;
}

export function ClientReview({ seed, clients, team, add, busy, error, save, close, choose, refresh }: {
  seed: ReviewSeed; clients: Client[]; team: Member[]; add: AddMember; busy: boolean; error: string;
  save: (change: Change) => void; close: () => void;
  choose: (client: Client) => void; refresh?: () => void;
}) {
  const { client } = seed;
  const [fields, setFields] = useState<ClientInput>(() => ({
    ...empty, ...client, member_version: team.find(m => m.id === client?.member_id)?.version, ...seed.fields,
  }));
  const duplicate = clients.find(c => c.id !== client?.id && c.name.toLowerCase() === fields.name.trim().toLowerCase());
  const current = client && clients.find(c => c.id === client.id);
  const stale = client && current?.version !== client.version;

  const saved = duplicate || current;
  function reviewSaved(record: Client) {
    if (window.confirm('Discard your unsaved changes and review the saved details for ' + record.name + '?')) {
      choose(record);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || duplicate || stale || refresh) return;
    save(client ? { ...fields, id: client.id, version: client.version, action: 'update_client' }
      : { ...fields, action: 'client' });
  }

  return <AccountingDialog title={client ? 'Edit client' : 'Add client'} className="client-review" busy={busy} close={close}>
    <form onSubmit={submit} onKeyDown={event => {
      if (event.key === 'Enter' && event.target instanceof HTMLInputElement) event.preventDefault();
    }}>
      <div className="review-scroll">
        <fieldset disabled={busy}>
          <label>Client or business name<input required maxLength={160} value={fields.name} autoComplete="organization"
            onChange={e => setFields({ ...fields, name: e.target.value })} /></label>
          <MemberPicker team={team} value={fields.member_id} legacy={fields.assigned_to} add={add}
            change={member => setFields(current => ({ ...current, ...assignment(member), assigned_to: '' }))}/>
          <details open={!!client || !!seed.fields}>
            <summary>More details (optional)</summary>
            <OptionalFields value={fields} change={patch => setFields({ ...fields, ...patch })}/>
          </details>
        </fieldset>
      </div>
      {duplicate || stale ? <p role="alert">
        {duplicate ? 'A client with this name already exists.' : 'Client details changed. Review the latest version.'}
        {saved && <button type="button" disabled={busy} onClick={() => reviewSaved(saved)}>
          Review saved details</button>}
      </p> : error && <p role="alert">{error}</p>}
      <footer>
        <button type="button" disabled={busy} onClick={close}>Cancel</button>
        {refresh ? <button type="button" disabled={busy} onClick={refresh}>Refresh register</button> :
          <button className="ca-primary" type="submit" disabled={busy || !!duplicate || stale}>
            {busy ? 'Saving…' : 'Save client'}</button>}
      </footer>
    </form>
  </AccountingDialog>;
}
