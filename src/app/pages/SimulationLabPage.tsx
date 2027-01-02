import { McbProgress } from "../components/simulation/McbPilot";
import { TangleProgress, TangleSetup, type TangleSelection } from "../components/simulation/TanglePilot";
import { calendarSpeedLimit, LongMemEvalSetup, LongMemEvalProgress, type LongMemEvalSelection } from '../components/simulation/LongMemEval';
import { PauseScheduleControl } from '../components/shared/PauseScheduleControl';
import { secondsRemaining, type RateLimitBucket } from '../core/api/rateLimits';
import { SimulationPauseNotice } from '../components/simulation/SimulationPauseNotice';
import { SimulationPurpose } from '../components/simulation/SimulationPurpose';
import { useRestoreSapienSelection } from '../components/navigation/useRestoreSapienSelection';
import { LiveSimulatedTime } from '../components/simulation/LiveSimulatedTime';
import { useAuth } from '../contexts/AuthContext';
import { sapiensDirectoryPath } from '../core/auth/navigation';
import { selectionStorage } from '../core/auth/selectionStorage';
import {
  Children,
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import {
  AlertTriangle,
  Activity,
  ArrowLeft,
  ArrowRight,
  Beaker,
  CalendarDays,
  CircleHelp,
  Clock3,
  Download,
  RefreshCw,
  UserRound,
} from "lucide-react";
import { Button } from "../components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Textarea } from "../components/ui/textarea";
import { Badge } from "../components/ui/badge";
import { HttpError } from "../core/auth/authSession";
import { simulationService } from "../core/services/simulationService";
import { sapiensService } from "../core/services/sapiensService";
import { useSapiensStore } from "../core/state/sapiensStore";
import type {
  CaseCatalog,
  CaseCreateRequest,
  DebugGuide,
  EventPage,
  ParticipantOutcome,
  SimulationEvent,
  SimulationResult,
  SimulationRun,
  SimulationStatus,
} from "../types/simulationTypes";
import type { Sapiens } from "../types/sapiensTypes";

const terminal = new Set<SimulationStatus>([
  "completed",
  "blocked",
  "stopped",
  "limit_reached",
  "failed",
]);
const stamp = (value?: string | Date | null) =>
  value
    ? (value instanceof Date ? value : new Date(value)).toLocaleString(
        "en-IN",
        {
          timeZone: "Asia/Kolkata",
          weekday: "long",
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "numeric",
          minute: "2-digit",
        },
      ) + " IST"
    : "—";
const countdown = (value?: string | null) => {
  if (!value) return "—";
  const seconds = Math.max(
    0,
    Math.ceil((new Date(value).getTime() - Date.now()) / 1000),
  );
  const hours = Math.floor(seconds / 3600),
    minutes = Math.floor((seconds % 3600) / 60),
    remainder = seconds % 60;
  return hours
    ? `${hours}h ${minutes}m ${remainder}s`
    : `${minutes}m ${remainder}s`;
};
const isReadyToStart = (
  status: SimulationStatus,
  scheduledStartAt?: string | null,
  executionStartedAt?: string | null,
) =>
  status === "scheduled" &&
  !executionStartedAt &&
  !(scheduledStartAt && new Date(scheduledStartAt).getTime() > Date.now());
function LiveCountdown({
  value,
  startedAt,
  status,
}: {
  value?: string | null;
  startedAt?: string | null;
  status: SimulationStatus;
}) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!value || startedAt || status !== "scheduled") return;
    const timer = window.setInterval(
      () => tick((current) => current + 1),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [value, startedAt, status]);
  if (startedAt) return <>Started {stamp(startedAt)}</>;
  if (status === "starting") return <>Preparing simulation…</>;
  if (status === "scheduled") {
    return isReadyToStart(status, value, startedAt)
      ? <>Ready — starting…</>
      : <>Starts in {countdown(value)} once ready</>;
  }
  return <>Not started</>;
}
function LiveWallBudget({
  remaining,
  counting,
}: {
  remaining: number;
  counting: boolean;
}) {
  const [seconds, setSeconds] = useState(() =>
    Math.max(0, Math.ceil(remaining)),
  );
  useEffect(() => {
    setSeconds(Math.max(0, Math.ceil(remaining)));
    if (!counting) return;
    const timer = window.setInterval(
      () => setSeconds((current) => Math.max(0, current - 1)),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [remaining, counting]);
  return <>{seconds}s</>;
}
const statusLabel = (status: SimulationStatus) =>
  ({
    starting: "Preparing",
    scheduled: "Ready",
    running: "Running",
    paused: "Paused",
    stopping: "Stopping",
    completed: "Completed",
    blocked: "Blocked",
    stopped: "Stopped",
    limit_reached: "Ended — run limit reached",
    failed: "Failed",
    created: "Created",
    recovery_required: "Recovery needs review",
  })[status];
function endedRunReason(run: SimulationRun): string {
  const reasons: Record<string, string> = {
    "Wall-clock execution limit reached": "This simulation ended because its real-time allowance ran out, not because of an AI usage limit.",
    "Evidence record limit reached": "This simulation ended after reaching its recorded-event limit.",
    "Simulation horizon reached with pending work": "This simulation reached its final simulated date with unfinished work.",
    "Simulation horizon reached with pending replies": "This simulation reached its final simulated date with replies still pending.",
  };
  return (run.detail && reasons[run.detail]) || "This simulation has ended.";
}
const hasLiveRuntime = (run: SimulationRun) =>
  !terminal.has(run.status) &&
  !run.archived &&
  run.runtime_available !== false;
const pollDelay = (run: SimulationRun) => {
  if (isReadyToStart(run.status, run.scheduled_start_at, run.execution_started_at))
    return 5_000;
  if (run.status === "scheduled" && run.scheduled_start_at) {
    const untilReady = new Date(run.scheduled_start_at).getTime() - Date.now();
    if (Number.isFinite(untilReady) && untilReady > 0)
      return Math.min(30_000, Math.max(1_000, untilReady));
  }
  return run.status === "scheduled" || run.status === "paused"
    ? 30_000
    : run.status === "starting"
      ? 2_000
      : run.status === "stopping"
        ? 10_000
        : 15_000;
};
const message = (error: unknown) =>
  error instanceof HttpError
    ? `${error.status === 404 ? "Run or evidence not found in live runtime or saved history: " : error.status === 409 && error.code !== "context_changed" ? "Run changed; refresh and try again: " : error.status === 403 ? "Admin access required: " : error.status === 401 ? "Session expired: " : ""}${error.message}`
    : error instanceof Error
      ? error.message
      : "Request failed";
const json = (value: unknown) => JSON.stringify(value, null, 2);
const newId = () => crypto.randomUUID();
function saveJson(name: string, value: unknown) {
  const url = URL.createObjectURL(
    new Blob([json(value)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function merge(current: SimulationEvent[], incoming: SimulationEvent[]) {
  if (!incoming.length) return current;
  const map = new Map(current.map((item) => [item.record_id, item]));
  incoming.forEach((item) => map.set(item.record_id, item));
  return [...map.values()].sort((a, b) => a.sequence - b.sequence);
}
const helpFor = (label: string) =>
  (label.startsWith("Wall-time") || label.startsWith("Real-time limit"))
    ? "The total server-clock time allowed while this simulation runs. Preparation, scheduled waiting and pauses do not use this allowance. Resume continues with the time left; it does not give the run a new allowance."
    : label.startsWith("Evidence")
      ? "The maximum number of recorded events, including messages, tool activity, and diagnostics. It is not a token limit. Reaching it ends the run with limit_reached."
      : label.includes("speed")
        ? "How quickly simulated time advances relative to real time after execution starts. It does not make LLM or provider calls compute faster."
        : null;
function InfoHelp({
  text,
  label = "More information",
}: {
  text: string;
  label?: string;
}) {
  return (
    <details className="group relative inline-flex">
      <summary
        aria-label={label}
        className="list-none rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-violet-500 [&::-webkit-details-marker]:hidden"
      >
        <CircleHelp className="size-3.5" />
      </summary>
      <span
        role="tooltip"
        className="absolute left-0 top-5 z-30 hidden w-72 rounded-md bg-slate-950 p-2 text-xs font-normal leading-5 text-white shadow-xl group-open:block group-hover:block group-focus-within:block"
      >
        {text}
      </span>
    </details>
  );
}
function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  const id = useId();
  const help = helpFor(label);
  const items = Children.toArray(children);
  const first = items[0];
  const control = isValidElement<{ id?: string }>(first)
    ? cloneElement(first, { id: first.props.id ?? id })
    : first;
  return (
    <div className="flex flex-col items-stretch gap-1.5">
      <span className="flex items-center gap-1.5">
        <Label htmlFor={id}>{label}</Label>
        {help && <InfoHelp text={help} label={`About ${label}`} />}
      </span>
      {control}
      {items.slice(1)}
    </div>
  );
}
function EventFeed({
  title,
  events,
}: {
  title: string;
  events: SimulationEvent[];
}) {
  return (
    <div>
      <h4 className="mb-2 text-sm font-semibold">
        {title} <span className="text-muted-foreground">({events.length})</span>
      </h4>
      {!events.length && (
        <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
          Nothing yet.
        </p>
      )}
      <div className="max-h-96 space-y-2 overflow-auto">
        {events.map((event) => (
          <details
            key={event.record_id}
            id={`evidence-${event.sequence}`}
            className="rounded-lg border p-3 text-sm"
          >
            <summary className="cursor-pointer">
              <span className="font-medium">
                {String(event.payload.type ?? event.source)}
              </span>
              <span className="ml-2 text-xs text-muted-foreground">
                #{event.sequence} · Simulated {stamp(event.occurred_at)}
              </span>
              {typeof event.payload.text === "string" && (
                <span className="mt-1 block whitespace-pre-wrap">
                  {event.payload.text}
                </span>
              )}
              {event.payload.type === "BehaviorDecision" && (
                <span className="mt-1 block text-xs">
                  Expected: {String(event.payload.expected)} · Actual:{" "}
                  {String(event.payload.actual)} ·{" "}
                  {String(event.payload.disposition)}
                </span>
              )}
            </summary>
            <p className="mt-2 text-xs text-muted-foreground">
              Observed in real time {stamp(event.observed_at)} · Scheduled
              simulated time {stamp(event.scheduled_at)}
            </p>
            <pre className="mt-2 overflow-auto rounded bg-muted p-2 text-xs">
              {json(event.payload)}
            </pre>
          </details>
        ))}
      </div>
    </div>
  );
}

export function SimulationLabPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const currentSapiens = useSapiensStore((state) => state.currentSapiens);
  const setCurrentSapiens = useSapiensStore((state) => state.setCurrentSapiens);
  const [returning, setReturning] = useState(false);
  const [params, setParams] = useSearchParams();
  const requestedRunId = params.get("runId") || "";
  const storedReturnContext = (() => {
    if (!requestedRunId) return null;
    try {
      const stored = JSON.parse(
        sessionStorage.getItem("simulation-lab-return-context") || "null",
      ) as { runId?: string; sapienId?: string; sapienName?: string } | null;
      return stored?.runId === requestedRunId ? stored : null;
    } catch {
      return null;
    }
  })();
  const shortcutId =
    params.get("sapienId") || storedReturnContext?.sapienId || null;
  const requestedView = params.get("view");
  const mainView =
    requestedView === "participant" ||
    requestedView === "results" ||
    requestedView === "debug"
      ? requestedView
      : "world";
  const [catalog, setCatalog] = useState<CaseCatalog | null>(null);
  const [catalogError, setCatalogError] = useState("");
  const [allSapiens, setAllSapiens] = useState<Sapiens[]>([]);
  const [sapiens, setSapiens] = useState<Sapiens[]>([]);
  const [sapiensLoading, setSapiensLoading] = useState(true);
  const [sapiensDirectoryLoaded, setSapiensDirectoryLoaded] = useState(false);
  const [sapiensError, setSapiensError] = useState("");
  const restoreCandidateId = shortcutId || currentSapiens?.id || selectionStorage.read();
  const selectionRestore = useRestoreSapienSelection(restoreCandidateId, {
    available: allSapiens,
    ready: !sapiensLoading && sapiensDirectoryLoaded,
  });
  const [selectedSapienId, setSelectedSapienId] = useState(shortcutId ?? "");
  const [caseIndex, setCaseIndex] = useState(0);
  const [longMemoryCase, setMemoryCase] = useState<LongMemEvalSelection | null>(null);
  const [travel, setTravel] = useState<TangleSelection | null>(null);
  const [runs, setRuns] = useState<SimulationRun[]>([]);
  const [historyLimit, setHistoryLimit] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const chooseView = (view: "world" | "participant" | "results" | "debug") => {
    const next = new URLSearchParams(params);
    next.set("view", view);
    setParams(next, { replace: true });
  };
  const chooseRun = (id: string) => {
    // Only a confirmed matching run resolves an uncertain creation request.
    if (pendingCreate.current?.config.run_id === id && runs.some(item => item.run_id === id)) {
      pendingCreate.current = null;
      setError("");
    }
    setSelectedId(id);
    const next = new URLSearchParams(params);
    next.set("runId", id);
    setParams(next, { replace: true });
  };
  useEffect(() => {
    if (
      requestedView &&
      !["world", "participant", "results", "debug"].includes(requestedView)
    )
      chooseView("world");
  }, [requestedView]);
  const [run, setRun] = useState<SimulationRun | null>(null);
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [resultUnavailable, setResultUnavailable] = useState(false);
  const [guide, setGuide] = useState<DebugGuide | null>(null);
  const guideLoaded = useRef(false);
  const [messages, setMessages] = useState<SimulationEvent[]>([]);
  const [tools, setTools] = useState<SimulationEvent[]>([]);
  const [diagnostics, setDiagnostics] = useState<SimulationEvent[]>([]);
  const [evidence, setEvidence] = useState<SimulationEvent[]>([]);
  const cursors = useRef({
    messages: 0,
    tools: 0,
    diagnostics: 0,
    evidence: 0,
  });
  const [error, setError] = useState("");
  const [pollError, setPollError] = useState("");
  const requestedReturn = params.get("returnTo") || "";
  const returnPath =
    requestedReturn === "/workspace" ||
    /^\/admin\/analyse(?:\/[a-z-]+)?(?:\?[^#]*)?$/.test(requestedReturn)
      ? requestedReturn
      : "/admin/analyse";
  async function returnToSapien() {
    if (!shortcutId) {
      navigate(sapiensDirectoryPath(user?.role ?? 'customer'));
      return;
    }
    setReturning(true);
    try {
      // Restore only the origin Sapien, never the run selected inside Simulation Lab.
      if (currentSapiens?.id !== shortcutId) {
        const available = await sapiensService.listSapiens();
        const origin = available.find((item) => item.id === shortcutId);
        if (!origin)
          throw new Error(
            "The original Sapiens is no longer available to this account.",
          );
        setCurrentSapiens(origin, true);
      }
      navigate(returnPath);
    } catch (problem) {
      setError(message(problem));
      setReturning(false);
    }
  }
  const [busy, setBusy] = useState("");
  const [participantName, setParticipantName] = useState("Scrum Master");
  const [participantId, setParticipantId] = useState("scrum-master");
  const [speed, setSpeed] = useState("");
  const [wall, setWall] = useState("");
  const [records, setRecords] = useState("");
  const [newSpeed, setNewSpeed] = useState("");
  const [actionKind, setActionKind] = useState<"message" | "post">("message");
  const [target, setTarget] = useState("priya");
  // The authored Sentinel Desk catalog uses delivery, not a generic project channel.
  useEffect(() => {
    if (actionKind === "post" && target === "project") setTarget("delivery");
  }, [actionKind, target]);
  const [body, setBody] = useState("");
  const [replyTo, setReplyTo] = useState("");
  const [toolName, setToolName] = useState("jira_get_issue");
  const [issueKey, setIssueKey] = useState("SD-1");
  const [transitionId, setTransitionId] = useState("");
  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const [lastOutcome, setLastOutcome] = useState<ParticipantOutcome | null>(
    null,
  );
  const [pendingAction, setPendingAction] = useState<Record<
    string,
    unknown
  > | null>(null);
  const pendingCreate = useRef<CaseCreateRequest | null>(null);
  const acknowledgedDeletes = useRef(new Set<string>());

  const selectedCase = catalog?.cases[caseIndex];
  const isReplay = (id?: string) => id === "longmemeval" || id === "mcb" || id === "tangle";
  const isMemoryCase = isReplay(selectedCase?.case_id);
  const caseWallLimit = selectedCase?.wall_limit_seconds ?? catalog?.limits.max_wall_seconds ?? 0;
  const memoryCase = selectedCase?.case_id === "tangle" ? travel : longMemoryCase;
  const purposeSapienId = shortcutId || selectedSapienId;
  const verifiedShortcutName = shortcutId
    ? (currentSapiens?.id === shortcutId ? currentSapiens.name : null) ||
      allSapiens.find(item => item.id === shortcutId)?.name || null
    : null;
  const purposeSapienName =
    (currentSapiens?.id === purposeSapienId ? currentSapiens.name : null) ||
    allSapiens.find(item => item.id === purposeSapienId)?.name ||
    (shortcutId === purposeSapienId ? verifiedShortcutName : null);
  const visibleRuns = shortcutId
    ? runs.filter((item) => String(item.sapien_id) === shortcutId)
    : runs;
  const refresh = useCallback(
    async (signal?: AbortSignal, clearError = true) => {
      if (selectionRestore.restoring) return;
      const [casesResult, listResult] = await Promise.allSettled([
        simulationService.cases(signal),
        simulationService.list(signal),
      ]);
      signal?.throwIfAborted();
      if (listResult.status === "fulfilled") {
        const list = listResult.value;
        const contextualRuns = shortcutId
          ? list.runs.filter((item) => String(item.sapien_id) === shortcutId)
          : list.runs;
        setRuns(list.runs);
        setRun((current) =>
          current
            ? (list.runs.find((item) => item.run_id === current.run_id) ??
              current)
            : current,
        );
        setHistoryLimit(list.history_limit);
        setSelectedId((id) =>
          requestedRunId &&
          contextualRuns.some((item) => item.run_id === requestedRunId)
            ? requestedRunId
            : id && contextualRuns.some((item) => item.run_id === id)
              ? id
              : (contextualRuns[0]?.run_id ?? ""),
        );
      }
      if (casesResult.status === "fulfilled") {
        const cases = casesResult.value;
        setCatalog(cases);
        setCatalogError("");
        setWall((value) =>
          value && Number(value) > cases.limits.max_wall_seconds
            ? String(cases.limits.max_wall_seconds)
            : value,
        );
        setRecords((value) =>
          value && Number(value) > cases.limits.max_records
            ? String(cases.limits.max_records)
            : value,
        );
      } else if (
        !(
          casesResult.reason instanceof DOMException &&
          casesResult.reason.name === "AbortError"
        )
      ) {
        setCatalog(null);
        setCatalogError(
          "The backend could not build the authored simulation catalog. Existing retained runs remain available, but a new simulation cannot be scheduled until the backend case definition is corrected.",
        );
      }
      if (listResult.status === "rejected") throw listResult.reason;
      if (clearError) setError("");
    },
    [shortcutId, requestedRunId, selectionRestore.restoring],
  );
  useEffect(() => {
    const controller = new AbortController();
    refresh(controller.signal).catch((error) => {
      if (!controller.signal.aborted) setError(message(error));
    });
    return () => controller.abort();
  }, [refresh]);
  useEffect(() => {
    if (selectionRestore.restoring || !requestedRunId || runs.some((item) => item.run_id === requestedRunId))
      return;
    const controller = new AbortController();
    simulationService
      .get(requestedRunId, controller.signal)
      .then((item) => {
        if (shortcutId && String(item.sapien_id) !== shortcutId) {
          setError(
            "The requested run does not belong to the contextual Sapiens.",
          );
          return;
        }
        setRuns((current) =>
          current.some((runItem) => runItem.run_id === item.run_id)
            ? current
            : [item, ...current],
        );
        setSelectedId(item.run_id);
      })
      .catch((problem) => {
        if (!controller.signal.aborted) setError(message(problem));
      });
    return () => controller.abort();
  }, [requestedRunId, shortcutId, runs, selectionRestore.restoring]);
  const loadSapiens = useCallback(async () => {
    setSapiensLoading(true);
    try {
      const items = await sapiensService.listSapiens();
      setAllSapiens(items);
      setSapiensDirectoryLoaded(true);
      // Disabled Sapiens are intentionally absent from this selector. Missing metadata
      // remains visible but unavailable so older deployments fail closed with context.
      const eligibleChoices = items.filter(
        (item) =>
          item.simulationEnabled === true ||
          item.simulationEnabled === undefined,
      );
      const choices = shortcutId
        ? eligibleChoices.filter((item) => item.id === shortcutId)
        : eligibleChoices;
      setSapiens(choices);
      setSapiensError(
        items.length > 0 && choices.length === 0
          ? shortcutId
            ? `Sapiens ID ${shortcutId} is not simulation-enabled or is no longer available.`
            : "No simulation-enabled Sapiens are available. Create one with simulation enabled from Your Sapiens, then refresh."
          : "",
      );
      setSelectedSapienId((current) => {
        const preferred = shortcutId ?? current;
        return preferred &&
          choices.some(
            (item) =>
              item.id === preferred &&
              item.simulationEnabled === true &&
              item.simulationAvailable === true,
          )
          ? preferred
          : "";
      });
    } catch (problem) {
      setSapiens([]);
      setSapiensDirectoryLoaded(false);
      setSapiensError(message(problem));
    } finally {
      setSapiensLoading(false);
    }
  }, [shortcutId]);
  useEffect(() => {
    void loadSapiens();
  }, [loadSapiens]);

  const drain = useCallback(
    async (
      id: string,
      kind: keyof typeof cursors.current,
      signal?: AbortSignal,
    ) => {
      let after = cursors.current[kind];
      for (let pageNumber = 0; ; pageNumber++) {
        const page: EventPage =
          kind === "messages" || kind === "tools"
            ? await simulationService.participant(id, kind, after, signal)
            : await simulationService.events(
                id,
                after,
                kind === "diagnostics" ? "diagnostics" : undefined,
                signal,
              );
        if (kind === "messages")
          setMessages((current) => merge(current, page.events));
        if (kind === "tools")
          setTools((current) => merge(current, page.events));
        if (kind === "diagnostics")
          setDiagnostics((current) => merge(current, page.events));
        if (kind === "evidence")
          setEvidence((current) => merge(current, page.events));
        after = page.next_after;
        cursors.current[kind] = after;
        if (!page.has_more) return;
        if (pageNumber > 0 && pageNumber % 10 === 0)
          await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
      }
    },
    [],
  );
  useEffect(() => {
    cursors.current = { messages: 0, tools: 0, diagnostics: 0, evidence: 0 };
    guideLoaded.current = false;
    setMessages([]);
    setTools([]);
    setDiagnostics([]);
    setEvidence([]);
    setResult(null);
    setResultUnavailable(false);
    setGuide(null);
    setRun(null);
    setLastOutcome(null);
    setPendingAction(null);
    setPollError("");
    if (!selectedId || selectionRestore.restoring) return;
    const controller = new AbortController();
    let timer = 0;
    let failed = 0;
    let inFlight = false;
    const poll = async () => {
      if (document.hidden || inFlight) return;
      inFlight = true;
      try {
        const next = await simulationService.get(selectedId, controller.signal);
        if (controller.signal.aborted) return;
        if (next.delete_requested) acknowledgedDeletes.current.add(next.run_id);
        setRun(next);
        setPollError("");
        setRuns((current) =>
          current.map((item) => (item.run_id === next.run_id ? next : item)),
        );
        if (next.status === "recovery_required") return;
        if (
          terminal.has(next.status) &&
          (!next.delete_requested || next.cleanup_required) &&
          (!isReplay(next.case_id) || !next.cleanup_required)
        )
          return;
        failed = 0;
        if (!(next.archived && terminal.has(next.status)))
          timer = window.setTimeout(poll, pollDelay(next));
      } catch (problem) {
        if (controller.signal.aborted) return;
        if (
          problem instanceof HttpError &&
          problem.status === 404 &&
          acknowledgedDeletes.current.has(selectedId)
        ) {
          acknowledgedDeletes.current.delete(selectedId);
          setPollError("");
          setRun(null);
          setRuns((current) =>
            current.filter((item) => item.run_id !== selectedId),
          );
          setSelectedId("");
          await Promise.all([
            refresh(undefined, false).catch(() => undefined),
            loadSapiens().catch(() => undefined),
          ]);
          return;
        }
        setPollError(message(problem));
        if (problem instanceof HttpError && problem.status === 404) return;
        failed++;
        timer = window.setTimeout(
          poll,
          Math.min(300_000, 60_000 * 2 ** Math.min(failed - 1, 3)),
        );
      } finally {
        inFlight = false;
      }
    };
    const resume = () => {
      if (!document.hidden) void poll();
    };
    document.addEventListener("visibilitychange", resume);
    void poll();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [selectedId, refresh, loadSapiens, selectionRestore.restoring]);

  async function mutate(
    label: string,
    operation: () => Promise<SimulationRun | void>,
    policy: RateLimitBucket = 'api_write',
  ) {
    if (busy) return;
    const seconds = secondsRemaining(policy);
    if (seconds > 0) { setError(`Try again in ${seconds} seconds.`); return; }
    setBusy(label);
    setError("");
    try {
      const next = await operation();
      if (next) {
        setRun(next);
        setRuns((current) =>
          current.map((item) => (item.run_id === next.run_id ? next : item)),
        );
      }
      await refresh();
    } catch (problem) {
      const detail = `${label === "resume" ? "Resume failed" : label === "pause" ? "Pause failed" : label === "stop" ? "Stop failed" : label === "speed" ? "Speed change failed" : "Operation failed"}: ${message(problem)}`;
      if (problem instanceof HttpError && problem.status === 409 && problem.code !== "context_changed")
        await Promise.all([
          refresh(undefined, false).catch(() => undefined),
          loadSapiens(),
        ]);
      setError(detail);
    } finally {
      setBusy("");
    }
  }
  async function create() {
    if (!selectedCase || busy) return;
    if (secondsRemaining('api_write') > 0) return;
    let request = pendingCreate.current;
    if (!request) {
      const speedNumber = isMemoryCase ? memoryCase?.speed : speed.trim() ? Number(speed) : undefined,
        wallNumber = isMemoryCase ? memoryCase?.wallSeconds : wall.trim() ? Number(wall) : undefined,
        recordNumber = isMemoryCase ? undefined : records.trim() ? Number(records) : undefined;
      const selectedSapien = sapiens.find(
        (item) => item.id === selectedSapienId,
      );
      if (
        !selectedSapien ||
        selectedSapien.simulationEnabled !== true ||
        selectedSapien.simulationAvailable !== true
      ) {
        setError(
          "Select a server-confirmed eligible Sapiens. Eligibility may have changed; refresh the Sapiens list.",
        );
        return;
      }
      if (isMemoryCase && !memoryCase) { setError("Load and select a benchmark question within the server duration limit."); return; }
      if (!isMemoryCase && (
        !participantId.match(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/) ||
        !participantName.trim()
      )) {
        setError("Provide a valid simulated participant ID and name.");
        return;
      }
      if (
        (speedNumber !== undefined &&
          (!(speedNumber > 0) ||
            speedNumber > (catalog?.limits.max_speed ?? 0))) ||
        (wallNumber !== undefined &&
          (!(wallNumber > 0) ||
            wallNumber > caseWallLimit)) ||
        (recordNumber !== undefined &&
          (!Number.isInteger(recordNumber) ||
            recordNumber < 1 ||
            recordNumber > (catalog?.limits.max_records ?? 0)))
      ) {
        setError(
          "Speed, wall-time and evidence overrides must be within the server-advertised bounds.",
        );
        return;
      }
      request = {
        case: {
          case_id: selectedCase.case_id,
          version: selectedCase.version,
          start_at: selectedCase.suggested_start_at,
          participant_id: isMemoryCase ? "assistant" : participantId,
          participant_name: isMemoryCase ? selectedSapien.name : participantName.trim(),
          ...(isMemoryCase && memoryCase ? memoryCase.fields : {}),
        },
        config: {
          run_id: `run-${newId()}`,
          ...(speedNumber !== undefined &&
          (isMemoryCase || speedNumber !== catalog?.defaults.speed)
            ? { speed: speedNumber }
            : {}),
          ...(wallNumber !== undefined &&
          (isMemoryCase || wallNumber !== catalog?.defaults.max_wall_seconds)
            ? { max_wall_seconds: wallNumber }
            : {}),
          ...(recordNumber !== undefined &&
          recordNumber !== catalog?.defaults.max_records
            ? { max_records: recordNumber }
            : {}),
        },
        sapien_id: Number(selectedSapien.id),
      };
    }
    pendingCreate.current = request;
    setBusy("schedule");
    setError("");
    try {
      const created = await simulationService.create(request);
      pendingCreate.current = null;
      chooseRun(created.run_id);
      setRun(created);
      await refresh();
    } catch (problem) {
      if (problem instanceof HttpError && problem.status === 400) pendingCreate.current = null;
      const detail = `Simulation creation failed: ${message(problem)}`;
      if (problem instanceof HttpError && problem.status === 409 && problem.code !== "context_changed")
        await Promise.all([
          refresh(undefined, false).catch(() => undefined),
          loadSapiens(),
        ]);
      else await refresh(undefined, false).catch(() => undefined);
      setError(
        pendingCreate.current ? `${detail} Retry creation to reuse the same run ID, or select the run from Retained runs if it appears there.` : `${detail} Correct the selection and try again.`,
      );
    } finally {
      setBusy("");
    }
  }
  async function control(action: "pause" | "resume" | "stop" | "pause_messages" | "resume_messages") {
    if (!run || busy || !run.allowed_controls.includes(action)) return;
    const policy = action === 'pause' || action === 'stop' ? 'control' : 'api_write';
    if (secondsRemaining(policy) > 0) return;
    if (action === "stop" && !window.confirm(
      run.status === "scheduled"
        ? "Cancel this scheduled simulation? Saved history will be kept."
        : "Stop this simulation? It cannot be resumed after stopping. Saved history will be kept. To continue later, choose Pause instead.",
    )) return;
    await mutate(action, () => simulationService.control(run.run_id, action), policy);
  }
  async function remove() {
    if (secondsRemaining('api_write') > 0) return;
    if (
      !run ||
      busy ||
      !window.confirm(
        run.archived
          ? `Permanently delete saved run ${run.run_id} and its archived evidence? This does not remove cognitive memories.`
          : `Delete run ${run.run_id}? Before execution this cancels preparation or waiting, drains cleanup, then permanently removes its saved run history and evidence. Cognitive memories are not removed.`,
      )
    )
      return;
    const id = run.run_id;
    setBusy("delete");
    setError("");
    try {
      const response = await simulationService.remove(id);
      if (response) {
        acknowledgedDeletes.current.add(id);
        setRun(response);
        setRuns((current) =>
          current.map((item) => (item.run_id === id ? response : item)),
        );
      } else {
        setSelectedId("");
        setRun(null);
        await Promise.all([refresh(undefined, false), loadSapiens()]);
      }
    } catch (problem) {
      if (problem instanceof HttpError && problem.status === 409 && problem.code !== "context_changed")
        setError(
          "Execution began before cancellation won the race. Stop and drain the run before deleting it.",
        );
      else setError(`Delete failed: ${message(problem)}`);
    } finally {
      setBusy("");
    }
  }
  async function submitAction(payload: Record<string, unknown>) {
    if (!run || busy || !run.participant_actions_available) return;
    if (secondsRemaining('api_write') > 0) return;
    const withId = { ...payload, operation_id: `manual:${newId()}` };
    setPendingAction(withId);
    await sendAction(withId);
  }
  async function sendAction(payload: Record<string, unknown>) {
    if (!run) return;
    if (secondsRemaining('api_write') > 0) return;
    setBusy("action");
    setError("");
    try {
      const response = await simulationService.act(run.run_id, payload);
      setLastOutcome(response);
      setPendingAction(null);
      if (response.outcome.success === false || response.outcome.is_error)
        setError(
          `Action rejected: ${response.outcome.reason ?? response.outcome.content ?? "See result below."}`,
        );
      await Promise.all([
        drain(run.run_id, "messages"),
        drain(run.run_id, "tools"),
      ]);
    } catch (problem) {
      setError(
        `${message(problem)} The action may have completed; retry the exact same action ID only if needed.`,
      );
    } finally {
      setBusy("");
    }
  }
  async function download() {
    if (!run) return;
    setBusy("download");
    setError("");
    try {
      let after = 0;
      let all: SimulationEvent[] = [];
      for (let i = 0; i < 1000; i++) {
        const page = await simulationService.events(run.run_id, after);
        all = merge(all, page.events);
        after = page.next_after;
        if (!page.has_more) break;
        if (i === 999) throw new Error("Export page limit reached.");
      }
      saveJson(`${run.run_id}-evidence.json`, {
        run,
        evidence: all,
        result,
        note: "Local export of evidence served from the live runtime or persisted database history.",
      });
    } catch (problem) {
      setError(message(problem));
    } finally {
      setBusy("");
    }
  }
  const allowed = (name: string) =>
    !!run?.allowed_controls.includes(name) &&
    (name === "delete" || !terminal.has(run.status));
  const sapienForRun = (item: SimulationRun) =>
    item.sapien_id == null
      ? null
      : allSapiens.find((sapien) => Number(sapien.id) === item.sapien_id);
  const worldOverviewPath = (item: SimulationRun) => {
    if (isReplay(item.case_id)) return `${window.location.pathname}?${new URLSearchParams({ runId: item.run_id, ...(shortcutId ? { sapienId: shortcutId } : {}) })}#${item.case_id}-progress`;
    const name = sapienForRun(item)?.name ||
      (String(item.sapien_id) === shortcutId ? verifiedShortcutName : null);
    const query = name && item.sapien_id != null
      ? `?${new URLSearchParams({ sapienId: String(item.sapien_id), sapienName: name })}`
      : '';
    return `/admin/simulations/${encodeURIComponent(item.run_id)}/world/overview${query}`;
  };
  const participantPhase = run?.participant?.phase
    ? ({
        idle: "Waiting to attach",
        reserving: "Reserving Sapiens",
        draining: "Finishing normal work",
        starting: "Starting cognitive engines",
        bootstrapping: "Preparing cognitive engines",
        running: "Running",
        stopping: "Draining outstanding work",
        stopped: "Stopped",
        failed: "Attachment failed",
      }[run.participant.phase] ?? run.participant.phase.replaceAll("_", " "))
    : null;
  const serverSpeedLimit = catalog?.limits.max_speed ?? 0;
  const speedLimit = run && isReplay(run.case_id)
    ? calendarSpeedLimit(run.simulated_time, run.wall_remaining_seconds, serverSpeedLimit)
    : serverSpeedLimit;
  const speedOverrideValid =
    Number.isFinite(Number(newSpeed)) &&
    Number(newSpeed) > 0 &&
    Number(newSpeed) <= speedLimit;
  const toolArguments = () => {
    if (toolName === "jira_get_metadata")
      return { resource: "edit_fields", issue_key: issueKey };
    if (toolName === "jira_transition_issue")
      return { issue_key: issueKey, transition_id: transitionId };
    if (toolName === "jira_update_issue")
      return {
        issue_key: issueKey,
        fields: {
          ...(summary ? { summary } : {}),
          ...(description ? { description } : {}),
        },
      };
    return { issue_key: issueKey };
  };
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            {shortcutId && <button
              type="button"
              onClick={() => void returnToSapien()}
              disabled={returning}
              className="flex items-center gap-2 text-sm disabled:opacity-50"
              aria-label={
                `Back to ${verifiedShortcutName || `Sapiens ${shortcutId}`}`
              }
            >
              <ArrowLeft className="size-5" />
              <span>
                {returning
                  ? "Returning…"
                  : `Back to ${verifiedShortcutName || `Sapiens ${shortcutId}`}`}
              </span>
            </button>}
            <Beaker className="size-6 text-violet-500" />
            <div>
              <h1 className="font-semibold">Simulation Lab</h1>
              <p className="text-xs text-muted-foreground">
                Workplace simulations · memory benchmarks
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                void Promise.all([refresh(), loadSapiens()]).catch((problem) =>
                  setError(message(problem)),
                )
              }
            >
              <RefreshCw className="mr-2 size-4" />
              Refresh
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto grid max-w-7xl items-start gap-5 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0 space-y-5">
        <div className="space-y-3">
          {(run?.case_id ?? selectedCase?.case_id) === "tangle" ? <p className="max-w-prose text-lg">See how a Sapien handles conflicting memories across conversations.</p> : (run?.case_id ?? selectedCase?.case_id) === "mcb" ? <p className="max-w-prose text-lg">See how a Sapien handles an earlier instruction in a new chat.</p> : (run ? isReplay(run.case_id) : isMemoryCase) ? <p className="max-w-prose text-lg">See what a Sapien remembers across conversations with one final question.</p> : <SimulationPurpose sapienName={purposeSapienName} />}
          {shortcutId && (
            <div className="min-w-0 text-sm">
              <strong>{verifiedShortcutName || `Sapiens ${shortcutId}`} simulations</strong>
              <p className="mt-1 text-sm text-muted-foreground">
                Showing runs for Sapiens ID {shortcutId}. New simulations use this Sapiens.
              </p>
            </div>
          )}

        </div>
        {selectionRestore.restoring && (
          <p role="status" className="text-sm text-muted-foreground">Verifying the selected Sapiens before loading simulation data…</p>
        )}
        {(error || pollError) && (
          <div
            role="alert"
            className="flex gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300"
          >
            <AlertTriangle className="size-4 shrink-0" />
            {error || pollError}
          </div>
        )}
        {selectionRestore.error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200"
          >
            <span className="flex min-w-0 gap-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span>{selectionRestore.error}</span>
            </span>
            <Button type="button" variant="outline" size="sm" onClick={selectionRestore.retry}>
              Try again
            </Button>
          </div>
        )}
        {catalogError && (
          <div
            role="alert"
            className="flex gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300"
          >
            <AlertTriangle className="size-4 shrink-0" />
            <span>
              <strong>New simulation setup is unavailable.</strong>{" "}
              {catalogError}
            </span>
          </div>
        )}
        {run && (
          <section className="overflow-hidden rounded-2xl border border-violet-500/25 bg-gradient-to-br from-violet-500/15 via-card to-card shadow-sm">
            <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
              <div className="min-w-0">
                <div className="mb-4 flex flex-wrap items-center gap-2">
                  <Badge className="gap-1.5 rounded-full px-3 py-1">
                    <span className="size-1.5 rounded-full bg-current" />
                    {statusLabel(run.status)}
                  </Badge>
                  {run.archived && <Badge variant="outline">Saved history</Badge>}
                  <span className="text-xs text-muted-foreground">
                    Run {run.run_id.slice(0, 12)}…
                  </span>
                </div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-600 dark:text-violet-300">
                  {terminal.has(run.status) || run.archived ? "Latest simulation" : "Current simulation"}
                </p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                  {run.case_id}
                </h2>
                <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                  <UserRound className="size-4" />
                  {run.participant_mode === "sapien"
                    ? `${sapienForRun(run)?.name ?? "Sapiens"} · ID ${run.sapien_id}`
                    : run.participant_mode === "manual"
                      ? `Manual participant · ${run.participant_id}`
                      : "Environment-only simulation"}
                </p>
              </div>
              <Button asChild size="lg" className="h-12 w-full px-6 lg:w-auto">
                <Link
                  to={worldOverviewPath(run)}
                >
                  {isReplay(run.case_id) ? "View benchmark progress" : "Open Simulation World"}
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
            </div>
            <div className="space-y-3 border-t px-5 py-4 sm:px-7">
              <div className="flex flex-wrap items-center gap-3" aria-label="Current simulation controls" aria-busy={!!busy}>
                  {allowed("resume") && (
                    <Button
                      rateLimitBucket="api_write"
                      className="min-h-11"
                      disabled={!!busy}
                      onClick={() => void control("resume")}
                    >
                      {busy === "resume" ? "Resuming…" : "Resume simulation"}
                    </Button>
                  )}
                  {allowed("pause") && (
                    <Button
                      rateLimitBucket="control"
                      variant="outline"
                      className="min-h-11 border-foreground/30"
                      disabled={!!busy}
                      onClick={() => void control("pause")}
                    >
                      {busy === "pause" ? "Pausing…" : "Pause simulation"}
                    </Button>
                  )}
                  {(allowed("pause_messages") || allowed("resume_messages")) && (
                    <Button
                      rateLimitBucket="api_write"
                      variant="outline"
                      className="min-h-11 border-foreground/30"
                      disabled={!!busy}
                      onClick={() => void control(run.messages_paused ? "resume_messages" : "pause_messages")}
                    >
                      {run.messages_paused
                        ? busy === "resume_messages" ? "Resuming messages…" : "Resume messages"
                        : busy === "pause_messages" ? "Pausing messages…" : "Pause messages"}
                    </Button>
                  )}
                  {allowed("stop") && (
                    <Button
                      rateLimitBucket="control"
                      variant="outline"
                      className="min-h-11 border-red-500/50 text-red-700 hover:bg-red-500/10 dark:text-red-300"
                      disabled={!!busy}
                      onClick={() => void control("stop")}
                    >
                      {busy === "stop" ? "Stopping…" : run.status === "scheduled"
                        ? "Cancel scheduled run"
                        : "Stop simulation"}
                    </Button>
                  )}
              </div>
              {allowed("pause") && <PauseScheduleControl key={run.run_id} label="this simulation"
                scheduledAt={run.scheduled_pause_at} disabled={!!busy}
                onSchedule={minutes => void mutate("pause timer", () => simulationService.schedulePause(run.run_id, minutes))} />}
              <SimulationPauseNotice run={run} />
              {run.status === "paused" && run.messages_paused && (
                <p className="text-sm text-muted-foreground">New messages will stay paused when you resume the simulation.</p>
              )}
              {run.status !== "paused" && <p className="text-sm text-muted-foreground" role="status">
                {run.status === "recovery_required"
                  ? "This run needs recovery review. Saved activity is available in Simulation World; only supported controls are shown."
                  : terminal.has(run.status)
                    ? `${endedRunReason(run)} Saved activity remains available in Simulation World. This run cannot be resumed.`
                  : !hasLiveRuntime(run)
                    ? "Saved activity is available in Simulation World. Live controls are unavailable for this run."
                    : allowed("resume_messages")
                      ? "New messages paused. Current work can finish. Background processing and the run timer continue."
                    : allowed("pause_messages")
                      ? "Pause messages to let background work catch up. The run timer continues and results are scored individually."
                    : run.status === "running" && hasLiveRuntime(run)
                      ? "Pause to review and continue later. Stop ends the run and keeps its recorded history."
                      : run.status === "scheduled"
                          ? "Preparation is complete. Execution starts once its earliest launch time is reached. You can cancel before it starts."
                          : run.status === "starting" ? "Preparing the simulated workplace and Sapiens runtime. Execution starts automatically once ready; you can cancel during preparation." : `Run status: ${statusLabel(run.status)}. Available controls appear here.`}
              </p>}
              {run.start_blocked_reason && <p className="text-sm text-amber-700 dark:text-amber-300">Preparation unavailable: {run.start_blocked_reason}</p>}
              {run.cleanup_required && <p className="text-sm text-red-700 dark:text-red-300">Cleanup needs review. The Sapiens reservation is still retained.</p>}
            </div>
            <div className="grid border-t border-violet-500/15 bg-background/45 sm:grid-cols-2 lg:grid-cols-4">
              <div className="flex gap-3 border-b p-4 sm:border-r lg:border-b-0">
                <CalendarDays className="mt-0.5 size-4 text-violet-500" />
                <div>
                  <p className="text-xs text-muted-foreground">Real start time</p>
                  <p className="mt-1 text-sm font-medium">
                    <LiveCountdown
                      value={run.scheduled_start_at}
                      startedAt={run.execution_started_at}
                      status={run.status}
                    />
                  </p>
                </div>
              </div>
              <div className="flex gap-3 border-b p-4 lg:border-b-0 lg:border-r">
                <Clock3 className="mt-0.5 size-4 text-violet-500" />
                <div>
                  <p className="text-xs text-muted-foreground">Simulated time</p>
                  <p className="mt-1 text-sm font-medium">
                    <LiveSimulatedTime
                      value={run.simulated_time}
                      endAt={run.end_at}
                      speed={run.speed}
                      advancing={
                        run.status === "running" &&
                        !run.paused &&
                        hasLiveRuntime(run)
                      }
                    />
                  </p>
                </div>
              </div>
              <div className="flex gap-3 border-b p-4 sm:border-b-0 sm:border-r">
                <Activity className="mt-0.5 size-4 text-violet-500" />
                <div>
                  <p className="text-xs text-muted-foreground">Scheduled / pending activity</p>
                  <p className="mt-1 text-sm font-medium">
                    {run.pending_world_work ?? "—"} items
                  </p>
                </div>
              </div>
              <div className="flex gap-3 p-4">
                <Beaker className="mt-0.5 size-4 text-violet-500" />
                <div>
                  <p className="text-xs text-muted-foreground">Speed</p>
                  <p className="mt-1 text-sm font-medium">{run.speed}×</p>
                </div>
              </div>
            </div>
          </section>
        )}
        {run && visibleRuns.length > 1 && (
          <section>
            <div className="mb-3 flex items-end justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold">Recent simulations</h2>
                <p className="text-sm text-muted-foreground">
                  Open a run to explore its workplace and saved activity.
                </p>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {visibleRuns
                .filter((item) => item.run_id !== run.run_id)
                .slice(0, 6)
                .map((item) => {
                  const bound = sapienForRun(item);
                  return (
                    <article
                      key={item.run_id}
                      className="group rounded-xl border bg-card p-4 transition-colors hover:border-violet-500/40"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-medium">{item.case_id}</p>
                          <p className="mt-1 truncate text-xs text-muted-foreground">
                            {item.participant_mode === "sapien"
                              ? `${bound?.name ?? "Sapiens"} · ID ${item.sapien_id}`
                              : item.participant_id}
                          </p>
                        </div>
                        <Badge variant="secondary">
                          {statusLabel(item.status)}
                        </Badge>
                      </div>
                      <div className="mt-4 flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={!!busy}
                          onClick={() => {
                            chooseRun(item.run_id);
                            window.scrollTo({ top: 0, behavior: "instant" });
                          }}
                        >
                          View controls
                        </Button>
                        <Button asChild variant="outline" size="sm">
                          <Link
                            to={worldOverviewPath(item)}
                          >
                            {isReplay(item.case_id) ? "Benchmark progress" : "Open world"} <ArrowRight className="size-3.5" />
                          </Link>
                        </Button>
                      </div>
                    </article>
                  );
                })}
            </div>
          </section>
        )}
        <details open={!run} className="group rounded-xl border bg-card">
          <summary className="cursor-pointer list-none px-5 py-4 font-semibold [&::-webkit-details-marker]:hidden">
            <span className="flex items-center justify-between gap-3">
              <span>{run ? "Schedule another simulation" : "Set up a simulation"}</span>
              <span className="text-xs font-normal text-muted-foreground group-open:hidden">Show setup</span>
              <span className="hidden text-xs font-normal text-muted-foreground group-open:inline">Hide setup</span>
            </span>
          </summary>
          <div className="grid gap-5 border-t p-4 lg:grid-cols-[minmax(0,1fr)_300px]">
          <Card>
            <CardHeader>
              <CardTitle>
                Choose a simulation and Sapien
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {pendingCreate.current && <p role="status" className="text-sm">Pending request: {pendingCreate.current.case.case_id} for Sapien {pendingCreate.current.sapien_id}{pendingCreate.current.case.question_id ? ` · question ${pendingCreate.current.case.question_id}` : ""}. Retry keeps its original settings; check retained runs before starting another.</p>}
              {!catalog && (
                <p className="text-sm text-muted-foreground">
                  Loading case defaults and server limits…
                </p>
              )}
              {catalog && !catalog.cases.length && (
                <p>No authored cases are available.</p>
              )}
              {selectedCase && (
                <>
                  <Field label="Simulation">
                    <select
                      name="simulation-case"
                      className="min-h-11 w-full rounded-md border bg-background px-3 text-sm"
                      value={caseIndex}
                      disabled={!!busy || Boolean(pendingCreate.current)}
                      onChange={event => { setCaseIndex(Number(event.target.value)); setMemoryCase(null); setTravel(null); }}
                    >
                      {catalog?.cases.map((item, index) => (
                        <option key={`${item.case_id}:${item.version}`} value={index}>
                          {item.title}{isReplay(item.case_id) ? " — memory benchmark" : " — workplace"}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <div className="rounded-lg bg-muted/50 p-3">
                    <p className="font-medium">{selectedCase.title}</p>
                    <p className="text-sm text-muted-foreground">
                      {selectedCase.description}
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label>
                      {shortcutId ? "Selected Sapiens" : "Eligible Sapiens"}
                    </Label>
                    {sapiensLoading && (
                      <p className="text-sm text-muted-foreground">
                        Loading eligibility…
                      </p>
                    )}
                    {sapiensError && (
                      <p className="text-sm text-red-600">{sapiensError}</p>
                    )}
                    {!sapiensLoading && !sapiensError && !sapiens.length && (
                      <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
                        No simulation-enabled Sapiens are available. Create one
                        with simulation enabled from Your Sapiens, or ask an administrator to enable an existing one.
                      </p>
                    )}
                    {!sapiensLoading &&
                      sapiens.length > 0 &&
                      sapiens.every(
                        (item) =>
                          item.simulationEnabled === undefined ||
                          item.simulationAvailable === undefined,
                      ) && (
                        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
                          Eligibility metadata is missing from the Sapiens list
                          response. Selection is disabled until the deployment
                          is updated.
                        </p>
                      )}
                    <div
                      role="radiogroup"
                      aria-label="Eligible Sapiens"
                      className="grid max-h-64 gap-2 overflow-auto sm:grid-cols-2"
                    >
                      {sapiens.map((item) => {
                        const available =
                          item.simulationEnabled === true &&
                          item.simulationAvailable === true;
                        const reason =
                          item.simulationUnavailableReason ||
                          (item.simulationAvailable === false
                            ? "Currently reserved or otherwise unavailable."
                            : "Eligibility metadata is unavailable.");
                        return (
                          <button
                            type="button"
                            role="radio"
                            aria-checked={selectedSapienId === item.id}
                            key={item.id}
                            disabled={!available || !!busy || Boolean(pendingCreate.current)}
                            onClick={() => setSelectedSapienId(item.id)}
                            className={`rounded-lg border p-3 text-left disabled:cursor-not-allowed disabled:opacity-55 ${selectedSapienId === item.id ? "border-violet-500 bg-violet-500/5" : ""}`}
                          >
                            <span className="font-medium">{item.name}</span>
                            <span className="block text-xs text-muted-foreground">
                              ID {item.id} · {item.role || "No role"} ·{" "}
                              {available ? "Ready" : reason}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Existing and newly created Sapiens use the same rules.
                      This page cannot change eligibility.
                    </p>
                  </div>
                  {selectedCase.case_id === "tangle" && <TangleSetup onChange={setTravel} limit={caseWallLimit} maxSpeed={catalog?.limits.max_speed ?? 1} disabled={!!busy || Boolean(pendingCreate.current)} />}
                  {selectedCase.case_id === "longmemeval" && <LongMemEvalSetup onChange={setMemoryCase} maxWallSeconds={caseWallLimit} paced={selectedCase.version === "3"} maxSpeed={catalog?.limits.max_speed ?? 1} disabled={!!busy || Boolean(pendingCreate.current)} />}
                  {!isMemoryCase && <details className="rounded-lg border p-3">
                    <summary className="cursor-pointer text-sm font-medium">
                      Advanced settings
                    </summary>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <Field label="Case participant identity">
                        <Input
                          value={participantId}
                          onChange={(e) => setParticipantId(e.target.value)}
                        />
                      </Field>
                      <Field label="Participant display name">
                        <Input
                          value={participantName}
                          onChange={(e) => setParticipantName(e.target.value)}
                        />
                      </Field>
                      <div className="flex flex-col items-stretch gap-1.5">
                        <span className="flex items-center gap-1.5">
                          <Label>Preview simulated project start</Label>
                          <InfoHelp
                            label="About the preview start"
                            text="A preview of the fictional project clock in IST. The backend fixes its initial time when the run is created and keeps it frozen until preparation succeeds."
                          />
                        </span>
                        <output className="rounded-md border bg-muted/50 px-3 py-2 text-sm">
                          {stamp(selectedCase.suggested_start_at)}
                        </output>
                      </div>
                      <Field label="Simulation clock speed">
                        <Input
                          type="number"
                          min="0.01"
                          max={catalog?.limits.max_speed}
                          value={speed}
                          placeholder={`Default: ${catalog?.defaults.speed ?? "—"}×`}
                          onChange={(e) => setSpeed(e.target.value)}
                        />
                      </Field>
                      <Field
                        label={`Real-time limit (≤ ${catalog?.limits.max_wall_seconds}s)`}
                      >
                        <Input
                          type="number"
                          value={wall}
                          placeholder={`Default: ${catalog?.defaults.max_wall_seconds ?? "—"}s`}
                          onChange={(e) => setWall(e.target.value)}
                        />
                      </Field>
                      <Field
                        label={`Saved-record limit (≤ ${catalog?.limits.max_records})`}
                      >
                        <Input
                          type="number"
                          value={records}
                          placeholder={`Default: ${catalog?.defaults.max_records ?? "—"}`}
                          onChange={(e) => setRecords(e.target.value)}
                        />
                      </Field>
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">
                      The case identity is separate from the production Sapiens
                      ID. Leave an override blank to use the server default:{" "}
                      {catalog?.defaults.speed ?? "—"}× speed,{" "}
                      {catalog?.defaults.max_wall_seconds ?? "—"} wall seconds (
                      {catalog
                        ? `${catalog.defaults.max_wall_seconds / 3600} real hours`
                        : "—"}
                      ), and {catalog?.defaults.max_records ?? "—"} evidence
                      records. Speed advances the workplace clock, not the Sapien’s thinking.
                    </p>
                  </details>}
                  <div className="flex items-center gap-3">
                    <Button
                      rateLimitBucket="api_write" disabled={!!busy || (!pendingCreate.current && (!selectedSapienId || (isMemoryCase && !memoryCase)))}
                      onClick={() => void create()}
                    >
                      {busy === "schedule"
                        ? "Creating…"
                        : pendingCreate.current
                          ? "Retry creation"
                          : "Start run"}
                    </Button>
                    <span className="text-xs text-muted-foreground">
                      Preparation starts immediately. Execution starts automatically
                      once ready; preparation does not use the run’s real-time budget.
                    </span>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Retained runs
                {shortcutId
                  ? ` for ${verifiedShortcutName || `Sapiens ${shortcutId}`}`
                  : ""}
              </CardTitle>
              <p className="text-sm text-muted-foreground">Running and past simulations stay here for review.</p>
            </CardHeader>
            <CardContent className="space-y-2">
              {!visibleRuns.length && (
                <p className="text-sm text-muted-foreground">
                  {shortcutId
                    ? "No live runs or saved history for this Sapiens."
                    : "No live runs or saved history."}
                </p>
              )}
              {visibleRuns.map((item) => {
                const bound = sapienForRun(item);
                const identity =
                  item.participant_mode === "sapien"
                    ? `${bound?.name ?? "Sapiens"} (ID ${item.sapien_id})`
                    : item.participant_mode === "manual"
                      ? `Manual participant: ${item.participant_id}`
                      : "Environment-only run";
                return (
                  <button
                    key={item.run_id}
                    aria-pressed={selectedId === item.run_id}
                    onClick={() => chooseRun(item.run_id)}
                    className={`w-full rounded-lg border p-3 text-left text-sm ${selectedId === item.run_id ? "border-violet-500 bg-violet-500/5" : ""}`}
                  >
                    <span className="block truncate font-medium">
                      {identity}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {item.case_id}
                    </span>
                    <span className="mt-1 flex items-center justify-between">
                      <span className="flex gap-1">
                        <Badge variant="secondary">
                          {statusLabel(item.status)}
                        </Badge>
                        {item.archived && (
                          <Badge variant="outline">Saved history</Badge>
                        )}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {item.run_id.slice(0, 12)}…
                      </span>
                    </span>
                  </button>
                );
              })}
              <details className="text-xs text-muted-foreground">
                <summary>Storage and worker diagnostics</summary>
                <p>
                  Worker {catalog?.worker_id ?? "—"} ·{" "}
                  {catalog?.storage ?? "unknown"} · up to{" "}
                  {catalog?.limits.max_active ?? "—"} live active runs plus the
                  latest {historyLimit ?? "—"} saved-history entries returned by
                  the API. Persisted history does not expire automatically. Live
                  controls and recovery follow the capabilities returned for
                  each run.
                </p>
              </details>
            </CardContent>
          </Card>
          </div>
        </details>
        {run?.case_id === "tangle" && <TangleProgress key={run.run_id} run={run} runs={visibleRuns} onExport={saveJson} />}
        {run?.case_id === "mcb" && <McbProgress key={run.run_id} run={run} runs={visibleRuns} onExport={saveJson} />}
        {run?.case_id === "longmemeval" && <LongMemEvalProgress key={run.run_id} run={run} onExport={saveJson} />}
        {run && (
          <>
            <details className="group overflow-hidden rounded-xl border bg-card">
              <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-4 [&::-webkit-details-marker]:hidden">
                <span className="grid size-9 place-items-center rounded-lg bg-muted text-muted-foreground">
                  <Activity className="size-4" />
                </span>
                <span>
                  <span className="block font-semibold">Advanced settings & diagnostics</span>
                  <span className="block text-xs font-normal text-muted-foreground">
                    Change speed, inspect runtime details or delete saved history
                  </span>
                </span>
                <span className="ml-auto text-xs text-muted-foreground group-open:hidden">
                  Show details
                </span>
                <span className="ml-auto hidden text-xs text-muted-foreground group-open:inline">
                  Hide details
                </span>
              </summary>
              <Card className="rounded-none border-x-0 border-b-0 shadow-none">
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center gap-2">
                  Run console{" "}
                  <Badge variant="secondary">{statusLabel(run.status)}</Badge>
                  {run.archived && (
                    <Badge variant="outline">Saved history</Badge>
                  )}
                  {!hasLiveRuntime(run) && (
                    <Badge variant="outline">No live runtime</Badge>
                  )}
                  <Badge variant="outline">
                    {run.participant_mode === "sapien"
                      ? "Sapiens AI"
                      : run.participant_mode === "manual"
                        ? "Manual operator"
                        : "Environment only"}
                  </Badge>
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  {run.participant_mode === "sapien"
                    ? `${sapienForRun(run)?.name ?? "Sapiens"} (ID ${run.sapien_id})`
                    : run.participant_mode === "manual"
                      ? `Manual participant ${run.participant_id}`
                      : "No bound participant"}
                </p>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                  <p>
                    <span className="text-muted-foreground">
                      Earliest real start
                    </span>
                    <br />
                    {stamp(run.scheduled_start_at)}
                  </p>
                  <p>
                    <span className="text-muted-foreground">
                      Execution start
                    </span>
                    <br />
                    <LiveCountdown
                      value={run.scheduled_start_at}
                      startedAt={run.execution_started_at}
                      status={run.status}
                    />
                  </p>
                  <p>
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      {run.status === "starting" || run.status === "scheduled"
                        ? "Frozen simulated clock"
                        : "Simulated time"}{" "}
                      <InfoHelp
                        label="About simulated time"
                        text="The fictional case clock, shown in IST. It remains frozen during preparation and scheduled waiting, then advances according to the speed setting once execution starts."
                      />
                    </span>
                    <br />
                    <LiveSimulatedTime
                      value={run.simulated_time}
                      endAt={run.end_at}
                      speed={run.speed}
                      advancing={
                        run.status === "running" &&
                        !run.paused &&
                        hasLiveRuntime(run)
                      }
                    />
                  </p>
                  <p>
                    <span className="text-muted-foreground">Window ends</span>
                    <br />
                    {stamp(run.end_at)}
                  </p>
                  <p>
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      Run time remaining{" "}
                      <InfoHelp
                        label="About remaining run time"
                        text="Server-clock time left for this run. This allowance is used only while running, and is saved during pauses and server restarts. It is separate from AI usage limits."
                      />
                    </span>
                    <br />
                    <LiveWallBudget
                      remaining={run.wall_remaining_seconds}
                      counting={
                        !!run.execution_started_at &&
                        run.status === "running" &&
                        hasLiveRuntime(run)
                      }
                    />
                  </p>
                  <p>
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      Pending world work{" "}
                      <InfoHelp
                        label="About pending world work"
                        text="Scheduled case rules, reactions, and participant work waiting for the simulated clock or processing to progress."
                      />
                    </span>
                    <br />
                    {run.pending_world_work ?? "—"}
                  </p>
                </div>
                {run.start_blocked_reason && (
                  <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
                    Preparation unavailable: {run.start_blocked_reason}
                  </p>
                )}
                {run.status === "recovery_required" && (
                  <div
                    role="alert"
                    className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm"
                  >
                    <strong>Recovery needs review.</strong>
                    <p className="mt-1 text-xs">
                      Saved history is available; controls follow the recovery
                      capabilities returned by the backend.
                    </p>
                  </div>
                )}
                {run.cleanup_required && run.status !== "recovery_required" && (
                  <div
                    role="alert"
                    className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm"
                  >
                    <strong>
                      Cleanup needs review; Sapiens reservation retained.
                    </strong>
                    <p className="mt-1 text-xs">
                      The run is retained for diagnostics until backend cleanup
                      succeeds.
                    </p>
                  </div>
                )}
                {run.delete_requested &&
                  terminal.has(run.status) &&
                  !run.cleanup_required && (
                    <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
                      Cancellation cleanup did not remove this run. It remains
                      available for diagnostic review.
                    </p>
                  )}
                {run.detail && <p className="text-sm">{run.detail}</p>}
                {run.participant && (
                  <div className="grid gap-2 rounded-lg bg-muted/50 p-3 text-xs sm:grid-cols-3">
                    <p>
                      Runtime status:{" "}
                      <strong className="capitalize">{participantPhase}</strong>
                    </p>
                    <p>
                      Thinking cycles / incoming turns: {run.participant.cycles}{" "}
                      / {run.participant.incoming_turns}
                    </p>
                    <p>Messages waiting: {run.participant.pending_messages}</p>
                    <p>
                      Last simulated tick: {stamp(run.participant.last_tick_at)}
                    </p>
                    <p>
                      Last cycle:{" "}
                      {run.participant.last_cycle_wall_seconds ?? "—"}s wall /{" "}
                      {run.participant.last_cycle_simulated_seconds ?? "—"}s
                      simulated
                    </p>
                    <p>
                      Failure: {run.participant.failure_type ?? "None reported"}
                    </p>
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  {allowed("speed") && (
                    <>
                      <Input
                        className="w-36"
                        type="number"
                        aria-label="New simulation speed"
                        max={speedLimit}
                        aria-invalid={!!newSpeed && !speedOverrideValid}
                        placeholder="New speed"
                        value={newSpeed}
                        onChange={(e) => setNewSpeed(e.target.value)}
                      />
                      <Button
                        variant="outline"
                        rateLimitBucket="api_write" disabled={!!busy || !speedOverrideValid}
                        onClick={() =>
                          void mutate("speed", () =>
                            simulationService.setSpeed(
                              run.run_id,
                              Number(newSpeed),
                            ),
                          )
                        }
                      >
                        {busy === "speed" ? "Applying…" : "Apply speed"}
                      </Button>
                      {Number(newSpeed) > speedLimit && <span role="alert">Maximum speed is {speedLimit}×.</span>}
                    </>
                  )}
                  {busy === "delete" ||
                  (run.delete_requested && !terminal.has(run.status)) ? (
                    <Button variant="destructive" disabled>
                      Cancelling…
                    </Button>
                  ) : (
                    allowed("delete") && (
                      <Button
                        variant="destructive"
                        disabled={!!busy}
                        rateLimitBucket="api_write" onClick={() => void remove()}
                      >
                        Delete run & history
                      </Button>
                    )
                  )}
                </div>
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  Actual current speed: {run.speed}×; original configured speed:{" "}
                  {run.config.speed}×. Clock speed does not accelerate
                  inference.{" "}
                  <InfoHelp
                    label="About simulation speed"
                    text="A 2× speed advances the case clock twice as fast as real time. It does not make language-model or provider calls compute faster."
                  />
                </p>
              </CardContent>
              </Card>
            </details>
            <div className="hidden" aria-hidden="true">
              {(
                [
                  ["world", "World"],
                  [
                    "participant",
                    run.participant_mode === "manual"
                      ? "Participant"
                      : "Sapiens",
                  ],
                  ["results", "Results"],
                  ["debug", "Admin debug"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  role="tab"
                  aria-selected={mainView === id}
                  onClick={() => chooseView(id)}
                  className={`whitespace-nowrap border-b-2 px-4 py-3 text-sm ${mainView === id ? "border-violet-500 text-foreground" : "border-transparent text-muted-foreground"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            {false && (
              <Card>
                <CardContent className="flex flex-col items-center gap-4 p-10 text-center">
                  <span className="grid size-14 place-items-center rounded-2xl bg-violet-500/10 text-violet-600">
                    <Beaker className="size-7" />
                  </span>
                  <div>
                    <h2 className="text-xl font-semibold">
                      Open the Simulation World portal
                    </h2>
                    <p className="mt-2 max-w-xl text-sm text-muted-foreground">
                      Inspect people, conversations, Jira tickets, connected
                      tools, participant evidence and results in a dedicated
                      admin interface.
                    </p>
                  </div>
                  <Button
                    onClick={() =>
                      navigate(
                        worldOverviewPath(run),
                      )
                    }
                  >
                    {isReplay(run.case_id) ? "View benchmark progress" : "Open Simulation World"}
                  </Button>
                </CardContent>
              </Card>
            )}
            {false && run.participant_mode === "sapien" && (
              <Card>
                <CardHeader>
                  <CardTitle>
                    {sapienForRun(run)?.name ?? "Sapiens"} participant evidence
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">
                    Production Sapiens ID {run.sapien_id} · simulated
                    participant {run.participant_id} · participant-visible
                    records only
                  </p>
                </CardHeader>
                <CardContent className="grid gap-5 lg:grid-cols-2">
                  <EventFeed
                    title="Messages sent and received"
                    events={messages}
                  />
                  <EventFeed title="Tool requests and results" events={tools} />
                </CardContent>
              </Card>
            )}
            {false && run.participant_mode === "environment_only" && (
              <Card>
                <CardContent className="p-8 text-center text-sm text-muted-foreground">
                  This environment-only run has no bound participant.
                </CardContent>
              </Card>
            )}
            {false && run.participant_mode === "manual" && (
              <Card>
                <CardHeader>
                  <CardTitle>Participant console</CardTitle>
                  <p className="text-sm text-muted-foreground">
                    You act only as {run.participant_id}. Messages and Jira
                    tools are simulated; no real Teams or Jira account is
                    touched.
                  </p>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div className="grid gap-5 lg:grid-cols-2">
                    <EventFeed title="Messages" events={messages} />
                    <EventFeed title="Your tool activity" events={tools} />
                  </div>
                  <div className="grid gap-5 border-t pt-5 lg:grid-cols-2">
                    <div className="space-y-3">
                      <h3 className="font-medium">Send a message</h3>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant={
                            actionKind === "message" ? "default" : "outline"
                          }
                          onClick={() => {
                            setActionKind("message");
                            setTarget("priya");
                          }}
                        >
                          Direct
                        </Button>
                        <Button
                          size="sm"
                          variant={
                            actionKind === "post" ? "default" : "outline"
                          }
                          onClick={() => {
                            setActionKind("post");
                            setTarget("project");
                          }}
                        >
                          Channel post
                        </Button>
                      </div>
                      <Field
                        label={
                          actionKind === "post" ? "Channel ID" : "Recipient ID"
                        }
                      >
                        <Input
                          value={target}
                          onChange={(e) => setTarget(e.target.value)}
                        />
                      </Field>
                      <Field label="Message">
                        <Textarea
                          value={body}
                          onChange={(e) => setBody(e.target.value)}
                          placeholder="Type a message or an explicit employee command"
                        />
                      </Field>
                      <Field label="Reply to message ID (optional)">
                        <Input
                          value={replyTo}
                          onChange={(e) => setReplyTo(e.target.value)}
                        />
                      </Field>
                      <Button rateLimitBucket="api_write"
                        disabled={
                          !!busy ||
                          !run.participant_actions_available ||
                          !target.trim() ||
                          !body.trim()
                        }
                        onClick={() =>
                          void submitAction({
                            action: actionKind,
                            target: target.trim(),
                            text: body,
                            ...(replyTo.trim()
                              ? { in_reply_to: replyTo.trim() }
                              : {}),
                          })
                        }
                      >
                        Send
                      </Button>
                      <p className="text-xs text-muted-foreground">
                        Employee free text is not interpreted by an LLM.
                        Explicit commands are listed in Admin debug.
                      </p>
                    </div>
                    <div className="space-y-3">
                      <h3 className="font-medium">Simulated Jira</h3>
                      <Field label="Tool">
                        <select
                          className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                          value={toolName}
                          onChange={(e) => setToolName(e.target.value)}
                        >
                          {[
                            "jira_get_issue",
                            "jira_list_transitions",
                            "jira_transition_issue",
                            "jira_update_issue",
                            "jira_get_metadata",
                          ].map((name) => (
                            <option key={name}>{name}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Issue key">
                        <Input
                          value={issueKey}
                          onChange={(e) => setIssueKey(e.target.value)}
                        />
                      </Field>
                      {toolName === "jira_transition_issue" && (
                        <Field label="Transition ID (from list_transitions)">
                          <Input
                            value={transitionId}
                            onChange={(e) => setTransitionId(e.target.value)}
                          />
                        </Field>
                      )}
                      {toolName === "jira_update_issue" && (
                        <>
                          <Field label="Summary">
                            <Input
                              value={summary}
                              onChange={(e) => setSummary(e.target.value)}
                            />
                          </Field>
                          <Field label="Description">
                            <Textarea
                              value={description}
                              onChange={(e) => setDescription(e.target.value)}
                            />
                          </Field>
                        </>
                      )}
                      <Button rateLimitBucket="api_write"
                        disabled={
                          !!busy ||
                          !run.participant_actions_available ||
                          !issueKey.trim() ||
                          (toolName === "jira_transition_issue" &&
                            !transitionId.trim())
                        }
                        onClick={() =>
                          void submitAction({
                            action: "tool",
                            connection: "jira",
                            tool: toolName,
                            arguments: toolArguments(),
                          })
                        }
                      >
                        Call tool
                      </Button>
                      <p className="text-xs text-muted-foreground">
                        Tool reads are explicit participant actions and may
                        count toward grading. No automatic Jira reads.
                      </p>
                    </div>
                  </div>
                  {pendingAction && (
                    <Button
                      variant="outline"
                      disabled={!!busy}
                      rateLimitBucket="api_write" onClick={() => void sendAction(pendingAction)}
                    >
                      Retry exact action ID
                    </Button>
                  )}
                  {lastOutcome && (
                    <div className="rounded-lg border p-3 text-sm">
                      <p>
                        Last action:{" "}
                        {lastOutcome.outcome.success === false ||
                        lastOutcome.outcome.is_error
                          ? "Rejected"
                          : "Completed"}{" "}
                        · {lastOutcome.operation_id}
                      </p>
                      <pre className="mt-2 overflow-auto rounded bg-muted p-2 text-xs">
                        {json(lastOutcome.outcome)}
                      </pre>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
            {false && (
              <Card>
                <CardHeader>
                  <CardTitle>Result</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {!result ? (
                    <p className="text-sm text-muted-foreground">
                      {run.status === "recovery_required"
                        ? "Saved evidence is available, but this unfinished run has no final report and cannot resume automatically."
                        : resultUnavailable
                          ? "Saved evidence is available, but no final report was archived for this run."
                          : terminal.has(run.status)
                            ? "Final evidence and report are loading…"
                            : "The report appears when the run finishes."}
                    </p>
                  ) : (
                    <>
                      <p className="text-sm">
                        {result.detail} · Pass rate:{" "}
                        {result.pass_rate === null
                          ? "Not gradeable"
                          : `${Math.round(result.pass_rate * 100)}%`}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Participation checks measure authored-case
                        participation, not full Scrum quality. Employees use
                        explicit commands rather than general natural-language
                        understanding.
                        {run.participant_mode === "sapien"
                          ? run.participant &&
                            (run.participant.cycles > 0 ||
                              run.participant.incoming_turns > 0 ||
                              run.participant.last_tick_at)
                            ? " Runtime diagnostics confirm participant activity."
                            : " The run selected a Sapiens, but available diagnostics do not prove attachment or execution completed."
                          : " This was a manual participant run."}
                      </p>
                      {result.report.metrics.map((metric) => (
                        <div
                          key={metric.expectation_id}
                          className="rounded-lg border p-3 text-sm"
                        >
                          <strong>{metric.expectation_id}</strong> ·{" "}
                          {metric.verdict}
                          <p>{metric.explanation}</p>
                          <p className="text-xs">
                            Evidence:{" "}
                            {metric.evidence_ids.map((id) => {
                              const sequence = Number(
                                id.slice(id.lastIndexOf(":") + 1),
                              );
                              return (
                                <button
                                  key={id}
                                  className="mr-2 text-violet-600 underline"
                                  onClick={() => {
                                    const next = new URLSearchParams(params);
                                    next.set("event", String(sequence));
                                    next.set("view", "world");
                                    setParams(next);
                                  }}
                                >
                                  {id}
                                </button>
                              );
                            })}
                          </p>
                        </div>
                      ))}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          saveJson(`${run.run_id}-report.json`, result)
                        }
                      >
                        Download report
                      </Button>
                    </>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!!busy}
                    onClick={() => void download()}
                  >
                    <Download className="mr-2 size-4" />
                    Download all evidence
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    Downloads are local copies. Run history, evidence, and final
                    reports are saved in the database until explicitly deleted.
                    Live runtime state is still process-local, and automatic
                    recovery is not implemented.
                  </p>
                </CardContent>
              </Card>
            )}
            {false && (
              <details className="rounded-xl border p-4">
                <summary className="cursor-pointer font-semibold">
                  Admin debug{" "}
                  <span className="text-xs font-normal text-muted-foreground">
                    Private authored guide, diagnostics and all evidence
                  </span>
                </summary>
                <div className="mt-4 space-y-5">
                  <p className="text-xs text-muted-foreground">
                    Never give hidden future rules or expectations to a
                    participant or future AI. Diagnostic counts are historical
                    records, not unresolved work.
                  </p>
                  {guide ? (
                    <>
                      <div className="grid gap-3 text-sm sm:grid-cols-2">
                        <p>
                          People:{" "}
                          {guide.people
                            .map(
                              (person) =>
                                `${person.name} (${person.person_id})`,
                            )
                            .join(", ")}
                        </p>
                        <p>Connections: {guide.connections.join(", ")}</p>
                      </div>
                      <details>
                        <summary>Employee explicit commands</summary>
                        <pre className="overflow-auto rounded bg-muted p-3 text-xs">
                          {json(guide.employee_commands)}
                        </pre>
                      </details>
                      <details>
                        <summary>
                          Authored channels, expectations and future rules
                        </summary>
                        <pre className="overflow-auto rounded bg-muted p-3 text-xs">
                          {json({
                            channels: guide.channels,
                            expectations: guide.expectations,
                            rules: guide.rules,
                          })}
                        </pre>
                      </details>
                    </>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      No authored guide for this run.
                    </p>
                  )}
                  <div className="grid gap-4 lg:grid-cols-2">
                    <EventFeed
                      title="Behavior diagnostics"
                      events={diagnostics}
                    />
                    <EventFeed title="All evidence" events={evidence} />
                  </div>
                  <pre className="overflow-auto rounded bg-muted p-3 text-xs">
                    {json({
                      run_id: run.run_id,
                      worker_id: catalog?.worker_id,
                      event_count: run.event_count,
                      diagnostic_counts: run.diagnostic_counts,
                      expires_in_seconds: run.expires_in_seconds,
                    })}
                  </pre>
                </div>
              </details>
            )}
          </>
        )}
        </div>
          <aside aria-label="About simulation memory" className="self-start rounded-xl border bg-card p-4 lg:sticky lg:top-6">
            <h2 className="flex items-center gap-2 text-sm font-medium">
              <CircleHelp className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              What your Sapien remembers
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Teams and Jira activity stays inside the simulation. Your Sapien keeps what it learns,
              even after the run ends. When the simulation stops, the Sapien becomes inactive.
            </p>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Use a separate test Sapien if you don’t want simulation experiences added to an existing Sapien’s memory.
            </p>
          </aside>
      </main>
    </div>
  );
}

