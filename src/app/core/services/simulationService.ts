import type { TangleDataset, TangleHistory, TangleReport, TangleReview, TangleComparison } from "../../types/simulationTypes";
import type { McbReport, McbReview, McbSummary, LongMemEvalDataset, LongMemEvalReport } from '../../types/simulationTypes';
import type { InspectionStory, InspectionOverviewDetails } from '../../types/simulationTypes';
import { authenticatedFetch, HttpError } from '../auth/authSession';
import { apiConfig } from '../config/apiConfig';
import type { RateLimitedRequestInit } from '../api/rateLimits';
import type { CaseCatalog, CaseCreateRequest, DebugGuide, EventPage, InspectionActivityPage, InspectionCollection, InspectionPerson, InspectionProgressItem, InspectionQuery, InspectionResults, InspectionSpecificationResponse, ParticipantOutcome, SimulationEvent, SimulationList, SimulationResult, SimulationRun, WorldActivityPage, WorldChannel, WorldCollection, WorldCommentsPage, WorldConnection, WorldEmployee, WorldOverview, WorldQuery, WorldTicket } from '../../types/simulationTypes';

const base = `${apiConfig.baseUrl}/simulations/`;
const runPath = (id: string) => `runs/${encodeURIComponent(id)}/`;
const query = (values: WorldQuery = {}) => { const params = new URLSearchParams(); Object.entries(values).forEach(([key, value]) => { if (value !== undefined && value !== '') params.set(key, String(value)); }); const suffix = params.toString(); return suffix ? `?${suffix}` : ''; };
const inspectionQuery = (values: InspectionQuery = {}) => { const params = new URLSearchParams(); Object.entries(values).forEach(([key, value]) => { if (value !== undefined && value !== '') params.set(key, String(value)); }); const suffix = params.toString(); return suffix ? `?${suffix}` : ''; };
async function request<T>(path: string, init: RateLimitedRequestInit = {}, accepted: number[] = []): Promise<T> {
  let response: Response;
  try { response = await authenticatedFetch(`${base}${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...init.headers }, signal: init.signal ?? AbortSignal.timeout(30_000) }); }
  catch (error) { if (error instanceof HttpError || (error instanceof DOMException && error.name === 'AbortError')) throw error; throw new Error('Simulation API unavailable. Check the server and single-worker routing.'); }
  if (!response.ok && !accepted.includes(response.status)) {
    const body = await response.json().catch(() => null) as { error?: string; worker_id?: number } | null;
    throw new HttpError(`${body?.error ?? `HTTP ${response.status}`}${body?.worker_id ? ` (worker ${body.worker_id})` : ''}`, response.status);
  }
  return response.status === 204 ? undefined as T : response.json() as Promise<T>;
}
export const simulationService = {
  prepareTangle: () => request<TangleDataset>("benchmarks/tangle/prepare/", { method: "POST", body: JSON.stringify({ authorized: true }), signal: AbortSignal.timeout(120000) }),
  tangleReport: (id: string, signal: AbortSignal) => request<TangleReport>(`${runPath(id)}benchmark/`, { signal, cache: "no-store" }),
  tangleHistory: (id: string, index: number, signal: AbortSignal) => request<TangleHistory>(`${runPath(id)}benchmark/history/${index}/`, { signal, cache: "no-store" }),
  reviewTangle: (id: string, review: TangleReview) => request<TangleReport>(`${runPath(id)}benchmark/`, { method: "POST", body: JSON.stringify(review) }),
  compareTangle: (ids: string[]) => request<TangleComparison>(`benchmarks/tangle/results/?${new URLSearchParams({ run_ids: ids.join(",") })}`, { cache: "no-store" }),
  mcbReport: (id: string, signal: AbortSignal) => request<McbReport>(`${runPath(id)}benchmark/`, { signal, cache: "no-store" }),
  reviewMcb: (id: string, review: McbReview) => request<McbReport>(`${runPath(id)}benchmark/`, { method: "POST", body: JSON.stringify(review) }),
  mcbSummary: (ids: string[]) => request<McbSummary>(`benchmarks/mcb/results/?${new URLSearchParams({ run_ids: ids.join(",") })}`, { cache: "no-store" }),
  longMemEvalDuration: (params: { dataset: string; dataset_sha256: string; question_id: string; message_interval_minutes: string; speed: string }, signal: AbortSignal) =>
    request<{ minimum_wall_seconds: number }>(`benchmarks/longmemeval/duration/?${new URLSearchParams(params)}`, { signal }),
  longMemEvalDataset: (dataset: string, signal: AbortSignal) => request<LongMemEvalDataset>(`benchmarks/longmemeval/datasets/?dataset=${encodeURIComponent(dataset)}`, { signal }),
  benchmark: (id: string, signal?: AbortSignal) => request<LongMemEvalReport>(`${runPath(id)}benchmark/`, { signal, cache: 'no-store' }),
  gradeBenchmark: (id: string) => request<LongMemEvalReport>(`${runPath(id)}benchmark/`, { method: 'POST', body: '{}', signal: AbortSignal.timeout(120_000) }),
  inspectionStory: (id: string, sequence: number, signal?: AbortSignal) => request<InspectionStory>(`${runPath(id)}inspection/story/${sequence}/`, { signal }),
  cases: (signal?: AbortSignal) => request<CaseCatalog>('cases/', { signal }),
  list: (signal?: AbortSignal) => request<SimulationList>('runs/', { signal, cache: 'no-store' }),
  get: (id: string, signal?: AbortSignal) => request<SimulationRun>(runPath(id), { signal }),
  create: (body: CaseCreateRequest) => request<SimulationRun>('runs/', { method: 'POST', body: JSON.stringify(body) }),
  control: (id: string, action: 'start' | 'pause' | 'resume' | 'stop' | 'pause_messages' | 'resume_messages') => request<SimulationRun>(`${runPath(id)}${action}/`, { method: 'POST', body: '{}', rateLimitBucket: action === 'pause' || action === 'stop' ? 'control' : 'api_write' }),
  schedulePause: (id: string, minutes: number | null) => request<SimulationRun>(`${runPath(id)}pause/`, { method: 'POST', body: JSON.stringify({ pause_after_minutes: minutes }) }),
  setSpeed: (id: string, speed: number) => request<SimulationRun>(`${runPath(id)}speed/`, { method: 'PATCH', body: JSON.stringify({ speed }) }),
  remove: (id: string) => request<SimulationRun | void>(runPath(id), { method: 'DELETE' }),
  events: (id: string, after: number, kind?: 'diagnostics', signal?: AbortSignal) => request<EventPage>(`${runPath(id)}events/?after=${after}&limit=200${kind ? `&kind=${kind}` : ''}`, { signal }),
  event: (id: string, sequence: number) => request<SimulationEvent>(`${runPath(id)}events/${sequence}/`),
  participant: (id: string, kind: 'messages' | 'tools', after: number, signal?: AbortSignal) => request<EventPage>(`${runPath(id)}participant/?kind=${kind}&after=${after}&limit=200`, { signal }),
  act: (id: string, body: Record<string, unknown>) => request<ParticipantOutcome>(`${runPath(id)}participant/`, { method: 'POST', body: JSON.stringify(body) }),
  debug: (id: string, signal?: AbortSignal) => request<DebugGuide>(`${runPath(id)}debug/`, { signal }),
  result: (id: string, signal?: AbortSignal) => request<SimulationResult | SimulationRun>(`${runPath(id)}result/`, { signal }, [202]),
  worldOverview: (id: string, values?: Pick<WorldQuery, 'through'>, signal?: AbortSignal) => request<WorldOverview>(`${runPath(id)}world/${query(values)}`, { signal }),
  worldEmployees: (id: string, values?: WorldQuery, signal?: AbortSignal) => request<WorldCollection<WorldEmployee>>(`${runPath(id)}world/employees/${query(values)}`, { signal }),
  worldChannels: (id: string, values?: WorldQuery, signal?: AbortSignal) => request<WorldCollection<WorldChannel>>(`${runPath(id)}world/channels/${query(values)}`, { signal }),
  worldConnections: (id: string, values?: WorldQuery, signal?: AbortSignal) => request<WorldCollection<WorldConnection>>(`${runPath(id)}world/connections/${query(values)}`, { signal }),
  worldTickets: (id: string, values?: WorldQuery, signal?: AbortSignal) => request<WorldCollection<WorldTicket>>(`${runPath(id)}world/tickets/${query(values)}`, { signal }),
  worldComments: (id: string, values: Pick<WorldQuery, 'through' | 'offset' | 'limit' | 'connection' | 'issue_key'>, signal?: AbortSignal) => request<WorldCommentsPage>(`${runPath(id)}world/comments/${query(values)}`, { signal }),
  worldActivity: (id: string, values?: WorldQuery, signal?: AbortSignal) => request<WorldActivityPage>(`${runPath(id)}world/activity/${query(values)}`, { signal }),
  inspectionSpecification: (id: string, values?: Pick<InspectionQuery, 'through'>, signal?: AbortSignal) => request<InspectionSpecificationResponse>(`${runPath(id)}inspection/specification/${inspectionQuery(values)}`, { signal }),
  inspectionOverview: (id: string, values?: Pick<InspectionQuery, 'through'>, signal?: AbortSignal) => request<InspectionOverviewDetails>(`${runPath(id)}inspection/overview/${inspectionQuery(values)}`, { signal }),
  inspectionTimeline: (id: string, values?: InspectionQuery, signal?: AbortSignal) => request<InspectionActivityPage>(`${runPath(id)}inspection/timeline/${inspectionQuery(values)}`, { signal }),
  inspectionJourney: (id: string, values?: InspectionQuery, signal?: AbortSignal) => request<InspectionActivityPage>(`${runPath(id)}inspection/journey/${inspectionQuery(values)}`, { signal }),
  inspectionPeople: (id: string, values?: Pick<InspectionQuery, 'through' | 'offset' | 'limit'>, signal?: AbortSignal) => request<InspectionCollection<InspectionPerson>>(`${runPath(id)}inspection/people/${inspectionQuery(values)}`, { signal }),
  inspectionProgress: (id: string, values?: Pick<InspectionQuery, 'through' | 'offset' | 'limit'>, signal?: AbortSignal) => request<InspectionCollection<InspectionProgressItem>>(`${runPath(id)}inspection/progress/${inspectionQuery(values)}`, { signal }),
  inspectionResults: (id: string, values?: Pick<InspectionQuery, 'through' | 'offset' | 'limit'>, signal?: AbortSignal) => request<InspectionResults>(`${runPath(id)}inspection/results/${inspectionQuery(values)}`, { signal }),
};
