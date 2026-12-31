# Product experiences

The public Teaching AI preview lives at `/teaching`. Keep the stub out of the active experience registry until setup and storage are defined.

## Companion notifications

The directory and Home Screen badge share the signed-in account's unread
counts from `/api/companion/unread`. Only viewing the bottom of a visible
conversation acknowledges its displayed position. Counts refresh on return
to the app, on a read or push, and once a minute while visible.

Open Companion from the iPhone Home Screen. The home page offers notifications
and the unread badge together. A tap requests permission. Choosing **No thanks**
or turning notifications off hides the offer for this account on this device.
Use **My profile** to change that choice. Existing push subscriptions carry over.
The old badge-only preference does not grant push consent. With permission and
an opt-in, Companion restores registration on opening, returning to the app or
reconnecting. Sign-out disconnects the device and retains the account preference.
The notification-only worker at
`/companion-sw.js` uses scope `/companion/` and does not cache pages. Each push
shows a generic notification and updates the badge on supported devices.
Reads elsewhere update a closed device the next time a visible push arrives
or the app opens. Turning off notifications or signing out removes the subscription.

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
| Companion | /companion | None | /companion/chat or /companion/groups/:groupId |
| Accounting & CA | /home?product=accounting | None | /accounting |

The accounting directory uses the firm name for the Sapien. Client files,
deadlines, communication notes and review states belong to that Sapien's
owner-only register. General and individual clients use separate server-bound
conversations, linked through the register. Earlier firm conversations remain read-only under Firm tools, with
20 chats per page. The selected work month follows navigation across General,
clients and register views. Uploads remain visible across work months.
Add client, Edit details and Review client open the same profile form.
Only a name is required. Chat can propose changes for explicit review.
Saving a profile leaves manual work and the selected period unchanged.
Switching to a duplicate client requires confirmation before discarding edits.

ChatWindow submits the selected scope and optional work month. The server
supplies counts for up to 100 clients and 20 detailed open items. The latest
matching reply can offer up to three suggested actions or editable questions.
ChatSuggestions only opens locally registered controls. Without suggestions,
the product supplies starters. Unsent drafts, quotes and attachments are
separate per scope and period. Switching chats leaves sends and receipt checks
running in the signed-in session. Acceptance clears the matching draft. A
rejection leaves it available to correct. An uncertain send keeps its request
ID for a manual retry. Client selection sets the default subject. The firm's
Sapien can recall relevant facts across its conversations and compare authorised
register records and retained files. The latest reply's
suggestions expire on refresh when the firm-wide register revision changes.
Client actions name their target and carry its ID. Comparisons can open the
other client's Files or Work. Forms stay with the selected client. Summary
and follow-up actions insert an editable draft containing up to 20 register
entries and indicate omissions. The accountant chooses whether to submit it.

The standalone web app starts at /companion and uses the /companion scope.
Old /memory bookmarks and invitations redirect to the corresponding screens.
Share /companion for installation. Only send invitation links to intended guests.

/companion and /companion/register reuse the account forms. After authentication,
/companion/open resolves one companion directly, opens /companion/home for several, or
starts creation for a new user. /companion/profile shares the account profile and
returns to chat or the chooser. Older /home?product=memory links redirect to
the standalone chooser. Invitation links retain the preview step.

Companions start active. The directory combines owned and joined Companions.
Share opens membership management for the same Sapien. Only the owner can
issue and cancel invitations. A link to /companion/groups carries the one-use
code in the fragment through sign-in. A manually entered code goes through
the same preview before the recipient confirms joining. Participants
share history, files and memories. Only owners have activity controls. An
older group without an account owner can enable normal background activity
from Members. The optional WhatsApp number stays with the signed-in account.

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
/companion/open to resolve the signed-in owner's Companion. API authorization remains separate.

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
