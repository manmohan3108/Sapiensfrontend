import { useSapiensStore } from "../../../app/core/state/sapiensStore";
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { invitationCode } from '../../../app/core/auth/navigation';
import { apiClient } from '../../../app/core/api/apiClient';
import { directoryPath } from '../../registry';
import { memory } from '../manifest';
import { ChatRefresh } from '../../../app/components/navigation/ChatRefresh';
import { GroupChat, type Message } from './GroupChat';
import '../../../styles/science-product-theme.css';
import '../../../styles/companion-groups.css';

const root = '/companion/groups/';
const home = '/companion/groups';
type Summary = { id: number; name: string; owner: boolean };
type Member = Summary & { relationship: string };
type Group = Summary & { activity: string; legacy_defaults: boolean; members: Member[]; me: number; invited: boolean; messages: Message[]; before: string | null; previous_chat: number | null };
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
      <p>Everyone in this group can read past and future chats, files and memories, including what you share. Join only if you trust the sender.</p>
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
    {group.owner && <>
      {(group.activity !== "active" || group.legacy_defaults) && <button disabled={busy} onClick={() => void change("activate")}>{group.legacy_defaults ? "Activate background thinking and follow-ups" : "Activate Companion"}</button>}
      {code && group.invited && <InvitationActions key={code} code={code} name={group.name} />}
      <small>Members can read all past and future chats, files and memories. Replies may include profile details. With guests, the companion can use public tools and fresh browser sessions but loses access to saved accounts.</small>
      {!code && <p>{group.invited ? 'Replacing the invitation disables the previous link and code.' : 'Create a one-use link valid for 24 hours. Nothing is sent automatically.'}</p>}
      <nav>
        {!code && <button className="cg-primary" disabled={busy} onClick={() => void change("invite")}>{group.invited ? "Replace invitation" : "Create invitation"}</button>}
        {group.invited && <button disabled={busy} onClick={() => void change("revoke")}>Cancel invitation</button>}
      </nav>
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
          <GroupChat path={path} id={id} messages={group.messages} older={!!before || archive !== null || tab !== 'Chat'}
            refreshFailed={!!error} refresh={() => { stick.current = true; refresh(); }} />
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
