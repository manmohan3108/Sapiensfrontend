import { useEffect, useRef, useState } from 'react';

import { AccountHelp, guides } from '../../platform/ToolPreparation';
import { workAccessLabel } from '../../platform/workAccess';

export type Service = { provider: string; name: string; send: boolean; receive: boolean; note: string };

const input = 'block mt-1 min-w-0 w-full rounded-lg border border-sp-line bg-sp-panel p-3 text-sp-ink focus-visible:outline-2 focus-visible:outline-sp-accent';
export type Change = (body: Record<string, unknown>) => Promise<void>;

export function AdminUsername({ initial, required = true, onChange }: {
  initial?: string | null; required?: boolean; onChange?: () => void;
}) {
  return <label className="mt-3 block font-semibold">Your colleague’s Sapiens username
    <input name="recipient" defaultValue={initial ?? ''} maxLength={150} autoCapitalize="none" spellCheck={false}
      onChange={onChange} required={required} autoComplete="off" className={input} aria-describedby="recipient-help" />
  </label>;
}

export function RequestAccess({ ownerId, name, available, busy, waiting, save, cancel }: {
  ownerId?: string; name: string; available: Service[]; busy: boolean; waiting?: boolean; save: Change; cancel?: () => void;
}) {
  const [step, setStep] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const [verified, setVerified] = useState(false);
  const [who, setWho] = useState<'self' | 'admin'>();
  const self = who === 'self';
  const invite = who === 'admin';
  function choose(person: 'self' | 'admin') {
    setWho(person);
    setVerified(false);
  }
  const [selected, setSelected] = useState<string[]>([]);
  const [profile, setProfile] = useState('teams');
  const [sending, setSending] = useState<string[]>([]);
  const chosen = available.filter(service => selected.includes(service.provider));
  const items = chosen.map(({ provider, send }) => ({
    provider, allow_send: send && sending.includes(provider) && !(provider === 'm365' && profile === 'mail'),
    ...(provider === 'm365' ? { profile } : {}),
  }));
  const steps = [
    { title: 'Which tools does ' + name + ' need?', action: 'Review permissions' },
    { title: 'What can ' + name + ' do?', action: 'Continue' },
    { title: 'Who will connect the tools?', action: self ? 'Create my checklist' : 'Create IT invitation link' },
  ];
  useEffect(() => { heading.current?.focus(); }, [step]);
  return <form onSubmit={event => {
    event.preventDefault();
    if (step < 2) {
      if (chosen.length) setStep(step + 1);
      return;
    }
    if (waiting || !who || !verified) return;
    const fields = new FormData(event.currentTarget);
    const recipient = self ? { recipient: ownerId } : { recipient_username: String(fields.get('recipient')).trim() };
    void save({ action: 'issue', ...recipient, items });
  }}>
    <h2 ref={heading} tabIndex={-1}>{steps[step].title}</h2>
    <fieldset disabled={busy} className="min-w-0">
      <div hidden={step !== 0}>
        <p>Choose tools one person can set up. If another admin handles other tools, create this checklist first, then choose Add another tool.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {available.map(({ name, provider }) => <label key={provider} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-sp-line p-3 has-checked:border-sp-accent">
            <input type="checkbox" name={provider} checked={selected.includes(provider)}
              onChange={event => {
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
      <div hidden={step !== 2}>
        <p>One person sets up access for {name}. You have seven days from creation to approve each tool.</p>
        <ul className="mb-3 space-y-1 text-sm">
          {items.map(({ provider, allow_send, profile }, index) => <li key={provider}>
            <strong>{profile ? (profile === 'work' ? 'Teams and Outlook' : profile === 'mail' ? 'Outlook' : 'Teams') : chosen[index].name}</strong>
            {' · '}{provider === 'ssh' ? 'Run commands' : allow_send ? (profile ? 'Read with sending in Teams only' : 'Read and send') : 'Read only'}
          </li>)}
        </ul>
        {chosen.length > 1 && <button className="setup-link" type="button" onClick={() => { setVerified(false); setStep(0); }}>Change tools for this admin</button>}
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend className="sr-only">Who will connect the tools?</legend>
          <label className="setup-choice">
            <input type="radio" name="setup" checked={self} onChange={() => choose('self')} />
            <span><strong className="block">I’ll connect them</strong>I have the required access.</span>
          </label>
          <label className="setup-choice">
            <input type="radio" name="setup" checked={invite} onChange={() => choose('admin')} />
            <span><strong className="block">Ask someone in IT</strong>They can set up these tools.</span>
          </label>
        </fieldset>
        {self && <p>Use your Sapiens login to open the checklist. Each tool will show which account or app to connect for {name}.</p>}
        {invite && <>
          <AdminUsername required={step === 2} onChange={() => setVerified(false)} />
          <p id="recipient-help" className="text-sm">Enter your colleague’s own Sapiens login name. They’ll connect {name}’s tools after opening the link.</p>
          <details>
            <summary className="cursor-pointer">How does my colleague find it?</summary>
            <p>Ask them to sign in to Sapiens and open My profile → Sapiens username for IT setup. If they’re new, they’ll need to create their own account first.</p>
          </details>
          <p>You’ll copy a seven-day link and send it to them privately. Only their Sapiens account can open it.</p>
        </>}
        {who && <label className="mt-3 block"><input required={step === 2} checked={verified} onChange={event => setVerified(event.target.checked)} type="checkbox" /> {invite && 'I verified my colleague’s username. '}I understand that {name} will permanently use only approved work accounts.</label>}
      </div>
      <p role="status" className="text-sm text-sp-muted">
        {step === 2 && waiting && !busy && <>{name} is finishing another task. Your choices will stay here. We’ll check again automatically.</>}
      </p>
      <div className="setup-actions">
        {step > 0 && <button type="button" onClick={() => { setVerified(false); setStep(step - 1); }}>Back</button>}
        {(step !== 2 || who) && <button type="submit" className="setup-primary" disabled={!chosen.length || (step === 2 && (waiting || (self && !ownerId)))}>
          {steps[step].action}
        </button>}
        {cancel && <button type="button" className="setup-link" onClick={cancel}>Cancel</button>}
      </div>
    </fieldset>
  </form>;
}
