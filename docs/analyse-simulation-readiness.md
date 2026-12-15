# Analyse and Simulation presentation reference

Use this alongside [AGENTS.md](../AGENTS.md) when working on these screens. It keeps
agreed design decisions and data constraints, not task history, implementation status
or a mandated rollout order. Inspect the current code and the Sapien requested by
the user before changing a page.

## Reading and navigation

- Preserve the shared Analyse copper theme, scientific grid, typography and navigation.
  Keep Simulation's established design unless a theme change is explicitly requested.
- Keep useful tables for comparing records. Open a selected record for full details;
  do not force every page into cards, a permanent split pane or nested dropdowns.
- Start with a short purpose sentence and compact primary controls. Show meaningful
  excerpts, source/person/service when recorded, state and time. Keep IDs secondary.
- In details, establish what happened and where the evidence came from before asking
  the reader to interpret it. Keep original evidence and Sapiens' conclusion distinct.
  Adapt the reader to messages, tool actions, progress updates or other record types.
- Preserve filters, page, selected Sapien/run and return position. Use native links
  for navigation and an explicit Back/Close with keyboard focus return.
- On small screens, keep the selected record accessible without scrolling through
  the entire directory. Reduce repetition and padding before reducing text size.
- Keep familiar Simulation destinations such as **Jira** and **Messages (Teams)**.
  Use one overview; avoid duplicate navigation or controls with no supported action.

## Page-specific guidance

These are review considerations, not instructions to redesign every page at once.

| Page | Primary reading task | Details and evidence to preserve |
| --- | --- | --- |
| Analyse overview | Choose an investigation area | Grouped destinations with short descriptions; no duplicate live-status dashboard. |
| Awareness | Read the current ongoing understanding, then inspect what prompted each run and what followed | Keep the latest saved story in a compact row above the run list, independent of filters and collapsed by default. Expand reveals Overall perspective and Immediate perspective separately; the inline preview is hidden on narrow screens. The two named fields are shown directly; older free-text stories are not inferred into either perspective. Label compressed versions Summarized and expose their summary record identifier. Sources & details separates the story supplied to a run, proposed edits and the saved revision; publication status is checked at inspection time. Preserve missing/unavailable/pending distinctions, source evidence, actions and assessments. |
| Working Memory | See what context is available | Source, content and distinct activation/event times. Available context does not prove that it was used. |
| Goals & Plans | Inspect an outcome and its progress | Goal/source, state, current plan and recorded assessment. Distinguish completion from success; avoid large panels for absent data. |
| Questioning / Curiosity | Understand a question or information gap | Origin, question, saved context and assessment. Generated, selected, asked and delivered are separate states; an engine producer is not a person. |
| Feedback | Compare linked events and possible lessons | Show messages, tool requests/results or progress updates before the saved conclusion. Keep observe mode distinct from applied feedback. Deduplicate exact repeated evidence without losing raw references. |
| Tool Learning | Find guidance for a service and operation | Service selector must cover all result pages. Show guidance, conditions, limits, evidence and recorded usage; a saved lesson does not prove later use. |
| Engine Bus / Jobs | Inspect signals, delivery or scheduled work | Clear time window, compact records and relevant details. Separate publication/delivery and queue/execution/outcome; provide useful recovery for empty/error states. |
| Timeline / Debug | Inspect a specific conversation's records | Make session requirements explicit and provide a valid entry path. Do not imply that choosing a Sapien alone selects a conversation. |
| AI Usage | Understand recorded consumption and limits | Keep Sapien vs shared-global scope, call types and UTC reset date clear; usage is not a financial-cost estimate. |
| Simulation Lab / overview | Choose a run and understand its situation | Run identity, scenario, assigned role and accessible recorded evidence. Preserve lifecycle safeguards; separate inspection from execution controls. |
| Simulation test case | Read the authored scenario | Brief, people, backlog and expected checks are setup, not observed results. |
| Messages / Jira | Read an exchange or inspect an issue | Participant/service/issue context, original text and exact recorded links. Keep setup/world changes distinct from Sapien actions; avoid redundant third-party navigation shells. |
| Journey / evidence timeline | Follow recorded events | Preserve chronology, actor, category, snapshot and pagination. Order or nearby timestamps do not establish causality. |
| Results / rule progress | Inspect saved evaluation | Expected, observed and evaluated states; pending, partial and failed are different. Do not grade in the frontend or describe unevaluated results as verified. |
| People / connections / tools | Inspect participants and available services | Context before counts. Distinguish configured connections, authorized access, environment activity and Sapien calls. |
| Engram | Explore memory and recorded relationships | Support returned memory types, meaningful linked-memory labels, exact provenance and accessible graph/list alternatives. Preserve retrieval/ranking behaviour. |

