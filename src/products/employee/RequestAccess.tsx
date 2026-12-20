import { useEffect, useRef, useState } from 'react';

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

export function RequestAccess({ ownerId, name, available, busy, save, cancel }: {
  ownerId?: string; name: string; available: Service[]; busy: boolean; save: Change; cancel?: () => void;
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
  const chosen = available.filter(service => selected.includes(service.provider));
  const steps = [
    { title: 'Which tools does ' + name + ' need?', action: 'Review permissions' },
    { title: 'What permissions should ' + name + ' have?', action: 'Choose who connects' },
    { title: 'Who will connect the tools?', action: self ? 'Create my checklist' : 'Create IT invitation link' },
  ];
  useEffect(() => { heading.current?.focus(); }, [step]);
  return <form onSubmit={event => {
    event.preventDefault();
    if (step < 2) {
      if (chosen.length) setStep(step + 1);
      return;
    }
    if (!who || !verified) return;
    const fields = new FormData(event.currentTarget);
    const items = chosen.map(({ provider, send }) => ({
      provider, allow_send: send && fields.has('send-' + provider), ...(provider === 'm365' ? { profile } : {}),
    }));
    const recipient = self ? { recipient: ownerId } : { recipient_username: String(fields.get('recipient')).trim() };
    void save({ action: 'issue', ...recipient, items });
  }}>
    <h2 ref={heading} tabIndex={-1}>{steps[step].title}</h2>
    <fieldset disabled={busy} className="min-w-0">
      <div hidden={step !== 0}>
        <p>Select the tools your teammate needs. You or a colleague in IT will connect them later.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {available.map(({ name, provider }) => <label key={provider} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-sp-line p-3 has-checked:border-sp-accent">
            <input type="checkbox" name={provider} checked={selected.includes(provider)}
              onChange={event => setSelected(event.target.checked ? [...selected, provider] : selected.filter(id => id !== provider))} />{provider === 'm365' ? 'Microsoft 365 (Teams, Outlook)' : name}</label>)}
        </div>
      </div>
      <div hidden={step !== 1}>
        <p>Your company provides the work accounts, such as atlas@example.com for Atlas. Sapiens won’t create them automatically.</p>
        {chosen.some(service => service.provider === 'm365') && <label className="block">Microsoft 365 access
          <select className={input} name="profile" value={profile} onChange={event => setProfile(event.target.value)}>
            <option value="teams">Teams chats</option><option value="mail">Outlook mail</option><option value="work">Teams and Outlook</option>
          </select>
        </label>}
        {chosen.map(service => <div className="mt-3 border-t border-sp-line pt-1" key={service.provider}>
          <p className="text-sm"><strong>{service.name}</strong> · {service.note || 'Use a dedicated work account.'}</p>
          {service.send && !(service.provider === 'm365' && profile === 'mail') &&
            <label className="block"><input type="checkbox" name={'send-' + service.provider} /> Allow sending through {service.provider === 'm365' ? 'Teams' : service.name}</label>}
        </div>)}
      </div>
      <div hidden={step !== 2}>
        <p>Choose who can set up {chosen.map(service => service.name).join(', ')} for {name}. You’ll approve each connection.</p>
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend className="sr-only">Who will connect the tools?</legend>
          <label className="setup-choice">
            <input type="radio" name="setup" checked={self} onChange={() => choose('self')} />
            <span><strong className="block">I’ll connect them</strong>I manage these company accounts.</span>
          </label>
          <label className="setup-choice">
            <input type="radio" name="setup" checked={invite} onChange={() => choose('admin')} />
            <span><strong className="block">Ask someone in IT</strong>They manage our company accounts.</span>
          </label>
        </fieldset>
        {self && <p>Open the checklist with your Sapiens login. When a tool asks you to sign in, use the work account created for {name}. You have seven days to finish and approve access.</p>}
        {invite && <>
          <AdminUsername required={step === 2} onChange={() => setVerified(false)} />
          <p id="recipient-help" className="text-sm">Enter the person’s own Sapiens sign-in name. For example, if Ravi in IT signs in as <strong>ravi.it</strong>, enter <strong>ravi.it</strong>.</p>
          <details>
            <summary className="cursor-pointer">How does my colleague find it?</summary>
            <p>Ask them to sign in to Sapiens and open My profile → Sapiens username for IT setup. If they’re new, they’ll need to create their own account first.</p>
          </details>
          <p>You’ll copy a seven-day link and send it to them privately. Only their Sapiens account can open it.</p>
        </>}
        {who && <label className="mt-3 block"><input required={step === 2} checked={verified} onChange={event => setVerified(event.target.checked)} type="checkbox" /> {invite && 'I verified my colleague’s username. '}I understand that {name} will permanently use only approved work accounts.</label>}
      </div>
      <div className="setup-actions">
        {step > 0 && <button type="button" onClick={() => { setVerified(false); setStep(step - 1); }}>Back</button>}
        {(step !== 2 || who) && <button type="submit" className="setup-primary" disabled={!chosen.length || (step === 2 && self && !ownerId)}>
          {steps[step].action}
        </button>}
        {cancel && <button type="button" className="setup-link" onClick={cancel}>Cancel</button>}
      </div>
    </fieldset>
  </form>;
}
