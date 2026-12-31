import { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { apiClient } from '../../core/api/apiClient';
import { Button } from '../ui/button';
import { Input } from '../ui/input';

export type FeatureOverrides = Record<string, boolean>;
interface Feature {
  id: string; group: string; label: string; description: string;
  required: boolean; requires: string[]; conflicts?: string[]; default_enabled: boolean;
}
interface Catalog {
  groups: { id: string; label: string }[];
  features: Feature[]; overrides: FeatureOverrides;
}
const errorText = (error: unknown) => (error as { message?: string })?.message || 'Could not load features. Please try again.';

function FeatureGroups({ catalog, value, onChange, disabled = false }: {
  catalog: Catalog; value: FeatureOverrides; onChange: (next: FeatureOverrides) => void; disabled?: boolean;
}) {
  const [query, setQuery] = useState('');
  const labels = Object.fromEntries(catalog.features.map(item => [item.id, item.label]));
  const defaults = Object.fromEntries(catalog.features.map(item => [item.id, item.default_enabled]));
  const enabled = (id: string) => value[id] ?? defaults[id];
  return <div className="space-y-3">
    <Input aria-label="Find a feature" name="feature-search" autoComplete="off" placeholder="Find a feature…" value={query} onChange={event => setQuery(event.target.value)} />
    {catalog.groups.map(group => {
      const items = catalog.features.filter(item => item.group === group.id && (item.label + ' ' + item.description).toLowerCase().includes(query.trim().toLowerCase()));
      if (!items.length) return null;
      return <details key={group.id + Boolean(query)} open={query ? true : undefined} className="border-b pb-2">
        <summary className="cursor-pointer rounded py-3 font-medium focus-visible:outline focus-visible:outline-2">{group.label}</summary>
        <div className="space-y-2 pb-2">{items.map(item => {
          const blocked = item.requires.filter(id => !enabled(id));
          const conflicts = item.conflicts?.filter(enabled) ?? [];
          const unavailable = Boolean(blocked.length || conflicts.length);
          return <label key={item.id} className="flex min-h-11 cursor-pointer items-start gap-3 rounded p-2 hover:bg-muted/30">
            <input type="checkbox" name={item.id} className="mt-1 size-4 shrink-0 accent-current focus-visible:outline-2 focus-visible:outline-offset-4" checked={enabled(item.id) && !unavailable}
              disabled={disabled || item.required || unavailable}
              onChange={event => { const next = { ...value }; if (event.target.checked === item.default_enabled) delete next[item.id]; else next[item.id] = event.target.checked; onChange(next); }} />
            <span className="min-w-0"><span className="font-medium">{item.label}{item.required && <small className="ml-2 font-normal text-muted-foreground">Required</small>}</span>
              <span className="block text-sm leading-5 text-muted-foreground">{item.description}</span>
              {blocked.length > 0 && <span className="block text-sm text-muted-foreground">Enable {blocked.map(id => labels[id] || id).join(', ')} first.</span>}
              {conflicts.length > 0 && <span className="block text-sm text-muted-foreground">Unavailable while {conflicts.map(id => labels[id] || id).join(", ")} is on.</span>}
            </span>
          </label>;
        })}</div>
      </details>;
    })}
    {!catalog.features.some(item => (item.label + ' ' + item.description).toLowerCase().includes(query.trim().toLowerCase())) && <p className="text-sm">No matching features.</p>}
  </div>;
}

export function CreationFeatures({ value, onChange, disabled }: {
  value: FeatureOverrides; onChange: (next: FeatureOverrides) => void; disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!open || catalog) return;
    let current = true;
    setError('');
    apiClient.get<Catalog>('/features').then(response => { if (current) setCatalog(response.data); })
      .catch(error => { if (current) setError(errorText(error)); });
    return () => { current = false; };
  }, [open, catalog, attempt]);
  return <details onToggle={event => setOpen(event.currentTarget.open)} className="border-t pt-2">
    <summary className="cursor-pointer rounded py-3 font-medium focus-visible:outline focus-visible:outline-2">Advanced · Features</summary>
    <p className="mb-3 text-sm text-muted-foreground">Defaults preserve the full experience. Access permissions still apply.</p>
    {error ? <div role="alert"><p>{error}</p><Button type="button" variant="ghost" onClick={() => setAttempt(value => value + 1)}>Try again</Button></div>
      : catalog ? <FeatureGroups catalog={catalog} value={value} onChange={onChange} disabled={disabled} />
      : open && <p role="status">Loading features…</p>}
  </details>;
}

