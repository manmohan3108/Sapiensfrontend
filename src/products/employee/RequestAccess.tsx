import { useEffect, useRef, useState } from 'react';

import { AccountHelp, guides } from '../../platform/ToolPreparation';
import { workAccessLabel } from '../../platform/workAccess';

export type Service = { provider: string; name: string; send: boolean; receive: boolean; note: string };

const input = 'block mt-1 min-w-0 w-full rounded-lg border border-sp-line bg-sp-panel p-3 text-sp-ink focus-visible:outline-2 focus-visible:outline-sp-accent';
export type Change = (body: Record<string, unknown>) => Promise<void>;

export function WorkEmail({ label, value, onChange, suggestions }: {
  label: string; value?: string; onChange?: (email: string) => void; suggestions?: string;
}) {
  return <label className="block text-sm font-medium">{label}
    <input name="email" type="email" required maxLength={254} autoCapitalize="none" spellCheck={false}
      list={suggestions} placeholder="ravi@company.example" autoComplete="off" className={input}
      value={value} onChange={onChange && (event => onChange(event.target.value))} />
  </label>;
}

export function RequestAccess({ emailEnabled, name, available, busy, waiting, save, cancel }: {
  emailEnabled: boolean; name: string; available: Service[]; busy: boolean; waiting?: boolean; save: Change; cancel?: () => void;
}) {
  const [step, setStep] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const [verified, setVerified] = useState(false);
  const [who, setWho] = useState<'self' | 'admin' | 'link' | 'split'>();
  const [email, setEmail] = useState('');
  const [assignees, setAssignees] = useState<Record<string, { method: string; email: string }>>({});
  const [selected, setSelected] = useState<string[]>([]);
  const [profile, setProfile] = useState('teams');
  const [sending, setSending] = useState<string[]>([]);
  const chosen = available.filter(service => selected.includes(service.provider));
  function assignedTo(provider: string) {
    const method = who === 'split' ? assignees[provider]?.method : who;
    if (method === 'self' || method === 'link') return method;
    const value = who === 'split' ? assignees[provider]?.email : email;
    return value?.includes('@') ? value.trim().toLowerCase() : '';
  }
  const items = chosen.map(({ provider, send }) => ({
    provider, assign_to: assignedTo(provider),
    allow_send: send && sending.includes(provider) && !(provider === 'm365' && profile === 'mail'),
    ...(provider === 'm365' ? { profile } : {}),
  }));
  const names = items.map((item, index) => item.profile === 'work' ? 'Teams and Outlook'
    : item.profile === 'mail' ? 'Outlook' : item.profile === 'teams' ? 'Teams' : chosen[index].name);
  const emails = [...new Set(items.map(item => item.assign_to).filter(value => value.includes('@')))];
  const assigned = Boolean(who && items.length && items.every(item => item.assign_to));
  const linkCount = who === 'link' ? 1 : items.filter(item => item.assign_to === 'link').length;
  const action = linkCount && emails.length ? 'Create links and send email'
    : linkCount ? (linkCount === 1 ? 'Create setup link' : 'Create ' + linkCount + ' setup links')
    : emails.length ? (emails.length === 1 ? 'Send invitation' : 'Send ' + emails.length + ' invitations') : 'Start setup';
  const steps = [
    { title: 'Which tools does ' + name + ' need?', action: 'Review permissions' },
    { title: 'What can ' + name + ' do?', action: 'Continue' },
    { title: 'Who will set up ' + (names.length === 1 ? names[0] : 'these tools') + '?',
      action },
  ];
  useEffect(() => { heading.current?.focus(); }, [step]);
  return <form onSubmit={event => {
    event.preventDefault();
    if (step < 2) {
      if (chosen.length) setStep(step + 1);
      return;
    }
    if (waiting || !assigned || !verified || (emails.length && !emailEnabled)) return;
    void save({ action: 'issue', items, separate_links: who === 'split' });
  }}>
    <h2 ref={heading} tabIndex={-1}>{steps[step].title}</h2>
    <fieldset disabled={busy} className="min-w-0">
      <div hidden={step !== 0}>
        <p>Choose the tools {name} needs. You can split setup between people later.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {available.map(({ name, provider }) => <label key={provider} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-sp-line p-3 has-checked:border-sp-accent">
            <input type="checkbox" name={provider} checked={selected.includes(provider)}
              onChange={event => {
                setWho(undefined);
                setAssignees({});
                setSelected(event.target.checked ? [...selected, provider] : selected.filter(id => id !== provider));
                if (!event.target.checked) setSending(sending.filter(id => id !== provider));
              }} />
            <span>{provider === 'm365' ? 'Microsoft 365 (Teams, Outlook)' : name}
              <span className="block text-sm text-sp-muted">{guides[provider]?.benefit} · {guides[provider]?.role}</span>
            </span></label>)}
        </div>
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer">Missing a tool?</summary>
          <p>Tell your Sapiens admin the tool and company domain, tenant, GitHub owner, Slack workspace ID or site URL. For SSH include the host, port and restricted user. For Work Browser include the expected account ID and allowed pages. Never send credentials.</p>
        </details>
      </div>
      <div hidden={step !== 1}>
        <p className="text-sm text-sp-muted">You’ll choose who sets this up next. {name} gets access only after you approve it.</p>
        {chosen.map(service => <div className="mt-3 border-t border-sp-line pt-3" key={service.provider}>
          <h3 className="font-semibold">{service.provider === 'm365' ? 'Microsoft 365' : service.name}</h3>
          {service.provider === 'm365' && <label className="block text-sm">What should {name} read?
            <select className={input} name="profile" value={profile} onChange={event => {
              setProfile(event.target.value);
              if (event.target.value === 'mail') setSending(sending.filter(id => id !== 'm365'));
            }}>
              <option value="teams">Teams chats</option><option value="mail">Outlook mail</option><option value="work">Teams and Outlook</option>
            </select>
          </label>}
          <p className="mt-1 text-sm">{guides[service.provider] ? workAccessLabel({ provider: service.provider, profile, allow_send: false }) : service.note}</p>
          {service.send && !(service.provider === 'm365' && profile === 'mail') &&
            <label className="block"><input type="checkbox" checked={sending.includes(service.provider)}
              onChange={event => setSending(event.target.checked ? [...sending, service.provider] : sending.filter(id => id !== service.provider))} /> Allow {name} to {service.provider === 'gmail' ? 'send email from this mailbox' : service.provider === 'slack' ? 'send messages as the Slack bot' : 'send Teams messages'}</label>}
          <AccountHelp name={name} provider={service.provider} />
        </div>)}
      </div>
      {step === 2 && <div className="space-y-3" onChange={event => {
        if ((event.target as HTMLInputElement).name !== 'confirmed') setVerified(false);
      }}>
        <ul className="space-y-1 text-sm">
          {items.map(({ provider, allow_send, profile, assign_to }, index) => <li key={provider} className="break-words">
            <strong>{names[index]}</strong> · {provider === 'ssh' ? 'Run commands' : allow_send
              ? (profile === 'work' ? 'Read both, send in Teams' : 'Read and send') : 'Read only'}
            {assigned && <> · {assign_to === 'self' ? 'You' : assign_to === 'link' ? 'Private link' : assign_to}</>}
          </li>)}
        </ul>
        <fieldset className="grid gap-2">
          <legend className="sr-only">Who sets up the selected tools?</legend>
          <label className="setup-choice">
            <input type="radio" name="setup" checked={who === 'self'} onChange={() => setWho('self')} />
            I’ll set up {items.length === 1 ? names[0] : 'all ' + items.length + ' tools'}
          </label>
          <label className="setup-choice">
            <input type="radio" name="setup" checked={who === 'link'} onChange={() => setWho('link')} />
            Share one private setup link for {items.length === 1 ? names[0] : 'all ' + items.length + ' tools'}
          </label>
          {emailEnabled &&
            <label className="setup-choice">
              <input type="radio" name="setup" checked={who === 'admin'} onChange={() => setWho('admin')} />
              Email one colleague to set up {items.length === 1 ? names[0] : 'all ' + items.length + ' tools'}
            </label>}
            {items.length > 1 && <label className="setup-choice">
              <input type="radio" name="setup" checked={who === 'split'} onChange={() => setWho('split')} />
              Choose separately for each tool
            </label>}
        </fieldset>
        {who === 'admin' && <WorkEmail label="Colleague’s work email" value={email} onChange={setEmail} />}
        {who === 'split' && <>
          <datalist id="setup-emails">{emails.map(address => <option key={address} value={address} />)}</datalist>
          {items.map(({ provider }, index) => {
            const value = assignees[provider] ?? { method: '', email: '' };
            const assign = (method: string, email = '') => setAssignees({ ...assignees, [provider]: { method, email } });
            return <div key={provider} className="space-y-2">
              <label className="block font-semibold">{names[index]}
                <select className={input} required value={value.method} onChange={event => assign(event.target.value)}>
                  <option value="" disabled>Choose who sets this up</option>
                  <option value="self">I’ll do it</option>
                  <option value="link">Share a private link for this tool</option>
                  {emailEnabled && <option value="email">Email a colleague</option>}
                </select>
              </label>
              {value.method === 'email' && <WorkEmail label={'Work email for the person setting up ' + names[index]}
                suggestions="setup-emails" value={value.email} onChange={next => assign('email', next)} />}
            </div>;
          })}
        </>}
        {linkCount > 0 && <p className="text-sm">{linkCount > 1 ? 'You’ll get a separate link for each tool you marked.' : 'Send the link privately to one colleague.'} They sign in or register and request access. You confirm their identity before they see the checklist.</p>}
        {(who === 'admin' || emails.length > 0) && <p className="text-sm">Use each colleague’s own work inbox. They can register when invited. We’ll email one checklist per person. {name}’s work accounts come later.</p>}
        {assigned && <>
          <p className="text-sm">You have seven days to finish setup and approve each tool. {items.some(item => item.assign_to === 'self') && 'Your checklist opens here.'}</p>
          <label className="block text-sm"><input name="confirmed" required checked={verified} onChange={event => setVerified(event.target.checked)} type="checkbox" /> I understand that {name} will permanently use only approved work accounts{emails.length > 0 && ', even if an email fails'}.</label>
        </>}
      </div>}
      <p role="status" className="text-sm text-sp-muted">
        {step === 2 && waiting && !busy && <>{name} is finishing another task. Your choices will stay here. We’ll check again automatically.</>}
      </p>
      <div className="setup-actions">
        {step > 0 && <button type="button" onClick={() => { setVerified(false); setStep(step - 1); }}>Back</button>}
        {(step !== 2 || assigned) && <button type="submit" className="setup-primary" disabled={!chosen.length || (step === 2 && (waiting || !assigned || !verified))}>
          {steps[step].action}
        </button>}
        {cancel && <button type="button" className="setup-link" onClick={cancel}>Cancel</button>}
      </div>
    </fieldset>
  </form>;
}
