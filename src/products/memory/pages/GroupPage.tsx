import { useSapiensStore } from "../../../app/core/state/sapiensStore";
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { apiClient } from '../../../app/core/api/apiClient';
import { directoryPath } from '../../registry';
import { memory } from '../manifest';
import { ChatRefresh } from '../../../app/components/navigation/ChatRefresh';
import { GroupChat, type Message } from './GroupChat';
import '../../../styles/science-product-theme.css';
import '../../../styles/companion-groups.css';

const root = '/companion/groups/';
const home = '/memory/groups';
type Summary = { id: number; name: string; owner: boolean };
type Member = Summary & { relationship: string };
type Group = Summary & { activity: string; legacy_defaults: boolean; members: Member[]; me: number; invited: boolean; messages: Message[]; before: string | null; previous_chat: number | null };
type MemoryPage = { more: boolean; items: { id: string; text: string; time?: string }[] };
function JoinCompanion() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      const { data } = await apiClient.post<{ id: number }>(root + 'join', fields);
      navigate(home + '/' + data.id, { replace: true });
    } catch (reason) {
      setError((reason as Error).message || 'Could not join this companion.');
    } finally { setBusy(false); }
  }
  return <>
    <Link to={directoryPath(memory)}><ArrowLeft size={18} /> Your companions</Link>
    <h1>Join with a code</h1>
    <p>Everyone with access can read past and future chats, documents and memories.</p>
    <form onSubmit={submit}>
      <label>Invitation code<input required name="code" maxLength={100} autoComplete="off" /></label>
      <label>Your display name<input required name="display_name" maxLength={80} /></label>
      <label>Relationship or role (optional)<input name="relationship" maxLength={100} placeholder="For example, Priya’s father" /></label>
      <button className="cg-primary" disabled={busy}>{busy ? 'Joining…' : 'Join companion'}</button>
    </form>
    {error && <p role="alert">{error}</p>}
  </>;
}


