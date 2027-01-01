import { companionLive } from '../../../app/core/services/companionLive';
import { pendingTurn } from '../../../app/core/services/chatMessages';
import { useSapiensStore } from "../../../app/core/state/sapiensStore";
import { useCompanionRead } from '../../../app/hooks/useCompanionUnread';
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { ArrowLeft, BookOpen, History, Menu, Users } from 'lucide-react';
import { invitationCode } from '../../../app/core/auth/navigation';
import { apiClient } from '../../../app/core/api/apiClient';
import { directoryPath } from '../../registry';
import { memory } from '../manifest';
import { ChatRefresh } from '../../../app/components/navigation/ChatRefresh';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../../../app/components/ui/dialog';
import { SapiensPresence } from '../../../app/components/customer/SapiensPresence';
import { useCompanionViewport } from '../useCompanionViewport';
import '../../../styles/companion.css';
import { GroupComposer, GroupMessages, type Message } from './GroupChat';
import '../../../styles/science-product-theme.css';
import '../../../styles/companion-groups.css';

const root = '/companion/groups/';
const home = '/companion/groups';
type Summary = { id: number; name: string; owner: boolean };
type Member = Summary & { relationship: string };
type Group = Summary & { activity: string; legacy_defaults: boolean; members: Member[]; me: number; invited: boolean; messages: Message[]; before: string | null; previous_chat: number | null;
  thread_id: string | null; read_position: number };
type MemoryPage = { more: boolean; items: { id: string; text: string; time?: string }[] };

function pastedInvitation(value: string) {
  const input = value.trim();
  const code = invitationCode('#invite=' + input);
  if (code) return code;
  try {
    const url = new URL(input);
    const site = (origin: string) => origin.replace(/^https:\/\/www\./, 'https://');
    if (site(url.origin) !== site(window.location.origin) || (url.pathname !== home && url.pathname !== '/memory/groups') || url.username || url.password) return '';
    return invitationCode(url.hash);
  } catch {
    return '';
  }
}

function JoinCompanion() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const { hash } = useLocation();
  const [code, setCode] = useState(() => invitationCode(hash));
  const [name, setName] = useState('');
  useEffect(() => {
    if (hash) navigate(home, { replace: true });
  }, [hash, navigate]);
  useEffect(() => {
    if (!code) return;
    const controller = new AbortController();
    void apiClient.post<{ name: string }>(root + 'preview', { code }, { signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setName(data.name); })
      .catch(reason => {
        if (controller.signal.aborted) return;
        setCode('');
        setError(reason.status === 404 ? 'This invitation is unavailable. Ask the owner for a new link.' :
          reason.message || 'Could not check this invitation. Try opening the link again.');
      });
    return () => controller.abort();
  }, [code]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      const { data } = await apiClient.post<{ id: number }>(root + 'join', { ...fields, code });
      navigate(home + '/' + data.id, { replace: true });
    } catch (reason) {
      setError((reason as Error).message || 'Could not join this companion.');
    } finally { setBusy(false); }
  }
  return <>
    <Link to={directoryPath(memory)}><ArrowLeft size={18} /> Your companions</Link>
    <h1>{name ? 'Join ' + name + '?' : code ? 'Companion invitation' : 'Join a companion'}</h1>
    {!code ? <form onSubmit={event => {
      event.preventDefault();
      const value = pastedInvitation(String(new FormData(event.currentTarget).get('invitation')));
      setError(value ? '' : 'Paste the full invitation link or the code you received.');
      setCode(value);
    }}>
      <label>Invitation link or code<input required name="invitation" placeholder="Paste your link or code" maxLength={2048} autoComplete="off" autoCapitalize="none" spellCheck={false} /></label>
      <button className="cg-primary">Review invitation</button>
    </form> : !name ? <p role="status">Checking invitation…</p> : <>
      <p>This is one shared chat. All members can read past and future conversations, files and memories, including yours. Join only if you trust the sender.</p>
      <form onSubmit={submit}>
        <label>Your display name<input required name="display_name" maxLength={80} /></label>
        <label>Relationship or role (optional)<input name="relationship" maxLength={100} placeholder="For example, Priya’s father" /></label>
        <button className="cg-primary" disabled={busy}>{busy ? 'Joining…' : 'Join companion'}</button>
        <button type="button" disabled={busy} onClick={() => { setName(''); setCode(''); setError(''); }}>Use a different invitation</button>
      </form>
    </>}
    {error && <p role="alert">{error}</p>}
  </>;
}


