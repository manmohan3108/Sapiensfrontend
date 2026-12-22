import { useEffect, useMemo, useRef, useState } from 'react';
import { simulationService } from '../../core/services/simulationService';
import type { LongMemEvalCaseFields, LongMemEvalDataset, LongMemEvalReport, SimulationRun } from '../../types/simulationTypes';
import { Button } from '../ui/button';
import { Input } from '../ui/input';

export interface LongMemEvalSelection { fields: LongMemEvalCaseFields; wallSeconds: number; speed: number }
const problemText = (error: unknown) => error instanceof Error ? error.message : 'Request failed. Please try again.';
const duration = (seconds: number) => {
  const minutes = Math.ceil(seconds / 60);
  return [minutes >= 1440 && `${Math.floor(minutes / 1440)}d`, minutes % 1440 >= 60 && `${Math.floor(minutes % 1440 / 60)}h`,
    minutes % 60 > 0 && `${minutes % 60}m`].filter(Boolean).join(' ') || '0m';
};
const date = (value: string | null) => value ? new Date(value).toLocaleString() : 'None scheduled';

export function calendarSpeedLimit(start: string | undefined, seconds: number, maximum: number) {
  if (!start || seconds <= 0) return maximum;
  const available = Date.UTC(9999, 11, 31, 23, 59, 59) - Date.parse(start);
  return Math.min(maximum, Math.floor(available / (seconds * 1000)));
}

