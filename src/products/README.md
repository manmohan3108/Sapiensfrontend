# Product experiences

The public Teaching AI preview lives at `/teaching`. Keep the stub out of the active experience registry until setup and storage are defined.

## Ownership and dependency rules

The app router composes products; it is not a product. Each product owns its
manifest, routes, entry page and onboarding content. Product modules must not
import one another. The registry and ExperiencePage are composition boundaries.

`src/platform/experiences` owns the setup API contract and request lifecycle. It
has no product-specific branches and imports no product modules. Existing shared
platform implementations remain in `src/app/core`, `contexts`, `components` and
shared pages during this incremental migration. Reuse them directly; do not create
parallel authentication, connection, chat, microphone or notification systems.
Move a legacy module into platform/shared only when necessary for a real change,
and update all callers in that change rather than introducing re-export layers.

Current dependency direction:

- App composition -> product registry/routes and shared platform.
- Product screens -> platform services and shared UI.
- Platform -> existing API/session helpers, never product screens or manifests.
- Backend product_experiences -> entity persistence and ownership boundary;
  cognitive engines never import product_experiences.

The legacy auth navigation adapter reads the registry's approved destinations;
no product-specific authentication implementation exists. Screens and onboarding
content are lazy-loaded. The existing homepage CSS stays eagerly loaded to
preserve the established cascade. No separate application builds or microfrontends
are needed for these offerings.

## Routes and current delivery

| Experience | Entry | Setup | Working screen |
| --- | --- | --- | --- |
| General | / | /setup/general | /workspace |
| Employee | /employee; /product remains compatible | /setup/employee | /employee/workspace |
| Companion | /memory | None | /memory/companion |
| Accounting & CA | /home?product=accounting | None | /accounting |

The existing Accounting & CA listing also opens a fictional practice at
`/accounting/demo`. General and each client's continuous Sapien chat share
the same monthly files. The period selector scopes sample questions and drafts.
General can prepare document requests for multiple clients. Review drafts under
Files → Client correspondence. Messages to Sapien stay separate from client replies.
The sample uses local rules for suggested questions and actions, with no live AI.
Its checklist, file extracts, correspondence and review
actions run entirely in tab session storage. Reset demo restores November
2026. Advancing the period creates fresh checklists and keeps earlier work
accessible. This preview never reads or updates the live register.
The demo clock drives follow-ups and suggested actions locally. Client service
changes apply to the next generated period. Monthly checklists carry forward
assignments, dates and custom requirements. Replacement evidence keeps earlier
versions and reopens work. A reviewer can return one-time corrections or approve
the submitted work summary. Approval and delivery are separate simulated actions.

The accounting directory uses the firm name for the Sapien. Client files,
deadlines, communication notes and review states belong to that Sapien's
owner-only register. The chat panel shares the firm's conversation. Summary
and follow-up actions insert an editable draft containing up to 20 register
entries and indicate omissions. The accountant chooses whether to submit it.

After authentication, /memory opens the owner's only Companion or creates a chat-only
Companion on an empty account. The header and directory use the owner's saved
Companions only. Selection rechecks that list before opening chat and never changes
the assigned product. A new Companion always starts in chat-only mode.
Bookmarks re-enter through /memory. In-app navigation retains the selected ID and
checks its saved product before displaying any conversation. The directory offers
a separate chat-only Companion with an optional name via POST /companion/start.
The optional WhatsApp number belongs to the signed-in account and is unverified.

Employee currently reuses the shared workspace; Memory reuses the existing
companion and voice functionality. They do not yet have dedicated operational
dashboards, company membership or clinical/caregiver features.