Paused simulations show a shared notice in Simulation Lab and every World page.
Only the optional API `pause_reason` identifies an automatic pause; older responses
fall back to `detail` without inventing a cause. Display `resume_blocked_reason`
when supplied and follow `allowed_controls` for actions. Link to recorded diagnostics
and Lab controls; never resume automatically on refresh or after deployment.

## Data boundaries and implementation references

Use shared `AnalyseShell`, `AnalyseControls`, `DiagnosticPrimitives`, navigation
memory and existing context readers where they fit. Keep presentation helpers typed
and separate from fetching and rendering; do not rewrite Workspace to improve Analyse.

- **Origins and relationships:** use explicit source fields and exact record IDs.
  Never infer a person, delivery, causal connection or learned behaviour from prose.
  Unknown, missing, zero and not applicable remain distinct.
- **Time and scope:** retain event time, observation time and fetch time separately.
  Show timezone and simulation scope when supplied. Simulation's `through` watermark
  pins evidence even while runtime status changes.
- **Jira action history:** use `/world/activity/` with the participant filter,
  `kind=tools`, `order=desc` and `before=next_before` for older pages. Keep `through`
  fixed until Refresh. Apply tool, issue, outcome and content filters on the server,
  not just to loaded rows. `total` describes filtered matches; `tool_summary`
  describes all participant Jira actions in the snapshot before those filters and
  provides complete tool/issue options. Count successful writes separately from
  failed attempts, and retain raw request/result evidence. `/world/comments/`
  remains the issue discussion view; it does not replace the action history.
  Successful comment actions open the recorded comment ID on its issue, paging the
  same saved discussion until found and visibly highlighting it. Keep action filters,
  loaded pages and list position when returning; do not infer comments from failed
  attempts or match by similar text. Linked issues may be outside the loaded list.
- **Feedback records:** the backend supplies bounded, redacted snapshots. Tool-event
  text can contain fuller request/result fields than shortened metadata. Parse only
  the known serialization format and complete JSON; never repair cut records or
  discard truncation markers. Keep raw evidence accessible.
- **Engram types:** do not constrain rendering to a hardcoded four-type union; support
  returned categories and unknown values. Existing bounded batch hydration can supply
  related-memory labels without one request per row.
- **Tool Learning previews:** list counts and detail lesson bodies are separate data.
  If a preview is needed, consider an additive bounded field after contract review;
  avoid unbounded detail requests or current-page-only service selectors.
- **Simulation links and outcomes:** missing/non-unique decision links must remain
  honest. Use recorded conversations/actions even when their internal trace is absent.
  A missing error flag is not success, and tool success is not task completion.

Relevant backend contract sources, relative to the backend repository:

- `sapiens/api/engines/feedback/presentation.py` and
  `sapiens/engines/motor_engine/contracts/activity.py`
- `sapiens/api/engines/engram/views.py`
- `sapiens/api/engines/tool_learning/inspection.py`
- `simulation_suite/api/story.py`, `simulation_suite/api/README.md` and
  `simulation_suite/api/WORLD_API.md`

Recheck current consumers, permissions, redaction, pagination, clocks and compatibility
before proposing a frontend-facing API change. These references do not authorize
changes to intelligence, learning, scheduling, grading or simulation execution.

