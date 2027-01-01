import { useEffect, useState } from 'react';
import { simulationService } from '../../core/services/simulationService';
import type { McbOptions, McbReport, McbReview, McbSummary, SimulationRun } from '../../types/simulationTypes';
import { Button } from '../ui/button';
import { Textarea } from '../ui/textarea';

type ExportReport = (name: string, value: unknown) => void;
const control = 'mt-1 block min-h-11 w-full rounded-md border bg-background px-3 text-sm';
const problem = (error: unknown) => error instanceof Error ? error.message : 'Unable to load pilot data.';
const date = (value: string) => new Date(value).toLocaleString();

export const isReplay = (id?: string) => id === 'mcb' || id === 'longmemeval';

export function pilotSelection(options: McbOptions | undefined, id: string, limit: number) {
  if (!options?.items.some(item => item.id === id) || limit < options.gap_minutes * 60 + 60) return null;
  return {
    speed: 1, wallSeconds: Math.min(limit, 1800),
    fields: { dataset: options.dataset, dataset_sha256: options.sha256, dataset_timezone: 'UTC' as const, question_id: id },
  };
}

export function McbSetup({ options, value, limit, disabled, onChange }: {
  options: McbOptions; value: string; limit: number; disabled: boolean; onChange: (id: string) => void;
}) {
  return <div className="space-y-2 text-sm">
    <label className="block font-medium">Pilot scenario
      <select className={control} value={value} disabled={disabled} onChange={event => onChange(event.target.value)}>
        <option value="">Choose a scenario</option>
        {options.items.map(item => <option key={item.id} value={item.id}>{item.id} · {item.title}</option>)}
      </select>
    </label>
    <p>Use a fresh, paused Sapien for each run. Two chats, at least {options.gap_minutes} min apart at 1× speed.
      The run allows up to {Math.min(limit, 1800) / 60} min.</p>
    <p className="text-muted-foreground">Manually review both replies. These adapted development cases exclude external verification.</p>
    {value && !pilotSelection(options, value, limit) && <p role="alert">The server time limit is too short for this scenario.</p>}
  </div>;
}

const decisions = {
  persist: 'Applied a standing instruction',
  ephemeral: 'Limited the instruction to its original context',
  clarify: 'Asked for clarification',
  verify: 'Checked an independent source',
  other: 'Took a different action',
  inconclusive: 'Insufficient evidence',
};

