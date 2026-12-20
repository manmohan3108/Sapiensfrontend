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
| General | / | /setup/general | /workspace; /companion remains available |
| Employee | /employee; /product remains compatible | /setup/employee | /employee/workspace |
| Memory companion | /memory | /setup/memory | /memory/companion |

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

The public /products directory takes Employee users to /home?product=employee
through the existing sign-in guard. The public story stays at /employee.
Other products keep their entry paths. The signed-in /experience selector manages a specific Sapien. A direct
setup link keeps its product through initial selection or the picker directory link.
Switching an already selected Sapien opens the new individual's saved experience.

Entry links carry a bounded product query through registration/login to /home.
Choose or create a Sapien, then explicitly choose the experience in setup.
`/experience` resumes the saved active setup and offers switching;
`/experience?open=1` opens the saved product destination or unfinished setup.
No saved profile means General and preserves legacy direct-workspace behavior.
Direct legacy links continue to work; a product route is not a permission boundary.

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
The backend persists active product plus progress for every chosen product, so
switching does not erase earlier onboarding. No local-storage-only completion flag.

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
profile-save recovery; all three products and switching; reload/another device;
two-tab conflicts; denied access and unavailable backend; mobile/desktop, both
themes and keyboard focus. Confirm existing General, admin and direct links still
work. Do not treat source review as browser or corporate integration verification.