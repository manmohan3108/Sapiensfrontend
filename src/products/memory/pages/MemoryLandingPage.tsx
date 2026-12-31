import { directoryPath } from '../../registry';
import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { apiClient } from '../../../app/core/api/apiClient';
import { sapiensService } from '../../../app/core/services/sapiensService';
import { useSapiensStore } from '../../../app/core/state/sapiensStore';
import { SapiensPresence } from '../../../app/components/customer/SapiensPresence';
import { memory } from '../manifest';
import '../../../styles/science-product-theme.css';
import '../../../styles/companion.css';

type Entry = { sapien_id: number | null; choose?: boolean; member_chat?: boolean };

async function resolveEntry(signal: AbortSignal) {
  const options = { signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]) };
  const { data } = await apiClient.get<Entry>('/companion', options);
  return data;
}

export function MemoryLandingPage() {
  const navigate = useNavigate();
  const [state, setState] = useState<'opening' | 'choose' | 'error'>('opening');
  useEffect(() => {
    if (state !== 'opening') return;
    const controller = new AbortController();
    const { signal } = controller;
    async function open() {
      const entry = await resolveEntry(signal);
      if (signal.aborted) return;
      if (entry.member_chat && entry.sapien_id) { navigate("/companion/groups/" + entry.sapien_id, { replace: true }); return; }
      if (entry.choose) { setState('choose'); return; }
      if (entry.sapien_id === null && entry.choose === false) {
        navigate(directoryPath(memory) + "?create=1", { replace: true });
        return;
      }
      if (!entry.sapien_id || !Number.isSafeInteger(entry.sapien_id)) throw new Error('Invalid Companion');
      const selected = await sapiensService.verifyAccess(String(entry.sapien_id));
      if (signal.aborted) return;
      const store = useSapiensStore.getState();
      if (store.currentSapiens?.id !== selected.id) store.setCurrentSapiens(selected, true);
      navigate(memory.destination, { replace: true, state: { companionId: selected.id } });
    }
    void open().catch(() => { if (!signal.aborted) setState('error'); });
    return () => controller.abort();
  }, [navigate, state]);

  if (state === 'choose') return <Navigate replace to={directoryPath(memory)} />;
  return <main className="product-surface science-product-theme companion-opening">
    <SapiensPresence tone="orange" size={48} />
    {state === 'error' ? <>
      <p role="alert">Couldn’t open your companion.</p>
      <button onClick={() => setState('opening')}>Try again</button>
      <Link to={directoryPath(memory)}>Choose a companion</Link>
    </> : <p role="status">Opening your companion…</p>}
  </main>;
}
