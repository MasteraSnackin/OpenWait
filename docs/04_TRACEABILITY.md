# OpenWait — MVP Traceability and Build Plan

This matrix separates what the browser demonstrator proves from what must exist before a real-patient MVP pilot.

## 1. Requirement traceability

| Requirement | Product outcome | Prototype evidence | Demo evidence | Production gap | Priority |
|---|---|---|---|---|---|
| FR-ID-01 | Separate patient and staff authority | Demo roles are enforced on server commands; the visual switch supplies the selected demo role | Both demo viewpoints | Approved eMed identity, patient linking, staff MFA and service scope | P0 |
| FR-CASE-01 | Durable case and history | D1-backed synthetic case stores operational state, fictional assignment, evidence gate/decline/compact observation, medication check, callback/reschedule request and its closed acknowledgement outcome, and access preferences; append-only command events survive refresh | Reset persistence and the durable/local split are disclosed | Full clinical-case persistence, governed retention, recovery and authorised cross-device retrieval | P0 |
| FR-STATE-01 | Safe authoritative transitions | Server reducer, command permissions, idempotency and version checks; clinical workflow remains separate | Check-in, delay and review route | Governed production policy and full clinical-state persistence | P0 |
| FR-CONC-01 | Conflicting staff actions are rejected | Conditional version update returns the latest case after a stale command | A stale action can be demonstrated with two tabs | Multi-case claiming, operational conflict policy and real-D1 load evidence | P0 |
| FR-WR-01 | Patient understands current state | Visible route, responsible service, server timestamps and no numerical position; patient polls every 15 seconds and refreshes on focus/tab return | Executive demo opening and live-status panel | Capacity-backed state, real service ownership and approved after-close notification delivery | P0 |
| FR-WR-02, FR-WR-03 | Continuity and contact preference | Persisted usual-team/first-appropriate and phone/video preferences, locked after check-in; staff can apply one closed fictional clinician assignment visible in both views | Patient preference and clinician assignment sequence | Real workforce roster, capability matching, continuity fulfilment policy and appointment-platform integration | P0 |
| FR-WR-04, FR-WR-05 | Check-in and honest delay | Server-owned checked-in/delayed states and synthetic bounded window; no queue number; permissioned page alert works only while the page remains open | Executive and full delay demo | Approved notification channel, consent, retry/delivery state, operational SLA and live source | P0 |
| FR-WR-06, FR-WR-07 | Appointment readiness and support request | Explicit local camera-and-microphone or microphone-only check; durable callback/another-time request with broad time preference; clinician can persist one of three closed ownership/disposition acknowledgements without claiming fulfilment | Device check and appointment-support acknowledgement | Real consultation endpoint, callback delivery, booking, rescheduling integration and confirmed fulfilment | P0 |
| FR-HR-01 | Always-available human route | Persistent closed reason covers changed symptoms, unsuitable check, help, contradiction, timeframe, repeat problem, access/vulnerability, complexity/unsupported pathway and safety stop; acknowledgement and audit preserve urgency | “Something has changed” and safety-stop routes | Automatic governed trigger detection, real staff task, acknowledgement owner and out-of-browser alert | P0 |
| FR-EV-01, FR-EV-02 | One bounded, trustworthy evidence item | Durable demo-approved evidence gate, closed decline, typed compact observation and medication/adherence check; no bytes, video or landmarks are stored | Full evidence and decline routes | Clinically governed catalogue, policy/rule versions, expiry and approved live evidence types | P0 |
| FR-EV-03 | Low-risk pilot evidence | Manual/confirmed reading exists | Can be shown as alternative | Disable face and camera modules in live pilot; configure approved questionnaire/readings | P0 |
| FR-SAF-01 | Unsafe task stops before capture | Four-question gate stops capture, creates no observation and persists a human-review reason; server rejects evidence receipt when stored urgency is urgent | Safety-stop and urgent-fixture demos | Clinically approved policy, durable detailed safety response, safety case and monitoring | P0 |
| FR-Q-01 | Clinician sees owned exceptions | One synthetic case combines status, fictional assignment, evidence choice, medication context, callback/reschedule and access requests with safety precedence; appointment-support acknowledgement records handling ownership only | Clinician demo | Multi-case queue, real assignment/authorisation, ageing, fulfilment state and live concurrency evidence | P0 |
| FR-CLIN-01, FR-CLIN-02 | Human controls consequential actions | Start and acknowledgement are explicit server-case actions; **Close demo review** completes only the synthetic operational journey and stores no contact or clinical outcome; message approval remains browser-session workflow state | Full GP route | Server authorisation, structured outcome, amendment reason and transaction rules | P0 |
| FR-MSG-01 | Bounded two-way follow-up | Browser-session read-only message, approval and patient acknowledgement or barrier response | Final demo act | Approved template store, delivery, content controls and staff-visible failure | P0 |
| FR-ACC-01 | Access needs enter the same case | Durable completion-support, interpreter, display-format and preferred verification-channel requests; large-text and simplified-spacing demo modes | Access-preference card | NHS App, telephone and reception intake, assisted fulfilment, interpreter booking, proxy/carer identity, telephone/SMS verification, user research and WCAG 2.2 AA assurance | P0 |
| FR-NOT-01 | Material changes reach patient | Fifteen-second polling, focus/visibility refresh and optional page-level browser alert while the page remains open | Delay shown after polling/refocus | Approved SMS, email, push or other channel, consent, retry, delivery state and after-close/background behaviour | P0 |
| FR-INT-01, FR-INT-02 | Existing workflow remains source of truth | No integration | Truth boundary discloses absence | Confirm eMed/Rapid Health/EHR interface, import, write-back and reconciliation | P0 |
| FR-AUD-01 | Every action can be reconstructed | Append-only operational events reconstruct supported server-case commands, including appointment-support acknowledgement and demo completion, with actor, payload, before/after snapshots, version and timestamp; browser-session synthesis, message approval and response actions are not included | Presenter can point to persistent versioned state | Complete clinical events, governed access, retention, search and correlation | P0 |
| FR-MET-01 | Measure the journey without invented values | Clinician-only single-case endpoint and view derive current-run timings, delay, event counts and continuity assignment; unsupported repeat-contact, routing, workload, safety and equality measures are `null` with reasons | Whole-journey panel and limits disclosure | Governed cohort pipeline, linked contacts, verified outcomes, workforce data and equality dimensions | P0 |
| FR-OPS-01 | Operational failures are visible | No production operations surface | Recovery script explains local failures | Stuck-case, notification and write-back monitoring without clinical data in logs | P0 |
| FR-AI-01, FR-AI-02 | AI limited to narrative | Strict headline/uncertainty schema; identifiers/name/notes removed | Clinician evidence card | Production input allowlist, governance, model/prompt versions and approved data contract | P1 |
| FR-AI-03, FR-AI-04 | AI failure remains safe and reviewable | Invalid/failing synthesis cannot enable approval or substitute a case | Recovery script | Non-AI clinical completion route, monitoring and retained accept/edit/reject record | P1 |
| Accessibility/security/resilience | Safe use across users and failures | Semantic HTML, selectable access/display preferences and selected keyboard/privacy tests | Demonstration can use no-camera and large-text paths | Full WCAG audit, disabled and digitally excluded user research, threat model, penetration, restore and outage tests | P0 |

