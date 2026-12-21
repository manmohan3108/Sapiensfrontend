import { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { apiClient } from '../../app/core/api/apiClient';

type Contact = { number: string };
const endpoint = '/companion/contact';

export function WhatsAppNumber({ onClose }: { onClose: () => void }) {
  const [saved, setSaved] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    apiClient.get<Contact>(endpoint, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]) })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setSaved(data.number);
        setDraft(data.number);
      }).catch(() => {
        if (!controller.signal.aborted) setError('Couldn’t load your number.');
      });
    return () => controller.abort();
  }, [attempt]);

  async function save(remove = false) {
    if (busy || saved === null) return;
    const number = remove ? '' : draft.replace(/[\s().-]/g, '');
    setStatus('');
    if (!remove && !/^\+[1-9][0-9]{6,14}$/.test(number)) {
      setError('Start with + and your country code. Use 7 to 15 digits.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { data } = await apiClient.post<Contact>(endpoint, { number }, { signal: AbortSignal.timeout(15000) });
      setSaved(data.number);
      setDraft(data.number);
      setStatus(remove ? 'Number removed.' : 'Number saved for later linking.');
    } catch {
      setError('Couldn’t confirm the change. Reopen WhatsApp settings to check.');
    } finally { setBusy(false); }
  }

  return <Dialog.Root open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="app-nav-scrim" />
      <Dialog.Content className="app-menu-dialog product-surface science-product-theme companion-contact"
        onCloseAutoFocus={event => { event.preventDefault(); document.querySelector<HTMLButtonElement>('.app-menu-button')?.focus(); }}>
        <Dialog.Title>WhatsApp number</Dialog.Title>
        <Dialog.Description>Optional. Save your number to your account for later linking. WhatsApp stays disconnected and no messages will be sent.</Dialog.Description>
        <Dialog.Close disabled={busy} className="app-dialog-close" aria-label="Close WhatsApp settings"><X size={20} aria-hidden="true" /></Dialog.Close>
        {saved === null ? error ? <button onClick={() => setAttempt(value => value + 1)}>Try again</button>
          : <p role="status">Loading…</p> :
          <form onSubmit={event => { event.preventDefault(); void save(); }}>
            <label htmlFor="companion-phone">Number with country code</label>
            <input id="companion-phone" name="tel" type="tel" autoComplete="tel" dir="ltr" maxLength={32}
              placeholder="+ country code and number" disabled={busy} value={draft} aria-describedby="phone-feedback"
              onChange={event => { setDraft(event.target.value); setError(''); setStatus(''); }} />
            <button type="submit" disabled={busy || draft === saved}>{busy ? 'Saving…' : 'Save number'}</button>
            {saved && <button type="button" disabled={busy} onClick={() => void save(true)}>Remove number</button>}
          </form>}
        <div id="phone-feedback">{error && <p role="alert">{error}</p>}<p role="status">{status}</p></div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
