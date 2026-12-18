
# Sapiens

This is a code bundle for Sapiens. The original project is available at https://www.figma.com/design/O5Q4HuU26a2H8wr74xniqJ/Sapiens.

## Companion page

Open **Companion** from application navigation after choosing a Sapien, or visit
`/companion`. This separate mobile-focused page reuses the authenticated
selection flow, chat history, draft storage, voice input and queued Chat API.
It does not change the Sapien's reasoning, autonomous work or paused behaviour.

Companion opens directly into the current conversation, with a small identity
presence in the header and one always-visible composer. Messages remain complete,
with their existing editing, playback and status controls. History and Memories
open from the existing menu; Memories also has a Back to conversation control.
The memories view is linked at /companion?view=memories. There is no separate
home screen or bottom tab bar.

Choose **Reply** from message options in Companion or beside a workspace
message. The composer shows a cancellable quote scoped to the chat. Tap a
quote to jump to the exact version, including earlier edits. Reply is available
when the history API advertises `message_replying_supported`. The existing
queued Chat API receives `in_reply_to_message_id` and history supplies the
`reply_preview` even when the original is outside the loaded page.

Conversation and Memories share the selected Sapien. Opening Memories cancels recording;
existing text drafts remain in the signed-in navigation session. Memories reads
the existing owner-scoped saved-memory API, 20 records per page; search covers
only that page. Saved dates are not presented as original event dates, and
stored interpretations are not labelled verified facts.

Correction and forgetting buttons prepare an editable chat request, preserving
any current draft. Nothing sends automatically. These actions do not directly
edit or permanently delete stored memories; that would need a separate backend
capability. Existing workspace and analysis pages remain available.

## Voice input

The shared mobile/desktop chat composer keeps its microphone visible. If voice
input is unavailable, tapping it shows a dismissible reason below the composer:
missing browser support, server configuration, or a failed availability check.
No recording starts until availability is confirmed; typed chat stays usable.
When voice input is ready, tap to record,
tap Stop (or reach 30 seconds), review the text added to your existing draft, then
Send. Voice input never sends automatically. English and Indian languages use
the backend's automatic language detection; review names and mixed-language text.

useVoiceInput owns recording/request state and cancellation. VoiceRecorder
captures bounded PCM audio with an AudioWorklet and encodes WAV in the browser.
speechService uses the existing authenticated API client and rate-limit handling.
The backend chooses Sarvam or OpenAI; no provider keys or provider-selection UI
belong in this app. A separate voice cooldown does not block typed chat.

Recordings are temporary. Cancel, leaving the chat, switching account/Sapien, or
hiding the page discards pending voice work and stops the microphone. A cancelled
server request can still finish at the provider; its late text is never added to
another draft. Microphone or transcription errors leave existing draft text intact.
Audio interruptions release the microphone and offer a fresh attempt. Stop uses
a five-second timeout while waiting for the recorder; it never retries
or uploads automatically after that failure.
Once text is sent, the existing Chat API and paused-chat rules apply unchanged.

Deploy the backend speech endpoint and Infra v0.6.55 first, with SARVAM_API_KEY in
its environment. Use HTTPS and allow microphone access. Check recording, cancel,
permission denial and language recognition manually on the intended phones and
desktop browsers. No frontend API key or extra package is needed.

## Scheduled pauses

Workspace and Your Sapiens offer 1, 2, 4 or 8 real-hour pause timers for active
Sapiens; Simulation Lab offers the same control for running simulations. The
shared `PauseScheduleControl` displays and edits a server-owned deadline; it does
not pause anything from a browser timer. The current timer can be replaced or
cancelled. Existing authentication, selection checks and mutation handling apply.

The activity API and simulation pause API accept `pause_after_minutes` (null to
cancel) and return `scheduled_pause_at`. The backend persists and applies it,
including after a restart; the UI refreshes the resulting state. Pausing preserves
existing progress and allows in-flight operations to finish safely. Deploy the
backend with its VM-generated scheduled-pause field migration before this UI.