function InvitationActions({ code, name }: { code: string; name: string }) {
  const link = window.location.origin + home + '#invite=' + code;
  const [notice, setNotice] = useState('');
  const [manual, setManual] = useState('');
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setManual('');
      setNotice(value === link ? 'Link copied. Send it privately.' : 'Code copied. Send it privately.');
    } catch {
      setManual(value);
      setNotice('Select and copy the text below.');
    }
  }
  async function share() {
    setNotice('');
    try {
      await navigator.share({ title: 'Join ' + name, text: 'Join my companion ' + name + ' on Sapiens.', url: link });
    } catch (reason) {
      if ((reason as Error).name !== 'AbortError') setNotice('Sharing is unavailable. Try Copy link.');
    }
  }
  const canShare = typeof navigator.share === 'function';
  return <article className="cg-invitation">
    <strong>Invitation ready</strong>
    <p>Send the link privately to one person. They’ll sign in, review the invitation and choose whether to join {name}.</p>
    <small>One person can join within 24 hours of creation. Once they join, both the link and code stop working.</small>
    <nav>
      {canShare && <button className="cg-primary" onClick={share}>Share link</button>}
      <button className={canShare ? undefined : 'cg-primary'} onClick={() => void copy(link)}>Copy link</button>
    </nav>
    <details>
      <summary>Use a code instead</summary>
      <small>Ask them to open the Companion menu and select “Join a companion”.</small>
      <input aria-label="Invitation code" readOnly value={code} onFocus={event => event.target.select()} />
      <button onClick={() => void copy(code)}>Copy code</button>
    </details>
    {notice && <p role="status">{notice}</p>}
    {manual && <input aria-label="Copy invitation" value={manual} readOnly onFocus={event => event.target.select()} />}
  </article>;
}

function Members({ group, refresh, initialCode }: { group: Group; refresh: () => void; initialCode: string }) {
  const [code, setCode] = useState(initialCode);
  useEffect(() => { if (!group.invited) setCode(''); }, [group.invited]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  async function change(action: string, fields = {}) {
    setBusy(true);
    setNotice('');
    try {
      const { data } = await apiClient.post<{ code?: string }>(root + group.id + '/members', { action, ...fields });
      if (action === 'invite' || action === 'remove' || action === 'revoke') setCode(data.code ?? '');
      setNotice(action === 'invite' ? '' : action === 'revoke' ? 'Invitation cancelled.' : 'Changes saved.');
      refresh();
    } catch (error) { setNotice((error as Error).message); }
    finally { setBusy(false); }
  }
  return <section>
    {!group.owner && <p>Everyone here can see the full chat history, files and memories.</p>}
    {group.owner && <>
      {(group.activity !== "active" || group.legacy_defaults) && <button disabled={busy} onClick={() => void change("activate")}>{group.legacy_defaults ? "Activate background thinking and follow-ups" : "Activate Companion"}</button>}
      {code && group.invited && <InvitationActions key={code} code={code} name={group.name} />}
      <small>New members can read all chats, files and memories, even from before they joined. Replies may include profile details. With guests, the companion can use public tools and fresh browser sessions but loses access to saved accounts.</small>
      {!code && <p>{group.invited ? 'Replacing the invitation disables the previous link and code.' : 'Create a one-use link valid for 24 hours. Nothing is sent automatically.'}</p>}
      <nav>
        {!code && <button className="cg-primary" disabled={busy} onClick={() => void change("invite")}>{group.invited ? "Replace invitation" : "Create invitation"}</button>}
        {group.invited && <button disabled={busy} onClick={() => void change("revoke")}>Cancel invitation</button>}
      </nav>
    </>}
    {notice && <p role="status">{notice}</p>}
    <h3 className="font-semibold">Members ({group.members.length})</h3>
    {group.members.map(member => <div className="cg-row" key={member.id}>
      <strong>{member.name}{member.id === group.me && ' (you)'}<small>{member.relationship}</small></strong>
      {member.owner ? 'Owner' : group.owner && <button disabled={busy} onClick={() => {
        if (window.confirm('Remove ' + member.name + '? Their past contributions will stay. Any open invitation will be revoked.')) void change('remove', { member: member.id });
      }}>Remove</button>}
    </div>)}
    <form onSubmit={event => {
      event.preventDefault();
      void change('profile', { relationship: new FormData(event.currentTarget).get('relationship') });
    }}>
      <label>Your relationship or role<input name="relationship" maxLength={100} defaultValue={group.members.find(m => m.id === group.me)?.relationship} /></label>
      <button disabled={busy}>Save relationship</button>
    </form>
  </section>;
}

function Memories({ path }: { path: string }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<MemoryPage>();
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setData(undefined);
    setError(false);
    void apiClient.get<MemoryPage>(path + '/memories?page=' + page, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setData(result.data); })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [page, path]);
  return <section>
    <p>Memories can include interpretations. Check important details against the original source.</p>
    {error ? <p role="alert">Could not load memories.</p> : !data ? <p>Loading…</p> : !data.items.length ? <p>No saved memories yet.</p>
      : data.items.map(item => <article key={item.id}><small>{item.time && new Date(item.time).toLocaleString()}</small>{item.text}</article>)}
    <nav><button disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>Page {page}
      <button disabled={!data?.more} onClick={() => setPage(page + 1)}>Next</button></nav>
  </section>;
}

