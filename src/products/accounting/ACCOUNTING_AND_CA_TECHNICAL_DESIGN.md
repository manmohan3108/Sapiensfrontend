# Accounting & CA technical design and UI/UX

**Milestone 1 · Linked General and client conversations · Frozen for manual verification**

23 December 2026 · [Product roadmap](ACCOUNTING_AND_CA_ROADMAP.md) · [Architecture and ownership](#5-code-ownership) · [Milestone 2 discussion](#7-milestone-2-discussion)

Sections 1–6 describe the local implementation and its release criteria. Section 7 is a proposal for discussion. It does not change milestone 1.

**Outcome** — A CA can manage 30 clients with one Sapien, find outstanding work in General, investigate it in a client conversation and return without losing a draft. All messages here are between the CA and Sapien. A client never receives a chat message.

**Status** — Implemented locally, pending VM migrations and manual verification. General and the client chats share one Sapien's Awareness and Engram. The selected client and period guide reasoning. The firm owner can compare clients without switching threads. A file stays with its original upload destination. Deleting it does not erase historical messages, results or learned memories.

## 1. Product boundaries

- Keep the existing Accounting & CA entry at `/accounting`. No extra setup, second CRM, new Sapien per client or product switching.
- The signed-in firm owner is the only live user in this milestone. Staff assignments are labels. Access for staff and client logins require a later permissions design.
- One General thread per firm and one continuous thread per client. The work period filters records inside a thread. Changing months never creates a thread.
- General defaults to all authorised clients. A client chat defaults to that client's records. Authorised comparisons may use another client's information. Keep transcripts, pending sends and drafts in their own threads.
- Milestone 1 covers navigation, attribution and links to existing records. Recurring work, file verification, reconciliation, WhatsApp delivery, billing and proactive polling belong to later milestones.

## 2. UI and UX

### Desktop · General

```text
Sharma & Co.                                       Firm tools  ·  Settings
─────────────────────────┬────────────────────────────────────────────────
Conversations        ＋  │ General · Sapien                     All periods
Search clients…          │
                         │ Needs your attention                         3
● General · Sapien       │ ABC Electricals     Nov 2026   Bank file due  ›
                         │ Sunrise Traders     Oct 2026   Review needed  ›
Clients                  │ Mehta Tools         Nov 2026   Missing bills  ›
ABC Electricals       2  │
Sunrise Traders      1  │ You       What is still pending for ABC?
Mehta Tools           1  │ Sapien    The November statement is missing.
                         │           Open ABC Electricals · November   ›
                         │
                         │ [ Add client ] [ What needs my attention? ]
                         │ [ Ask Sapien about the firm…               ↑ ]
─────────────────────────┴────────────────────────────────────────────────
```

The directory counts distinct clients needing attention across periods. Each client preview counts open items. General counts priority items for the selected period and shows three before “Show all”. The frontend ranks overdue items first, then reviews and missing documents, breaking ties by due date and record ID. Choose All periods to include older unfinished work.

Use the existing green workspace theme, type scale and dark/light tokens. At 900 CSS pixels and above use a 280–320 px directory and flexible conversation pane. Keep bubbles readable at roughly 70 characters per line. Show status in text as well as colour. Keep existing Today, Tasks, Documents and Approvals accessible under Firm tools. Preserve old bookmarks.

### Mobile · Client

```text
‹  ABC Electricals              Nov 2026 ▾
   Chat with Sapien
Chat      Details      Files      Work
─────────────────────────────────────────
November · Waiting for client
Bank statement · Missing              ›

You      What do we still need?
Sapien   The November statement for
         the account ending 4812.
         View document request        ›

[ View files ] [ Draft follow-up ]
[ Ask Sapien about ABC…               ↑ ]
```

- Below 900 px show one surface at a time. Open General on first entry. Back from a direct conversation goes to the directory. Back from a General result restores the previous view, search, scroll and focus. Use browser history for intentional navigation. A direct link with no prior in-app entry gets a visible fallback.
- Keep the client name, period and active tab visible. Scroll messages independently above the keyboard and safe area. Use at least 44 px touch targets, 16 px mobile text inputs, labelled controls, visible keyboard focus and reduced-motion support. Announce new replies without reading the entire transcript.
- **Chat** shows conversation and one next step. **Details** shows the client record. **Files** shows tracked document requests and authorised chat attachments, clearly distinguishing a missing file from a received attachment. **Work** shows existing tasks, compliance and review status. Keep other existing register entries accessible under Details or Work.
- Show up to three suggestions above the empty composer. Use the latest completed reply for the active scope only. Hide stale suggestions after changing period or updating the record. Fall back to local starters. Questions prefill an editable draft. Navigation opens a view. Draft follow-up uses the existing editable briefing. Never overwrite text, attachments or quotes.
- “Add your first client” opens the existing form. An empty client chat offers “Add task” and “How do I get started?”. An empty search offers “Clear search”. A failed chat load offers retry and disables sending. Never show the previously selected client's content while loading.

### Navigation contract

| Destination | Example URL |
|---|---|
| General | `/accounting` |
| Mobile directory | `/accounting?list=1` |
| ABC chat | `/accounting?client=17&tab=Chat` |
| Specific work item | `/accounting?client=17&tab=Work&month=2026-11&item=42` |

Use stable IDs. Never put names, messages, attachments or authorisation tokens in URLs. Map old Overview and Documents links to the appropriate views. An invalid client, item or month shows a recoverable error, never a silent switch to General. A link to a changed item shows its current status.

## 3. High-level design

```text
AccountingPage → directory + selected scope → shared ChatWindow
       │                                            │
       │ register reads/changes                     │ scoped history and turns
       ▼                                            ▼
Accounting register ← product context resolver ← chat admission + repository
       │                                            │
       └─ authorised work and source references ──► Awareness
                                                    │ reply + suggestions
                                                    ▼
                                       Conversation → bound transcript
```

One firm Sapien retains its identity. The server determines the accessible facts for each request. General and client views read the same work item. Chat text is historical evidence. The register supplies current status. Only confirmed register changes alter work.

**Example** — Item 42 belongs to ABC, November 2026, due 7 December. General links to ABC’s Files tab. The CA marks the request received there. The saved register response updates the client row and General count. An explicit comparison in XYZ can reference this record as ABC's. The record and its original conversation stay with ABC.

## 4. Low-level design

### Storage and identity

| Record | Local implementation | Invariant |
|---|---|---|
| ConversationSession | Nullable indexed `workspace_scope` string, max 80. Unique constraint on `(sapien, workspace_scope)` for bound sessions. | General uses `accounting`. Client 17 uses `accounting:17`. Immutable after creation. A disabled binding cannot silently become a new empty thread. |
| AccountingItem | Optional `work_month` string stored and returned as `YYYY-MM` or an empty string. | Existing rows stay unassigned until confirmed. Never infer November from a December due date. All periods includes unassigned work. |
| Document version | The shared live document engine records the original destination in `source.workspace_scope`, including before the first message. The shared resolver can read the same version by ID. | The product validates owner access and matches the destination for attachments and client lists. An attachment alone does not fulfil a document request. |
| Message and job | Retain existing source scope, session ID, request ID and revision links. Carry the verified scope in job and retrieval context. | Message, job and session must agree. No duplicate copy of the transcript in accounting tables. |

Use the existing Sapien intake lock and a database uniqueness constraint on first send. Resolve by firm and scope again under lock. Reuse the winning thread after a concurrent first send. Keep request idempotency and original reply references. A repeated request does not append twice. Create no empty session during a read.

**Existing history** — Leave unbound sessions unchanged. Offer an owner-only, read-only “Previous firm chats” archive in the CA product. Do not classify legacy messages by client name, copy mixed history into General or seed client memory from it. Exclude scoped transcripts from generic latest/history reads. Keep other products' normal behaviour. Generate migrations on the VM only under the existing deployment procedure.

### API contract

Paths below are relative to `/api`. IDs are illustrative.

| Request | Behaviour |
|---|---|
| GET `/sapien/36/accounting` | Return the firm's clients, items and stages. The directory derives counts and previews from these records. It does not load transcripts. |
| GET `/sapien/36/chats?latest=1&workspace_scope=accounting:17` | Resolve the exact binding. Return the existing chat detail envelope or `chat: null` for an authorised first visit. Never fall back to the firm's latest chat. |
| POST `/chat` | Send validated scope and optional `work_month`. A null session resolves or creates the bound thread. A supplied session must match. Return the existing accepted-turn receipt. |
| GET `/sapien/36/chats/{thread_id}` | Return the bound scope and existing paginated messages and turn statuses. Verify access before resolving previews, cursors and request IDs. |
| Existing edit, retry, voice playback and attachment routes | Derive scope from the saved target. Reject cross-thread message IDs, foreign attachments and attempts to change scope. |
| PUT `/sapien/36/accounting` | Keep existing register actions and optimistic version checks. Validate client ownership and work month. Refresh affected views after confirmation. |

Example first send, with illustrative IDs:

```json
{
  "sapien_id": 36,
  "session_id": null,
  "workspace_scope": "accounting:17",
  "work_month": "2026-11",
  "request_id": "04709caf-bda9-4c74-a825-f001824b0c62",
  "message": "Which documents are missing?"
}
```

Return 400 for malformed inputs, 404 for inaccessible resources and 409 for conflicting authorised bindings or stale writes. Keep existing admission, simulation and activity restrictions. Reject unscoped new accounting turns once the new UI is enabled. An old browser should prompt a refresh.

### Linking and completeness

General priorities come from the authorised register, independently of the model's current 20-item context limit. Calculate totals over all matching work before paging. Include record IDs, client IDs, work month and omission counts beside selected evidence. Label partial answers and offer “View all”. Never claim completeness from a sampled prompt.

For reply links, let Awareness select an existing evidence handle. Resolve it server-side to a validated client/item reference from that turn. Persist the reference beside the reply. Map document items to Files and other work to Work on the frontend. Discard unsupported handles. Never execute a model-supplied URL or mutate work from a suggestion.

### Authorisation, context and recovery

1. Authenticate the owner, check the accounting product and verify the client belongs to that firm. Derive the scope once. Recheck before queued processing and delivery. Never allow a supplied string alone to grant access.
2. Conversation publishes the original message and reply through its normal events. Awareness uses its existing stream, working memory, recovery and Engram recall. Explicit quote and revision links keep historical context. The register remains authoritative for current status.
3. The product supplies a read-only tool set per turn. Register and file reads default to the current conversation. For a comparison, resolve the other client's name within the owner's firm. Verify the client ID before reading its files. Never infer access from a name, file ID or model output.
4. Switching views cancels old reads. Sends and receipt checks continue in the background. Reopening a scope waits for its pending sends before loading history. The signed-in session keeps composer drafts, quotes and attachments by Sapien, scope and period. Edit drafts, save state and errors use the thread and original message ID. Successful saves and cancellation clear the edit. Drafts are in memory and do not survive a page reload.
5. Keep existing polling for the active conversation. Refresh the register on mutation, return to General and browser focus. Mark a failed refresh as stale. Do not poll 30 conversations, create background AI calls or infer delivery from a copied draft.

## 5. Code ownership

**The product decides what the CA can see and do. Shared engines decide how to reason, communicate and execute an authorised capability.** One Sapien keeps its identity across General and client chats. A new service, checklist rule or accounting action should require changes only in the product code and its data.

### How the boundary works today

| Component | Shared responsibility | Product responsibility |
|---|---|---|
| Orchestrator | `sapiens/orchestrator/setup.py` supplies runtime dependencies and connects the input, access and validation hooks. | `product_experiences/chat.py` decides which products require scoped chat and validates access. `chat_setup.py` selects the configuration for a verified scope. Product names, scope prefixes and tool lists stay here. |
| Awareness | `sapiens/engines/awareness_engine/` keeps the same reasoning process and Motor connection. The tool work scope carries trusted source metadata for the turn. | `accounting.py` supplies records, priorities, client-specific action keys and valid references through `WorkspaceContext`. The firm-wide register revision expires suggestions across chats on refresh. |
| Motor | `sapiens/engines/motor_engine/` runs registered local providers with normal schema validation, result retention and activity reporting. Workspace requests can only call their registered providers. | `chat_setup.py` defines the permitted register and document reads and checks owner access. Comparison suggestions open Files or Work by client ID. Forms remain in the selected client. |
| Conversation | `sapiens/engines/conversation_engine/` handles routing, message versions, reply links and delivery. It invokes the supplied validator and preserves the scope. | The product defines General and client access, interprets work periods and decides which confirmed records may be shared. It never duplicates the transcript or implements its own editing system. |
| Memory and tools | Standard Engram ingestion and recall preserve source context. One document engine serves the Sapien across conversations. | The product verifies subject and period, permits register and document reads, and rechecks access to comparison targets. |
| Skill Engine | `sapiens/engines/skill_engine/` manages pack installation, lifecycle and attribution through memories and goals. | Product authors own reusable accounting guidance and pack selection. Client facts, permissions and executable checklist rules stay in the register and product services. No accounting pack is required for milestone 1. |
| Frontend | Shared chat displays supported suggestions, tracks submissions and restores conversation state. | `src/products/accounting/` owns labels, available actions, form fields, register navigation and the meaning of each record. |

**Scope example.** For `accounting:17` the backend resolves `workspace_subject` to `{"type":"client","id":17,"name":"ABC Electricals"}` and validates `workspace_period` as `2026-11`. The source travels with the original text through Awareness and into Engram provenance. Identical wording across clients or months retains distinct memory identities. Recall remains Sapien-wide. December continues in the same chat.

**Extension rule.** Reuse the existing hooks first. Keep product checks, field interpretation, business prompts and domain tool implementations in the product layer. Change a shared contract only when the existing mechanism cannot carry the required information. Describe that change in product-neutral terms, keep older callers working and document the contract beside its owner. Never branch on accounting, GST, a client name or a checklist stage inside an engine or the orchestrator.

### Sapiensfrontend · paths under src/

| Location | Responsibility |
|---|---|
| `products/accounting/AccountingPage.tsx`, `accounting.css`, `live.css` | Live split view, register priorities, URL state, responsive navigation and firm tools. |
| `products/accounting/ConversationDirectory.tsx`, `WorkspaceRecords.tsx` | General, searchable clients, attention indicators, earlier firm chats and retained attachments. |
| `products/accounting/register.ts`, `EntryDialog.tsx` | Work-month field, existing client and work forms, register refresh and record destinations. |
| `app/components/workspace/ChatWindow.tsx`, `ChatSuggestions.tsx`, `ChatMessageEditor.tsx` | Scoped conversations, supported suggestions and editing through the shared draft store. |
| `app/hooks/useSapiens.ts`, `useChatUpdates.ts`, `useApplyChatDetail.ts`, `useDocumentAttachments.ts` | Request lifecycle, scope guards, cancellation, upload and submission recovery. |
| `app/core/state/sapiensStore.ts`, `chatDraftStore.ts` | Active thread identity and stable draft keys. Clear scope-specific state on sign-out. |
| `app/core/services/sapiensService.ts`, `chatMessages.ts`, `app/types/sapiensTypes.ts` | Transport, response validation and typed references. |

### my-memory-keeper · paths from repository root

| Location | Responsibility |
|---|---|
| `product_experiences/models.py`, `accounting.py`, `chat.py`, `views.py` | Register period, owner and client policy, scope resolver and authorised priority records. |
| `product_experiences/chat_setup.py` | Supply read tools and register context without constructing an engine or choosing a memory store. |
| `sapiens/memory/external/conversation/models.py`, `repository.py` | Session binding, uniqueness, exact lookup and history filtering. |
| `sapiens/api/engines/conversation/views.py`, `sapiens/services/chat_service.py`, `chat_updates.py` | Validate scope, lock admission, bind first sends and enforce edits, retries and same-scope grouping. |
| `sapiens/contracts/chat_suggestions.py`, `evidence.py`, `memory_reference.py` | Define workspace context, supported suggestions, evidence and references. Product code supplies their contents. |
| `sapiens/memory/ingestion/conversation_subscriber.py`, `sapiens/engines/engram_engine/ingest/`, `sapiens/memory/external/memory_unit/services/memory_unit_service.py` | Preserve source metadata and distinguish repeated wording by optional context key. Existing memories keep their original IDs. |
| `sapiens/api/engines/document/views.py`, `sapiens/memories/documents/service.py` | Bind uploads and enforce access for each document version. |
| `sapiens/engines/awareness_engine/`, `conversation_engine/`, `sapiens/orchestrator/setup.py` | Inject permitted context, retain validated references, route replies to their original thread and keep one Sapien identity. |

## 6. Manual release checks

| Order | Deliverable | Manual acceptance |
|---|---|---|
| 1 | Binding, owner checks and history | Two tabs send first messages to ABC. Both appear once in one thread. General and XYZ have distinct IDs. A foreign client ID and mismatched thread are rejected. |
| 2 | Attribution and permissions | Use identical ₹12,000 transfers in ABC and XYZ with different explanations. Check the default answer, then request a comparison. Verify both sources, document ownership, edits and retries. Refuse access to another firm's records. |
| 3 | Live directory and composer | Switch mid-upload, mid-reply, before the first receipt and during an edit. Check unsaved text, a rejected edit and a successful save in the original thread. Verify scroll, phone widths of 320 and 390 px, tablet, desktop, keyboard navigation and both themes. |
| 4 | General links and month | Open November ABC from General with a December deadline. Save a status change, return and refresh. Check unassigned dates, an older open month, a stale link and a firm with over 20 open items. |
| 5 | Rollout decision | Verify owner-only archive, generic chat regression, inactive/paused state, simulation and sign-out. No extra model call on navigation. Record manual results before exposing real client data. |

**Stop conditions** — Wrong-client evidence or actions, silent fallback to another chat, duplicated sends or lost drafts block release. If rollback is necessary, disable scoped entry and preserve bindings. Never merge transcripts to restore the old interface.

**Decisions to validate in the pilot** — General as the landing screen, read-only treatment of previous chats and whether the three-priority summary is enough for a 30-client firm. The wireframes describe intended behaviour. No rendered UI or end-to-end validation is claimed.

## 7. Milestone 2 discussion

**Proposed outcome** — A CA describes a client once and starts each month's work with one review. A monthly file is the set of expected documents and tasks for that client and period. It lives inside the existing conversation and register. This section is unimplemented.

### ABC Electricals · first month

In General the CA types “Add ABC Electricals for bookkeeping and GST. Rajesh is our contact, Priya handles the work. HDFC ending 4812. Start November 2026.” The existing Add client form offers the same path. If ABC already exists, open that record for review. If the match is ambiguous, let the CA choose. Never merge clients by name alone.

Sapien offers **Review November**. The CA can correct the proposed values and remove or add rows before saving. A name is enough to save a client on its own. A checklist also needs an identified client and month. Leave unknown contact, assignment, account and target date blank. Priya is an assignment label only.

```text
‹  ABC Electricals                  Nov 2026 ▾
   Bookkeeping + GST                      Edit
   Rajesh · Priya · HDFC ••4812

   Expected files · 3                     Edit
   Sales register
   Purchase register
   HDFC ••4812 statement

   Work · 5                               Edit
   Post sales and purchases
   Reconcile the bank statement
   Compare purchases with GSTR-2B
   Prepare GST workings
   Prepare client summary

   [ Confirm November ]                Cancel
```

On mobile, open this review as one scrollable sheet with the confirmation visible above the keyboard. On desktop, use the existing dialog over the selected conversation. Both show the client and month throughout. Chat and form use the same review and save. Cancel leaves the register unchanged. Starting a month proposes work only. No messages go to Rajesh.

### After confirmation

| Existing surface | What the CA sees |
|---|---|
| Chat | “November is ready. Three files are missing and five tasks are open.” Offer **View files**. Keep the conversation usable without completing a checklist. |
| Details | Reusable services, contact, responsible person and masked account labels. Changes become defaults for future months. |
| Files | Three requests, initially Missing. The CA can mark each Received manually. Uploads stay separate until document checks are built. |
| Work | Five open tasks. Descriptions say what needs doing. A checklist cannot prove that a calculation or reconciliation ran. |
| General | After the CA marks both registers Received, “What is missing for ABC in November?” returns the HDFC statement with a link to ABC → Files → November. |

### December and repeat visits

Offer **Start month** beside the existing period selector so a CA can pick a month that has no rows yet. Suggest the next month and reuse confirmed client defaults. Start December with new Missing and Open rows. Keep November's unresolved statement in November and visible from General → All periods. Never copy status, uploads, notes or approvals. Selecting an existing month opens its records without writing anything.

### Milestone 2 implementation map if approved

All paths below are proposed changes. The two files marked new do not exist in milestone 1.

| Repository and path | What belongs here |
|---|---|
| Sapiensfrontend · `src/products/accounting/AccountingPage.tsx` | Register the review action, select the client and period, open the same review from chat or Start month, and refresh the confirmed register. Keep one thread per client. |
| Sapiensfrontend · `src/products/accounting/EntryDialog.tsx` and `MonthlyReview.tsx` (new) | Reuse client fields and dialog behaviour. Show editable defaults, expected files and tasks. Hold unconfirmed edits locally. Display conflicts before saving. |
| Sapiensfrontend · `src/products/accounting/register.ts` | Type the product preview and confirmation requests and results. Use the accounting endpoint. Render the server's proposed rows without duplicating checklist rules in TypeScript. |
| my-memory-keeper · `product_experiences/models.py` | Extend the client record with reusable defaults and give generated work a stable identity within the client and month. Reuse `AccountingItem` for requests, tasks and their statuses. Preserve existing manual rows. |
| my-memory-keeper · `product_experiences/accounting_month.py` (new) | Derive proposed rows from services and account labels, detect overlaps and validate the CA's edits. Keep generation deterministic. For example, a confirmed bank account can contribute one statement request per period. |
| my-memory-keeper · `product_experiences/views.py` and `accounting.py` | The existing PUT accepts flat fields. Add bounded validation for checklist rows only on the new monthly operations. Preserve existing request validation. Authorise the owner, resolve client identity, call the monthly rules and return a preview or confirmed register. Only explicit confirmation writes the reviewed work. |
| my-memory-keeper · `product_experiences/chat.py` and `chat_setup.py` | Reuse scope validation and register access. Advertise available review actions through `accounting.py`. Register any new read capability here only if the existing register reader cannot answer the request. |

### ABC Electricals from request to saved work

1. **Request.** The CA asks to start November in ABC's chat or selects Start month. Chat can offer a product-registered action. Both paths open the same product review. Navigation alone triggers no model call.
2. **Preview.** The accounting endpoint verifies ABC belongs to this firm. The product combines confirmed defaults with the chosen month and returns three proposed requests and five tasks for the example. Missing or ambiguous inputs stay visible for the CA to resolve. Preview creates no client or work rows.
3. **Confirmation.** The CA edits the rows and selects Confirm November. The backend rechecks access, period and current records under the existing firm lock. Save the confirmed changes atomically. Repeating the request reuses entries by client, month and stable entry identity. Flag conflicting manual work for review and preserve existing progress.
4. **Result.** The product renders the saved rows in Files and Work. General and ABC subsequently read the same confirmed register through their own scopes. A failed write leaves the review open. Neither a suggestion nor a sentence in the transcript counts as confirmation.

**Chat prefill is a separate design decision.** The current `ChatSuggestion` carries an action key and a question. It can open a registered form but cannot carry a structured new-client draft. For an existing client the proposed review can load defaults from the register. For a new client, start with the existing form until an authorised way to pass proposed fields is agreed. Keep field definitions and validation in accounting. Never parse assistant prose as a write request.

**Skill and tool limits.** Installed skill memories use the normal recall path. The checklist needs no new skill, Motor write tool or extra AI call. Verification, reconciliation execution and external delivery remain later milestones.

**Architecture review check.** Adding another service to ABC should change the accounting rules, product data and any corresponding form choices. If it requires editing an Awareness prompt, adding a Conversation branch or selecting accounting tools in the orchestrator, move that decision back to the product boundary.

**Manual acceptance** — Create ABC once, confirm November twice and check that only three requests and five tasks exist. Mark two registers Received. Verify General links to the remaining request. Start December and verify the new requests are Missing, the November statuses are intact and neither month affects another client.

**Decision for discussion** — Start with explicit confirmation each month. Validate whether preparing all clients together from General would save enough time to justify a bulk action.
