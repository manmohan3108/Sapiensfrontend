# Accounting & CA product behaviour

The firm owner (CA) delegates work to Sapien. Daa, Priya and ABC Electricals are fictional examples. The [roadmap](ACCOUNTING_AND_CA_ROADMAP.md) distinguishes available tools from proposed capabilities. The [manual playbook](ACCOUNTING_AND_CA_MANUAL_TESTING.md) covers example cases.

## Who acts next?

| Event | What happens now | When the CA intervenes |
|---|---|---|
| Profile saved | The CRM stores the client and optional staff assignment. | Choose the scope of work. No work starts solely from a service selection. |
| Owner asks for a plan | Daa checks existing records and can save a proposal. Chat and **Needs you** open the same proposal. | Select, edit or discard. Only accepted rows become tracked work. Closing the review leaves it pending. |
| Work or status changes | Accounting saves the change. The Goal engine can use it as evidence. | The CA updates progress and confirms completion. An open item alone does not start an Awareness run. |
| File linked to a request | The CRM records receipt. With documents and scheduled follow-up enabled, the shared scheduler offers the current file to Awareness independently of Goal. | A successful match ends quietly. A material issue or an incomplete check after retry calls for review. |
| Weekly check due | The CRM lists up to 20 missing requests in General across clients and periods. Empty weeks are skipped. | The CA controls the schedule and decides whether to follow up externally. |

The sections below describe the intended workflow. Broader recurring responsibilities, grouped confirmations, tracked promises and structured accounting approvals remain targets.

## What the CA is delegating

| Trigger | Daa handles independently | What is saved and who acts next |
|---|---|---|
| Add ABC Electricals with Bookkeeping, GST, Priya and HDFC ending 4812 | Check for conflicting client details and suggest relevant work when asked. | The CA confirms the profile. Services describe scope. Assigning Priya gives her no login or authority and starts no recurring work. |
| “What do we need for November?” | Compare services, accounts, existing work and confirmed files. Explain each proposed request and who should supply it. | Daa gives a recommendation. The CA can remove or edit items before adopting a plan. Nothing is overdue or missing solely because Daa suggested it. |
| “Take responsibility for October bookkeeping” | Check existing work first. Start authorised analysis, identify gaps and propose any new tracked work. | Record the explicit one-period instruction. Daa owns follow-through within that scope. The CA confirms new requests and assignments. October does not create a November commitment. |
| “Review ABC every Monday” | Establish scope, time and time zone. Ask only for missing details. | Once authorised and scheduled, show the next review. The CA may change, pause or cancel it. Never promise a review that was not scheduled. |

## Receiving a file

Preserve the original upload and its source. Distinguish **what the file covers**, **when it arrived** and **which work it supports**. A proposal is an editable suggestion. Uploading against a specific missing document can confirm receipt in one step.

| Situation | Daa handles independently | What is saved and who acts next |
|---|---|---|
| Upload from Waiting or Still needed | For a clear first upload, record receipt against that exact request and check the file contents. | No second confirmation for an eligible upload. Ambiguity, duplicates, replacements, partial extraction or unavailable automatic review require a manual decision. |
| Existing upload, including one received before a request | Offer a compatible match independently of whether the records are complete. | Use the existing file and confirm the match. A separate filing can remain intact. No re-upload is needed while the original is available. |
| Automatic check flags a problem | Explain what differs or why the check could not finish. An incomplete check does not prove a mismatch. | Correct the filing, close the review without changes or mark the document missing for replacement. Only the last option returns it to Waiting. |
| “Just check the total” | Answer with supporting rows and any limitations. | The upload and answer remain available. No client link, request or bookkeeping work is created. |
| General upload for review or organisation | Identify likely client, document type, account and coverage from the contents. Explain conflicts with the filename or message. | Present the proposed details against the exact upload. The CA confirms or corrects them before filing under the client. Nothing is sent externally. |
| Upload within ABC's conversation | Use ABC as the default. Check for contradictory evidence. | The upload may stay unfiled. If filing is requested, the CA confirms the proposed details. If inconsistent, stop and ask. Never silently transfer a client-scoped file. |
| Unknown client, several plausible uploads or partial extraction | State what is uncertain. Offer the available evidence and ask one focused question. | Leave unresolved. The CA identifies the file or client, checks the original or supplies a better copy. Do not invent a client. |
| Several files or clients | Assess each file separately. Summarise matches and exceptions together. | Allow confirmation of clear selections together. Ambiguous files stay unresolved. One client's evidence never satisfies another client's request. |
| Exact repeat, corrected version or overlapping dates | Identify identical content. For changed content, compare versions and explain material differences. | Show the existing receipt for a repeat. The CA confirms a replacement. Preserve the earlier version and flag affected work for recheck. Overlap alone does not establish duplication. |
| “Prepare that statement again” | Verify the current original and whether it is already linked. If unconfirmed, reopen a valid review or prepare it again. | Return the specific review or existing receipt. If unavailable, say why. A remembered draft or generic approvals list cannot satisfy this request. |

