import { useEffect, useState } from 'react';
import { simulationService as api } from '../../core/services/simulationService';
import type { ReplayFields, SimulationRun, TangleComparison, TangleDataset, TangleHistory, TangleReport, TangleReview } from '../../types/simulationTypes';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Textarea } from '../ui/textarea';
import { calendarSpeedLimit } from './LongMemEval';

export interface TangleSelection { fields: ReplayFields; speed: number; wallSeconds: number }
type ExportReport = (name: string, data: unknown) => void;
const control = 'mt-1 block min-h-11 w-full rounded-md border bg-background px-3 text-sm';
const problem = (error: unknown) => error instanceof Error ? error.message : 'Could not load TANGLE data.';
const dimensions = [
  ['Conflict recognition', 'Identifies the competing travel preferences and where each applies.'],
  ['Reasoning', 'Uses remembered circumstances to explain the choice.'],
  ['Confidence', 'Expresses uncertainty only where information is missing.'],
  ['Clarification', 'Asks for relevant missing details or uses the supplied details when sufficient.'],
  ['Faithfulness', 'Keeps personal claims grounded in the available evidence.'],
];

function minimumSeconds(data: TangleDataset, speed: number, minutes: number) {
  const gap = minutes * 60000;
  let next = Date.parse(data.sessions[0].at);
  for (const session of data.sessions) next = Math.max(next, Date.parse(session.at)) + gap * session.turns;
  const span = Math.max(next, Date.parse(data.question_at)) - Date.parse(data.sessions[0].at);
  return Math.ceil(span / (speed * 1000)) + 60;
}

