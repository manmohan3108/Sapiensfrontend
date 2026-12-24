# Accounting & CA product roadmap

[Technical design and UI/UX](ACCOUNTING_AND_CA_TECHNICAL_DESIGN.md)

**First release goal** — Help a small Indian CA firm close a month of bookkeeping. Sapien checks what arrived, prepares vouchers for CA review, identifies discrepancies, prepares client questions and gives the CA a review list linked to the evidence.

**Milestones 1 and 2 are frozen.** The live product has one General conversation and one linked conversation per client. Start with fictional data. Validate the workflow with firms before investing in integrations.

## Where we are

| Area | Current state |
|---|---|
| Live product at `/accounting` | Owner-only client register, work entries, deadlines and manual status changes. General and individual client conversations share the register. |
| Shared suggestions | Awareness can return up to three suggestions with a reply. The selected scope supplies up to 100 client names and 20 open items with totals. This snapshot cannot establish completeness. |
| Client management | Add or edit profiles from a form or a chat draft. The local CRM and Team extension links assignments by employee ID. Older labels stay unlinked until reviewed. |
| Document intake (milestone 3) | Review chat uploads in Files, confirm the source and client, and optionally satisfy a tracked request. Receipt alone does not verify financial accuracy. |
| Live monthly close | Planned. Discrepancy tracking and the complete review workflow remain open. |

The earlier **suggestions Phase 2** covered AI-generated suggestions. The milestones below cover the **Accounting & CA product**. Proactive suggestions are a later enhancement.

## Product experience

One Sapien serves the firm. General answers “What needs my attention?” across authorised clients and periods. Each client has a continuous conversation between the CA and Sapien. Client selection sets the default subject. The owner can ask for comparisons in any thread. Client-facing correspondence stays separate.

Keep **Chat, Details, Files and Work** accessible from the client header. On mobile, show the conversation list or one full-screen conversation. Suggestions above the composer should reflect the next useful step. Questions fill an editable draft. Opening a form never submits it.

**Firm level.** Keep General and searchable Clients in the conversation list. Firm tools opens Team, Services, All work and Settings. Add a member in Team or while assigning a client. A team member represents an internal employee. Only the owner has access.

**Client level.** Details groups business identity, contacts, services, responsible employee, accounts and agreed fees. Files holds evidence. Work includes tasks, deadlines, observations, follow-ups, accounting entries and billing status. Open a voucher directly from a chat suggestion or Work.

## Delivery milestones