## SSH connections

On a Sapien's Connections page, choose SSH and enter the VM host and dedicated
Linux username. **Generate access key** asks the backend to generate and encrypt a key;
the browser receives only the public key. Copy it to the VM's authorized keys using
the VM's administration process. Then edit the connection, enter its independently
trusted SSH host fingerprint and save to verify. The fingerprint identifies the VM;
it is not the generated public key. Reloading the page preserves the saved public key.

The account remains unavailable to tools, and a selected access request stays pending,
until verification succeeds. Failed verification retains the same key for repair.
Each host/account is a separate connection. Linux and database permissions enforce
access; the access description is only an owner note. Use a restricted account that
cannot read application secrets or elevate privileges. To rotate, create and verify
a replacement connection first; disconnecting deletes local credentials but the
administrator must also remove the old public key on the VM. Running commands may
continue after disconnect. The frontend never generates, receives or stores private keys.

## Fulfilling access requests

Pending requests show a compact service, target and reason summary. **Review**
opens the shared connection form in a dialog without moving the list. Full request
requirements, account selection, setup guidance and errors stay together there.
The request reason, target, operations, selected identity and access limits stay
visible. Owners choose an existing account or **Connect another account**; only
the chosen setup path is shown. General explanations use the shared help
disclosures, while errors, recovery status, public keys and permission choices
remain visible. The optional hint stays open beside the approval controls.
Closing returns focus to the original control; clicking outside does not discard
form input. Saved accounts that still need setup remain open for the next step,
including public-key installation. Completed connections close the dialog.

Owners may add a **Hint for Sapien (optional)** before approving a request or a
**Reason for denying (optional)** in the denial dialog. These are request-specific,
limited to 1,000 characters, and shared with Sapien; never enter credentials here.
Hints remain in the open form through account selection, setup and verification
failures, and are recorded only when approval succeeds. Closing the form or
changing requests discards the draft. Saved-account actions linked to pending
requests open the review form first. Recorded hints appear under fulfilled requests;
denial reasons appear with denied requests. The backend carries them in the same
Awareness event as the decision; reopening clears the previous current response.

Providers with `browser_authorization` use the shared sign-in flow. GitLab opens
its own consent page and returns directly to the backend OAuth callback. The backend
exchanges the code and redirects to `/connection-return` with only a safe result.
No authorization code or provider access/refresh token enters frontend responses
or storage. The original request
stays visible and pending until the owner reviews the returned username/site and
confirms the account. **Cancel sign-in** cancels the matching pending attempt;
closing the popup alone does not cancel it. Reopening a saved account allows a new
attempt. Popups, cookies and HTTPS backend/frontend addresses are required.
Follow the backend Connections README for administrator registration and
configuration; the frontend must not ask owners to paste application secrets.

`browserAuthorization` establishes a backend browser binding, starts sign-in through
the owner API and checks authenticated account status for up to ten minutes. This
also works when GitLab detaches the popup's opener. `ConnectionAuthorizationReturn`
only directs the owner back to Connections; backend capabilities/guidance
control the shared form. Unconfirmed accounts show a review action and cannot fulfill
a request through ordinary verification. Backend ownership checks, expiring state,
PKCE and explicit confirmation remain authoritative. New access requests require
a reason; historical requests may still have none.

Review the request's target, account requirement and intended operations before
choosing an account. Account choices include IDs, host/site, identity and configured
policy; the selected account shows additional restrictions and its last verified
identity. Authentication does not prove permission for every requested operation.
Microsoft 365 includes Teams; preset fields use choices supplied by the backend.

