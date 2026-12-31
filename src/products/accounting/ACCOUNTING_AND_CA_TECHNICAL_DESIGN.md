# Accounting & CA technical design and UI/UX

See the [current feature and tool inventory](ACCOUNTING_AND_CA_ROADMAP.md#what-works-today). The designs below include future capabilities. Structured vouchers start at milestone 5.

[Product roadmap](ACCOUNTING_AND_CA_ROADMAP.md) · [Ownership](#5-code-ownership) · [Client management](#7-milestone-2-design) · [Documents](#8-milestone-3) · [Skills and responsibilities](#9-milestone-4)

Sections 1–6 describe the linked conversations foundation. Section 7 covers the lightweight CRM. The [CRM and Team extension](#crm-and-team-extension) follows section 8, before section 9 and [voucher preparation](#10-milestone-5).

**Outcome** — A CA can manage 30 clients with one Sapien, find outstanding work in General, investigate it in a client conversation and return without losing a draft. All messages here are between the CA and Sapien. A client never receives a chat message.

**Conversation scope** — General and the client chats share one Sapien's Awareness and Engram. The selected client and period guide reasoning. The firm owner can compare clients without switching threads. A file stays with its original upload destination. Deleting it does not erase historical messages, results or learned memories.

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
                         │ Open work                                    3
● General · Sapien       │ ABC Electricals     Nov 2026   Bank file due  ›
                         │ Sunrise Traders     Oct 2026   Review needed  ›
Clients                  │ Mehta Tools         Nov 2026   Missing bills  ›
ABC Electricals       2  │
Sunrise Traders      1  │ You       What is still pending for ABC?
Mehta Tools           1  │ Sapien    The November statement is missing.
                         │           Open ABC Electricals · November   ›
                         │
                         │ [ Add client ] [ What work is still pending? ]
                         │ [ Ask Sapien about the firm…               ↑ ]
─────────────────────────┴────────────────────────────────────────────────
```

Client previews count open work. General can sort open work by urgency, but only a specific decision for the owner counts under Needs you. Choose All periods to include older unfinished work.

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
- Keep actions beneath the reply that offered them, including replies awaiting confirmation. Above the empty composer, show only questions suggested by Awareness in the latest reply matching the active scope, period and register revision. Questions prefill an editable draft. Never overwrite text, attachments or quotes. Keep **Add client** available as a separate setup action.
- “Add your first client” opens the existing form. An empty client chat offers “Add task” and “How do I get started?”. An empty search offers “Clear search”. A failed chat load offers retry and disables sending. Never show the previously selected client's content while loading.

### Navigation contract

| Destination | Example URL |
|---|---|
| General | `/accounting` |
| All files | `/accounting?view=Documents` |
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

#### Accounting updates (frontend contract, backend pending)

Updates are hidden unless `VITE_ACCOUNTING_LIVE_UPDATES=true` is set at build time. The panel only shows activity returned by the endpoint below.

“Reply in chat” quotes a live update in the current conversation as editable text with the subject, period when available and update ID. Sending follows the normal chat path. This is discussion only. The ID is user-editable and cannot authorize a decision or change update status. Sample replies stay in a local preview and are discarded on close.

GET `/api/sapien/{sapien_id}/accounting/updates` is read-only. Verify the signed-in owner, live Accounting experience and client membership on every request. General omits `client_id` and includes firm and client updates. A positive `client_id` restricts results to exactly that client. Optional `work_month=YYYY-MM` filters the associated work period, independent of event time. Omit it for all periods.

Example response for `?client_id=17&work_month=2026-11`:

```json
{
  "sapien_id": 36,
  "client_id": 17,
  "work_month": "2026-11",
  "updates": [{
    "id": "u-102",
    "client_id": 17,
    "work_month": "2026-11",
    "type": "issue",
    "status": "open",
    "description": "The uploaded statement covers October. The November request is still open.",
    "occurred_at": "2026-12-09T09:15:00+05:30",
    "evidence_item_ids": [81],
    "actions": ["files", "work"]
  }],
  "next_cursor": null
}
```

- Echo omitted scope fields as null. Each update has a stable unique string ID, plain-text description, timezone-qualified ISO event timestamp, nullable client and nullable work month. Firm-only updates have null client and empty evidence and action lists.
- Types are `commitment`, `issue`, `completion`, `decision`, `suggestion`. Status is `open`, `waiting`, `completed` or `resolved`. Report only recorded outcomes. Opening the feed changes no state.
- Evidence IDs reference existing register items for that client. Actions are navigation keys `details`, `files`, `work`. Both arrays are required, may be empty and contain no duplicates. No arbitrary URLs or executable commands.
- Return at most 20 rows, newest event first with ID as a stable tie-breaker. Pass an opaque `next_cursor` back as `cursor` with the same scope. Bind cursors to owner, firm and filters. Null ends pagination.
- Use 200 with an empty array and null cursor for no matches, 400 for invalid filters/cursor, 401 for unauthenticated, 404 for unavailable resources and 503 for temporary failure. The UI fetches on expansion, refresh and paging, and distinguishes unavailable data from an empty feed.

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

**The product decides what the CA can see and do. Shared engines decide how to reason, communicate and execute an authorised capability.** One Sapien keeps its identity across General and client chats. A new service or accounting action should require changes only in the product code and its data.

### How the boundary works today

| Component | Shared responsibility | Product responsibility |
|---|---|---|
| Orchestrator | `sapiens/orchestrator/setup.py` supplies runtime dependencies and connects the input, access and validation hooks. | `product_experiences/chat.py` decides which products require scoped chat and validates access. `chat_setup.py` selects the configuration for a verified scope. Product names, scope prefixes and tool lists stay here. |
| Awareness | `sapiens/engines/awareness_engine/` keeps the same reasoning process and Motor connection. The tool work scope carries trusted source metadata for the turn. | `accounting.py` supplies records, priorities, client-specific action keys and valid references through `WorkspaceContext`. The firm-wide register revision expires suggestions across chats on refresh. |
| Motor | `sapiens/engines/motor_engine/` runs registered local providers with normal schema validation, result retention and activity reporting. Workspace requests can only call their registered providers. | `chat_setup.py` defines the permitted register and document reads and checks owner access. Comparison suggestions open Files or Work by client ID. Forms remain in the selected client. |
| Conversation | `sapiens/engines/conversation_engine/` handles routing, message versions, reply links and delivery. It invokes the supplied validator and preserves the scope. | The product defines General and client access, interprets work periods and decides which confirmed records may be shared. It never duplicates the transcript or implements its own editing system. |
| Memory and tools | Standard Engram ingestion and recall preserve source context. One document engine serves the Sapien across conversations. | The product verifies subject and period, permits register and document reads, and rechecks access to comparison targets. |
| Skill Engine | `sapiens/engines/skill_engine/` manages pack installation, lifecycle and attribution through memories and goals. | Product authors own reusable accounting guidance and pack selection. Client facts and permissions stay in the register and product services. No accounting pack is required for client management. |
| Frontend | Shared chat displays supported suggestions, tracks submissions and restores conversation state. | `src/products/accounting/` owns labels, available actions, form fields, register navigation and the meaning of each record. |

**Scope example.** For `accounting:17` the backend resolves `workspace_subject` to `{"type":"client","id":17,"name":"ABC Electricals"}` and validates `workspace_period` as `2026-11`. The source travels with the original text through Awareness and into Engram provenance. Identical wording across clients or months retains distinct memory identities. Recall remains Sapien-wide. December continues in the same chat.

**Extension rule.** Reuse the existing hooks first. Keep product checks, field interpretation, business prompts and domain tool implementations in the product layer. Change a shared contract only when the existing mechanism cannot carry the required information. Describe that change in product-neutral terms, keep older callers working and document the contract beside its owner. Never branch on accounting, GST, a client name or a checklist stage inside an engine or the orchestrator.

### Sapiensfrontend · paths under src/

| Location | Responsibility |
|---|---|
| `products/accounting/AccountingPage.tsx`, `accounting.css`, `live.css` | Live split view, register priorities, URL state, responsive navigation and firm tools. |
| `products/accounting/ConversationDirectory.tsx`, `WorkspaceRecords.tsx` | General, searchable clients, attention indicators, earlier firm chats and retained attachments. |
| `products/accounting/register.ts`, `EntryDialog.tsx` | Work-month field, work forms, register refresh and record destinations. |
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

## 7. Milestone 2 design

### Lightweight client management

The existing owner-only register is the firm's lightweight CRM. General and client conversations share it. A client can exist without a service, bank account, document, task or work period. Saving a profile leaves existing work and chats untouched. Recurring work is deferred until firms validate the need.

### ABC Electricals

In General the CA writes “Add ABC Electricals for bookkeeping and GST. Rajesh is the contact, Priya handles the work. HDFC ending 4812.”

1. Sapien offers **Review client**. The CA can also open **Add client** directly, even when chat is unavailable.
2. Both paths open one editable form. Only the business name is required. Services, contact person, email, phone, assignment and masked accounts are optional. Priya is a label with no access rights.
3. **Save client** opens ABC's chat using the returned ID. Cancel leaves the register unchanged. On mobile the fields scroll above the save controls.
4. **Details → Edit details** opens the saved profile. Chat can propose edits to the same form. The CA explicitly saves each change.
5. Files and Work retain their existing manual entries, statuses and optional period filter. General can still compare clients. There is no month setup or automatic task creation.

### Owner API

Use the existing `/api/sapien/{sapien_id}/accounting` route. The authenticated owner and URL identify the firm. GET returns the register with clients, items, stages and an opaque revision. The revision uses client IDs and versions plus the latest work update to expire stale suggestions on refresh.

PUT accepts the existing 16 KiB JSON limit. An example create request follows.

```json
{
  "action": "client",
  "name": "ABC Electricals",
  "contact_person": "Rajesh",
  "assigned_to": "Priya",
  "services": ["bookkeeping", "gst"],
  "bank_accounts": [{"bank": "HDFC", "last4": "4812"}]
}
```

- `client` creates a record. A name alone or the original name and email request remains valid. Empty optional text and lists default to `""` and `[]`.
- `update_client` includes the saved ID, version and all seven editable fields, including `phone` and `email`. Explicit empty values clear optional fields. Only changes increment the version.
- Each service can appear once. Allow up to eight distinct bank labels paired with four digits stored as text. Do not collect full account numbers.
- Both actions use the existing firm lock and return the updated register plus `client_id`. Invalid input returns 400, unavailable records 404, duplicate names or stale edits 409. Refresh on uncertain delivery before retrying. Never update by name alone.
- Existing `item`, `edit` and `status` actions remain independent of client saves. No change to work storage. Existing clients get version 1 and empty optional fields through the normal VM migration process.

### Chat and ownership

| Owner | Responsibility |
|---|---|
| Backend · `product_experiences/models.py`, `views.py`, `accounting.py`, `client_profile.py` | Store and validate profiles, check owner and client, supply register context, handle writes and compute the revision. |
| Backend · `product_experiences/chat_setup.py` and `accounting.py` | Register `read_register` and `prepare_client_review` through Motor. Keep all client and service rules here. |
| Shared backend · `sapiens/contracts/tool_session.py`, `contracts/chat_suggestions.py`, `engines/awareness_engine/logic/default.py` | Attach optional server-provided JSON data to a selected action for the matching turn, Sapien, workspace and revision. No accounting fields in shared engines. |
| Shared frontend · `chatMessages.ts`, `sapiensTypes.ts`, `ChatSuggestions.tsx` | Pass optional data to an allowed local action after checking thread, period and revision. Existing suggestions work without data. |
| Frontend · `src/products/accounting/AccountingPage.tsx`, `ClientReview.tsx`, `register.ts` | Validate the draft against the current client, show one form, save, refresh and navigate. `EntryDialog.tsx` provides the shared dialog and manual work editor. |

General supplies a bounded directory and open work. A client chat or a register read resolving to one client includes the contact name, services, assignment and masked accounts. `read_register` accepts a verified client ID or name and uses the existing selected period. The register remains authoritative for current facts.

`prepare_client_review` accepts an optional client ID and proposed fields. Phone and email stay in the form. Client chat binds to the selected client. In General a possible name match returns choices for confirmation. An existing client requires a verified ID. Preserve omitted fields. The tool offers an unsaved `review_client` action with fields and, for edits, ID and version. It has no write capability.

For an existing client, chat drafts add services and accounts to saved values. A matching bank label and last four digits retain the saved entry. Empty lists leave saved entries intact. Only the owner can remove entries in the form. The eight-account limit applies after merging.

Awareness selects an offered key. The current ToolWork supplies up to 4 KiB of JSON for the action. Conversation carries the reply through the normal suggestion path. Missing or stale data cannot submit changes. Form saves need no model call, new event or separate memory write. The next chat turn sees refreshed register context. Engram and Conversation retain their normal behaviour.

### Manual acceptance

- Add ABC by name alone and through a chat draft. Confirm cancellation leaves no record and saving creates no tasks or files.
- Ask who handles contact at ABC from General and ABC chat. Verify Rajesh is available. Add GST and another account via chat and verify the saved bookkeeping service and HDFC account remain.
- Edit ABC, clear an optional field and verify other clients, work periods and chat history remain intact.
- Check duplicate names, conflicting edits, a lost response and an ID from another firm. No silent overwrite or duplicate client should result.
- Verify existing manual Files and Work entries, period filters, client links and ordinary chat suggestions still work.

## 8. Milestone 3

### Document understanding and organisation

**Question for the CA** — “Which file did we receive, what does it cover and what is still missing?” Answer in the existing conversation and Files tab. Start with bank statements, sales and purchase registers and GSTR-2B spreadsheets.

**What exists.** Chat accepts up to eight attachments. The Document Engine stores originals, immutable versions, observation times and bounded extractions with source locations and warnings. Conversation retains references. Awareness sees excerpts and can request further evidence through Motor. Accounting already checks the owner and upload destination. Files lists uploads separately from manually tracked requests.

### Flow and ownership

| Step | Shared Sapien capability | Accounting product responsibility |
|---|---|---|
| 3A. Receive | Reuse the existing documents API, CSV/XLS/XLSX readers and version references. | Keep the upload destination. Compare realistic anonymised samples with the extracted sheets, rows and warnings before extending readers. |
| 3B. Identify | Awareness interprets evidence through existing list, inspect and read tools. | Supply document examples and the selected client's masked accounts. Propose a type and optional account and covered dates. Show supporting rows. Ask about ambiguity, conflicting dates or unreadable sections. |
| 3C. Confirm | Reuse chat suggestions and the existing owner-authorised save path. | Let the CA confirm or correct the proposed association in Files. Show the confirmed result in Files and subsequent register reads. |

**Backend · my-memory-keeper.** Keep the original and extraction in `sapiens/engines/document_engine/`. In `product_experiences/`, extend the register's Document entry with a reference to the exact version and the confirmed attributes needed for retrieval. Reuse its client, status, optional period and edit protection. Keep covered dates distinct from upload time and work period. Link an existing request when the CA identifies it, otherwise allow a standalone file. Keep previous references when a correction supersedes a file.

Use `accounting.py` and `views.py` for register reads and confirmed writes. Recheck the owner, client, source scope, available version and target entry at save time. The accounting tool saves a single pending classification per upload. General and the proposed client's Files can open the same review. The owner can dismiss the suggestion without deleting the original. The original chat attachment also opens manual review without an AI suggestion.

An optional `request_id` on the saved draft preselects a compatible missing document. The owner can change it or file separately. Confirming receipt leaves questions about completeness and individual entries open.

Uploading against a specific missing request authorises the first eligible receipt through `confirm_document` with `automatic: true`. Other filings require owner confirmation. New evidence can revise the same pending suggestion. Opening the form loads the current suggestion with the document preview. Confirmation and dismissal check its version. Standalone General filings support client and work-month correction with receipt history. Changing the client never moves the original upload.

**Register contract.** On the accounting PUT route, `preview_document` accepts the exact reference ID and source scope and returns selected excerpts, warnings and matching entry IDs without writing. `confirm_document` takes those identifiers, the chosen client, category, optional masked account, coverage and work period. Linking or replacing a request requires its ID and exact update timestamp. General files keep their original scope. A client upload can only be confirmed for that client.

**Duplicates and incomplete evidence.** The shared Document Engine exposes live version headers and the existing byte digest. Accounting compares uploaded bytes with prior confirmed receipts for the selected client. A changed file needs review. Confirmation records the version on an `AccountingReceipt` linked to the existing Document entry, or creates a standalone Received entry. Register reads show the latest receipt first. Corrections retain history. Partial reads require checking the original. Deleted originals remain marked unavailable. Filename, invoice number or overlapping dates alone never establish a duplicate.

**Frontend · Sapiensfrontend.** Reuse `useDocumentAttachments.ts` and `documentService.ts`. In `src/products/accounting/`, use `WorkspaceRecords.tsx`, `AccountingPage.tsx` and `register.ts` to show the original, proposed or confirmed details, warnings and any linked request. Keep review and correction in Files or chat. No extra dashboard, monthly setup or separate upload pipeline.

**Manual acceptance · ABC Electricals.** Upload four files in ABC chat. The November-labelled HDFC statement shows October dates. Ask once and show the source. Confirm October and keep the explicit November request open. Re-select identical bytes under another name and verify no second receipt. Confirm the correct November file and retrieve both originals. A partial read, unrelated client file or absent request must never imply complete or missing work. Receiving a file does not reconcile it.

## CRM and Team extension

Keep the owner as the only signed-in operator. An employee is a firm directory record. Adding or assigning Priya grants no access, sends no invitation and creates no Sapien. Rajesh is ABC’s external contact and cannot be selected as an employee.

### Firm and client navigation

| Where | Owner experience |
|---|---|
| General and Clients | Search conversations, add a client by name alone or ask for a draft. Open matching records from answers. |
| Firm tools → Team | Search active or archived members. Add or edit name, role and optional contact details. See assigned clients and open work. Reassign before archiving or explicitly leave work unassigned. Preserve closed work. |
| Firm tools → Services, All work, Settings | Show supported services and linked clients. Filter existing work by client, assignee, status and due date. Keep firm preferences in Settings. Preserve existing shortcuts. |
| Client → Details | Group business identity (name, type, GSTIN, PAN, address), contacts (including optional WhatsApp number), services, assignment, masked accounts, Tally company reference and fee agreement. Only name is required. Reveal optional groups when requested. |
| Client → Chat, Files, Work | Use chat for requests and drafts, Files for originals and Work for tasks, deadlines, observations, communication history, entries and billing handoff. Link related records instead of copying them. |

Replace free text with a searchable **Assigned to** picker including Unassigned and Add team member. Return from inline creation with the member selected and the unsaved client draft intact. Show role or contact to distinguish names. On mobile open one full-screen view at a time. Back restores the initiating view, filters and draft. Use the existing labelled controls and focus behaviour.

### Product implementation

- **Frontend** under `src/products/accounting/` owns navigation in `AccountingPage.tsx`, the picker in `ClientReview.tsx` and work editing, a Team view and typed requests in `register.ts`. Use the same editor for direct entry and chat drafts.
- **Backend** under `product_experiences/` owns firm members, optional client and work links in `models.py`, validation and register reads/writes in `accounting.py` and the existing owner route in `views.py`. Use stable member IDs scoped to the firm. Reject foreign, archived or stale assignments on new writes. Preserve existing `assigned_to` text for display until the owner explicitly maps or clears it. Never match by name alone. New work can default to the client's assignee. Changing that default leaves existing assignments intact.
- Keep stable relationships, versions and fields used for filtering explicit. Store new optional profile details as product-validated metadata. Preserve omitted values on edits. The product defines and validates its own keys. Keep sensitive identifiers out of routine chat context.
- **Sapien** uses existing workspace context, Awareness, Engram and Motor. Accounting supplies scoped summaries and authorised reads through `chat_setup.py`. For “What is Priya handling?” resolve the employee within this firm, clarify ambiguity and read current assignments. Chat proposes changes through existing drafts. The owner confirms through the register. No employee schema, assignment policy or direct product Bus events in core.

**Implementation.** The existing accounting register returns `team` alongside clients and items. `accounting_team.py` handles directory validation and lookups. PUT actions `member`, `assign` and `archive_member` use the existing owner route. Client and work assignments use `member_id` with `member_version`. Archiving also checks the register revision. The client metadata object supports partial changes and empty strings clear individual fields. Legacy assignment text can be retired once the owner resolves all remaining labels.

`Team.tsx` and `MemberPicker.tsx` share the member editor. Saving an employee inline persists the directory entry immediately. The proposed assignment stays in the parent draft until that record is saved. Settings reuses existing appearance and activity controls. The shared engines and tool transport have no employee fields.

**Acceptance.** Add Priya while editing ABC, save, reload and filter All work by Priya. Check that an old free-text assignment remains visible until resolved. Archive Priya after reassigning open work. Closed work retains attribution and another firm's members never appear.

## 9. Milestone 4

### CRM operations and permissions

The CA and Sapien use one firm register. The CA is the signed-in owner. A staff assignment names the person responsible for work and grants no account access. The first release keeps confirmation with the CA.

| Operation | CA through the frontend | Sapien through Motor |
|---|---|---|
| Client and team | Save profiles, services, team members and assignments. | Read permitted records and propose client edits. Ask the CA to resolve an ambiguous assignment. |
| Documents | Confirm, correct or dismiss a filing. Select the request it satisfies, if any. | Inspect evidence and propose a client, type, period and matching request. Explain conflicts. |
| Work and requests | Create manually or edit and approve selected rows together. Assign responsibility. | Check existing work and receipts. Propose only the gaps with reasons. On explicit instruction, discard one duplicate pending proposal while retaining the matching one. A service alone creates no work. |
| Progress and decisions | Submit results, return with feedback, approve and separately confirm completion. | Submit results against existing open work. No general status edits or self-approval. |
| Recurring reviews | Set the weekly day and time in India, pause or cancel. | The CRM posts a missing-document summary in General through the shared queue. No client contact, posting or filing authority follows from a review schedule. |

**Reviewing results.** Chat references open a read-only record preview. Work and Needs you open the item itself. Keep instructions separate from the submitted results, decisions needed and supporting files. The owner or Sapien can use `submit_work` on an Open task or compliance item. This saves a version and moves the item to In review. Returning it to Open records feedback. A revision preserves earlier submissions. Older reviews with no results must be reopened before submitting. Approval covers only the reviewed version. No posting, delivery or filing follows.

The full-screen review keeps decisions and feedback controls visible while scrolling. Returning a Sapien submission queues a revision on that same item. Work shows the pending revision. Needs you shows the new submission or offers manual revision when feedback remains without a pending run. Earlier feedback is never replayed automatically.

**What the counts mean**

- **Needs you** counts each pending work plan, pending document filing, open document concern and item submitted for review once. General shows firm decisions and the client view shows its own, filtered by period. Open tasks, deadlines and received files alone do not qualify.
- **Received · Needs review** means the file was received and `document_review_open` flags a question about it. **Update document details** corrects the filing. **Approve without changes** closes the file review without another receipt. **Mark as missing** keeps the upload in history and returns the request to Waiting for a replacement. Historical review text alone never counts as an open review.
- **Waiting** shows explicit outstanding requests. A promised file remains outstanding until received. Confirming a file against a request satisfies that request only.
- **Done** shows completed work. Tasks and compliance items require explicit completion after approval. Compliance approval alone does not prove filing.
- **Files** keeps received evidence and its history. **Work** keeps the task and outcome. Remove generic “Back to Missing” and “Mark processed” actions for linked receipts. Preserve existing receipts and historical statuses. Use the filing correction flow for wrong links.

**Code ownership.** In `my-memory-keeper`, Accounting owns access, allowed transitions and confirmed writes in `product_experiences/accounting.py`, receipt rules in `accounting_files.py` and tool exposure in `chat_setup.py`. Manual and proposed work must pass the same validation. In `Sapiensfrontend`, `register.ts` carries the product data, `workGroups.ts` groups it, and the accounting views open the relevant record or review. Derive counts from the current records and pending reviews, never from chat text. Keep authorisation on the server.

**Receipt checks.** In `receipt_attention.py`, Accounting offers the confirmed request and current filing to the shared attention scheduler. The original request reason may describe a previous file. Awareness checks the current version using a content read or inspection, can fill explicit missing coverage dates and can report an issue in the internal client chat. A metadata overview alone is insufficient. A match ends silently. An inconclusive check gets one retry before an internal review notice. See the [workflow](ACCOUNTING_AND_CA_PRODUCT_BEHAVIOUR.md#who-acts-next).

### Accounting skills, work creation and recurring reviews

**Question for the CA** — “Can Sapien work out what we need for this client, set it up with my approval and revisit it when asked?” A skill guides what to propose and how to review evidence. A responsibility records what the owner wants revisited and when. Installing a skill grants no access and starts no scheduled reviews.

| Step | Shared Sapien capability | Accounting product responsibility |
|---|---|---|
| 4A. Guidance | Use existing workspace context. Evaluate the Skill Engine separately if reusable training needs it. | Teach how to check evidence, identify gaps and ask for decisions. Keep client facts in the register. |
| 4B. Prepare work | Awareness reads the register and calls the accounting tool through Motor. | `prepare_work_review` saves a pending plan and offers `review_work:<id>`. Only `confirm_work` creates tasks and requests. |
| 4C. Responsibilities | Goal interprets register observations alongside existing goals. | The product supplies confirmed changes as evidence. A CRM task exists independently of whether Goal adopts or pauses an objective. |
| 4D. Review and delivery | The job queue handles delivery timing and retries. Conversation stores the owner update. | The optional weekly check reads outstanding requests across all clients and periods. It lists up to 20 with links in General and skips empty weeks. |
| 4E. Controls | Sapien activity gates background work. | Firm tools → Settings shows the next weekly check, weekday and time (IST), with pause, resume and removal. |

### From client services to confirmed work

1. **Start in chat.** The CA can ask for a work plan in General or a client chat. Resolve one client and use the requested period if supplied. Ask only for missing information that affects the proposal. Saving a profile triggers no model call or register writes beyond the profile itself.
2. **Read before proposing.** Accounting supplies the current client, services, accounts, work and confirmed evidence through workspace context and `read_register`. Page through relevant records, including finished work, before claiming something is missing. The product skill explains likely tasks and supporting documents by service. Respect firm instructions, combine overlapping needs across services and ask who will supply uncertain items. Never infer a missing file from a service alone.
3. **Review once.** Chat and **Needs you** open the same editable plan from the register's `pending_work` list. Closing keeps the original proposal. Discarding removes it without creating work. Confirmation saves only the selected rows and resolves the entire proposal. Earlier chat-only proposals remain available through their original reply while its revision is current.
4. **Save through Accounting.** Use `register.ts` and the existing accounting PUT route with a confirmed selection of ordinary register items for one client. In `accounting.py`, recheck ownership, client, revision, current work and receipts under the existing firm lock. Reuse item validation and creation in one transaction. Reject a stale review and offer a refreshed proposal. Repeated confirmation must never duplicate work. Return the saved IDs and updated register. Show tasks as Open in Work and explicit document requests as Missing in Files. A proposal, dismissal or scheduled review alone creates neither.

Keep service rules and writes in Accounting. Shared engines need no knowledge of GST, bank accounts or register statuses. No separate task store, monthly setup, product scheduler or new engine.

### Runtime boundaries

- **Skills.** `sapiens/engines/skill_engine/` exists but is not registered in `sapiens/orchestrator/setup.py`. Shared setup handles lifecycle and safe repeated installation. Accounting pack content and selection belong in `product_experiences/`. Keep the guidance free of client data and automatic recurring goals. Pausing a responsibility must work independently of skill activation.
- **Timing.** Goal and Plan retain their own review decisions. The weekly list is a deterministic register summary. A versioned job runs on the shared queue, rechecks current records and schedules the next future occurrence. Missed weeks produce at most one catch-up. There is no per-client polling.
- **Access.** General CRM tools require an owner chat. Automatic receipt checks have a separate, restricted tool set. A scheduled review needs a trusted, owner-authorised context derived from the saved responsibility. Shared runtime carries the identity and scope. Accounting rechecks current firm access and exposes only the permitted reads. Never fabricate a chat message or relax the existing chat guard. If permission or data is unavailable, skip the affected work and disclose incomplete coverage.
- **Delivery.** For additional recurring reviews, verify delivery to the intended conversation. Recheck the current register before reporting. Reuse the scheduled occurrence identity to avoid duplicate updates on retry. Prefer one firm review with paged reads over separate model calls for each client. Skip empty reminders and measure cost before expanding frequency.

### ABC Electricals acceptance

1. Start with ABC, Bookkeeping, GST and HDFC ending 4812. A confirmed October statement remains in Files, requires no further decision and cannot satisfy November. Ask for November 2026. Expect a bookkeeping review task, HDFC statement, purchase and sales registers and a conditional GSTR-2B suggestion. Cancel and verify no work was saved.
2. Reopen, remove GSTR-2B because the firm will obtain it, edit the task and approve once. Expect one Open task and three Missing requests. Retry the same approval and ask again. Neither should duplicate the records. Confirm a purchase register, then check it is excluded from new requests. Verify a pre-existing manual request is respected, a stale proposal requires review and manual creation still works without the skill.
3. The CA says Rajesh promised the November statement by Friday. Retain the commitment with ABC and its source. The promise leaves the request open. Avoid a premature follow-up.
4. The CA enables a weekly review on Monday at 9 am India time in Settings. Confirm the schedule and next review. If the statement remains outstanding after Friday, show ABC once in the Monday General update with a link to its request. Do not contact Rajesh.
5. Confirm receipt before the next review. Verify the reminder disappears even if an older chat still says the statement is missing. Check pause, cancellation, restart, retry and revoked access. Another firm's data must never appear.

## 10. Milestone 5

### Accounting entry preparation

Start on request with purchase vouchers from confirmed CSV or Excel purchase registers. The CA opens **Work → Accounting entries** or asks in ABC chat. Show supplier, invoice, date, amount and review state in the list. Open one draft with source rows, proposed debit and credit lines, ledger choices, totals and outstanding questions. On mobile stack evidence and lines. Keep Edit, Approve and Reject in the review view. Export approved revisions from the list.

| Step | Shared Sapien capability | Accounting product responsibility |
|---|---|---|
| Gather evidence | Document Engine reads the existing version and sections. Motor invokes registered tools. | Check firm, client, confirmed version and selected rows. Use the client's ledger list from an export or CA input. Flag incomplete evidence. |
| Propose | Awareness uses the installed accounting skill and available evidence to propose classifications and explain uncertainty. | Supply the skill content, ledger choices, draft format and permitted actions. Keep observed values separate from proposed mappings. Ask about missing or ambiguous ledgers. |
| Validate and review | Chat can open a review using an existing suggestion. | Calculate totals using decimals. Check balance, source totals, ledger validity and possible duplicates. Block approval until resolved. Only the CA can approve or reject a specific version. |
| Hand off | Reuse ordinary file delivery where available. | Export approved revisions to a reviewable CSV for manual handoff. Record export separately. Tally remains authoritative. Direct posting requires a later authorised connector, duplicate checks and confirmed external voucher ID. |

### Code and data

- **Backend** adds product-owned voucher validation and preparation in `product_experiences/accounting_entries.py`. Persist drafts in product models linked to a client and source version with sheet/row references, invoice identity, date, currency, proposed ledger lines, issues, revision and review decision with actor and time. Keep optional source-specific attributes in validated metadata. Reuse the register owner route for list, review, save, approve, reject and export. Check ownership and revision on each write. Expose reads and preparation through the existing product Motor provider. Approval and export stay owner actions.
- **Frontend** extends the accounting register types and Work view with a voucher list and editor. Chat and Work open the same record by ID. Show server validation beside the relevant line. Preserve edits on conflict and offer the current revision for comparison.
- Repeating preparation on the same source and invoice returns the existing draft. Flag a matching supplier and invoice from another source for review within the client and financial year. Preserve both sources. Recheck evidence and duplicate status before approval and export. Changes to amounts, mappings or evidence require a new review. Preserve prior decisions and exports.

**ABC acceptance.** For W-101 with confirmed ₹10,000 purchases and ₹1,800 tax, show ₹11,800 payable to the supplier. Use only CA-confirmed tax treatment and ledger mapping. A repeated row must not produce a second payable. Verify the CA can trace and correct a line, reject an invalid draft, approve a balanced revision and export it without marking it posted.

**Later milestones.** Milestone 6 compares bank, ledger and GST records. Milestone 7 covers client follow-up, delivery approval and billing handoff. Milestone 8 measures pilot value. Keep periods optional. No automatic filing, messaging or posting.