| Order | What to build | Ready to move on when |
|---|---|---|
| 1. Linked conversations | Bind each thread to the firm and selected client. Keep history, uploads, drafts and replies attached to their original conversation. Use normal Awareness and Engram with subject and period metadata. | ABC is the default in ABC chat. Comparing ABC and XYZ preserves attribution even for identical amounts. General opens the correct record and month. Another firm's client is refused. Verify before using real data. |
| 2. Lightweight CRM | Save a client by name. Optionally add contact details, services, assignment and masked accounts. Use one form for direct entry and chat drafts. | The CA can review, save and edit ABC without creating work. Duplicate names and stale edits cannot overwrite a profile. |
| 3. [Document understanding and organisation](ACCOUNTING_AND_CA_TECHNICAL_DESIGN.md#8-milestone-3) | Use chat uploads and Files to identify, confirm and retrieve client documents. Start with CSV and Excel. | The CA can resolve a mislabelled statement, recognise an exact repeat and retrieve the correct original. Only an explicit request can be marked missing. |
| [CRM and Team extension](ACCOUNTING_AND_CA_TECHNICAL_DESIGN.md#crm-and-team-extension) | After milestone 3, extend the existing register and firm tools. Manage internal employees and optional client and work assignments. | Add Priya from ABC’s form, find her work across clients, reassign it and archive her without losing history or granting login access. |
| 4. [Accounting skills, work creation and recurring reviews](ACCOUNTING_AND_CA_TECHNICAL_DESIGN.md#9-milestone-4) | Use client services and existing evidence to propose tasks and document requests in chat. Create only what the CA approves. Manual entry and scheduled reviews are optional. | Starting with no manual entries, the CA can approve a tailored list once, see it in Work and Files and opt into a Monday review without duplicate reminders. |
| 5. [Accounting entry preparation](ACCOUNTING_AND_CA_TECHNICAL_DESIGN.md#10-milestone-5) | Start with structured purchase data. Suggest ledgers, prepare balanced vouchers and show evidence. Let the CA edit, approve or reject and export approved entries. | ABC’s W-101 yields one reviewable voucher. A duplicate, unresolved ledger or imbalance blocks approval. Export does not imply Tally posting. |
| 6. Discrepancy review | Import existing reconciliation results first. Where needed, compare bank and ledger entries or purchases and GSTR-2B using deterministic calculations. Sapien explains the differences and groups questions by recipient. | The CA can trace each flagged amount to its source, distinguish possible matches from confirmed ones and identify who needs to act. |
| 7. Follow-up and delivery approval | Prepare one editable request per client. Track replies, promises and unresolved issues. Show the partner a versioned summary with evidence. Record approval, delivery and billing separately. | A promise never closes an issue. New evidence reopens affected work. Only confirmed delivery leads to a fee handoff. Filing and payment require their own evidence. |
| 8. Paid pilot | Compare against the firm's existing process, including its current automation. Measure time and cost per client and per firm. | A firm agrees to pay a price supported by measured savings and sustainable operating cost. Expand only the integrations that remove demonstrated bottlenecks. |

## ABC Electricals walkthrough

For milestone 2, add ABC Electricals from General or the client form. Confirm Rajesh as contact, Priya as assignee, bookkeeping and GST as services and HDFC ending 4812. Open Details to make corrections. No period is required. Existing work can still be filtered by month.

### Milestones 3 and 4

1. **Plan from services (milestone 4).** In ABC chat the CA asks “What do we need for November?” Sapien uses Bookkeeping, GST and HDFC ending 4812 to suggest a bookkeeping review task and requests for the statement, purchase and sales registers, and GSTR-2B if relevant. Explain each suggestion. The CA can remove GSTR-2B if the firm will retrieve it, edit the rest and confirm once. Work shows the task and Files shows three requests. Saving a client alone creates nothing. The CA can still use New task or Track document at any time.
2. **Receive and confirm.** The CA uploads four files in ABC chat. The HDFC statement covers October despite its November label. Sapien shows the evidence and asks the CA. The CA keeps it under October. The existing November request stays open.
3. **Remember and revisit.** The CA says Rajesh promised the statement on Friday and requests a Monday 9 am review of all clients. If still outstanding after Friday, ABC appears in the next General update. Sapien never contacts Rajesh on its own.
4. **Use fresh evidence.** Once the CA confirms the November statement against the request, the next review omits that missing-file reminder. Neither receipt nor a promise proves reconciliation.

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
| Practice administration | Hand off billing to existing software. | Defer a full CRM, payroll, attendance, autonomous posting and filing. |

## Pilot and cost decisions

Start discovery alongside milestone 1. Observe three firms, including one already using [Vyapar TaxOne](https://taxone.vyapar.com/pricing) or similar automation. Request consent for anonymised exports from two consecutive months. Preserve consistent fictional client identifiers across files. Compare Sapien’s findings against completed work before running a supervised live month.

Track minutes per approved voucher, ledger corrections, duplicate drafts, missed issues, false alarms, repeat requests, review time, corrections, model usage, storage, support and provider fees. Stop the pilot immediately for cross-client disclosure or false closure. Measure **net time saved after CA review**.

| Planning assumption | Implication |
|---|---|
| One Sapien costs an estimated ₹10,000–20,000/month for 30 clients | ₹333–667 per client before additional costs. Measure fixed and usage-based expenses separately. |
| Illustrative ₹5,000/month selling price and 60% gross margin | Total direct cost must fall to ₹2,000/month or less. |
| Current cost and the same margin target | Required price is at least ₹25,000–50,000/month before extra costs. Willingness to pay is unverified. |

Reuse stored extractions. Start with user requests and uploads. Pilot a single opt-in firm review in milestone 4 and measure usefulness and model cost before increasing frequency. Avoid a separate model call per file or client by default.

## Implementation ownership

- **Sapien** owns document storage and reading, reasoning, memory, skill installation, scheduling, tool execution and conversation delivery.
- **Accounting** owns Team, CRM, assignments, voucher rules, approvals, exports, the register, document associations, accounting guidance, optional responsibility templates, tool permissions and the Files experience. The CA chooses what to schedule and confirms records.
- **Both repos** reuse existing chat, Files and work records. Add a shared capability only for a demonstrated gap. No second document store, product scheduler, mandatory month setup or external integrations in milestones 3–4.