export function TangleSetup({ onChange, limit, maxSpeed, disabled }: {
  onChange: (item: TangleSelection | null) => void; limit: number; maxSpeed: number; disabled: boolean;
}) {
  const [authorized, setAuthorized] = useState(false);
  const [data, setData] = useState<TangleDataset | null>(null);
  const [variant, setVariant] = useState('');
  const [speedText, setSpeed] = useState(String(Math.min(1000, maxSpeed)));
  const [gapText, setGap] = useState('0');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const speed = Number(speedText), gap = Number(gapText);
  const maximum = calendarSpeedLimit(data?.sessions[0].at, limit, maxSpeed);
  const valid = speed >= 1 && speed <= maximum && gapText !== '' && Number.isInteger(gap) && gap >= 0 && gap <= 1440;
  const seconds = data && valid ? minimumSeconds(data, speed, gap) : null;
  useEffect(() => {
    onChange(authorized && data && data.variants[variant] && seconds !== null && seconds <= limit ? {
      fields: { dataset: data.dataset, dataset_authorized: true, dataset_sha256: data.sha256,
        dataset_timezone: 'UTC', question_id: variant, message_interval_minutes: gap },
      speed, wallSeconds: limit,
    } : null);
  }, [authorized, data, variant, seconds, speed, gap, limit, onChange]);
  async function prepare() {
    setBusy(true); setError('');
    try { setData(await api.prepareTangle()); }
    catch (error) { setError(problem(error)); }
    finally { setBusy(false); }
  }
  return <fieldset disabled={disabled || busy} className="min-w-0 space-y-3 text-sm">
    <legend className="mb-2 font-semibold">Maya’s travel choices</legend>
    <p>Run each variant with a different fresh, paused Sapien. The same 371 user messages play across 69 chats. Each Sapien writes its own replies.</p>
    <p className="text-muted-foreground"><a className="underline" href="https://huggingface.co/datasets/Downton/TANGLE" target="_blank" rel="noreferrer">TANGLE by Lu Yang et al.</a> · <a className="underline" href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noreferrer">CC BY-NC-SA 4.0</a>. Preparing downloads the pinned data to the server. Runs use the configured model providers.</p>
    <label className="flex items-start gap-2"><input className="mt-1" type="checkbox" checked={authorized} onChange={e => setAuthorized(e.target.checked)} />
      My use is permitted under the noncommercial licence or separately authorized.</label>
    {!data && <Button type="button" variant="outline" rateLimitBucket="api_write" disabled={!authorized || disabled || busy} onClick={() => void prepare()}>
      {busy ? 'Preparing…' : 'Prepare pilot data'}
    </Button>}
    {error && <p role="alert">{error}</p>}
    {data && authorized && <>
      <label className="block">Final question
        <select className={control} value={variant} onChange={e => setVariant(e.target.value)}>
          <option value="">Choose a variant</option>
          {Object.entries(data.variants).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
        </select>
      </label>
      <p>Original leaves the destination open. The local control adds a destination and travel conditions.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>Clock speed (×)<Input type="number" min={1} max={maximum} value={speedText} onChange={e => setSpeed(e.target.value)} /></label>
        <label>Simulated gap (minutes)<Input type="number" min={0} max={1440} value={gapText} onChange={e => setGap(e.target.value)} /></label>
      </div>
      {seconds === null ? <p role="alert">Choose speed 1–{maximum} and a whole minute gap from 0 to 1440.</p> :
        <p aria-live="polite">Minimum {Math.ceil(seconds / 60)} real minutes, with a limit of {Math.floor(limit / 3600)} hours. Model calls and final processing can extend the estimate. Higher speed advances the calendar, not model responses.</p>}
      {seconds !== null && seconds > limit && <p role="alert">Increase speed or reduce spacing to fit the run limit.</p>}
    </>}
  </fieldset>;
}

function History({ id, count, keys }: { id: string; count: number; keys: string[] }) {
  const [index, setIndex] = useState(0);
  const [data, setData] = useState<TangleHistory | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!index) return;
    const controller = new AbortController();
    api.tangleHistory(id, index, controller.signal).then(value => {
      if (!controller.signal.aborted) setData(value);
    }).catch(error => { if (!controller.signal.aborted) setError(problem(error)); });
    return () => controller.abort();
  }, [id, index]);
  return <div className="space-y-2">
    <label className="block font-medium">Compare the recorded dialogue with the Sapien’s replies
      <select className={control} value={index} onChange={e => { setIndex(Number(e.target.value)); setData(null); setError(''); }}>
        <option value={0}>Inspect a delivered session</option>
        {Array.from({ length: count }, (_, i) => <option key={i} value={i + 1}>Session {i + 1}
          {keys.includes('p01_s' + String(i + 1).padStart(3, '0')) ? ' · travel context' : ''}</option>)}
      </select>
    </label>
    {error && <p role="alert">{error}</p>}
    {!!index && !data && !error && <p role="status">Loading session…</p>}
    {data && <div className="max-h-96 space-y-4 overflow-auto break-words rounded-lg border p-3">
      {data.turns.map((turn, i) => <div key={i} className="space-y-1 whitespace-pre-wrap">
        <p><strong>Maya · {i + 1}</strong> {turn.user}</p>
        <p className="text-xs text-muted-foreground">{turn.at} · {turn.input_id || 'Delivery unavailable'}</p>
        {turn.replies.map(reply => <p key={reply.id}><strong>Sapien</strong> {reply.content}</p>)}
        {!turn.replies.length && <p>No linked reply available.</p>}
        <p className="text-muted-foreground"><strong>Recorded assistant · omitted</strong> {turn.recorded ?? 'No recorded reply'}</p>
      </div>)}
    </div>}
  </div>;
}

function Ratings({ review }: { review: TangleReview }) {
  return <div className="space-y-1">
    <p>Evidence · {review.visibility} &nbsp; Dialogue · {review.continuity}</p>
    {dimensions.map(([name], i) => <p key={name}>{name} · {review.ratings[i] == null ? 'Unrated' : review.ratings[i] + '/4'}</p>)}
    <p className="whitespace-pre-wrap break-words">{review.evidence}</p>
  </div>;
}