export function LongMemEvalSetup({ onChange, maxWallSeconds, maxSpeed, disabled, paced }: {
  paced: boolean;
  onChange: (value: LongMemEvalSelection | null) => void; maxWallSeconds: number; maxSpeed: number; disabled: boolean;
}) {
  const [clockSpeed, setClockSpeed] = useState('1');
  const [spacing, setSpacing] = useState('20');
  const [pool, setPool] = useState('3');
  const [dataset, setDataset] = useState<'s_cleaned' | 'm_cleaned'>('s_cleaned');
  const [data, setData] = useState<LongMemEvalDataset | null>(null);
  const [query, setQuery] = useState('');
  const [questionId, setQuestionId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const chosen = data?.cases.find(item => item.question_id === questionId);
  const speed = Number(clockSpeed);
  const speedLimit = calendarSpeedLimit(chosen?.first_session_utc, maxWallSeconds, maxSpeed);
  const validSpeed = Number.isFinite(speed) && speed >= 1 && speed <= speedLimit;
  const minutes = Number(spacing);
  const chats = Number(pool);
  const validSpacing = spacing !== '' && Number.isInteger(minutes) && minutes >= 0 && minutes <= 1440;
  const validPool = Number.isInteger(chats) && chats >= 1 && chats <= 100;
  const preview = useMemo(() => paced && data && chosen && validSpeed && validSpacing ? {
    dataset: data.dataset, dataset_sha256: data.sha256, question_id: chosen.question_id,
    message_interval_minutes: String(minutes), speed: String(speed),
  } : null, [paced, data, chosen, validSpeed, validSpacing, minutes, speed]);
  const [estimate, setEstimate] = useState<{ input: NonNullable<typeof preview>; seconds?: number; error?: string } | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!preview) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const result = await simulationService.longMemEvalDuration(preview,
          AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]));
        if (!controller.signal.aborted) setEstimate({ input: preview, seconds: result.minimum_wall_seconds });
      } catch (error) {
        if (!controller.signal.aborted) setEstimate({ input: preview, error: problemText(error) });
      }
    }, 300);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [preview, retry]);
  const current = estimate?.input === preview ? estimate : null;
  const minimum = paced ? current?.seconds : chosen && validSpeed && chosen.history_seconds >= 0
    ? Math.ceil(chosen.history_seconds / speed) + 60 : undefined;
  const allowed = minimum !== undefined && minimum <= maxWallSeconds && (!paced || validPool);
  useEffect(() => {
    onChange(allowed && data && chosen ? { fields: { dataset: data.dataset, question_id: chosen.question_id,
      dataset_sha256: data.sha256, dataset_timezone: 'UTC',
      ...(paced ? { message_interval_minutes: minutes, chat_count: chats } : {}) }, wallSeconds: maxWallSeconds, speed } : null);
  }, [allowed, data, chosen, maxWallSeconds, speed, onChange, paced, minutes, chats]);
  async function load() {
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    setLoading(true); setError(''); setData(null); setQuestionId(''); onChange(null);
    try {
      const result = await simulationService.longMemEvalDataset(dataset, AbortSignal.any([controller.signal, AbortSignal.timeout(31 * 60_000)]));
      if (!controller.signal.aborted) setData(result);
    } catch (error) { if (!controller.signal.aborted) setError(`${problemText(error)} The server may still be preparing the dataset. Retry loading; no run has been created.`); }
    finally { if (!controller.signal.aborted) setLoading(false); }
  }
  const matches = data?.cases.filter(item => `${item.question_id} ${item.question_type}`.toLowerCase().includes(query.toLowerCase())) || [];
  const visible = matches.slice(0, 100);
  return <fieldset disabled={disabled} className="min-w-0 space-y-3">
    <legend className="font-medium">Natural interaction</legend>
    <p className="text-sm text-muted-foreground">Choose a fresh, paused Sapien. It processes each user message and writes its own replies. Each turn can incur model charges.</p>
    <label className="block text-sm">Clock speed (×)
      <Input name="benchmark-speed" type="number" inputMode="decimal" min={1} max={speedLimit} step="any"
        className="mt-1 w-32" value={clockSpeed} onChange={event => setClockSpeed(event.target.value)}
        aria-invalid={!validSpeed} aria-describedby="benchmark-speed-help" />
    </label>
    <p id="benchmark-speed-help" className="text-sm text-muted-foreground">
      {validSpeed ? '1× is real time. Higher speeds shorten gaps between sessions. Replies still take real time.' : `Enter a speed from 1× to ${speedLimit}×.`}
    </p>
    {paced && <>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="min-w-0 text-sm">Minimum gap (simulated minutes)
          <Input name="benchmark-gap" type="number" inputMode="numeric" min={0} max={1440} step={1}
            className="mt-1" value={spacing} onChange={event => setSpacing(event.target.value)}
            aria-invalid={!validSpacing} aria-describedby="benchmark-gap-help" />
        </label>
        <label className="min-w-0 text-sm">History chat pool
          <Input name="benchmark-chats" type="number" inputMode="numeric" min={1} max={100} step={1}
            className="mt-1" value={pool} onChange={event => setPool(event.target.value)}
            aria-invalid={!validPool} aria-describedby="benchmark-chats-help" />
        </label>
      </div>
      <p id="benchmark-gap-help" className="text-sm text-muted-foreground" aria-live="polite">
        {validSpacing ? 'Each message waits for the gap and the previous turn to finish. Use 0 for no extra spacing.' : 'Enter 0 to 1,440 whole minutes.'}
      </p>
      <p id="benchmark-chats-help" className="text-sm text-muted-foreground" aria-live="polite">
        {validPool ? 'Sessions share up to this many chats in a repeatable order. The final question gets a fresh chat.' : 'Choose a whole number from 1 to 100 chats.'}
      </p>
    </>}
    <label className="block text-sm">Dataset
      <select name="benchmark-dataset" className="mt-1 min-h-11 w-full rounded-md border bg-background px-3 text-foreground focus-visible:outline focus-visible:outline-2" value={dataset} onChange={event => {
        request.current?.abort(); setLoading(false); setError(''); setData(null); setQuestionId(''); setQuery(''); onChange(null);
        setDataset(event.target.value as typeof dataset);
      }}><option value="s_cleaned">LongMemEval S</option><option value="m_cleaned">LongMemEval M — longer histories</option></select>
    </label>
    <Button type="button" variant="outline" disabled={loading} onClick={() => void load()}>{loading ? 'Preparing dataset…' : data ? 'Reload questions' : 'Load questions'}</Button>
    {loading && <p role="status" className="text-sm">The first load downloads and validates the dataset. This can take several minutes. You can leave this page; no run starts here.</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {data && <>
      <Input name="benchmark-search" aria-label="Find a benchmark question" autoComplete="off" placeholder="Search question ID or category…" value={query} onChange={event => setQuery(event.target.value)} />
      <label className="block text-sm">Question
        <select name="benchmark-question" className="mt-1 min-h-11 w-full rounded-md border bg-background px-3 text-foreground focus-visible:outline focus-visible:outline-2" value={questionId} onChange={event => setQuestionId(event.target.value)}>
          <option value="">Choose one question</option>
          {chosen && !visible.includes(chosen) && <option value={chosen.question_id}>{chosen.question_id} · {chosen.question_type}</option>}
          {visible.map(item => <option key={item.question_id} value={item.question_id}>{item.question_id} · {item.question_type}</option>)}
        </select>
      </label>
      <p className="text-xs text-muted-foreground">{matches.length} matches{matches.length > 100 ? '; showing the first 100. Refine your search.' : ''}. Expected answers are not shown.</p>
    </>}
    {chosen && <div className="space-y-1 rounded-md bg-muted/40 p-3 text-sm">
      <p>{chosen.session_count} recorded sessions · {chosen.question_type}</p>
      {preview && !current && <p role="status">Calculating duration…</p>}
      {current?.error && <div role="alert">
        <p className="text-destructive">{current.error}</p>
        <Button type="button" variant="outline" onClick={() => { setEstimate(null); setRetry(value => value + 1); }}>Retry preview</Button>
      </div>}
      {minimum !== undefined && <p aria-live="polite">Minimum active time at {speed}× is <strong>{duration(minimum)}</strong>,
        including {paced && 'message spacing and '}one minute of overhead. Slow replies can extend the run.</p>}
      <p>Replies have no separate time limit. The whole run can use up to {duration(maxWallSeconds)} of active time.</p>
      <p>Scores are experimental. Follow-ups and expected answers may depend on the original replies.</p>
      {!paced && chosen.history_seconds < 0 && <p role="alert" className="text-destructive">The question predates its history. Choose another case.</p>}
      {minimum !== undefined && minimum > maxWallSeconds && <p role="alert" className="text-destructive">
        This exceeds the run limit. {paced ? 'Reduce the gap or increase clock speed.' : 'Increase clock speed or choose a shorter case.'}
      </p>}
    </div>}
  </fieldset>;
}

