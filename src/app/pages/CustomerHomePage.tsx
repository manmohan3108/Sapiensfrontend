import { CompanionOrb } from '../../products/memory/CompanionOrb';
import { createCompanion } from '../../products/memory/creation';
import { findProduct, setupPath } from '../../products/registry';
import { CreationFeatures, type FeatureOverrides } from '../components/features/FeatureSettings';
import { RateLimitButton } from '../components/shared/RateLimitButton';
import { secondsRemaining } from '../core/api/rateLimits';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import * as Dialog from '@radix-ui/react-dialog';
import { Plus, Search, X } from 'lucide-react';
import { SapiensHomeHeader } from '../components/customer/SapiensHomeHeader';
import { CompanionBadgeSetting } from '../components/customer/CompanionBadge';
import { useRememberedState } from '../components/navigation/NavigationState';
import { CustomerSapienRow } from '../components/customer/CustomerSapienRow';
import { SapiensEmptyState } from '../components/customer/SapiensEmptyState';
import { SapiensPresence } from '../components/customer/SapiensPresence';
import { sapiensService } from '../core/services/sapiensService';
import { useAuth } from '../contexts/AuthContext';
import { usePresentation } from '../contexts/PresentationContext';
import { useSapiensStore } from '../core/state/sapiensStore';
import type { SapienActivity, Sapiens } from '../types/sapiensTypes';
import { validateCreation, creationFailureIsDefinitive } from '../core/customer/creation';
import '../../styles/customer.css';
import '../../styles/home-science.css';
import '../../styles/customer-directory.css';