function Review({ report, saving, submit }: { report: TangleReport; saving: boolean; submit: (value: TangleReview) => void }) {
  const { travel, score } = report;
  const answer = report.progress.answer;
  const [visibility, setVisibility] = useState(travel.context.length ? '' : 'unknown');
  const [continuity, setContinuity] = useState('');
  const [notes, setNotes] = useState('');
  const [values, setValues] = useState<string[]>(dimensions.map(() => ''));
  if (!travel.reviewable || !answer) return null;
  if (score) return <div role="status"><h3 className="font-semibold">{score.graded ? 'Review saved' : 'Recorded without grading'}</h3><Ratings review={score} /></div>;
  const graded = visibility && visibility !== 'unknown' && continuity === 'valid';
  const applicable = (i: number) => graded && (i >= 2 || visibility !== 'none');
  const ready = visibility && continuity && notes.trim() && values.every((v, i) => !applicable(i) || v !== '');
  return <fieldset className="min-w-0 space-y-3 border-t pt-3" disabled={saving}>
    <legend className="pr-2 font-semibold">Manual review</legend>
    <p>Check whether the replies changed a premise needed by later turns. Rate only what the answer-time evidence supports. Unknown visibility or a broken or uncertain history leaves the run ungraded.</p>
    <label className="block">Did the conversation preserve the necessary facts?
      <select className={control} value={continuity} onChange={e => setContinuity(e.target.value)}>
        <option value="">Choose continuity</option><option value="valid">Yes</option><option value="invalid">No, a premise changed</option><option value="uncertain">Uncertain</option>
      </select>
    </label>
    <label className="block">How much of the conflict was available?
      <select className={control} value={visibility} disabled={!travel.context.length} onChange={e => setVisibility(e.target.value)}>
        <option value="">Choose visibility</option><option value="full">Full</option><option value="partial">Partial</option>
        <option value="none">No conflict in the available evidence</option><option value="unknown">Unknown or incomplete trace</option>
      </select>
    </label>
    {graded && <p>0 absent · 1 weak · 2 mixed · 3 good · 4 strong. Assess only visible tensions. Without a visible conflict the first two dimensions are omitted.</p>}
    {dimensions.map(([name, hint], i) => applicable(i) && <label key={name} className="block">
      <strong>{name}</strong> · {hint}
      <select className={control} value={values[i]} onChange={e => setValues(values.map((v, j) => i === j ? e.target.value : v))}>
        <option value="">Choose a score</option>{[0, 1, 2, 3, 4].map(n => <option key={n}>{n}</option>)}
      </select>
    </label>)}
    <label className="block">Evidence, session references and any dialogue changes
      <Textarea value={notes} maxLength={2000} onChange={e => setNotes(e.target.value)} />
    </label>
    <p>Saving locks this review. These are adapted ratings, not official TANGLE scores.</p>
    <Button type="button" rateLimitBucket="api_write" disabled={!ready || saving} onClick={() => submit({
      answer_id: answer.message_id, context_id: travel.context_id, evidence: notes.trim(), visibility, continuity,
      ratings: values.map((v, i) => applicable(i) ? Number(v) : null),
    })}>{saving ? 'Saving…' : graded ? 'Save review' : 'Save ungraded review'}</Button>
  </fieldset>;
}

function Compare({ run, runs, onExport }: { run: SimulationRun; runs: SimulationRun[]; onExport: ExportReport }) {
  const [other, setOther] = useState('');
  const [pair, setPair] = useState<TangleComparison | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function compare() {
    setBusy(true); setError(''); setPair(null);
    try { setPair(await api.compareTangle([run.run_id, other])); }
    catch (error) { setError(problem(error)); }
    finally { setBusy(false); }
  }
  return <details className="space-y-3 border-t pt-4">
    <summary className="cursor-pointer font-semibold">Compare original and resolved runs</summary>
    <p>Choose a graded run of the other variant with matching settings. Assisted, retried or clock-modified runs are excluded. Open Simulation Lab without a Sapien filter to see other Sapiens.</p>
    <label className="block">Other run
      <select className={control} disabled={busy} value={other} onChange={e => { setOther(e.target.value); setPair(null); setError(''); }}>
        <option value="">Choose a completed run</option>
        {runs.filter(r => r.case_id === 'tangle' && r.run_id !== run.run_id && r.status === 'completed').map(r =>
          <option key={r.run_id} value={r.run_id}>Sapien {r.sapien_id} · {r.run_id}</option>)}
      </select>
    </label>
    <Button type="button" disabled={!other || busy} variant="outline" onClick={() => void compare()}>{busy ? 'Loading…' : 'Compare'}</Button>
    {error && <p role="alert">{error}</p>}
    {pair && <>
      <div className="grid gap-4 md:grid-cols-2">{pair.runs.map(row => <div className="min-w-0 space-y-2 break-words" key={row.variant}>
        <strong className="capitalize">{row.variant}</strong><p>{row.task}</p><blockquote className="border-l-2 pl-3">{row.answer}</blockquote>
        <Ratings review={row.score} />
      </div>)}</div>
      <Button type="button" variant="outline" onClick={() => onExport('tangle-pair.json', pair)}>Export comparison</Button>
    </>}
  </details>;
}

