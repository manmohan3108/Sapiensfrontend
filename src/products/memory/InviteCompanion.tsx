import { useState, type FormEvent } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Share2, X } from 'lucide-react';
import { useNavigate } from 'react-router';
import { apiClient } from '../../app/core/api/apiClient';
import { useAuth } from '../../app/contexts/AuthContext';
import { useSapiensStore } from '../../app/core/state/sapiensStore';

interface InviteCompanionProps {
  id: string;
  name: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function InviteCompanion({ id, name, open, onOpenChange }: InviteCompanionProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function share(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const { data } = await apiClient.post<{ id: number; code: string }>('/companion/groups/' + id + '/share', {
        display_name: fields.get('display_name'), share_history: fields.has('confirm'),
      });
      const store = useSapiensStore.getState();
      if (store.currentSapiens?.id !== id || String(data.id) !== id) return;
      navigate('/companion/groups/' + id, { replace: true, state: { inviteCode: data.code } });
    } catch (reason) {
      const failure = reason as { message?: string; status?: number };
      setError(failure.status === 400 && failure.message ? failure.message :
        'Could not confirm sharing. Check your companions before trying again.');
    } finally { setBusy(false); }
  }
  return <Dialog.Root open={open} onOpenChange={value => { if (!busy) { onOpenChange(value); setError(''); } }}>
    <Dialog.Trigger className="companion-invite"><Share2 size={17} aria-hidden="true" /><span>Share<span className="invite-context"> companion</span></span></Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="app-nav-scrim" />
      <Dialog.Content className="app-menu-dialog product-surface science-product-theme companion-contact companion-share">
        <Dialog.Title>Share {name}?</Dialog.Title>
        <Dialog.Description>You’ll switch to a group chat and get a private link. Nothing is sent automatically. The first person to join within 24 hours can read all past and future chats, files and memories.</Dialog.Description>
        <Dialog.Close className="app-dialog-close" disabled={busy} aria-label="Cancel"><X size={20} /></Dialog.Close>
        <form onSubmit={share}>
          <label>Your name in the group<input required name="display_name" maxLength={80} defaultValue={user?.profile?.preferred_name || user?.profile?.first_name || ''} /></label>
          <small>You stay the owner. Replies may reveal profile details. With guests, {name} can use public tools and fresh browser sessions but loses access to saved accounts.</small>
          <label className="companion-consent"><input type="checkbox" name="confirm" required />I agree to share the full history.</label>
          {error && <p role="alert">{error}</p>}
          <button type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create invitation'}</button>
        </form>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
