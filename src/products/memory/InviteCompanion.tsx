import { useState, type FormEvent } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { UserPlus, X } from 'lucide-react';
import { useNavigate } from 'react-router';
import { apiClient } from '../../app/core/api/apiClient';
import { useAuth } from '../../app/contexts/AuthContext';
import { useSapiensStore } from '../../app/core/state/sapiensStore';

export function InviteCompanion({ id, name }: { id: string; name: string }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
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
      navigate('/memory/groups/' + id, { replace: true, state: { inviteCode: data.code } });
    } catch (reason) {
      const failure = reason as { message?: string; status?: number };
      setError(failure.status === 400 && failure.message ? failure.message :
        'Could not confirm sharing. Check Shared companions before trying again.');
    } finally { setBusy(false); }
  }
  return <Dialog.Root open={open} onOpenChange={value => { if (!busy) { setOpen(value); setError(''); } }}>
    <Dialog.Trigger className="companion-invite"><UserPlus size={17} aria-hidden="true" />Invite</Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="app-nav-scrim" />
      <Dialog.Content className="app-menu-dialog product-surface science-product-theme companion-contact companion-share">
        <Dialog.Title>Invite people to {name}</Dialog.Title>
        <Dialog.Description>This moves {name} to Shared companions permanently. You stay the group owner. Anyone who joins can read all past and future chats, files and memories, including personal details.</Dialog.Description>
        <Dialog.Close className="app-dialog-close" disabled={busy} aria-label="Cancel"><X size={20} /></Dialog.Close>
        <form onSubmit={share}>
          <label>Your name in the group<input required name="display_name" maxLength={80} defaultValue={user?.profile?.preferred_name || user?.profile?.first_name || ''} /></label>
          <small>Group chat will be active. External tools and scheduled follow-ups will be off.</small>
          <label className="companion-consent"><input type="checkbox" name="confirm" required />I agree to share the full history.</label>
          {error && <p role="alert">{error}</p>}
          <button type="submit" disabled={busy}>{busy ? 'Sharing…' : 'Share and create invite code'}</button>
        </form>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
