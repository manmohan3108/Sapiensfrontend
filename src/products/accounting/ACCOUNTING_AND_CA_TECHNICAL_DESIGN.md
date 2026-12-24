# Accounting & CA technical design and UI/UX

**Milestone 1 · Linked General and client conversations · Frozen for manual verification**

23 December 2026 · [Product roadmap](ACCOUNTING_AND_CA_ROADMAP.md) · [Architecture and ownership](#5-code-ownership) · [Milestone 2 design](#7-milestone-2-design)

Sections 1–6 describe Milestone 1. Section 7 covers Milestone 2, frozen locally pending VM migration and manual verification.

**Outcome** — A CA can manage 30 clients with one Sapien, find outstanding work in General, investigate it in a client conversation and return without losing a draft. All messages here are between the CA and Sapien. A client never receives a chat message.

**Status** — Milestone 1 is deployed. Manual verification remains pending. General and the client chats share one Sapien's Awareness and Engram. The selected client and period guide reasoning. The firm owner can compare clients without switching threads. A file stays with its original upload destination. Deleting it does not erase historical messages, results or learned memories.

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
