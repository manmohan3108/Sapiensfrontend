# Accounting & CA product roadmap

[Business workflow](ACCOUNTING_AND_CA_PRODUCT_BEHAVIOUR.md) · [Technical design](ACCOUNTING_AND_CA_TECHNICAL_DESIGN.md) · [Manual scenarios](ACCOUNTING_AND_CA_MANUAL_TESTING.md)

**Current priority — finish the CRM workflow before building vouchers.** A CA should be able to ask “What is outstanding, who owns it and what do you need from me?” and get the same answer in General, the client conversation and the register.

**First release goal — supervised monthly bookkeeping.** Help a small Indian CA firm collect evidence, resolve questions, review entries and hand approved work to its accounting package. Start with fictional data and validate the workflow with firms before investing in integrations.

## What works today

One Sapien serves the firm. The CA uses the frontend and Sapien uses authorised tools against the same records. Staff assignments track responsibility. They grant no login or approval rights. All chat here is internal.

| Area | What the CA can do today | What Sapien can do today |
|---|---|---|
| General and client chats | Review firm-wide work, open a client and filter by period. Switch between Chat and full-screen Files. | Use client and period as context, compare authorised records and suggest next steps. Read beyond the limited chat snapshot before claiming completeness. |
| Clients and Team | Maintain services, contacts, accounts, employees and assignments. Reassign open work and archive staff. | Look up clients, assignments and work. Prepare a client form for the owner to save. |
| Work | Create tasks, compliance items and document requests. Log observations, records and communications. Edit, assign and update progress. | Check existing work and pending plans, propose tasks and required documents, and discard a matching duplicate draft on explicit instruction. |
| Files | Search across General and clients, upload, download, delete, file separately or match an existing file to a missing document. | Read file contents and propose filing or matching. A file can satisfy a request even when its contents need follow-up. |
| Reviews | Choose which proposed items to create, correct filing details, close a review or mark a replacement as needed. | Check an eligible receipt automatically, fill explicit missing coverage dates and report material issues in the internal client chat. |
| Follow-up | Draft a follow-up and configure, pause or remove a weekly missing-document summary. | The scheduled summary lists outstanding requests in General. It does not contact clients or run a full bookkeeping review. |
| Bookkeeping | Discuss proposed entries, supply corrections and review evidence in chat. | Explain likely matches, duplicates and provisional entries. A chat response creates no voucher, ledger posting or reconciliation result. |

## Tools and authority

| Context | Available tools | Limit |
|---|---|---|
| Owner chat · CRM | `read_register`, `prepare_client_review`, `prepare_work_review`, `dismiss_work_review` | Read pending work and uploads separately. Client edits remain a form draft. Work proposals persist for review. Duplicate dismissal requires two matching pending plans and identifies which one to retain. |
| Owner chat · existing work | `submit_work`, `read_register(item_id=…)` | Submit results on an open task or compliance item for owner review. Read the latest results and feedback before revising. A chat draft alone stays in chat. |
| Owner chat · files | `list_documents`, `inspect_document`, `read_document`, `prepare_document_review` | A suggested match includes the request ID when applicable. The owner confirms it. Uploading directly against a specific request can authorise receipt immediately. |
| Automatic receipt check | `inspect_document`, `read_document`, `fill_missing_document_details`, `send_message` | Restricted to the current file version. Only blank coverage dates may be filled from explicit evidence. Messages go to the owner about issues requiring action. |

The CA controls profile saves, staffing, creation of proposed work, task decisions and completion. Sapien has no general permission to edit the register, approve its own work, send external messages or post entries.

## CRM gaps to close next

These are proposed priorities. Reuse the existing register, review actions and tools wherever they already cover the need.

| Priority | Gap today | Smallest useful change | Ready when |
|---|---|---|---|
| 1. Keep work current | A clarification in chat can leave an old task open. An owner can update it manually. | Let Sapien propose a change to an existing item with the evidence and remaining question. Reuse owner review and current status rules. | The CA can accept or decline the update once. Repeating it or acting on a stale draft cannot duplicate work or overwrite a newer decision. |
| 2. Track unresolved questions | A note or chat answer can be hard to trace to the affected work and file. | Use the existing work record to show the question, source, responsible person and answer. Keep a promised date distinct from a due date and a receipt. | A firm-wide or client query shows the same blockers. An answered question stops appearing in follow-ups while unrelated work stays open. |
| 3. Follow through on decisions | A weekly missing-file list cannot explain all blocked work. | Recheck the register before drafting a follow-up. Group outstanding questions by recipient and show the CA what still needs action. | A received file drops out of reminders. A disputed entry stays visible. Drafting a message never records delivery. |

