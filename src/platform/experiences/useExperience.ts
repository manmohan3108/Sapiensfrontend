import { useCallback, useEffect, useRef, useState } from 'react';
import { experienceService } from './service';
import type { SapienExperience } from './types';

export function useExperience(sapienId: string) {
  const [data, setData] = useState<SapienExperience | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const controller = useRef<AbortController | null>(null);
  const saving = useRef(false);
  useEffect(() => {
    const request = new AbortController();
    controller.current = request;
    setData(null); setError(''); setBusy(false); saving.current = false;
    experienceService.read(sapienId, request.signal).then(result => {
      if (!request.signal.aborted) setData(result);
    }).catch(caught => {
      if (!request.signal.aborted) setError(caught instanceof Error ? caught.message : 'Unable to load setup.');
    });
    return () => request.abort();
  }, [sapienId, attempt]);
  const save = useCallback(async (product: string, version: number, steps: string[]) => {
    const request = controller.current;
    if (!data || error || !request || request.signal.aborted || saving.current) return null;
    saving.current = true; setBusy(true);
    try {
      const result = await experienceService.save(sapienId, data, product, version, steps, request.signal);
      if (request.signal.aborted) return null;
      setData(result);
      return result;
    } catch (caught) {
      if (!request.signal.aborted) setError(caught instanceof Error ? caught.message : 'Unable to save setup.');
      return null;
    } finally {
      if (!request.signal.aborted) { saving.current = false; setBusy(false); }
    }
  }, [sapienId, data, error]);
  return { data, error, busy, save, reload: () => setAttempt(value => value + 1) };
}