The backend supplies setup steps, field explanations and current-state guidance.
The shared `ConnectionFields` component keeps required fields visible and groups
optional advanced settings; `ConnectionGuidance` presents instructions and public
values without knowing which service produced them. Failed verification shows
recovery guidance; descriptions distinguish authentication from task permissions.
Saved accounts show identity and access limits once. Technical IDs and filters stay
under Advanced details; verified accounts collapse supplementary setup instructions,
while incomplete setup keeps recovery status and public values visible. In the
review dialog, detailed setup procedures remain available under help. Provider `choice_details` supplies
readable labels and selected-option explanations without changing submitted values.
Administrators remain responsible for external setup where the provider says it is
needed. Guidance alone does not add sign-in or provisioning; browser authorization
is an explicit provider capability. Deploy the matching backend authorization
endpoint and guidance responses with this frontend, including public-key display.

Generated SSH accounts show their saved setup request beside verification actions,
including after a page reload. A pending link makes verification fulfill that
specific request; denied requests must be reopened, and completed requests are not
reassigned. Ordinary account editing restores the pending request context. Denial
confirmation identifies the request number, target and requirements.

## Local development

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

Without an override, local development uses `http://localhost:8000/api`. Set
`VITE_API_BASE_URL` in a local `.env` file when the API is elsewhere.

## Production build

Vite reads `.env.production` during a production build. The committed value points
the static bundle at `https://api.awareai.in/api`; it is public configuration, not
a secret.

