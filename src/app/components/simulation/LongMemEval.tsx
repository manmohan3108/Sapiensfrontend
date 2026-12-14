import { useEffect, useRef, useState } from 'react';
import { simulationService } from '../../core/services/simulationService';
import type { LongMemEvalCaseFields, LongMemEvalDataset, LongMemEvalReport, SimulationRun } from '../../types/simulationTypes';
import { Button } from '../ui/button';
import { Input } from '../ui/input';

export interface LongMemEvalSelection { fields: LongMemEvalCaseFields; wallSeconds: number }
const problemText = (error: unknown) => error instanceof Error ? error.message : 'Request failed. Please try again.';
const duration = (seconds: number) => `${Math.floor(seconds / 86400)} days, ${Math.floor(seconds % 86400 / 3600)} hours, ${Math.ceil(seconds % 3600 / 60)} minutes`;
const date = (value: string | null) => value ? new Date(value).toLocaleString() : 'None scheduled';

export function LongMemEvalSetup({ onChange, maxWallSeconds, disabled }: {
  onChange: (value: LongMemEvalSelection | null) => void; maxWallSeconds: number; disabled: boolean;
}) {
  const [dataset, setDataset] = useState<'s_cleaned' | 'm_cleaned'>('s_cleaned');
  const [data, setData] = useState<LongMemEvalDataset | null>(null);
  const [query, setQuery] = useState('');
  const [questionId, setQuestionId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const chosen = data?.cases.find(item => item.question_id === questionId);
  // Match the backend's 30-minute answer allowance plus one minute to finish.
  const wallSeconds = chosen ? chosen.history_seconds + 1800 + 60 : 0;
  const allowed = Boolean(chosen && Number.isFinite(wallSeconds) && wallSeconds > 0 && wallSeconds <= maxWallSeconds);
  useEffect(() => {
    onChange(allowed && data && chosen ? { fields: { dataset: data.dataset, question_id: chosen.question_id,
      dataset_sha256: data.sha256, dataset_timezone: 'UTC', answer_timeout_seconds: 1800 }, wallSeconds } : null);
  }, [allowed, data, chosen, wallSeconds, onChange]);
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
    <legend className="font-medium">Memory benchmark</legend>
    <p className="text-sm text-muted-foreground">Use a fresh Sapien with no previous conversations or runs. The server verifies eligibility before starting.</p>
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
      <p>Estimated running time: {duration(wallSeconds)}, including 30 minutes to answer.</p>
      <p>1× real time: a two-day gap takes two real days. Recorded dates are interpreted as UTC; pausing extends the finish time.</p>
      {!allowed && <p role="alert" className="text-destructive">This case exceeds the server’s duration limit ({duration(maxWallSeconds)}) or has invalid timing. Choose another question or ask the administrator to adjust the limit. It will not be accelerated.</p>}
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
  const ready = report && ['answered', 'timed_out'].includes(report.progress.status) &&
    ['completed', 'limit_reached'].includes(run.status) && !run.cleanup_required;
  return <section id="longmemeval-progress" className="scroll-mt-24 space-y-4 rounded-xl border bg-card p-5" aria-label="Memory benchmark progress">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">Memory benchmark</h2>
      <Button type="button" variant="outline" disabled={grading} onClick={() => setAttempt(value => value + 1)}>Refresh progress</Button></div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {!report ? <p role="status">{error ? 'Progress is unavailable.' : 'Loading progress…'}</p> : <>
      <p className="text-sm">{report.dataset} · Question {report.hypothesis.question_id} · {report.question_type}</p>
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div><dt className="text-muted-foreground">History delivered</dt><dd>{report.progress.sessions_delivered} / {report.progress.sessions_total} sessions</dd></div>
        <div><dt className="text-muted-foreground">Question status</dt><dd>{report.progress.status.replaceAll('_', ' ')}</dd></div>
        <div><dt className="text-muted-foreground">Next delivery</dt><dd>{date(report.progress.next_delivery_at)}</dd></div>
        <div><dt className="text-muted-foreground">Question due</dt><dd>{date(report.progress.question_at)}</dd></div>
      </dl>
      <p className="text-xs text-muted-foreground">Dates above use your browser’s timezone. Dataset interpretation: {report.dataset_timezone}. Current clock speed: {run.speed}×.</p>
      {report.progress.answer && <div><h3 className="font-medium">Captured answer</h3><p className="mt-2 whitespace-pre-wrap break-words text-sm">{report.progress.answer.text}</p></div>}
      <p className="text-sm">{report.score ? `${report.score.unanswered ? 'Unanswered. ' : ''}Judge result: ${report.score.correct ? 'Correct' : 'Incorrect'} (${report.score.model}).` : 'Not graded. Finishing the run does not establish answer correctness.'}</p>
      <div className="flex flex-wrap gap-2">
        {!report.score && <Button type="button" rateLimitBucket="api_write" disabled={!ready || grading} onClick={() => void grade()}>{grading ? 'Grading…' : 'Grade answer'}</Button>}
        <Button type="button" variant="outline" disabled={!["answered", "timed_out"].includes(report.progress.status)} onClick={() => onExport(`${run.run_id}-answer.json`, report.hypothesis)}>Export answer</Button>
      </div>
      {!report.score && <p className="text-xs text-muted-foreground">Grading is available after completion and cleanup. It uses the configured judge and may incur an API charge. Failed or stopped runs remain separate from accuracy.</p>}
    </>}
  </section>;
}