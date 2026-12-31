import { useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';

function remembered(key: string) {
  try { return !!key && localStorage.getItem(key) === 'allow'; }
  catch { return false; }
}

export function useAttachmentPrivacy(destination: string, draft: string) {
  const { user } = useAuth();
  const key = user?.user_id ? JSON.stringify(['attachment-consent-v1', user.user_id, destination]) : '';
  const [prompt, setPrompt] = useState<{ draft: string; sending: boolean; remember: boolean }>();
  const [error, setError] = useState('');
  function open(sending: boolean) {
    setError('');
    setPrompt({ draft, sending, remember: remembered(key) });
  }
  return {
    prompt: prompt?.draft === draft ? prompt : undefined, error,
    review: () => open(false),
    request() {
      if (remembered(key)) return true;
      open(true);
      return false;
    },
    toggle: () => setPrompt(previous => previous && { ...previous, remember: !previous.remember }),
    close: () => setPrompt(undefined),
    accept() {
      if (!prompt || prompt.draft !== draft) return false;
      if (key) {
        try {
          if (prompt.remember) localStorage.setItem(key, 'allow');
          else localStorage.removeItem(key);
        } catch {
          if (prompt.remember || remembered(key)) {
            setError('Couldn’t save your preference. Check browser storage or leave Remember unchecked.');
            return false;
          }
        }
      }
      setPrompt(undefined);
      return prompt.sending;
    },
  };
}

export function AttachmentPrivacy({ privacy, group, disabled, onConfirm }: {
  privacy: ReturnType<typeof useAttachmentPrivacy>; group?: boolean; disabled: boolean; onConfirm: () => void;
}) {
  const { prompt } = privacy;
  return <Dialog open={!!prompt} onOpenChange={open => { if (!open) privacy.close(); }}>
    <DialogContent className="product-surface science-product-theme product-dialog max-h-[90dvh] w-[94vw] grid-cols-1 overflow-auto border-sp-line bg-sp-panel p-5 text-sp-ink">
      <DialogTitle className="pr-6">{group ? 'Sharing files with this group' : 'Attachment privacy'}</DialogTitle>
      <DialogDescription className="text-base leading-relaxed text-sp-ink">
        {group ? 'Sending stores the file for all current and future group members.' : 'Sending stores these files with this Sapien.'}
        {' '}Images, PDF pages and spreadsheet previews may be sent to OpenAI for visual reading.
        Content may remain in chat history and memory after a file is deleted.
      </DialogDescription>
      <label className="flex min-h-12 cursor-pointer items-center gap-3">
        <input type="checkbox" className="size-5 shrink-0" checked={!!prompt?.remember} onChange={privacy.toggle} />
        Remember my choice for this {group ? 'group' : 'Sapien'} on this device
      </label>
      {privacy.error && <p role="alert" className="text-sp-danger">{privacy.error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="min-h-12 rounded-xl px-4 font-semibold focus-visible:outline-2" onClick={privacy.close}>Cancel</button>
        <button type="button" disabled={disabled} className="min-h-12 rounded-xl bg-sp-action px-4 font-semibold text-sp-on-action focus-visible:outline-2 disabled:opacity-50"
          onClick={() => { if (privacy.accept()) onConfirm(); }}>
          {prompt?.sending ? 'Agree and send' : prompt?.remember ? 'Allow and remember' : 'Ask before sending'}
        </button>
      </div>
    </DialogContent>
  </Dialog>;
}