type HistoryPage = { before: string; archive: number | null };

function Room({ id }: { id: string }) {
  useCompanionViewport();
  const path = root + id;
  const location = useLocation();
  const navigate = useNavigate();
  const [initialCode] = useState<string>(location.state?.inviteCode || '');
  const [tab, setTab] = useState<'Chat' | 'Members' | 'Memories'>(initialCode || location.state?.members ? 'Members' : 'Chat');
  useEffect(() => {
    const store = useSapiensStore.getState();
    if (location.state?.inviteCode && store.currentSapiens?.id === id) store.setCurrentSapiens(null);
    if (location.state?.inviteCode || location.state?.members) navigate(location.pathname, { replace: true, state: null });
  }, [id, location, navigate]);
  const [menu, setMenu] = useState(false);
  const [snapshot, setSnapshot] = useState<{ group: Group; query: string }>();
  const group = snapshot?.group;
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision(value => value + 1);
  const [history, setHistory] = useState<HistoryPage[]>([]);
  const { before = '', archive = null } = history[history.length - 1] ?? {};
  const params = new URLSearchParams();
  if (before) params.set('before', before);
  if (archive !== null) params.set('archive', String(archive));
  const query = params.toString();
  const current = !history.length;
  const loaded = snapshot?.query === query;
  const scroll = useRef<HTMLDivElement>(null);
  useCompanionRead(scroll, group?.thread_id ?? null, tab === 'Chat' && loaded && !before
    ? group?.read_position : undefined);
  const content = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  function openTab(next: typeof tab) {
    if (next === 'Chat') stick.current = true;
    setMenu(false);
    setTab(next);
  }
  function showPages(pages: HistoryPage[]) {
    setHistory(pages);
    openTab('Chat');
  }
  useEffect(() => {
    const controller = new AbortController();
    let timer: number;
    let running = false;
    let again = false;
    let denied = false;
    async function load() {
      if (controller.signal.aborted || denied || document.hidden) return;
      if (running) { again = true; return; }
      running = true;
      again = false;
      window.clearTimeout(timer);
      let delay = tab === 'Chat' && current ? 4000 : 15000;
      try {
        const { data } = await apiClient.get<Group>(path + '?' + query, { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (String(data.id) !== id) throw new Error('Group changed');
        setSnapshot({ group: data, query });
        // Membership and turn status can change without a message.
        if (companionLive.online && tab === 'Chat' && current &&
            !data.messages.some(message => pendingTurn(message.status))) delay = 60000;
        setError('');
      } catch (reason) {
        if (controller.signal.aborted) return;
        if ([401, 403, 404].includes((reason as { status?: number }).status ?? 0)) {
          denied = true;
          setSnapshot(undefined);
          setError('You no longer have access to this companion.');
          return;
        }
        setError('Unable to refresh. Trying again…');
      } finally { running = false; }
      timer = window.setTimeout(load, again ? 1 : delay);
    }
    const unsubscribe = companionLive.subscribe(event => {
      if (event !== 'read' && current) void load();
    });
    document.addEventListener('visibilitychange', load);
    void load();
    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', load);
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [path, revision, tab, id, query, current]);

  useLayoutEffect(() => {
    const viewport = scroll.current;
    if (!viewport || !content.current || !loaded || tab !== 'Chat') return;
    const align = () => {
      if (stick.current) viewport.scrollTop = viewport.scrollHeight;
    };
    align();
    const observer = new ResizeObserver(align);
    observer.observe(viewport);
    observer.observe(content.current);
    return () => observer.disconnect();
  }, [loaded, tab, query]);

  if (!group) return <div className="companion-state">
    <Link to={directoryPath(memory)}>← Your companions</Link>
    {error ? <p role="alert">{error}</p> : <p role="status">Opening shared chat…</p>}
  </div>;

  const earlier = group.before ? { before: group.before, archive }
    : group.previous_chat !== null ? { before: '', archive: group.previous_chat } : null;
  const memberLabel = group.owner ? 'Members & sharing' : 'Members';
  const count = group.members.length;
  return <>
    <header className="cg-header">
      <Link to={directoryPath(memory)} aria-label="Your companions"><ArrowLeft size={20} /></Link>
      <button className="cg-identity" onClick={() => openTab('Members')} aria-label={group.name + ', shared companion, ' + count + ' members. View members'}>
        <SapiensPresence tone="orange" size={34} />
        <span><strong>{group.name}</strong><small>Shared companion · {count} {count === 1 ? 'member' : 'members'}</small></span>
      </button>
      <ChatRefresh />
      <Dialog open={menu} onOpenChange={setMenu}>
        <DialogTrigger aria-label="Shared chat menu"><Menu size={21} /></DialogTrigger>
        <DialogContent className="cg-menu product-surface science-product-theme product-dialog">
          <DialogTitle>{group.name}</DialogTitle>
          <DialogDescription>Everyone here can read all chats, files and memories, including those from before they joined.</DialogDescription>
          <button onClick={() => openTab('Members')}><Users />{memberLabel}</button>
          <button onClick={() => openTab('Memories')}><BookOpen />Shared memories</button>
          {current && <button disabled={!loaded || !earlier} onClick={() => earlier && showPages([earlier])}>
            <History />{loaded && !earlier ? 'No earlier conversations' : 'Conversation history'}
          </button>}
          {(!current || tab !== 'Chat') && <button onClick={() => showPages([])}><ArrowLeft />Back to current chat</button>}
        </DialogContent>
      </Dialog>
    </header>
    {error && <p role="alert">{error}</p>}
    {tab !== 'Chat' && <button className="cg-return" onClick={() => openTab('Chat')}>
      <ArrowLeft size={18} />{current ? 'Back to current chat' : 'Back to history'}
    </button>}
    <div className="cg-page cg-details" hidden={tab !== 'Members'}>
      <h2>{memberLabel}</h2>
      <Members initialCode={initialCode} group={group} refresh={refresh} />
    </div>
    {tab === 'Memories' && <div className="cg-page cg-details">
      <h2>Shared memories</h2>
      <Memories path={path} />
    </div>}
    {tab === 'Chat' && <>
      {!current && <button className="cg-return" onClick={() => showPages([])}>
        <ArrowLeft size={18} />Back to current chat
      </button>}
      <div className="companion-thread relative flex min-h-0 flex-1 flex-col">
        <div ref={scroll} key={query} className="workspace-scrollbar overflow-y-auto" onScroll={event => {
          const el = event.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}>
          <div ref={content}>
            {!loaded ? <p role="status">{error ? 'Waiting to reconnect…' : 'Loading messages…'}</p> : <>
              {earlier && (!current || group.before) && <button className="cg-history" onClick={() => showPages([...history, earlier])}>
                {group.before ? 'Earlier messages' : 'Previous conversation'}
              </button>}
              <GroupMessages path={path} name={group.name} messages={group.messages} live={current && !error} />
            </>}
          </div>
        </div>
      </div>
      {current && loaded && <GroupComposer path={path} id={id} refresh={() => { stick.current = true; refresh(); }} />}
      {!current && <footer className="cg-history-bar">
        <span>History · Read only</span>
        {history.length > 1 && <button onClick={() => showPages(history.slice(0, -1))}>Newer messages →</button>}
      </footer>}
    </>}
  </>;
}

export function GroupPage() {
  const { groupId } = useParams();
  if (groupId && /^[1-9]\d*$/.test(groupId)) return <main className="product-surface science-product-theme companion-shell cg-shared">
    <div className="cg-room workspace-conversation"><Room key={groupId} id={groupId} /></div>
  </main>;
  return <main className="product-surface science-product-theme cg-page">
    <div className="cg-directory">
      {!groupId ? <JoinCompanion /> : <Link to={directoryPath(memory)}>Your companions</Link>}
    </div>
  </main>;
}
