import { WhatsAppNumber } from '../../products/memory/WhatsAppNumber';
import { useSearchParams } from 'react-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, RefreshCw, Search } from 'lucide-react';
import { useSapienActivity } from '../hooks/useSapienActivity';
import { useRememberedState } from '../components/navigation/NavigationState';
import type { Sapiens } from '../types/sapiensTypes';
import { ChatWindow } from '../components/workspace/ChatWindow';
import { engramService } from '../core/services/engramService';
import { useSapiensStore } from '../core/state/sapiensStore';
import type { EngramUnit, UnitsListResponse } from '../types/engramTypes';
import { recordDate } from '../components/workspace/ContextReader';
import '../../styles/workspace-refresh.css';
import '../../styles/companion.css';

type MemoryRequest = 'correct' | 'forget';
const PAGE_SIZE = 20;

function CompanionMemories({ sapienId, onRequest, onClose }: {
  sapienId: string; onRequest: (memory: EngramUnit, action: MemoryRequest) => void; onClose: () => void;
}) {
  const [page, setPage] = useRememberedState('companion:' + sapienId + ':memory-page', 1);
  const section = useRef<HTMLElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useRememberedState('companion:' + sapienId + ':memory-search', '');
  const [data, setData] = useState<UnitsListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true); setError(false); setData(null);
    void engramService.getUnits({ sapienId: Number(sapienId), page, pageSize: PAGE_SIZE }).then(result => {
      if (!active) return;
      if (Number(result.sapien_id) !== Number(sapienId)
          || result.results.some(item => Number(item.sapien_id) !== Number(sapienId))) throw new Error('Memory scope changed');
      setData(result);
    }).catch(() => { if (active) setError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [sapienId, page, attempt]);

  const current = data?.page === page ? data : null;
  const entries = current?.results ?? [];
  const needle = search.trim().toLocaleLowerCase();
  const visible = entries.filter(item => (item.content ?? '').toLocaleLowerCase().includes(needle));

  function changePage(next: number) {
    setPage(next);
    section.current?.scrollTo({ top: 0 });
    section.current?.querySelector<HTMLHeadingElement>('h2')?.focus();
  }

  return <section ref={section} className="companion-memories" aria-labelledby="companion-memory-title">
    <button type="button" className="companion-back" onClick={onClose}><ArrowLeft size={18} aria-hidden="true" />Back to conversation</button>
    <header className="companion-memory-heading">
      <div><h2 id="companion-memory-title" tabIndex={-1}>Memories</h2><p>Things saved over time. A memory may be an interpretation, not a confirmed fact.</p></div>
      <button type="button" className="companion-icon-button" disabled={loading} onClick={() => setAttempt(value => value + 1)} aria-label="Refresh memories"><RefreshCw size={20} aria-hidden="true" /></button>
    </header>
    <label className="companion-search"><Search size={20} aria-hidden="true" /><input type="search" name="companion-memory-search" aria-label="Search memories on this page" placeholder="Search this page…" value={search} onChange={event => setSearch(event.target.value)} /></label>
    {loading ? <p role="status" className="companion-state">Loading memories…</p>
      : error ? <div className="companion-state" role="alert"><p>We couldn’t load your memories.</p><button type="button" onClick={() => setAttempt(value => value + 1)}>Try again</button></div>
      : current && <>
        <p className="companion-caption">{current.total === 0 ? 'No saved memories yet.' : `Page ${page} · ${entries.length} of ${current.total} saved memories. Search covers this page.`}</p>
        {!visible.length && <div className="companion-state"><BookOpen size={30} aria-hidden="true" /><h3>{needle ? 'No matches on this page' : 'A little more to remember'}</h3><p>{needle ? 'Try another word or move to another page.' : 'As you talk, saved memories can appear here.'}</p>{needle && <button type="button" onClick={() => setSearch('')}>Clear search</button>}</div>}
        <div className="companion-memory-list">
          {visible.map(memory => <details key={memory.id} className="companion-memory">
            <summary><span className="companion-memory-preview">{memory.content || 'Memory text unavailable'}</span><span className="companion-caption">Saved {recordDate(memory.created_at)} · Open memory</span></summary>
            <div className="companion-memory-body">
              <p>{memory.content || 'Memory text unavailable'}</p>
              <div className="companion-memory-actions"><button type="button" onClick={() => onRequest(memory, 'correct')}>Request a correction</button><button type="button" onClick={() => onRequest(memory, 'forget')}>Ask to forget</button></div>
              <p className="companion-caption">These prepare a chat message for you to review. They do not directly edit or erase saved records.</p>
            </div>
          </details>)}
        </div>
        {(current.total > PAGE_SIZE || page > 1) && <nav className="companion-pagination" aria-label="Memory pages"><button type="button" disabled={page <= 1} onClick={() => changePage(page - 1)}>Previous</button><span>Page {page}</span><button type="button" disabled={page * current.page_size >= current.total} onClick={() => changePage(page + 1)}>Next</button></nav>}
      </>}
  </section>;
}