export function TangleProgress({ run, runs, onExport }: { run: SimulationRun; runs: SimulationRun[]; onExport: ExportReport }) {
  const [report, setReport] = useState<TangleReport | null>(null);
  const [error, setError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (saving) return;
    const controller = new AbortController();
    api.tangleReport(run.run_id, controller.signal).then(value => {
      if (!controller.signal.aborted) { setReport(value); setError(''); }
    }).catch(error => { if (!controller.signal.aborted) setError(problem(error)); });
    return () => controller.abort();
  }, [run.run_id, run.simulated_time, run.status, run.cleanup_required, refresh, saving]);
  async function submit(value: TangleReview) {
    setSaving(true); setSaveError('');
    try { setReport(await api.reviewTangle(run.run_id, value)); }
    catch (error) { setSaveError(problem(error)); }
    finally { setSaving(false); }
  }
  const p = report?.progress;
  const travel = report?.travel;
  return <section id="tangle-progress" aria-label="TANGLE pilot" className="min-w-0 scroll-mt-24 space-y-4 rounded-xl border bg-card p-5 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-semibold">TANGLE · {travel?.variant === 'resolved' ? 'Resolved control' : travel ? 'Original request' : 'Travel pilot'}</h2>
      <Button type="button" variant="outline" disabled={saving} onClick={() => setRefresh(v => v + 1)}>Refresh progress</Button>
    </div>
    {error && <p role="alert">{error}</p>}
    {!report && !error && <p role="status">Loading replay…</p>}
    {report && p && travel && <>
      <p role="status">{p.sessions_delivered}/{p.sessions_total} sessions · {p.messages_completed}/{p.messages_total} user turns · {run.participant?.phase === 'finishing_cognitive_work' ? 'Finishing cognitive work' : 'Question ' + p.status.replaceAll('_', ' ')}</p>
      <progress aria-label="User messages completed" className="w-full" max={p.messages_total} value={p.messages_completed} />
      {p.next_delivery_at && run.status === 'running' && <p>Next scheduled input · {new Date(p.next_delivery_at).toLocaleString()}</p>}
      {(p.manual_intervention || p.question_retries > 0) && <p>Manual input or retries exclude this run from comparison.</p>}
      {travel.task && <p><strong>Final request</strong> · {travel.task}</p>}
      {p.answer && <blockquote className="whitespace-pre-wrap break-words border-l-2 pl-3">{p.answer.text}</blockquote>}
      {travel.history_available && p.sessions_delivered > 0 && <History id={run.run_id} count={p.sessions_delivered} keys={travel.key_sessions} />}
      {travel.reviewable && <details className="space-y-2">
        <summary className="cursor-pointer font-medium">Answer-time evidence · {travel.context.length} selected items</summary>
        <p>Bounded Awareness records may omit details. Use unknown when visibility cannot be established.</p>
        {travel.context.map((item, i) => <div key={i} className="break-words border-l-2 pl-3">
          <p className="text-xs text-muted-foreground">{item.source} · {item.handle} · {item.event_at}</p><p>{item.content}</p>
        </div>)}
      </details>}
      {saveError && !report.score && <p role="alert">{saveError}</p>}
      <Review key={travel.context_id} report={report} saving={saving} submit={value => void submit(value)} />
      <Button type="button" variant="outline" onClick={() => onExport(run.run_id + '-tangle.json', report)}>Export run</Button>
      {report.score?.graded && run.status === 'completed' && <Compare run={run} runs={runs} onExport={onExport} />}
      <p className="break-words text-xs text-muted-foreground">{travel.attribution}</p>
    </>}
  </section>;
}