**Decision before adding a tool:** identify the current CA action, the gap in Sapien’s access, the evidence needed and who may commit the result. Prefer a narrow proposal against an existing record. Keep approvals, completion and external actions separate.

## Delivery milestones

Milestones 1–3 and Team are in place. Milestone 4 has work proposals, receipt checks and weekly summaries. Finish the CRM gaps above before starting milestone 5. The later rows describe targets.

| Order | Scope | Ready to move on when |
|---|---|---|
| 1. Linked conversations | Bind each thread to the firm and selected client. Keep history, uploads, drafts and replies attached to their original conversation. Use normal Awareness and Engram with subject and period metadata. | ABC is the default in ABC chat. Comparing ABC and XYZ preserves attribution even for identical amounts. General opens the correct record and month. Another firm's client is refused. Verify before using real data. |
| 2. Lightweight CRM | Save a client by name. Optionally add contact details, services, assignment and masked accounts. Use one form for direct entry and chat drafts. | The CA can review, save and edit ABC without creating work. Duplicate names and stale edits cannot overwrite a profile. |
| 3. [Document understanding and organisation](ACCOUNTING_AND_CA_TECHNICAL_DESIGN.md#8-milestone-3) | Use chat uploads and Files to identify, confirm and retrieve client documents. Start with CSV and Excel. | The CA can resolve a mislabelled statement, recognise an exact repeat and retrieve the correct original. Only an explicit request can be marked missing. |
| [CRM and Team extension](ACCOUNTING_AND_CA_TECHNICAL_DESIGN.md#crm-and-team-extension) | Manage internal employees and optional client and work assignments. | Add Priya from ABC’s form, find her work across clients, reassign it and archive her without losing history or granting login access. |
| 4. [Accounting skills, work creation and recurring reviews](ACCOUNTING_AND_CA_TECHNICAL_DESIGN.md#9-milestone-4) | Use client services and existing evidence to propose tasks and document requests in chat. Create only what the CA approves. Manual entry and scheduled reviews are optional. | Starting with no manual entries, the CA can approve a tailored list once, see it in Work and Files and opt into a Monday review without duplicate reminders. |
| 5. [Accounting entry preparation](ACCOUNTING_AND_CA_TECHNICAL_DESIGN.md#10-milestone-5) | Start with structured purchase data. Suggest ledgers, prepare balanced vouchers and show evidence. Let the CA edit, approve or reject and export approved entries. | ABC’s W-101 yields one reviewable voucher. A duplicate, unresolved ledger or imbalance blocks approval. Export does not imply Tally posting. |
| 6. Discrepancy review | Import existing reconciliation results first. Where needed, compare bank and ledger entries or purchases and GSTR-2B using deterministic calculations. Sapien explains the differences and groups questions by recipient. | The CA can trace each flagged amount to its source, distinguish possible matches from confirmed ones and identify who needs to act. |
| 7. Follow-up and delivery approval | Prepare one editable request per client. Track replies, promises and unresolved issues. Show the partner a versioned summary with evidence. Record approval, delivery and billing separately. | A promise never closes an issue. New evidence reopens affected work. Only confirmed delivery leads to a fee handoff. Filing and payment require their own evidence. |
| 8. Paid pilot | Compare against the firm's existing process, including its current automation. Measure time and cost per client and per firm. | A firm agrees to pay a price supported by measured savings and sustainable operating cost. Expand only the integrations that remove demonstrated bottlenecks. |

## ABC Electricals walkthrough

For milestone 2, add ABC Electricals from General or the client form. Confirm Rajesh as contact, Priya as assignee, bookkeeping and GST as services and HDFC ending 4812. Open Details to make corrections. No period is required. Existing work can still be filtered by month.

### Milestones 3 and 4

1. **Plan from services (milestone 4).** In ABC chat the CA asks “What do we need for November?” Sapien uses Bookkeeping, GST and HDFC ending 4812 to suggest a bookkeeping review task and requests for the statement, purchase and sales registers, and GSTR-2B if relevant. Explain each suggestion. The CA can remove GSTR-2B if the firm will retrieve it, edit the rest and confirm once. Work shows the task and Files shows three requests. Saving a client alone creates nothing. The CA can still use New task or Track document at any time.
2. **Receive evidence.** File a mislabelled October statement under October. Upload the actual November statement through Waiting. Match the purchase workbook from chat to its existing request and upload the sales register through Waiting. The three November requests can now be received even if a purchase row is disputed.
3. **Review the figures.** Daa can flag two W-101 rows against one payment and ask about an unexplained transfer. The CA confirms one invoice and a personal withdrawal. Daa can reflect both answers in a proposed journal in chat.
4. **Submit the work.** When authorised, Daa attaches the proposed journal, findings, decisions needed and supporting files to the existing task. The CA reviews that version in Needs you, requests changes or approves. The related clarification task still needs its own update. No voucher has been posted.

### Milestone 5 · Prepare entries

The CA asks “Prepare ABC’s November purchases.” Sapien finds invoice W-101 in the confirmed purchase register, proposes a voucher and links the source row. Priya is the internal assignee. The CA corrects a ledger, approves the revised entry and exports it. Extend to sales, receipts and payments once purchase drafts are reliable.

### Later pilot scenarios

Use November 2026 as the first fictional case. These are expected outcomes for manual review, not hardcoded product rules.

| Input | Expected behaviour |
|---|---|
| Bank balance ₹1,11,400 and ledger ₹1,23,600 | Explain the ₹12,200 difference. Ask Rajesh about the ₹12,000 transfer. Assign the ₹200 bank charge to staff for checking. |
| W-101 for ₹11,800 appears twice | Flag a possible duplicate. Keep both entries and show the provisional comparison separately. |
| L-208 differs by ₹180 in tax, C-303 appears only in purchases and S-402 only in GSTR-2B | Show three separate issues. Request supporting evidence without deciding tax eligibility. |
| Rajesh promises details tomorrow | Save the promise, avoid a premature reminder and keep the item open. Never reuse another client's explanation. |
| Partner asks whether to bill | Show blockers first. After approval and confirmed delivery, prepare the agreed ₹4,500 fee for the existing billing system. |

## Build, reuse or defer

Keep work creation separate from scheduling. An authorised recurring review may suggest new work, but never silently creates monthly checklists or sends client messages. The existing register owns client profiles. No separate CRM integration is required.

| Capability | First release | Later, if justified |
|---|---|---|
| Client work and decisions | Build on Sapien chat, the register and existing storage. Own the links between files, questions, decisions and outcomes. | Add staff permissions before giving the team separate access. |
| Accounting | Use [Tally exports](https://help.tallysolutions.com/tally-prime/data-exchange-tally-prime/export-data-in-tally/) or existing Zoho Books records. Keep the accounting package authoritative. | Owner-authorised Tally posting with duplicate protection and a returned voucher ID or [Zoho Books API](https://www.zoho.com/books/api/v3/introduction/). |
| GST | Use [portal downloads](https://tutorial.gst.gov.in/userguide/returns/Manual_gstr2b.htm) and the firm's current reconciliation software. The CA controls filing. | Authorised retrieval via a [GST Suvidha Provider](https://www.gstn.org.in/gsp-ecosystem). |
| Messaging and documents | Review and copy drafts into existing WhatsApp or email. Parse structured files first. Record actual delivery separately. | Official messaging APIs, Drive sync and selective OCR for scans. |
| Practice administration | Hand off billing to existing software. | Defer unrelated sales CRM features, payroll, attendance, autonomous posting and filing. |

## Pilot and cost decisions

Observe three firms, including one already using [Vyapar TaxOne](https://taxone.vyapar.com/pricing) or similar automation. Request consent for anonymised exports from two consecutive months. Preserve consistent fictional client identifiers across files. Compare Sapien’s findings against completed work before running a supervised live month.

Track minutes per approved voucher, ledger corrections, duplicate drafts, missed issues, false alarms, repeat requests, review time, corrections, model usage, storage, support and provider fees. Stop the pilot immediately for cross-client disclosure or false closure. Measure **net time saved after CA review**.

| Planning assumption | Implication |
|---|---|
| One Sapien costs an estimated ₹10,000–20,000/month for 30 clients | ₹333–667 per client before additional costs. Measure fixed and usage-based expenses separately. |
| Illustrative ₹5,000/month selling price and 60% gross margin | Total direct cost must fall to ₹2,000/month or less. |
| Current cost and the same margin target | Required price is at least ₹25,000–50,000/month before extra costs. Willingness to pay is unverified. |

Reuse stored extractions. Start with user requests and uploads. Pilot a single opt-in firm review in milestone 4 and measure usefulness and model cost before increasing frequency. Measure automatic receipt checks separately from the scheduled list. Avoid scanning every client with a model on each weekly run.

## Implementation ownership

- **Sapien** owns document storage and reading, reasoning, memory, skill installation, scheduling, tool execution and conversation delivery.
- **Accounting** owns Team, CRM, assignments, voucher rules, approvals, exports, the register, document associations, accounting guidance, optional responsibility templates, tool permissions and the Files experience. The CA chooses what to schedule and confirms records.
- **Both repos** reuse existing chat, Files and work records. Add a shared capability only for a demonstrated gap. No second document store, product scheduler, mandatory month setup or external integrations in milestones 3–4.