## 2. Delivery epics

### Epic A — Identity and service boundary

- Confirm first eMed pathway and clinical/operational owner.
- Integrate approved patient and workforce identity.
- Implement patient, clinician, operations, safety and audit roles.
- Bind every case and command to service, actor and permissions.

**Exit:** a patient cannot access another case; a patient cannot call staff commands; staff see only the authorised service.

### Epic B — Case, state and audit platform

- Create durable case, preference, evidence, review, decision, message and event tables.
- Move authoritative state and time from React into server commands.
- Add idempotency, optimistic concurrency and append-only audit.
- Add search, correlation and safe operational logging.

**Exit:** refresh preserves the case; repeated or stale commands cannot duplicate or overwrite work; the full journey is reconstructable.

### Epic C — Patient active waiting room

- Connect the existing design to server state.
- Source responsible service and indicative window from the approved operational service.
- Persist continuity/contact choices and enforce lock rules.
- Implement check-in, human review, decline/help and accessible alternatives.

**Exit:** a real test patient can complete the non-emergency waiting journey on supported mobile and assistive technology.

### Epic D — Clinician queue and control

- Build an authorised multi-case queue with safety precedence, assignment and ageing.
- Implement delay, start, disposition, message approval and closure commands.
- Handle concurrent clinicians and stale views explicitly.
- Expose failed notifications and integrations without clinical data in logs.