export function LongMemEvalProgress({ run, onExport }: { run: SimulationRun; onExport: (name: string, data: unknown) => void }) {
  const [report, setReport] = useState<LongMemEvalReport | null>(null);
  const [error, setError] = useState('');
  const [grading, setGrading] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const mounted = useRef(true);
  const progressRequest = useRef<AbortController | null>(null);
  const gradingInFlight = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (gradingInFlight.current) return;
    const controller = new AbortController();
    progressRequest.current = controller;
    simulationService.benchmark(run.run_id, controller.signal).then(value => {
      if (!controller.signal.aborted) { setReport(value); setError(''); }
    }).catch(error => { if (!controller.signal.aborted) setError(problemText(error)); });
    return () => controller.abort();
  }, [run.run_id, run.simulated_time, run.status, run.cleanup_required, attempt]);
  async function grade() {
    if (gradingInFlight.current) return;
    // Ignore reads started before grading, including responses already in flight.
    gradingInFlight.current = true;
    progressRequest.current?.abort();
    setGrading(true); setError('');
    try { const value = await simulationService.gradeBenchmark(run.run_id); if (mounted.current) setReport(value); }
    catch (error) { if (mounted.current) setError(problemText(error)); }
    finally { gradingInFlight.current = false; if (mounted.current) setGrading(false); }
  }
  const hasResult = report && (report.progress.status === 'answered' ||
    (report.protocol === 'recorded-session-replay' && report.progress.status === 'timed_out'));
  const ready = hasResult &&
    ['completed', 'limit_reached'].includes(run.status) && !run.cleanup_required;
  return <section id="longmemeval-progress" className="scroll-mt-24 space-y-4 rounded-xl border bg-card p-5" aria-label="Memory benchmark progress">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">Memory benchmark</h2>
      <Button type="button" variant="outline" disabled={grading} onClick={() => setAttempt(value => value + 1)}>Refresh progress</Button></div>
    {run.messages_paused && run.status === 'running' && (
      <p role="status" className="text-sm">New messages paused. Background work and the run timer continue.</p>
    )}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {!report ? <p role="status">{error ? 'Progress is unavailable.' : 'Loading progress…'}</p> : <>
      <p className="text-sm">{report.protocol === 'natural-interaction' ? 'Natural interaction · Experimental score' : 'Recorded history'} · {report.dataset} · Question {report.hypothesis.question_id} · {report.question_type}</p>
      {report.progress.manual_intervention && <p role="status" className="text-sm">
        <strong>Assisted run.</strong> A manual message was sent. You can grade this run separately, but it cannot count toward overall accuracy.
      </p>}
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        {report.progress.chat_count != null && <>
          <div><dt className="text-muted-foreground">History messages completed</dt><dd>{report.progress.messages_completed} / {report.progress.messages_total}</dd></div>
          <div><dt className="text-muted-foreground">Replay settings</dt><dd>{report.progress.message_interval_minutes} simulated min gap · Up to {report.progress.chat_count} {report.progress.chat_count === 1 ? 'chat' : 'chats'}</dd></div>
        </>}
        <div><dt className="text-muted-foreground">Sessions completed</dt><dd>{report.progress.sessions_delivered} / {report.progress.sessions_total}</dd>
          {report.protocol === 'natural-interaction' && report.progress.sessions_delivered < report.progress.sessions_total &&
            <dd className="text-xs text-muted-foreground">User turns completed in this session: {report.progress.turn_index}</dd>}
        </div>
        <div><dt className="text-muted-foreground">Question status</dt><dd>{report.progress.status.replaceAll('_', ' ')}</dd></div>
        <div><dt className="text-muted-foreground">Earliest delivery for current turn</dt><dd>{date(report.progress.next_delivery_at)}</dd></div>
        <div><dt className="text-muted-foreground">{report.progress.question_submitted_at ? 'Question sent' : 'Original question date'}</dt><dd>{date(report.progress.question_submitted_at ?? report.progress.question_at)}</dd></div>
      </dl>
      <p className="text-xs text-muted-foreground">Dates above use your browser’s timezone. Dataset interpretation: {report.dataset_timezone}. Current clock speed: {run.speed}×.</p>
      {report.progress.answer && <div><h3 className="font-medium">Captured answer</h3><p className="mt-2 whitespace-pre-wrap break-words text-sm">{report.progress.answer.text}</p></div>}
      {!!report.progress.question_retries && <p className="text-sm">Final question retries: {report.progress.question_retries}. Report this run separately from first attempts.</p>}
      <p className="text-sm">{report.score ? `${report.score.unanswered ? 'Unanswered. ' : ''}Judge result: ${report.score.correct ? 'Correct' : 'Incorrect'} (${report.score.model}).` : 'Not graded. Finishing the run does not establish answer correctness.'}</p>
      <div className="flex flex-wrap gap-2">
        {!report.score && <Button type="button" rateLimitBucket="api_write" disabled={!ready || grading} onClick={() => void grade()}>{grading ? 'Grading…' : 'Grade answer'}</Button>}
        <Button type="button" variant="outline" disabled={!hasResult} onClick={() => onExport(
          `${run.run_id}${report.progress.manual_intervention ? '-assisted' : ''}-answer.json`, report.hypothesis)}>Export answer</Button>
      </div>
      {!report.score && <p className="text-xs text-muted-foreground">Grading is available after completion and cleanup. It uses the configured judge and may incur an API charge. Failed or stopped runs remain separate from accuracy.</p>}
    </>}
  </section>;
}
