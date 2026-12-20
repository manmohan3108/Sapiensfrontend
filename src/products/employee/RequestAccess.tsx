import { useEffect, useRef, useState } from 'react';

export type Service = { provider: string; name: string; send: boolean; receive: boolean; note: string };

const input = 'block mt-1 min-w-0 w-full rounded-lg border border-sp-line bg-sp-panel p-3 text-sp-ink focus-visible:outline-2 focus-visible:outline-sp-accent';
export type Change = (body: Record<string, unknown>) => Promise<void>;

export function AdminUsername({ initial, required = true, onChange }: {
  initial?: string | null; required?: boolean; onChange?: () => void;
}) {
  return <label className="mt-3 block font-semibold">IT admin’s Sapiens username
    <input name="recipient" defaultValue={initial ?? ''} maxLength={150} autoCapitalize="none" spellCheck={false}
      onChange={onChange} required={required} autoComplete="off" className={input} aria-describedby="recipient-help" />
  </label>;
}

export function RequestAccess({ ownerId, name, available, busy, save, cancel }: {
  ownerId?: string; name: string; available: Service[]; busy: boolean; save: Change; cancel?: () => void;
}) {
  const [step, setStep] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const [self, setSelf] = useState(false);
  const [verified, setVerified] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [profile, setProfile] = useState('teams');
  const chosen = available.filter(service => selected.includes(service.provider));
  const steps = [
    { title: 'Which tools does ' + name + ' need?', action: 'Review permissions' },
    { title: 'What access should ' + name + ' have?', action: 'Choose who connects' },
    { title: 'Who will connect the tools?', action: self ? 'Create my checklist' : 'Create IT invitation link' },
  ];
  useEffect(() => { heading.current?.focus(); }, [step]);
  return <form onSubmit={event => {
    event.preventDefault();
    if (step < 2) {
      if (chosen.length) setStep(step + 1);
      return;
    }
    const fields = new FormData(event.currentTarget);
    const items = chosen.map(({ provider, send }) => ({
      provider, allow_send: send && fields.has('send-' + provider), ...(provider === 'm365' ? { profile } : {}),
    }));
    const recipient = self ? { recipient: ownerId } : { recipient_username: String(fields.get('recipient')).trim() };
    void save({ action: 'issue', ...recipient, items });
  }}>
    <h2 ref={heading} tabIndex={-1}>{steps[step].title} <span className="text-sm text-sp-muted">({step + 1} of {steps.length})</span></h2>
    <fieldset disabled={busy} className="min-w-0">
      <div hidden={step !== 0}>
        <p>Choose one or more. You’ll review permissions before connecting anything.</p>
        <div className="grid gap-2 sm:grid-cols-3">
          {available.map(({ name, provider }) => <label key={provider} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-sp-line p-3 has-checked:border-sp-accent">
            <input type="checkbox" name={provider} checked={selected.includes(provider)}
              onChange={event => setSelected(event.target.checked ? [...selected, provider] : selected.filter(id => id !== provider))} />{name}</label>)}
        </div>
      </div>
      <div hidden={step !== 1}>
        <p>You or IT will set up the accounts or apps below. Sending is optional where available.</p>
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
        <p>{chosen.map(service => service.name).join(' · ')}</p>
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend className="sr-only">Who will connect the tools?</legend>
          <label className="setup-choice"><input type="radio" name="setup" checked={!self} onChange={() => { setVerified(false); setSelf(false); }} /> My IT admin</label>
          <label className="setup-choice"><input type="radio" name="setup" checked={self} onChange={() => { setVerified(false); setSelf(true); }} /> I’ll connect them</label>
        </fieldset>
        {self ? <p>Open the checklist with your Sapiens login. Use {name}’s work login, such as atlas@example.com, when connecting tools. You’ll have seven days.</p> : <>
          <AdminUsername required={step === 2} onChange={() => setVerified(false)} />
          <p id="recipient-help" className="text-sm">Ask your admin to copy their Sapiens username from My profile. If they’re new, they’ll need to register first. You’ll share a seven-day link privately.</p>
        </>}
        <label className="block"><input required={step === 2} checked={verified} onChange={event => setVerified(event.target.checked)} type="checkbox" /> {!self && 'I verified the admin’s username. '}I understand {name} will permanently use only approved work accounts.</label>
      </div>
      <div className="setup-actions">
        {step > 0 && <button type="button" onClick={() => { setVerified(false); setStep(step - 1); }}>Back</button>}
        <button type="submit" className="setup-primary" disabled={!chosen.length || (step === 2 && self && !ownerId)}>
          {steps[step].action}
        </button>
        {cancel && <button type="button" className="setup-link" onClick={cancel}>Cancel</button>}
      </div>
    </fieldset>
  </form>;
}