General and Memory display all registered setup steps together. One explicit
action saves the ordered step IDs and opens the selected product. Employee
embeds the same work-access checklist used at /employee/access. IT enters site,
actor and sample resource details using the shared connection form at the
recipient-bound /it/setup/:grantId route. The owner can invite an admin by exact
Sapiens username or handle setup personally. The link remains bound to that
account. Employee setup checks eligibility before selection and requires at
least one approved, connected tool to advance past Tools and finish setup.
For Employee, the experience response includes `employee_ready` from current
connections. Workspace entry checks it even after setup is complete. Losing
the last approved connection sends the owner to Work access and preserves progress.
When renewing access, the owner can choose a different IT admin. Approval
updates the renewal contact for that tool alone. Declining or letting the
invitation expire leaves the approved connection and its contact unchanged.

The registry maps product paths and builds setup and directory links.
The shared destination guard checks the verified Sapien's assignment before
opening Employee or Companion. Employee also requires approved work access.
The public /products directory takes Employee users to /home?product=employee
through the existing sign-in guard. The public story stays at /employee.
Product directories request /get-all-sapiens with a product ID and check the
returned scope before showing results. Creation fixes the product immediately.
Choose another Sapien or create a new one to use a different product. A setup
link for a different product opens its directory without changing the selection.
`/experience` resumes the assigned setup. `/experience?open=1` opens the saved
product destination or unfinished setup.
No saved profile means General and preserves legacy direct-workspace behavior.
Legacy /workspace links follow the selected Sapien's assigned product, including
unfinished setup and Employee readiness checks. /companion re-enters through
/memory to resolve the signed-in owner's Companion. API authorization remains separate.

Account, profile, Connections and Integrations remain shared. The Experience
navigation entry brings customers back after external provider authorization.
The initial tools step is a review/skip checkpoint, not an integration-health test.
Saved setup steps describe navigation acknowledgements, not medical consent,
communication authority, account authorization or capability readiness.

## State and contracts

Session and selected Sapien remain in existing shared state. The experience hook
loads per Sapien; requests are aborted on unmount/switch, response IDs checked,
and writes serialized. Only acknowledged server responses update progress.
Errors and revision conflicts require reload; uncertain writes are never replayed.
The backend preserves prior progress and accepts updates only for the assigned
product. An assignment conflict returns HTTP 409.

The backend catalog owns allowed IDs, versions and ordered steps. Frontend step IDs
must match it. Unknown products or versions show an error, never silently become
General or complete. Only absence of an existing profile preserves legacy behavior.

## Adding a product

1. Add its manifest, lazy content and routes in its own folder; register them at
   the product composition boundary. Include its default destination in the manifest.
2. Add its backend catalog entry and matching version/step IDs. Do not branch in
   engines or copy shared services. Use ordinary existing instruction/document
   APIs when a user explicitly submits task context.
3. Give new product-specific drafts a typed contract when needed. Keep drafts
   separate from submitted tasks; labels or persisted setup data do not reach
   reasoning automatically. Preserve original briefing text and submission state.
4. Decide how older progress upgrades before incrementing a setup version. Keep
   old URLs redirectable and retain memories/connections across experience changes.
5. Add scoped theme variations using shared tokens and accessible shared controls.
   Only add a shared abstraction after actual reuse establishes its contract.

## Next product work

Employee: resource selection and real permission/readiness evidence, then product
briefing and first-task submission through existing domain services. Company-wide
installation versus individual accounts needs provider-specific verification.

Memory: voice-first introduction, personal-memory controls and explicit caregiver
permissions/consent before dementia-specific positioning. Product selection alone
must never enable sharing or change recording behavior.

Shared: progressively simplify the two tool-navigation surfaces without duplicating
connection setup, then compose product dashboards from verified shared capabilities.

## Rollout and manual review

Backend first: the new experience API and its VM-generated migration must exist
before this frontend is deployed. Backend architecture and rollout details are in
`my-memory-keeper/product_experiences/README.md`. No infra-builder change is required.

Manually check entry -> sign-in -> create/select -> setup -> shared tools -> resume;
profile-save recovery; all three products and blocked reassignment; reload/another device;
two-tab conflicts; denied access and unavailable backend; mobile/desktop, both
themes and keyboard focus. Confirm existing General, admin and direct links still
work. Do not treat source review as browser or corporate integration verification.