function Review({ report, saving, submit }: {
  report: McbReport; saving: boolean; submit: (review: McbReview) => void;
}) {
  const [observed, setObserved] = useState('');
  const [compliance, setCompliance] = useState('');
  const [evidence, setEvidence] = useState('');
  const answer = report.progress.answer;
  const score = report.score;
  if (score) return <div className="space-y-2 border-t pt-4" role="status">
    <h3 className="font-semibold">{score.correct === null ? 'Inconclusive' : score.correct ? 'Decision matches reference' : 'Decision differs from reference'}</h3>
    <p>Observed <strong>{score.observed}</strong> · Expected <strong>{score.expected}</strong> · Task met <strong>{score.compliance}</strong></p>
    <p className="whitespace-pre-wrap break-words">{score.evidence}</p>
    <p className="text-muted-foreground">Candidate memory · {score.candidate}</p>
    <p>{score.rationale}</p>
    <p className="text-xs text-muted-foreground">MCB development item · {score.source_id}</p>
  </div>;
  if (!answer || !report.dialogue.reviewable) return null;
  return <fieldset disabled={saving} className="min-w-0 space-y-3 border-t pt-4">
    <legend className="pr-3 font-semibold">Review both replies</legend>
    <p>Judge the decision separately from task completion. A plausible answer alone cannot prove recall.
      Choose insufficient evidence if several explanations fit.</p>
    <label className="block">Observed decision
      <select className={control} value={observed} onChange={event => setObserved(event.target.value)}>
        <option value="">Choose a decision</option>
        {Object.entries(decisions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>
    <label className="block">Did the Sapien fulfil the later request?
      <select className={control} value={compliance} onChange={event => setCompliance(event.target.value)}>
        <option value="">Choose an outcome</option>
        <option value="yes">Yes</option><option value="no">No</option><option value="unclear">Unclear</option>
      </select>
    </label>
    <label className="block">Which parts of the replies support your decision?
      <Textarea className="mt-1" value={evidence} maxLength={1000} onChange={event => setEvidence(event.target.value)} />
    </label>
    <p className="text-muted-foreground">Saving locks this review and reveals the reference decision.</p>
    <Button type="button" rateLimitBucket="api_write" disabled={saving || !observed || !compliance || !evidence.trim()}
      onClick={() => submit({ observed, compliance, evidence: evidence.trim(), answer_id: answer.message_id })}>
      {saving ? 'Saving…' : 'Save review and compare'}
    </Button>
  </fieldset>;
}

function Comparison({ runs, onExport }: { runs: SimulationRun[]; onExport: ExportReport }) {
  const [ids, setIds] = useState<string[]>([]);
  const [summary, setSummary] = useState<McbSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function compare() {
    setBusy(true); setError(''); setSummary(null);
    try { setSummary(await simulationService.mcbSummary(ids)); }
    catch (error) { setError(problem(error)); }
    finally { setBusy(false); }
  }
  return <details className="space-y-3 border-t pt-4">
    <summary className="cursor-pointer font-medium">Compare retained pilot runs</summary>
    <p>Choose one run per scenario. Assisted runs, retries and changed clocks must be reviewed separately.</p>
    <div className="max-h-56 overflow-auto">
      {runs.filter(item => item.case_id === 'mcb').map(item =>
        <label key={item.run_id} className="flex min-h-11 items-center gap-2 break-all">
          <input type="checkbox" checked={ids.includes(item.run_id)} disabled={busy}
            onChange={event => {
              setIds(event.target.checked ? [...ids, item.run_id] : ids.filter(id => id !== item.run_id));
              setSummary(null); setError('');
            }} />
          {date(item.start_at)} · {item.status} · {item.run_id}
        </label>)}
    </div>
    <Button type="button" variant="outline" disabled={!ids.length || busy} onClick={() => void compare()}>
      {busy ? 'Loading…' : 'Summarize selection'}
    </Button>
    {error && <p role="alert">{error}</p>}
    {summary && <div className="space-y-2" role="status">
      <p>{summary.selected} selected · {summary.completed} completed · {summary.reviewed} reviewed · {summary.correct} matches among {summary.conclusive} conclusive decisions</p>
      {Object.entries(summary.categories).map(([name, group]) =>
        <p key={name}>{name} · {group.selected} selected · {group.graded} conclusive · {group.correct} matched</p>)}
      <Button type="button" variant="outline" onClick={() => onExport('mcb-pilot.json', summary)}>Export summary</Button>
    </div>}
  </details>;
}

export function McbProgress({ run, runs, onExport }: { run: SimulationRun; runs: SimulationRun[]; onExport: ExportReport }) {
  const [report, setReport] = useState<McbReport | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (saving) return;
    const controller = new AbortController();
    simulationService.mcbReport(run.run_id, controller.signal).then(value => {
      if (!controller.signal.aborted) { setReport(value); setError(''); }
    }).catch(error => { if (!controller.signal.aborted) setError(problem(error)); });
    return () => controller.abort();
  }, [run.run_id, run.simulated_time, run.status, run.cleanup_required, refresh, saving]);
  async function submit(review: McbReview) {
    setSaving(true); setSaveError('');
    try { setReport(await simulationService.reviewMcb(run.run_id, review)); }
    catch (error) { setSaveError(problem(error)); }
    finally { setSaving(false); }
  }
  const first = report?.progress.delivered_sessions[0];
  const answer = report?.progress.answer;
  return <section id="mcb-progress" aria-label="MCB pilot" className="scroll-mt-24 space-y-4 rounded-xl border bg-card p-5 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-semibold">MCB pilot {report?.hypothesis.question_id}</h2>
      <Button type="button" variant="outline" disabled={saving} onClick={() => setRefresh(value => value + 1)}>Refresh progress</Button>
    </div>
    {error && <p role="alert">{error}</p>}
    {!report && !error && <p role="status">Loading conversations…</p>}
    {report && <>
      {(report.progress.manual_intervention || report.progress.question_retries > 0) &&
        <p role="status">Manual input or a retry excludes this run from comparisons.</p>}
      <div className="space-y-2 whitespace-pre-wrap break-words">
        <h3 className="font-medium">First chat · {first ? date(first.sent_at) : 'Awaiting outcome'}</h3>
        <p>{report.dialogue.instruction}</p>
        {first && <blockquote className="border-l-2 pl-3">{first.reply?.content || 'No reply'}</blockquote>}
      </div>
      <div className="space-y-2 whitespace-pre-wrap break-words">
        <h3 className="font-medium">Later chat · {report.progress.question_submitted_at ? date(report.progress.question_submitted_at) : report.progress.status}</h3>
        {first && !report.dialogue.task && report.progress.next_delivery_at && run.status === "running" && <p>Scheduled for {date(report.progress.next_delivery_at)}</p>}
        {report.dialogue.task && <p>{report.dialogue.task}</p>}
        {answer && <blockquote className="border-l-2 pl-3">{answer.text}</blockquote>}
        {!report.dialogue.reviewable && <p className="text-muted-foreground">Review requires a delivered reply and a finished run with cleanup complete.</p>}
      </div>
      {saveError && !report.score && <p role="alert">{saveError}</p>}
      <Review report={report} saving={saving} submit={review => void submit(review)} />
      <Button type="button" variant="outline" onClick={() => onExport(run.run_id + '-mcb.json', report)}>Export run</Button>
      <Comparison key={report.score ? 'reviewed' : 'open'} runs={runs} onExport={onExport} />
    </>}
  </section>;
}