**Exit:** a clinician can safely own, review, communicate and close a pilot case, with every action audited.

### Epic E — Evidence catalogue and deterministic safety

- Define the initial approved questionnaire and supported manual readings.
- Store catalogue, policy and template versions.
- Bind clinical rules to server-retrieved case data.
- Disable face and camera modules for live pilot; retain them only in synthetic evaluation.

**Exit:** one approved evidence request can be completed, declined or stopped safely; clinical output is reproducible from stored inputs and rule version.

### Epic F — Notification and eMed integration

- Confirm the source of patient, appointment/invitation, assignment and record state.
- Use an outbox for notification and integration effects.
- Implement one approved patient notification channel and in-app fallback.
- Import the minimum context and write back one approved outcome with reconciliation.

**Exit:** failures are visible and retryable, no duplicate messages or record entries occur, and both systems reconcile.

### Epic G — Optional OpenAI narrative

- Retain deterministic ownership of clinical fields.
- Define the minimum structured input allowlist and strict output schema.
- Version model configuration, prompt and schema.
- Capture clinician accept/edit/reject and safe failure metrics.
- Keep the non-AI review path fully functional.

**Exit:** enabling or disabling AI cannot change urgency, queue state, permitted action or ability to complete care safely.

### Epic H — Assurance and pilot operations

- Complete intended-purpose and regulatory boundary assessment.
- Produce DCB0129 artefacts and support the deployer’s DCB0160 case.
- Complete DPIA, data roles, DSP Toolkit/API assurance and contracts.
- Test accessibility, usability, security, resilience, restore and incident response.
- Define monitoring, service hours, fallback, stopping rules and kill switches.

**Exit:** named clinical, operational, information-governance, security and product owners approve a limited real-patient pilot.

## 3. Critical path

```mermaid
flowchart LR
  A[Confirm pathway and owners] --> B[Identity and integration discovery]
  A --> C[Intended purpose and clinical hazards]
  B --> D[Server-owned case and audit]
  C --> D
  D --> E[Patient waiting room]
  D --> F[Clinician queue]
  E --> G[Notifications and write-back]
  F --> G
  G --> H[Clinical simulation and assurance]
  H --> I[Limited pilot]
  I --> J[Optional AI and evidence extensions]
```

AI and camera work is deliberately outside the critical path. The core MVP must first prove persistence, communication, human ownership and safe integration.

## 4. Definition of done

### Demonstrator complete

- Synthetic patient and clinician journeys run in one browser.
- Bounded case state persists through refresh and every accepted waiting-room command is audited.
- Patient and clinician demo commands are permission-checked, idempotent and version-checked on the server.
- Waiting and clinical state remain separate.
- Evidence gating, compact observation, decline, medication context, human review, fictional assignment, appointment/access requests, acknowledgement as ownership/disposition only, delay and explicit **Close demo review** completion can be shown; demo completion stores no contact or clinical outcome.
- The patient view polls and can issue page-level alerts while open; appointment devices can be tested locally without recording or upload.
- The clinician can inspect honest single-case operational measures and the reasons unavailable measures remain `null`.
- Twenty strict fictional fixtures exercise the expanded contract, including appointment-support acknowledgement and urgent evidence blocking.
- Safety and AI boundaries are visible and tested.

### MVP pilot ready

- Every P0 gap in the matrix is closed.
- Real identities and roles are enforced.
- Case, audit, notifications and integration are durable and monitored.
- The intended purpose, safety case, DPIA, data contract and regulatory position are approved.
- Accessibility, clinical simulation, security and resilience evidence pass agreed gates.
- A staffed service, support model, fallback and stopping rule are in place.

The current repository meets the expanded synthetic-demonstrator definition only. It is not a real-patient MVP: approved eMed identity, NHS App/telephone/reception intake, live queue and workforce ownership, production notifications, callback/reschedule fulfilment, telephony and booking, interpreter/carer fulfilment, stored contact and clinical outcomes, record integration, complete clinical-workflow persistence, cohort analytics, clinical validation and assurance remain open.