function Members({ group, refresh, initialCode }: { group: Group; refresh: () => void; initialCode: string }) {
  const [code, setCode] = useState(initialCode);
  useEffect(() => { if (!group.invited) setCode(''); }, [group.invited]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(initialCode ? 'Share this code privately. It works once and expires in 24 hours.' : '');
  async function change(action: string, fields = {}) {
    setBusy(true);
    setNotice('');
    try {
      const { data } = await apiClient.post<{ code?: string }>(root + group.id + '/members', { action, ...fields });
      if (action === 'invite' || action === 'remove' || action === 'revoke') setCode(data.code ?? '');
      setNotice(action === 'invite' ? 'Share this one-use code privately. It expires in 24 hours.' : 'Changes saved.');
      refresh();
    } catch (error) { setNotice((error as Error).message); }
    finally { setBusy(false); }
  }
  return <section>
    {group.owner && <>
      {(group.activity !== "active" || group.legacy_defaults) && <button disabled={busy} onClick={() => void change("activate")}>{group.legacy_defaults ? "Activate background thinking and follow-ups" : "Activate Companion"}</button>}
      {code && group.invited && <label>One-use invitation code<input readOnly value={code} onFocus={event => event.target.select()} /></label>}
      <nav>
        {code && group.invited && <button className="cg-primary" onClick={async () => {
          try { await navigator.clipboard.writeText(code); setNotice("Code copied. Send it privately. Choose Companion → Join with a code to use it."); }
          catch { setNotice("Select the code above and copy it manually."); }
        }}>Copy code</button>}
        {(!group.invited || !code) && <button className="cg-primary" disabled={busy} onClick={() => void change("invite")}>{group.invited ? "Replace invitation" : "Invite people"}</button>}
        {group.invited && <button disabled={busy} onClick={() => void change("revoke")}>Revoke code</button>}
      </nav>
      <small>Members can read the full history. When someone joins, the Companion can use public tools and fresh browser sessions. It loses access to saved accounts.</small>
    </>}
    {notice && <p role="status">{notice}</p>}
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

function Room({ id }: { id: string }) {
  const path = root + id;
  const location = useLocation();
  const navigate = useNavigate();
  const [initialCode] = useState<string>(location.state?.inviteCode || '');
  const [tab, setTab] = useState(initialCode || location.state?.members ? 'Members' : 'Chat');
  useEffect(() => {
    const store = useSapiensStore.getState();
    if (location.state?.inviteCode && store.currentSapiens?.id === id) store.setCurrentSapiens(null);
    if (location.state?.inviteCode || location.state?.members) navigate(location.pathname, { replace: true, state: null });
  }, [id, location, navigate]);
  const [group, setGroup] = useState<Group>();
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision(value => value + 1);
  const [before, setBefore] = useState('');
  const [archive, setArchive] = useState<number | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  useEffect(() => {
    const controller = new AbortController();
    let timer: number;
    async function load() {
      try {
        const params = new URLSearchParams();
        if (before) params.set('before', before);
        if (archive !== null) params.set('archive', String(archive));
        const { data } = await apiClient.get<Group>(path + '?' + params.toString(), { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (String(data.id) !== id) throw new Error('Group changed');
        setGroup(data);
        setError('');
      } catch (reason) {
        if (controller.signal.aborted) return;
        if ([401, 403, 404].includes((reason as { status?: number }).status ?? 0)) {
          setGroup(undefined);
          setError('You no longer have access to this companion.');
          return;
        }
        setError('Unable to refresh. Trying again…');
      }
      timer = window.setTimeout(load, tab === 'Chat' && !before && archive === null ? 4000 : 15000);
    }
    void load();
    return () => { clearTimeout(timer); controller.abort(); };
  }, [path, revision, tab, id, before, archive]);
  useEffect(() => {
    if (tab === 'Chat' && stick.current && scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [group, tab]);
  return <>
    <div className="flex items-center justify-between">
      <Link to={directoryPath(memory)}><ArrowLeft size={18} /> Your companions</Link>
      {group && tab === 'Chat' && <ChatRefresh />}
    </div>
    {error && <p role="alert">{error}</p>}
    {!group ? !error && <p role="status">Opening group…</p> : <>
      <h1>{group.name}</h1>
      <p>{group.members.length === 1 ? "Only you" : group.members.length + " members"} · {group.activity}</p>
      <nav aria-label="Group">{['Chat', 'Members', 'Memories'].map(label =>
        <button key={label} aria-pressed={tab === label} onClick={() => { stick.current = true; scroll.current?.scrollTo(0, 0); setTab(label); }}>{label === "Members" && group.owner ? "Members & invite" : label}</button>)}</nav>
      <div className="cg-scroll" ref={scroll} onScroll={event => {
        const el = event.currentTarget;
        stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
      }}>
        <div hidden={tab !== "Members"}><Members initialCode={initialCode} group={group} refresh={refresh} /></div>
        {tab === 'Memories' && <Memories path={path} />}
        <div hidden={tab !== 'Chat'}>
          <nav>{group.before && <button onClick={() => { stick.current = true; setBefore(group.before!); }}>Earlier messages</button>}
            {group.previous_chat != null && <button onClick={() => { stick.current = true; setArchive(group.previous_chat); setBefore(''); }}>Previous conversation</button>}
            {(before || archive !== null) && <button onClick={() => { stick.current = true; setArchive(null); setBefore(''); }}>Latest messages</button>}</nav>
          {archive !== null && <p>Earlier conversation · Read only</p>}
          <GroupChat path={path} id={id} messages={group.messages} older={!!before || archive !== null || tab !== 'Chat'} refresh={() => { stick.current = true; refresh(); }} />
        </div>
      </div>
    </>}
  </>;
}

export function GroupPage() {
  const { groupId } = useParams();
  return <main className="product-surface science-product-theme cg-page">
    <div className={groupId ? 'cg-room' : 'cg-directory'}>
      {!groupId ? <JoinCompanion /> : /^[1-9]\d*$/.test(groupId) ? <Room key={groupId} id={groupId} /> : <Link to={directoryPath(memory)}>Your companions</Link>}
    </div>
  </main>;
}