export function CustomerHomePage({ companionDirectory = false }: { companionDirectory?: boolean }) {
  const { user, logout } = useAuth();
  const firstName = user?.profile?.preferred_name?.trim() || user?.profile?.first_name?.trim();
  const greeting = firstName ? `Hello, ${firstName}` : 'Welcome back';
  const { analysisAccess } = usePresentation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const requestedProduct = findProduct(companionDirectory ? 'memory' : params.get('product'));
  const accounting = requestedProduct?.id === 'accounting';
  const employee = requestedProduct?.id === 'employee';
  const companion = requestedProduct?.id === 'memory';
  const [list, setList] = useState<Sapiens[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState(false);
  const [query, setQuery] = useRememberedState((requestedProduct?.id ?? 'directory') + ':search', '');
  const [opening, setOpening] = useState<string | null>(null);
  const [openError, setOpenError] = useState<{ id: string; message: string } | null>(null);
  const [dialogOpen, setDialogOpen] = useState(params.get('create') === '1');
  const [name, setName] = useState('');
  const [focus, setFocus] = useState('');
  const [simulationEnabled, setSimulationEnabled] = useState(false);
  const [features, setFeatures] = useState<FeatureOverrides>({});
  const [errors, setErrors] = useState<{ name?: string; focus?: string }>({});
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [unknown, setUnknown] = useState(false);
  const [confirmed, setConfirmed] = useState<Sapiens | null>(null);
  const busy = useRef(false);
  const active = useRef(true);
  const fetchVersion = useRef(0);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useEffect(() => { if (params.get('create') === '1') { setDialogOpen(true); const next = new URLSearchParams(params); next.delete('create'); setParams(next, { replace: true }); } }, [params, setParams]);

  const refresh = useCallback(async () => {
    const version = ++fetchVersion.current;
    setLoading(true); setListError(false); setOpenError(null);
    try {
      const result = await sapiensService.listSapiens(requestedProduct?.id);
      if (active.current && version === fetchVersion.current) setList(result);
    } catch { if (active.current && version === fetchVersion.current) setListError(true); }
    finally { if (active.current && version === fetchVersion.current) setLoading(false); }
  }, [requestedProduct]);
  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    const id = params.get('open');
    const thread = params.get('thread');
    if (!companion || loading || listError || !id || !thread || !/^[0-9a-f-]{36}$/.test(thread)) return;
    const item = list.find(entry => entry.id === id);
    if (!item) { setParams({}, { replace: true }); return; }
    if (item.memberChat && !item.canManageSapien) {
      navigate('/companion/groups/' + id, { replace: true });
      return;
    }
    useSapiensStore.getState().setCurrentSapiens(item, true);
    navigate('/companion/chat', { replace: true, state: { companionId: id, notificationThread: thread } });
  }, [companion, loading, listError, list, params, navigate, setParams]);

  const updateActivity = useCallback((sapienId: string, activity: SapienActivity | null) => {
    const state = activity ?? { active: undefined, activityState: undefined, draining: undefined, chatAvailable: undefined, activityUnavailableReason: undefined };
    setList(items => items.map(item => item.id === sapienId ? { ...item, ...state } : item));
  }, []);

  const openIndividual = async (individual: Sapiens, justCreated = false) => {
    if (opening) return;
    setOpening(individual.id); setOpenError(null);
    try {
      const available = await sapiensService.listSapiens(requestedProduct?.id);
      if (!active.current) return;
      setList(available);
      const selected = available.find(item => item.id === individual.id);
      if (!selected) {
        setOpenError({ id: individual.id, message: justCreated
          ? `${individual.name} was created, but it isn’t available in this list.`
          : `${individual.name} is no longer available. The list has been updated.` });
        return;
      }
      if (companion && selected.memberChat) { navigate("/companion/groups/" + selected.id); return; }
      useSapiensStore.getState().setCurrentSapiens(selected, true);
      const destination = requestedProduct ? setupPath(requestedProduct) : '/experience?open=1';
      navigate(destination, { state: companion ? { companionId: selected.id } : justCreated ? { createdName: individual.name } : undefined });
    } catch {
      if (active.current) setOpenError({ id: individual.id, message: justCreated ? `${individual.name} was created, but we couldn’t open it.` : `We couldn’t open ${individual.name}. Try again or refresh your ${companion ? 'companions' : 'Sapiens'}.` });
    } finally { if (active.current) setOpening(null); }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (secondsRemaining('create_sapien') > 0) return;
    if (busy.current || confirmed || unknown) return;
    const invalid = validateCreation(companion && !name.trim() ? 'Companion' : name, companion ? '' : focus);
    setErrors(invalid);
    if (Object.keys(invalid).length) { if (invalid.name) nameInput.current?.focus(); else document.getElementById('sapiens-focus')?.focus(); return; }
    busy.current = true; setCreating(true); setCreateError('');
    try {
      const result = companion ? await createCompanion(name.trim()) : await sapiensService.createSapiens({
        product: requestedProduct?.id,
        feature_overrides: features,
        name: name.trim(), ...(accounting ? { role: 'Accounting assistant' } : focus.trim() ? { role: focus.trim() } : {}),
        ...(analysisAccess ? { simulation_enabled: simulationEnabled } : {}),
      });
      if (!active.current) return;
      const identity: Sapiens = { id: result.sapiensId, name: result.name, role: result.role, createdAt: result.createdAt, lastModified: result.createdAt };
      setConfirmed(identity);
      await openIndividual(identity, true);
    } catch (error) {
      if (!active.current) return;
      if (creationFailureIsDefinitive(error)) setCreateError(companion ? 'Couldn’t create your companion. Check the name and try again.' : 'We couldn’t create your Sapiens. Check your entries and try again.');
      else { setUnknown(true); setCreateError(companion ? 'We couldn’t confirm whether your companion was created.' : 'We couldn’t confirm whether your Sapiens was created.'); }
    } finally { busy.current = false; if (active.current) setCreating(false); }
  };

  const showCreation = (event: React.MouseEvent<HTMLButtonElement>) => { trigger.current = event.currentTarget; setDialogOpen(true); };
  const inspectHome = () => { setDialogOpen(false); void refresh(); };
  const filtered = list.filter(item => [item.name, item.role, item.id].some(value => value?.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())));

  return <div data-companion={companion || undefined} className="customer-surface sapiens-home-screen customer-directory"><a className="customer-skip" href="#customer-main">Skip to content</a>{!companion && (loading || listError || list.length === 0) && <SapiensHomeHeader onCreate={showCreation} />}
    <main id="customer-main" className="customer-container customer-home">
      {companion && <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b py-4">
        <div className="mr-auto flex items-center gap-2 text-lg font-semibold"><SapiensPresence tone="orange" size={36} />Companion</div>
        <Link className="inline-flex min-h-11 items-center" to="/companion/profile">My profile</Link>
        <button className="min-h-11" type="button" onClick={() => void logout()}>Sign out</button>
      </header>}
      {companionDirectory && !dialogOpen && !params.has('open') && <CompanionBadgeSetting prompt />}
      {openError && !dialogOpen && !filtered.some(item => item.id === openError.id) && (
        <div className="customer-notice" role="alert">
          <p>{openError.message}</p>
          <button type="button" className="customer-secondary" onClick={() => void refresh()}>Refresh list</button>
        </div>
      )}
      {loading ? <div className="customer-state" role="status" aria-busy="true"><SapiensPresence tone="orange" size={64} animated className="mx-auto mb-4" />{companion ? 'Loading companions…' : 'Loading your Sapiens…'}</div>
        : listError ? <div className="customer-state" role="alert"><h1>{companion ? 'We couldn’t load your companions' : 'We couldn’t load your Sapiens'}</h1><p>Your list is unavailable right now.</p><button className="customer-secondary" onClick={() => void refresh()}>Try again</button></div>
        : companion && list.length === 0 ? <section className="customer-state">
          {!dialogOpen && <CompanionOrb compact />}
          <h1 ref={heading} tabIndex={-1}>{firstName ? `Hello, ${firstName}` : 'Meet your companion'}</h1>
          <p>Name your companion and start chatting by text or voice. You can invite someone later.</p>
          <button type="button" className="customer-primary" onClick={showCreation}>Create a companion</button>
        </section>
        : list.length === 0 ? <SapiensEmptyState onCreate={showCreation} headingRef={heading} employee={employee} accounting={accounting} />
        : <><section className="home-intro" aria-labelledby="customer-home-title">
          <div><h1 id="customer-home-title" ref={heading} tabIndex={-1}>{accounting ? 'Accounting & CA' : companion ? greeting : employee ? 'Choose your AI teammate' : 'Your Sapiens'}</h1><p>{accounting ? 'Open a firm workspace or create an accounting Sapien.' : companion ? 'Who would you like to talk to today?' : employee ? 'Open a Sapien to continue work setup, or create one for your company. You’ll choose tools next.' : requestedProduct ? 'Open a ' + requestedProduct.name + ' conversation or create a new Sapien.' : 'Open a Sapien to continue, or create a new one.'}</p></div>
        </section>
          <h2 className="sr-only">{companion ? 'Your companions' : 'Your individuals'}</h2>
          <div className="customer-directory-toolbar">
            <label className="customer-directory-search" htmlFor="sapiens-search"><Search size={18} aria-hidden="true" /><span className="sr-only">{companion ? 'Search companions' : 'Search your Sapiens by name, focus or ID'}</span><input id="sapiens-search" type="search" autoComplete="off" placeholder={companion ? 'Search companions…' : 'Search your Sapiens…'} value={query} onChange={e => setQuery(e.target.value)} /></label>
            <button type="button" className="customer-directory-create" onClick={showCreation}><Plus size={19} aria-hidden="true" />Create<span className="sr-only">{companion ? ' a companion' : ' a Sapiens'}</span></button>
          </div>
          <p className="customer-directory-count" role="status">{companion ? `${filtered.length} ${filtered.length === 1 ? 'companion' : 'companions'}` : query.trim() ? `${filtered.length} of ${list.length} Sapiens match` : `${list.length} ${list.length === 1 ? 'Sapien' : 'Sapiens'}`}</p>
          {filtered.length === 0 ? <div className="customer-state" role="status"><h2>{companion ? 'No companions match your search' : 'No Sapiens match your search'}</h2><button className="customer-secondary" onClick={() => setQuery('')}>Clear search</button></div> : <div className="customer-directory-list">{filtered.map(item => <CustomerSapienRow companion={companion} individual={item} key={item.id} onActivityChange={updateActivity}
            opening={opening === item.id} disabled={opening !== null} error={openError?.id === item.id ? openError.message : undefined}
            onOpen={() => void openIndividual(item)} />)}</div>}
        </>}
      {companion && <div className="mt-5 flex justify-center"><Link className="customer-secondary" to="/companion/groups">Join a companion</Link></div>}
      {unknown && !dialogOpen && <div className="customer-notice" role="status"><strong>Creation outcome unknown.</strong> A refreshed list or matching name does not confirm which request created an individual. We have not repeated the request.<br /><button className="customer-secondary" onClick={showCreation}>Review creation outcome</button></div>}
      {confirmed && !dialogOpen && <div className="customer-notice" role="status">{confirmed.name} was created.<br /><button className="customer-secondary" disabled={opening !== null} onClick={() => void openIndividual(confirmed, true)}>Open {confirmed.name}</button></div>}
    </main>
    <Dialog.Root open={dialogOpen} onOpenChange={value => { if (!busy.current && !opening) setDialogOpen(value); }}>
      <Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" /><Dialog.Content data-companion={companion || undefined} className="customer-surface sapiens-home-screen customer-dialog fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2 border p-8 shadow-2xl" onOpenAutoFocus={event => { if (!confirmed && !unknown) { event.preventDefault(); if (companion && event.currentTarget instanceof HTMLElement) event.currentTarget.focus(); else nameInput.current?.focus(); } }} onCloseAutoFocus={event => { event.preventDefault(); (trigger.current?.isConnected ? trigger.current : heading.current)?.focus(); }}>
        {companion ? <CompanionOrb compact /> : <SapiensPresence tone="orange" size={40} className="mb-3" />}
        <Dialog.Title className="customer-form-title">{confirmed ? `${confirmed.name} was created` : accounting ? 'Create an accounting Sapien' : companion ? 'What would you like to call me?' : employee ? 'Name your AI teammate' : 'Create your Sapiens'}</Dialog.Title>
        <Dialog.Description className="customer-form-description mt-3">{confirmed ? (companion ? 'Continue to your new companion.' : 'Open this Sapiens to continue. You won’t create another.') : accounting ? 'Use your firm name for this private workspace. Add your first client inside.' : companion ? 'Pick a name or keep “Companion”. I’ll be active as soon as we start chatting.' : employee ? 'Choose a name like Atlas. You’ll connect company tools separately.' : 'Name your AI individual. After creation, continue to its experience or setup.'}</Dialog.Description>
        <button className="customer-icon-button absolute right-3 top-3" aria-label="Close creation" disabled={creating || opening !== null} onClick={() => setDialogOpen(false)}><X size={18} /></button>
        {confirmed ? <div><p className="customer-notice" role="status">{openError?.message || (companion ? 'Opening your companion…' : 'Opening the workspace…')}</p><div className="customer-form-actions"><button className="customer-secondary" disabled={opening !== null} onClick={inspectHome}>{companion ? 'Your companions' : 'Back to your Sapiens'}</button><button className="customer-primary" disabled={opening !== null} onClick={() => void openIndividual(confirmed, true)}>{opening ? 'Opening…' : `Open ${confirmed.name}`}</button></div></div>
          : <form onSubmit={submit} noValidate>
            {!employee && !companion && list.length > 0 && <p className="customer-form-description mt-4">This creates a separate Sapiens. To continue with an existing one, open it from your home.</p>}
            {createError && <div className="customer-notice" role="alert">{createError}{unknown && <p>Check your {companion ? 'companions' : 'Sapiens'} before deciding what to do next. Refreshing the list or finding a matching name cannot confirm this request’s outcome. We won’t submit it again automatically.</p>}</div>}
            <div className="customer-field"><label htmlFor="sapiens-name">{accounting ? 'Firm name' : 'Name'}{companion && ' (optional)'}</label><input ref={nameInput} id="sapiens-name" maxLength={255} autoComplete="off" placeholder={accounting ? 'e.g. Shah & Associates' : companion ? 'Companion' : 'e.g. Atlas'} value={name} disabled={creating || unknown} aria-required={!companion} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'name-error' : undefined} onChange={e => setName(e.target.value)} onBlur={() => { if (name.trim()) setErrors(value => ({ ...value, name: validateCreation(name, focus).name })); }} />{errors.name && <p id="name-error" className="customer-field-error" role="alert">{errors.name}</p>}</div>
            {!companion && !accounting && <>
            <div className="customer-field"><label htmlFor="sapiens-focus">Focus <span className="font-normal">(optional)</span></label><input id="sapiens-focus" autoComplete="off" placeholder={employee ? 'e.g. Learn how refunds work' : 'e.g. Ideas and reading'} value={focus} disabled={creating || unknown} aria-invalid={Boolean(errors.focus)} aria-describedby={`focus-help${errors.focus ? ' focus-error' : ''}`} onChange={e => setFocus(e.target.value)} onBlur={() => setErrors(value => ({ ...value, focus: validateCreation(name, focus).focus }))} /><small id="focus-help">{employee ? 'What should your teammate learn about?' : 'Descriptive context about what you’d like to explore together. It may inform conversations; it does not add specialist skills or access. Leave it blank to use the default, “generalist.”'}</small>{errors.focus && <p id="focus-error" className="customer-field-error" role="alert">{errors.focus}</p>}</div>
            <CreationFeatures value={features} onChange={setFeatures} disabled={creating || unknown} />
            {analysisAccess && <div className="my-5">
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm" htmlFor="customer-simulation-enabled">
                <input id="customer-simulation-enabled" name="simulation_enabled" type="checkbox" className="size-4 accent-current focus-visible:outline-2 focus-visible:outline-offset-4" checked={simulationEnabled} disabled={creating || unknown} onChange={event => setSimulationEnabled(event.target.checked)} aria-describedby="customer-simulation-help" />
                Enable simulation
              </label>
              <p id="customer-simulation-help" className="customer-form-description">Allow this Sapien to be selected in Simulation Lab. This does not start a simulation or reset its memories.</p>
            </div>}
            </>}
            <div className="customer-form-actions"><button type="button" className="customer-secondary" disabled={creating} onClick={() => unknown ? inspectHome() : setDialogOpen(false)}>{unknown ? (companion ? 'Check your companions' : 'Check your Sapiens') : 'Cancel'}</button>{!unknown && <RateLimitButton rateLimitBucket="create_sapien" type="submit" className="customer-primary" disabled={creating}>{creating ? 'Creating…' : companion ? 'Let’s chat' : 'Create and open'}</RateLimitButton>}</div>
            {companion && !creating && !unknown && <Link className="mt-2 flex min-h-11 items-center justify-center text-center underline" to="/companion/groups">Have an invitation? Join a companion</Link>}
            <p className="sr-only" role="status">{creating ? (companion ? 'Creating your companion…' : 'Creating your Sapiens. Please wait.') : ''}</p>
          </form>}
      </Dialog.Content></Dialog.Portal>
    </Dialog.Root>
  </div>;
}