function CompanionView({ sapien }: { sapien: Sapiens }) {
  const { id: sapienId, name } = sapien;
  const { refresh } = useSapienActivity(sapien, true);
  useEffect(() => {
    // Phone keyboards can shrink the visible viewport without changing 100dvh.
    const viewport = window.visualViewport;
    if (!viewport) return;
    const style = document.documentElement.style;
    let frame = 0;
    const sync = () => {
      frame = 0;
      if (viewport.scale !== 1 || viewport.height <= 0) return;
      // iOS can pan the visible area as well as shrink it during keyboard focus.
      const top = Math.max(0, viewport.offsetTop);
      style.setProperty('--companion-top', top + 'px');
      style.setProperty('--companion-height', viewport.height + 'px');
      style.setProperty('--companion-bottom', Math.max(0, window.innerHeight - viewport.height - top) + 'px');
    };
    const resize = () => {
      if (!frame) frame = requestAnimationFrame(sync);
    };
    sync();
    window.addEventListener('resize', resize);
    viewport.addEventListener('resize', resize);
    viewport.addEventListener('scroll', resize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      viewport.removeEventListener('resize', resize);
      viewport.removeEventListener('scroll', resize);
      style.removeProperty('--companion-top');
      style.removeProperty('--companion-height');
      style.removeProperty('--companion-bottom');
    };
  }, []);
  useEffect(() => {
    const visible = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', visible);
    return () => document.removeEventListener('visibilitychange', visible);
  }, [refresh]);
  const [searchParams, setSearchParams] = useSearchParams();
  const showingMemories = searchParams.get('view') === 'memories' && searchParams.get('history') !== '1';
  const [draftSuggestion, setDraftSuggestion] = useState<string | null>(null);
  const clearSuggestion = useCallback(() => setDraftSuggestion(null), []);

  function closeView() {
    setSearchParams(previous => { const next = new URLSearchParams(previous); next.delete('view'); return next; },
      { replace: true, state: { companionId: sapienId } });
    document.querySelector<HTMLButtonElement>('.app-menu-button')?.focus();
  }

  function requestMemoryChange(memory: EngramUnit, action: MemoryRequest) {
    const request = action === 'correct'
      ? 'I’d like to correct this saved memory. Please help me clarify what should change:'
      : 'I’d like you to forget this saved memory. Please explain what you can actually remove or update:';
    setDraftSuggestion(`${request}\n\n${memory.content}\n\nSaved memory reference: ${memory.id}`);
    closeView();
  }

  return <main className="product-surface workspace-shell personal-chat companion-shell">
    <h1 className="sr-only">Your companion, {name}</h1>
    {searchParams.get('view') === 'whatsapp' && <WhatsAppNumber onClose={closeView} />}
    <div className="companion-content">
      {showingMemories ? <CompanionMemories sapienId={sapienId} onRequest={requestMemoryChange} onClose={closeView} />
        : <ChatWindow personalChat companion draftSuggestion={draftSuggestion} onDraftSuggestionApplied={clearSuggestion} />}
    </div>
  </main>;
}

export function CompanionPage() {
  const selected = useSapiensStore(state => state.currentSapiens);
  return selected ? <CompanionView key={selected.id} sapien={selected} /> : null;
}