On the VM, build from the repository root:

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm build
```

The complete static site is emitted to `dist/`. The frontend is static and needs
no Node process or systemd service after the build. See [DEPLOYMENT.md](DEPLOYMENT.md)
for the complete VM, Nginx, TLS, update, verification, and rollback procedure.

## Temporary backend outages

The shared `backendFetch` transport observes backend gateway/network failures.
A `503` with `code: "runtime_draining"` identifies a restart; generic failures are
confirmed using a credential-free `GET /accounts/api/me/` (its JSON `401` means
Django is reachable). An isolated endpoint error does not hide the whole app.
The probe has an eight-second deadline and repeats every ten seconds while down,
respecting bounded `Retry-After` values. It never refreshes credentials or retries
application actions. Normal cancellations and permission errors remain local.

A modal science-themed screen keeps the router mounted while disconnected. On
recovery, the monitor automatically reloads the current URL once. A per-tab
session-storage guard survives that reload; another automatic reload is allowed
only after a successful application API response and thirty seconds without a
detected failure. When storage is unavailable or recovery fails again, Reload
remains the manual fallback. Submitted actions are never automatically resubmitted; the fresh page uses its normal loading requests.
A refresh can discard unsaved edits; interrupted actions must be checked before
resubmission.

Temporary session-verification failures retain tokens and stay pending instead of
redirecting to login. A fresh page performs the existing authentication and Sapien
access checks; recovery itself never grants access. Login/register submissions are
not retried. Only confirmed invalid refresh credentials clear the session. Public
pages with no API requests do not poll.

## Authentication and roles

The SPA signs in customers and app administrators through the JWT endpoints under
`/accounts/api/`. Tokens are kept in origin-scoped `localStorage`; authenticated API
requests attach the access token and perform one rotation-aware refresh and retry
after a `401`. Frontend login, logout, account changes, and rotated tokens synchronize
across tabs. Signing out also asks the backend to revoke the refresh token. This JWT
session remains independent from Django's `/admin/` cookie session.

`localStorage` is readable by scripts running on this origin: it is not
an XSS-proof credential store. Keep TLS and a restrictive deployment CSP, and do
not add untrusted scripts. An HttpOnly-cookie/BFF design would require backend
changes if stronger token isolation is desired.

Run `pnpm test:auth` for isolated session-layer checks and `pnpm build` for the
production bundle. These tests mock network and storage; they do not create or
modify real accounts. Browser smoke checks cover the public auth forms and
unauthenticated route redirects; successful live login requires test credentials.

Customer registration always creates a customer account. `GET /accounts/api/me/`
returns `role` and the effective `analysis_simulation_access` boolean. Admins retain
analysis/simulation access automatically. Enabled customers can also enter Analyse
and Simulation Lab, including direct links and login redirects, while their home
remains `/home`. Existing `/admin/analyse` and `/admin/simulations` URLs are retained;
the `/admin` directory itself remains admin-only. The shared `canAnalyzeAndSimulate`
helper governs routes, navigation and creation controls. Missing flags default to
false for customers, for compatibility with older current-user responses.

Manage the flag only in Django admin and reload the app after changing it. Deploy
the backend's additive accounts migration, generated only on the VM through its
existing `deploy.sh`, before enabling the flag. This does not grant Django staff
access or change which Sapiens the account can access.

Frontend role gates are only an interface boundary. Backend authorization remains
authoritative. Customers receive server-filtered lists and can access only their
own Sapiens and related resources. Enabled customers additionally see an Enable
simulation checkbox in their creation dialog; ordinary customers omit the field.
The backend assigns the authenticated owner on creation. Admins see all Sapiens.
Assignment/reassignment uses Django admin's
Sapiens **Owner** field; there is no frontend ownership assignment API.

Global heartbeat/dashboard state, orchestrator status, and global LLM/embedding
usage remain admin-only. Enabled customers can inspect usage for their selected
Sapien; the usage dialog does not request global totals for them.
Selection is verified against the account-filtered server list when opened or
restored after a reload. Successful verification is held only in memory for the
current selection; navigating between its pages does not repeat the check.
Concurrent checks share a request, with a 15-second deadline. Switching Sapiens,
logging out or changing accounts/roles invalidates verification. Directory and
simulation pages retain their login/role gates without requiring the previous
selected Sapien. Every API request still relies on backend authorization.
For customers, a scoped resource 404 forces a fresh ownership check: a missing
child alone does not discard an accessible Sapien, while an inconclusive check
blocks protected content until retry. Confirmed loss of access clears private
state. Admin scoped-resource 404 handling remains conservative and clears the
selection; job-inspection failures are handled locally.
Restoring or re-verifying the same selected ID preserves its request lifetime;
actual selection/account changes still discard in-flight response bodies. Simulation
views wait for selection restoration before loading dependent data, and locally
discarded responses are distinguished from server-reported run conflicts. Only an
account-scoped selected ID is retained for restoration; Sapien records, chat and memory data stay
in memory. Theme preference is shared.

The permission-gated Simulation Lab at `/admin/simulations` uses the backend-authored
case catalog and can bind an eligible, normally created Sapiens to Sentinel Desk.
It prepares the runtime immediately and schedules execution for the next real
whole-hour appointment, then exposes only server-authorized controls, read-only
participant activity, runtime diagnostics, evidence and participation checks.
Simulated Jira and Teams never use production credentials, and a finished Sapiens
remains inactive. The selected Sapiens does use and modify its real cognitive
memories; simulation does not clone or reset them, so a dedicated test Sapiens is
recommended but not required. The raw scenario editor is not part of the normal interface.
Live runtime and controls remain process-local and require `/api/simulations/`
to be pinned to one long-lived worker. Run history, evidence and final reports
are persisted in the database and remain inspectable after live cleanup or a
restart, but automatic runtime recovery and continuation are not implemented.
Unfinished archived runs require manual recovery review. Explicit deletion
permanently removes the saved run archive and evidence, not cognitive memories.
Deploy the backend simulation-history migration before enabling this storage
mode. The picker consumes the
authoritative simulation enablement, current availability and unavailable-reason
fields added to the authorized Sapiens-list response. Older deployments that
omit those fields fail closed; no numeric-ID fallback is provided. Eligibility
is selected during authorized creation or changed later through Django admin.
The backend scopes customer run lists, controls and archived history to owned
Sapiens, including direct run-ID requests and idempotent creation. Runs without
a Sapien remain admin-only. Manual verification should cover admin, ordinary
customer and enabled customer navigation/creation, owned live and archived runs,
cross-account IDs, and permission revocation after reload.

Before enabling customer access, apply backend migration `0004_sapiensmodel_owner`
and verify the host includes `0003_enginejob_origin`. Reconcile migration-history
differences rather than faking migrations. Existing records remain
ownerless/admin-only until assigned. Do not release customer access against an
older backend that does not enforce ownership.

Loading uses `/api/load-sapien` with `sapiens_id`. The existing user-signal helper
refers to `/api/chat/signal`, which is absent from the current backend URL
configuration. A payload mapping to
the per-Sapiens feedback endpoint must be agreed separately; no alternative
endpoint or ownership parameter is invented here.

Awareness beat diagnostics and stored analysis use the backend's central
capability and ownership checks. The frontend never falls back to Django cookies.

### Admin Awareness run reader

The admin reader uses `GET /sapien/:id/awareness/runs?offset=…&limit=20`
and fetches `GET /sapien/:id/awareness/runs/:runId` only for the selected run.
Deploy the backend run-inspection APIs and action-detail addition first. The
workspace Awareness panel continues using its existing understanding-history API.

The full-width table shows saved beats, including saved failures/no-focus outcomes,
not a live job queue. Trigger filters and text search cover all saved run records
through the API, before pagination. Search submits on Enter or the search button;
typing alone does not send requests. Refresh starts at
the latest page while retaining an explicit selected run. The URL stores
`awarenessFor`, `awarenessRun`, `awarenessOffset`, `awarenessSearch` and
`awarenessTrigger`; these are
used only when `awarenessFor` matches the globally selected Sapien. They do not
switch the global identity. In-flight page/detail requests are cancelled or
ignored on navigation, and returned Sapien/run identities are checked.

Trigger categories and labels come from the API's `trigger_categories`; the
frontend does not infer them from message wording or the selected focus. Filter
changes reset pagination and selection. Responses must match the requested
filters, preventing older requests or an outdated backend from silently showing
unfiltered data. Search covers retained source/focus/decision/assessment text,
not full prompts, linked memories or complete tool responses. The scope is
explained beside the controls. Deploy the backend filtering addition first.

Columns read left to right: situation/focus, initiating source, processing,
work status, recorded tool actions and start time. Narrow layouts show labelled
rows. Selecting a row opens a detail dialog; no run opens automatically. A saved
run URL still opens its exact record, including records outside the current page.
Closing the dialog retains the filters and page and returns focus to the opener
(or search when no opener remains).

The detail view separates trigger, selected focus, interpretation, processing
status, task assessment and delivery. Historical missing triggers are not
reconstructed from focus text. Only exact `action_detail` matches expose saved
arguments/results, rendered as inert text with backend truncation/redaction
markers retained. The legacy generic diagnostic filter remains separate.
Recorded failure stages and reasons appear in the outcome section, with raw
technical detail still available. Missing source details are labelled honestly.
The original advanced trace/graph loads only when opened and requires both an
exact thought match and the selected beat ID. No runtime or tool is started.

Version-2 run diagnostics show the producer's formed focus separately from its
primary/contributing sources. The detail dialog starts with source/focus previews
and the overall outcome, then a numbered, clickable sequence of all retained
decisions and actions. Lines indicate stored order, not causal relationships.
Each step expands to its explanation, proposed tools and execution evidence.
Optional loop grouping uses the same steps, stored loop indexes and order; older
inferred grouping is labelled. Phase and loop identifiers stay in technical
detail rather than the default flow. Unknown event types retain their supplied
titles and summaries. No-focus checks are distinguished from
failures and task completion, and missing explanations are not invented.
When formed focus is absent but selected input text survives, the overview labels
it as selected source, not a reconstructed focus. Inferred loop numbers remain
labelled inside individual step details even when loop grouping is off.
Full retained source details, contributors, understanding and supporting context
remain in disclosures below the flow. Preview shortening does not replace the
saved values.
Candidate impressions and the supplied Working Memory catalogue are available
in a separate disclosure; the catalogue alone does not prove memory use.
Exact activity-record fallbacks are labelled as saved composite activity text,
not raw tool responses. Existing API fields and old-run views remain supported.


### Paged workspace chat history

Chat opens the latest 20 displayed messages. A compact **Load earlier messages**
control adds history without moving the current reading position. The API keeps
original messages and full edit families; earlier versions are formatted only
when the owner opens version history. Memory links can fetch an older message's
surrounding page without losing the live-update cursor. If that leaves a gap, an
inline **Load missing messages** control reads that range; hidden edit versions
do not count as missing messages.

`useChatUpdates` requests appended records after the saved cursor and continues
reading compact turn statuses even when there is no new text. Catch-up pages are
read sequentially; ordinary pending/idle polling intervals stay unchanged.
`sapiensStore.applyChatDetail` and `mergeChatMessages` merge by message identity,
retain newer edits and preserve unchanged row references. Older-page reads never
advance the live cursor. They cancel an older poll, pause overlapping polling,
and restart a fresh status read after the page settles, including on failure.
History-load errors remain visible independently of polling, with a retry for the
failed page; a successful history read or chat switch clears them.
Message-link targets survive failed loads so manual retry can finish navigation;
switching chats or starting a new chat clears the target.
The viewport anchor is captured immediately before inserting history, so scrolling
while a page is in flight is respected. The memoized message list and
bubbles keep typing independent of formatting the entire transcript. Native
`content-visibility` defers offscreen layout as more history is loaded; messages
remain in the document for navigation and accessibility.
Opening a chat positions it at the latest message; explicitly reopening the same chat
from History does so too. Content and viewport
resizes keep it at the bottom only while the owner is following the latest messages;
reading older history or jumping to a message retains that reading position.

Opening the workspace requests `chats?latest=1&limit=20` to receive the latest
authorized chat and its newest 20 displayed messages in one response. Opening an
explicitly selected thread also requests 20; older, around-message and update pages
remain at 40. Edit families remain complete. The history list loads separately
after opening and does not keep the conversation disabled. Opening failures have
their own visible retry; a failed history-list refresh cannot erase that error.
Sending after an opening failure waits for a successful retry, choosing a saved
conversation or explicitly starting a new one; the draft remains editable.
Aborted or outdated responses cannot replace another Sapien's conversation.

This is presentation-only: Awareness context, async acceptance, reply generation,
permissions and persisted history are unchanged. Deploy the backend first: this
frontend requires its latest-chat response. The backend's unpaged detail API stays
compatible with older clients. It still reads each selected transcript as JSON,
but discovers fewer complete sessions and skips job lookups for settled turns.
No new LLM calls, jobs or migrations are required.

### Workspace chat acceptance and processing

Paused chat shows one subtle, centered amber notice inside the conversation window,
without repeating it beneath Resume or beside the composer. Replies use stored
knowledge, with external tools and autonomous work disabled. The first new-message
send for each signed-in user and Sapien in a browser-tab session shows a warning.
Continue sends the draft; Cancel or Escape preserves it without sending. The
warning does not repeat for new conversations or reloads in that tab; if session
storage is unavailable, it is remembered until the page reloads. No activity state
is changed. Simulation-controlled chat keeps its existing behavior.

Workspace requests queued `/api/chat` acceptance with a UUID `request_id`; no mode flag is sent.
A 202 response identifies the saved thread and incoming message; it is not an
assistant reply. `useChatUpdates` follows the existing chat-detail API while a
turn is queued, processing or waiting, with one request at a time. Visible idle
chats refresh once a minute so independently sent messages appear too. Unchanged
messages do not trigger a display update. It stops
polling on navigation/hidden tabs and rechecks on focus; account/Sapien/thread
checks discard stale responses. Reopening history restores saved turn status.

Status is displayed beside the incoming message. Completion without speech,
rejection, an uncertain network response and a failed turn are distinct states;
none creates a fabricated assistant message. A lost acknowledgment gets a
read-only request-ID lookup through the existing chat-list endpoint, never an
automatic repeated POST. A refresh failure leaves messages visible and offers
Refresh conversation. Only acceptance responses are supported; polling does not
trigger reasoning or tools. Deploy the queued-only backend before this frontend:
the previous backend treats requests without `async` as synchronous.

### Workspace message editing

Persisted owner messages expose an inline editor only when chat detail advertises
`message_editing_supported`. Edits POST to the dedicated message `/edit` endpoint
with a stable request ID per submitted draft and the expected latest message ID.
They use existing acceptance lookup and read-only turn polling; an uncertain save
is not automatically resent. Switching accounts, Sapiens or threads discards stale
responses. The transcript remains append-only; `chatMessages` projects each revision
chain into one bubble with its version history and latest processing status.
Completed replies remain visible. Editing during reasoning is allowed; only another
HTTP submission temporarily disables Save. Waiting on earlier work is shown explicitly.
Deploy the matching backend before enabling this UI. An older backend cannot treat
an edit as an ordinary new message because the edit route is separate.

## Workspace activity ticker

Admin workspaces show a single-line ticker of recent recorded tool results and
Awareness updates. Customers do not mount the ticker or poll it yet; the backend
endpoint already uses ordinary Sapien ownership checks. Deploy the backend
activity-feed endpoint before releasing this frontend.

The ticker reads GET /sapien/<id>/activity-feed?limit=5 through the shared
authenticated transport. It polls after each completed request, normally every
15 seconds, only while the workspace is visible. Hiding the tab, leaving the
workspace or changing Sapien cancels the request. Errors back off and honor
Retry-After; authorization/not-found responses stop polling.

Hover, keyboard focus and the pause button stop scrolling; reduced-motion
preferences use static text. Opening the headline shows recorded timestamps and
links to the existing Analyse records. Entries stay stable while being read.
These are saved observations, not live execution status. Raw commands and queries
are excluded by the backend; structured targets are shown where available.
No LLM call, runtime command or new background job is made by this UI.

### Companion voice controls

Companion shows the conversation and one composer with typing, microphone and Send.
The existing record → editable draft → Send flow is unchanged. Chat history is in
the main menu; bottom navigation offers Chat and Memories. Message options retain
Copy, timestamps, editing/version history and existing admin feedback without
showing all those controls by default. Errors and delivery status stay visible.

A small labelled speaker control beside saved replies offers playback when the
backend supports it. Preparation, errors and Play/Stop stay with the selected
reply. Existing language selection is under Voice settings; it controls
pronunciation, not translation. No audio is generated automatically.

`useSpokenReplies` owns one audio player, cancellation and two temporary cached
clips per open chat. The native player supports replay without another paid call.
Starting a recording, hiding the page, changing chats or losing access stops audio;
changing chats/accounts or leaving Companion also clears cached clips. Listen
fetches only the selected saved reply through the authenticated speech endpoint.
The backend enforces ownership and the 2,500-character limit; longer replies stay
readable and are not silently shortened. Old backends keep voice typing available
and omit Listen. Keys never reach the browser. Desktop Workspace is unchanged.

The matching Sapiens backend and a published Infra synthesis release are required
before deployment. Read-back currently uses Sarvam; recording remains separately
configurable. Phones may require pressing Play once audio is ready. Manual device
checks should cover Stop, replay, microphone interruption and navigation; a source
review does not verify audio quality or browser playback restrictions.

## Product experiences and onboarding

See [product architecture](src/products/README.md) for module ownership, routes,
backend persistence, adding products and the staged rollout.