## Engine Bus scope and time

Engine Bus reads retained transport metadata without starting a runtime. Its list
defaults to all saved history across the selected Sapien's runtimes. Exact run
filtering, detail, causation and correlation links must preserve the run ID;
normal-runtime links use an explicit normal scope. Legacy records have no run ID.
Simulations that used in-memory transport cannot supply historical Bus records.

List time filters use real publication time. Event time can be simulated and is
labelled separately in detail. Changing Sapien or filters must invalidate pending
list/detail requests and clear pagination. Verify these states manually against
the matching deployed API; source review is not a live integration check.

## AI Usage allowance snapshots

Analyse reads optional allowance snapshots from the existing usage endpoints.
Show successful-call history separately from admitted daily allowance and burst
credits; never calculate remaining allowance from successful totals. Refresh
retrieves current balances without consuming credits. Show the snapshot time,
blocking retry boundaries, activity state and retained quota waits independently.
A personal counter adjustment does not rewrite history or reschedule waiting jobs.
Missing snapshots are unavailable, not zero. Simulation-owned personal balances
require the simulation clock and are not inferred from this real-day report.
Global counts remain restricted to the existing admin view.
Always display the daily reset time and explain that burst credits refill
continuously, with no hourly reset. Show the earliest retained quota retry
separately as a not-before time, not a promise of execution.
The open, visible panel refreshes the selected resource every 30 seconds or
sooner at a displayed real-clock refill/reset/retry boundary. Pause polling while
hidden or loading; refresh on returning to the tab or changing resource. Closing
the panel cancels its timer. Keep manual Refresh and the snapshot timestamp.

## Review standard

Use AGENTS.md's state, accessibility and navigation checks. Verify both themes,
desktop/narrow layouts, missing/long evidence and stale responses. A build or static
render test is not browser approval, and a working example is not proof of all states.

Keep permission-test fixtures aligned with the separate admin and analysis-access
flags; never weaken permissions to satisfy an old fixture. Awareness tests must use
the current diagnostics exports rather than removed legacy helpers.

Report each task's test results and remaining verification in the final response.
Do not append dated reviews, example run IDs, pass/fail logs or implementation diaries
to this reference.

### Awareness continuation

New resumed runs are labelled **Continued work** in the list, trigger filter and
reader. The reader keeps the original event separate and links to the recorded
previous run without clearing the selected Sapien or list filters. Sources & details
shows the retained starting-context snapshot when available; it is not live history.
Older traces keep their recorded labels. Missing links or context are not inferred.
The change reuses the existing layout and theme; no new polling or runtime action.
## Memory benchmark runs

Simulation Lab's main case selector offers Sentinel Desk and LongMemEval. Both
reuse the eligible Sapien picker, retained runs and lifecycle controls. LongMemEval
uses LongMemEvalSetup and LongMemEvalProgress in components/simulation/LongMemEval.tsx;
simulationService owns the typed dataset, progress and grading requests.

Dataset preparation is explicit and can take minutes on first use. Search exposes
question IDs/categories, never expected answers. Setup uses UTC and defaults to
1× speed. Version 3 defaults to 20 simulated minutes between user messages and
up to three history chats. Sessions stay intact and revisit chats reproducibly.
The final question uses a fresh chat. Replies have no separate deadline.
Setup shows the minimum active time and the run limit. The duration preview
uses the same calculation as launch, including session dates, message spacing,
clock speed and one minute of overhead. Changing the question, gap or speed
requires a matching preview before launch. Slow replies can extend the run.
Progress shows completed messages, replay settings and the current turn's
earliest delivery time. Earlier runs keep their saved timing and chat layout.

LongMemEval run links lead to the benchmark panel instead of Teams/Jira screens.
Progress and answer export are read-only. Grade answer explicitly calls the paid
judge after completion and cleanup; failures remain visible and are not converted
into incorrect-answer scores. The backend owns eligibility, captured answers,
scoring and retry identity. A creation timeout retains the original request ID.