export function FeatureSettings({ companion, sapienId, name, open, onOpenChange, onCloseFocus }: {
  companion?: boolean; sapienId: string; name: string; open: boolean; onOpenChange: (open: boolean) => void; onCloseFocus?: () => void;
}) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [value, setValue] = useState<FeatureOverrides>({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const dirty = catalog !== null && JSON.stringify(value) !== JSON.stringify(catalog.overrides);
  useEffect(() => {
    if (!open) return;
    let current = true;
    setCatalog(null); setError(''); setNotice('');
    apiClient.get<Catalog>('/sapien/' + sapienId + '/features').then(response => {
      if (current) { setCatalog(response.data); setValue(response.data.overrides); }
    }).catch(error => { if (current) setError(errorText(error)); });
    return () => { current = false; };
  }, [open, sapienId, attempt]);
  useEffect(() => {
    if (!open || !dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [open, dirty]);
  const close = (next: boolean) => {
    if (saving) return;
    if (!next && dirty && !window.confirm('Discard unsaved feature changes?')) return;
    onOpenChange(next);
  };
  const save = async () => {
    if (!catalog || saving) return;
    setSaving(true); setError(''); setNotice('');
    try {
      const response = await apiClient.post<Catalog>('/sapien/' + sapienId + '/features', { overrides: value, expected: catalog.overrides });
      if (mounted.current) { setCatalog(response.data); setValue(response.data.overrides); setNotice('Saved. New work uses these settings; work already started may finish.'); }
    } catch (error) { if (mounted.current) setError(errorText(error)); }
    finally { if (mounted.current) setSaving(false); }
  };
  return <Dialog.Root open={open} onOpenChange={close}><Dialog.Portal>
    <Dialog.Overlay className="app-nav-scrim" />
    <Dialog.Content onCloseAutoFocus={event => { event.preventDefault(); onCloseFocus?.(); }} className="app-picker-dialog product-surface science-product-theme" style={{ maxHeight: '85dvh', overflowY: 'auto', overscrollBehavior: 'contain' }}>
      <Dialog.Title>{companion ? 'Companion settings' : 'Features'} · {name}</Dialog.Title>
      <Dialog.Description className="text-sm text-muted-foreground">{companion ? 'Choose what your companion can use. Your memories and saved accounts are kept.' : 'Choose what this Sapien can use. Memories and saved accounts are kept. Features cannot change during an attached or pending simulation.'}</Dialog.Description>
      <button type="button" className="app-dialog-close" aria-label="Close feature settings" disabled={saving} onClick={() => close(false)}><X size={20} aria-hidden="true" /></button>
      {error && <div role="alert"><p>{error}</p><Button type="button" variant="ghost" disabled={saving} onClick={() => { if (!dirty || window.confirm('Discard changes and reload?')) setAttempt(value => value + 1); }}>Reload features</Button></div>}
      {catalog ? <FeatureGroups catalog={catalog} value={value} onChange={setValue} disabled={saving} /> : !error && <p role="status">Loading features…</p>}
      {notice && <p role="status" className="text-sm">{notice}</p>}
      <div className="flex justify-end gap-2 pt-3"><Button type="button" variant="ghost" disabled={saving} onClick={() => close(false)}>Close</Button>
        <Button type="button" disabled={!catalog || saving || !dirty} onClick={() => void save()}>{saving ? 'Saving…' : 'Save features'}</Button></div>
    </Dialog.Content>
  </Dialog.Portal></Dialog.Root>;
}