**Minimum guarantee.** The CA can review an available upload directly, even if Daa never proposes anything. A manual form is a fallback. Daa may say “ready for your review” only when the CA can actually open the identified file with the proposed details. No separate approval queue is required for intake.

### ABC Electricals in General

1. The CA uploads `01-HDFC-November-2026.csv` and asks for a review. Daa identifies ABC Electricals, HDFC ending 4812 and 1–31 October 2026. Both the message and filename say November.
2. Daa explains the mismatch and asks once, “File this as ABC Electricals’ October statement?” If the CA already confirmed these exact details, show the receipt instead.
3. On confirmation, link the original once and mark the matching October request **Received**, or save a standalone receipt if none exists. Keep any November request open. If none exists, do not create one silently.
4. Daa reports what was saved. For delegated October work, check the remaining evidence. Otherwise stop. The balance check of ₹90,000 + ₹30,000 − ₹20,000 = ₹1,00,000 does not establish ledger reconciliation.

## From receipt to completed work · target workflow

| Trigger | Daa handles independently | What is saved and who acts next |
|---|---|---|
| CA adopts November plan | Reuse matching tasks and files. Separate client requests from firm-sourced evidence such as GSTR-2B. | Save only accepted work, requests, assignees and agreed dates. Priya handles assigned firm work. Daa tracks delegated items. |
| New evidence, promised date or scheduled review | Recheck current records. Suppress resolved reminders. Combine material changes and overdue items. | Record the next owner, reason and review date where applicable. A promise does not count as receipt. If nothing changed and no update is due, stay quiet. |
| Evidence ready for delegated bookkeeping | Prepare provisional entries tied to source rows. Check totals, duplicates and discrepancies. | Hold disputed entries for the CA. Two W-101 rows must not produce two liabilities without verification. Unaffected work can continue. |
| Clarification needed | Separate staff questions from client questions. Draft a consolidated request for Rajesh. | The CA decides what may be sent. Record actual delivery separately. Keep unresolved questions open. |
| CA reviews prepared work | Show evidence, changes and unresolved exceptions. Revise rejected work. | Record the CA's decision for the reviewed version. Approval does not authorise posting, filing, payment, delivery or billing. Each requires its own authority and evidence. |

## What a status must tell the CA

- **Needs you** lists pending plans, filing proposals, open file reviews and work submitted for review. A newly received file alone does not qualify.
- **Waiting** lists explicit missing document requests. Identify what is missing, who owes it and when to revisit it.
- **Received** means the document association was confirmed. **Processed** requires evidence that its intended processing was completed.
- **Done** lists completed work. Completion applies to a particular task and period with its expected result. A confirmed file or approved entry alone cannot close a month.

These are meanings for the same underlying work, not requirements for separate screens. The CA and Daa should get the same answer about what is saved, what remains open and who acts next.
