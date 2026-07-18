# OpenWait — Product Specification

**Version:** 0.3  
**Status:** Operational demonstrator implemented; draft for discovery and clinical-safety review  
**Date:** 18 July 2026  
**Scope:** Invitation-only active waiting room for a single eMed-managed, non-emergency remote follow-up pathway

## 1. Product summary

OpenWait is an active waiting room between a patient’s care request and human clinical review. It replaces an opaque wait with a shared operational state, asks for no more than one approved item of supporting evidence, and gives the clinician a concise, auditable case.

It is an operational and evidence-presentation product. It is not a general GP front door, an emergency service, a diagnostic system or an autonomous triage tool.

The repository implements a single-case, synthetic local demonstrator of this concept. It demonstrates selected parts of the proposed flow; it does not mean that every proposal in the product pack is production-complete.

## 2. Problem

Remote care can create three linked failures:

1. The patient cannot tell whether the request was received, who owns it or what happens next.
2. Waiting time is wasted even when one small, safe piece of information could make the eventual review more useful.
3. The clinician receives an incomplete case, then spends review time finding context, confirming provenance or making another contact.

The product should improve transparency and case completeness without creating false reassurance, additional clinical risk or a misleading promise about queue position.

### 2.1 Current eMed/GP at Hand baseline, verified 18 July 2026

- eMed says GP at Hand is a digital-first NHS practice serving more than 100,000 registered patients, with telephone, video and in-person care. [eMed UK](https://www.emed.com/uk) and [GP at Hand](https://www.gpathand.nhs.uk/).
- The published booking flow uses Rapid Health Smart Triage. Structured information may lead directly to an offered appointment; requests needing review or lacking availability pass to the clinical team, and the patient receives an email receipt. [GP at Hand appointment FAQs](https://www.gpathand.nhs.uk/ufaq-category/appointments/).
- Most digital appointments currently start by telephone; selected appointment types start by video, and a link is sent by text at appointment time. [GP at Hand welcome guide](https://www.gpathand.nhs.uk/welcome-to-gp-at-hand/).
- When a clinician is late, the current public instruction is to wait for the call. This is the specific experience the active waiting room can improve, but no public source confirms that eMed exposes live queue position, ETA, delay-notification or continuity APIs.
- NHS England’s current care-navigation guidance is needs-based rather than first-come, first-served, and balances urgency, timeframe, professional type, mode, circumstances and continuity. This supports a service window and status rather than a numerical queue position. [NHS England care-navigation guidance](https://www.england.nhs.uk/long-read/how-to-improve-care-navigation-in-general-practice-2/).
- For general-practice online consultations submitted during core hours, NHS England expects an appropriate same-day response explaining how the request will be handled; this is not a promise of same-day treatment. [NHS England online-consultation requirements](https://www.england.nhs.uk/long-read/online-consultations-frequently-asked-questions/).

The public material does not identify eMed’s underlying GP record system, Rapid Health API terms or an available integration contract. Product discovery must verify those details rather than treating them as available.

## 3. Intended purpose

### Draft intended-purpose statement

OpenWait is intended to support operational coordination and human review in an existing remote-care pathway by displaying case status, collecting approved patient-provided information, and presenting that information to authorised clinical staff. It is not intended to diagnose, determine emergency severity, prescribe, recommend treatment, change medication, replace professional judgement or provide a guaranteed appointment time.

This statement is provisional. Adding camera-derived functional measurement, automated clinical disposition or patient-specific recommendations may change the regulatory position and requires separate assessment.

## 4. Product principles

1. **A person remains accountable.** Every clinical decision and patient-facing clinical message has an identified human owner.
2. **Operational state is not clinical state.** Check-in, delay, continuity preference and human-review requests cannot assign urgency.
3. **One useful signal, not a new assessment burden.** Only one bounded evidence request is active at a time.
4. **No false precision.** Show a service window and state, never an ordinal queue position or ungrounded countdown.
5. **Evidence retains provenance.** Source, time, confirmation, unit and algorithm/template version travel with the observation.
6. **AI is optional and constrained.** It may improve narrative clarity but cannot own disposition, treatment or case state.
7. **Failure remains safe and visible.** AI, notification and integration failures cannot silently change care or hide the case.
8. **Access is not camera-dependent.** Every live pathway has a non-camera and assisted alternative.

## 5. Personas and permissions

| Persona | Needs | Permitted actions |
|---|---|---|
| Patient | Know that the request is held, what is due, who is responsible and how to get human help | View own case, set permitted preferences, check in, submit or decline requested evidence, request human review, acknowledge approved messages, report a barrier |
| Clinician | See a complete, prioritised and trustworthy case | View authorised cases, claim/assign, start contact, review evidence, apply approved clinical policy, approve a message, record outcome, close case |
| Care operations | Keep the service moving without making clinical decisions | View operational state, assignment, delivery failures and overdue cases; send approved operational delay notices; escalate to a clinician |
| Clinical safety owner | Govern rules, hazards and change | Approve clinical rules and messages, review incidents, sign release safety documentation |
| Support/auditor | Reconstruct events with minimum necessary data | Search by authorised case reference and read immutable events; no clinical decision authority |

No user may switch roles from the interface. Patient and staff experiences require separate authorisation even if they use the same design system.

## 6. Eligibility for the first pilot

### Included

- Adults already enrolled in the selected eMed pathway.
- A scheduled or explicitly invited non-emergency follow-up.
- Patient able to use the app or an agreed assisted route.
- A staffed clinical service with a defined response-window policy.

### Excluded until separately designed

- Emergency or urgent-care demand.
- New undifferentiated symptoms presented as a general consultation request.
- Minors, proxy access and safeguarding workflows.
- Patients who require an interpreter unless the service can provide and represent that support accurately.
- A pathway with no staffed owner during the displayed service window.

## 7. Primary user journeys

### 7.1 Patient journey

1. Enter from the existing eMed session or invitation.
2. See request reference, responsible service, current state and indicative response window.
3. Choose usual team or first appropriate clinician and phone or video, where the pathway allows these choices.
4. Test the local camera and microphone for video, or microphone for phone, without joining an appointment.
5. Record bounded communication, access and verification preferences, or request a callback or another appointment time.
6. Review the one requested evidence item, why it is useful and what remains unknown.
7. Complete, decline or request help with that evidence, and optionally record the separate medication check.
8. Check in during the permitted period.
9. Use “Something has changed” at any point to request human review from a closed set of reasons.
10. Receive visible acknowledgement, material delay changes and clinician-ready state.
11. Receive a clinician-approved message; acknowledge it or report a barrier.
12. See completion and how to seek further help.

In the current demonstrator, the patient page refreshes the case every 15 seconds and when focus or tab visibility returns. With permission, it can show a page-level browser notification when a newer case version arrives while the patient tab is hidden. This works only while the page remains open and is not SMS, email, push delivery or a service worker.

### 7.2 Clinician journey

1. Open an authenticated work queue limited to authorised patients and service.
2. See safety exceptions first, followed by human-review requests, overdue cases and ready evidence.
3. Inspect continuity/contact preference, access and appointment requests, medication check, wait state, evidence completeness and provenance.
4. Claim the case or accept an assignment using version control.
5. Inspect current single-case journey measures and the explicit reasons that unavailable measures are `null`.
6. Send an approved operational delay notice when necessary.
7. Start contact, which changes operational state but not clinical urgency.
8. Review raw evidence and any deterministic clinical-policy output.
9. Review or ignore optional AI-drafted narrative.
10. Record a structured outcome and approve the permitted patient message.
11. Confirm record write-back or route a failed integration for retry.
12. Explicitly close the case.

The current demonstrator limits assignment to two named fictional clinicians. This proves the command and continuity comparison only; it does not match real staff by capacity, skill, role, location, language or availability. A clinician may also acknowledge a callback or reschedule request using one of three closed outcomes: accepted for manual follow-up, patient contact needed before disposition, or cannot accommodate. This records ownership/disposition only; it does not place a call, create or change an appointment, or confirm fulfilment. **Close demo review** completes the synthetic operational journey without storing a contact or clinical outcome.

### 7.3 Safety-exception journey

1. Before an evidence task starts, the patient sees approved stop conditions.
2. A positive safety response stops the task and stores no derived measurement.
3. The current synthetic route persists a human-review request with the closed reason `safety-concern`; AI is not called for disposition.
4. The patient sees that the task stopped and is told how to use the normal urgent or emergency route if required.
5. The clinician sees the persisted human-review request and no compact movement observation. The detailed stop response and safety card remain browser-session demonstrator state.
6. Only authorised clinical staff can acknowledge and resolve the exception.

## 8. State model

Operational, evidence, human-review and clinical state are separate fields. A case can be checked in while evidence is outstanding, or delayed while retaining an unchanged clinical disposition.

```mermaid
stateDiagram-v2
  [*] --> Booked
  Booked --> CheckedIn: patient checks in
  Booked --> ClinicianReviewing: clinician starts requested contact
  CheckedIn --> Delayed: approved delay notice
  CheckedIn --> ClinicianReviewing: clinician starts review
  Delayed --> ClinicianReviewing: clinician starts review
  ClinicianReviewing --> Complete: clinician closes case
  Booked --> Cancelled: authorised cancellation
  CheckedIn --> Cancelled: authorised cancellation
```

### 8.1 Operational states

| State | Meaning | Authorised transition owner |
|---|---|---|
| `booked` | The request exists and has a responsible service | Server/integration |
| `checked_in` | The patient has confirmed availability through the selected route | Patient |
| `delayed` | The service has sent an approved material-delay update | Clinician or operations |
| `clinician_reviewing` | An authorised clinician has taken responsibility for active review/contact | Clinician |
| `complete` | Required clinical and record actions are complete | Clinician |
| `cancelled` | The request ended without the normal completion route | Authorised staff/system with reason |

### 8.2 Human-review states

`none → requested → acknowledged → resolved`

- The patient may create or update a request while the case is open.
- A request records one closed reason, patient-facing confirmation and server time.
- A request cannot alter clinical urgency or call an AI service.
- Acknowledgement means a named staff member has accepted responsibility; it does not mean the issue is clinically resolved.

### 8.3 Evidence states

`not_requested → requested → received | declined | unsuitable | failed`

- Only one evidence request may be `requested` at a time.
- The catalogue entry defines purpose, eligibility, instructions, stop conditions, provenance and expiry.
- A new request requires the prior one to reach a terminal state.

### 8.4 Clinical state

Clinical disposition is server-owned and separate from the operational state. Values and transitions must be defined by the clinical owner. For the pilot, any automated output must come only from versioned deterministic rules operating on server-bound inputs. AI cannot create, change or remove it.

### 8.5 Current demonstrator persistence boundary

The synthetic server case durably stores bounded waiting-room fields: operational status, continuity/contact preferences, human-review reason and state, closed fictional clinician assignment, evidence gate and decline, one compact typed observation, medication check, callback/reschedule request and its closed acknowledgement outcome, access/interpreter/format/verification preferences, timestamps and append-only command events. Rich camera metrics, detailed safety responses, narrative synthesis, message approval and other clinical-workflow detail remain in the current browser session. A device-display image may be submitted transiently to the transcription route, and to OpenAI when configured, but is not added to the synthetic case; only a patient-confirmed compact observation may be stored. **Close demo review** sets the synthetic operational state to complete but stores no contact or clinical outcome. No demonstrator field is written to an eMed or NHS clinical record.

## 9. Functional requirements

### 9.1 Identity, case and state

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-ID-01 | Authenticate patients and staff and enforce roles | Unauthenticated requests expose no case data. Patient credentials cannot call staff commands. Only authorised clinicians can start, approve or close. Every write records the authenticated actor. |
| FR-CASE-01 | Create a durable case linked to patient, service and invitation/appointment | Refresh and another authorised device reconstruct the same case and event history. Authoritative timestamps are server-generated UTC values. |
| FR-STATE-01 | Enforce server-owned transitions | Invalid transitions return a conflict without mutation. Replayed idempotency keys create one event. The client cannot directly set authoritative state. |
| FR-CONC-01 | Prevent conflicting staff actions | Every command checks the current case version. A stale close, assignment or approval is rejected and the latest state returned. |

### 9.2 Patient waiting room

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-WR-01 | Show understandable status | The patient sees responsible service, current state, bounded window, requested evidence and contact route. No ordinal queue position appears. |
| FR-WR-02 | Capture continuity preference | Staff see the saved value. Copy states that it is not guaranteed. Changes after the configured lock point are rejected and audited. |
| FR-WR-03 | Capture phone/video preference | The selected route is persisted and shown to staff. Unsupported choices are not offered. |
| FR-WR-04 | Support check-in | Check-in is permitted only within the configured period. Repeat submission is idempotent. Staff see the server time and route. |
| FR-WR-05 | Represent delays honestly | A delay update contains a reason code, new window and actor. It sends at most one notification for that event and never changes clinical priority. |
| FR-WR-06 | Check appointment-device readiness locally | Video checks camera and microphone; phone checks microphone. Copy states that no appointment is joined or changed and no image, sound or device result is uploaded or saved. |
| FR-WR-07 | Capture and acknowledge a callback or reschedule request | A closed request kind and broad time preference are saved and shown to staff. An authorised clinician may record one closed ownership/disposition outcome and acknowledgement time. Neither the request nor its acknowledgement places a call, creates or changes an appointment, or confirms fulfilment. |
| FR-ACC-01 | Capture bounded access and communication preferences | Support mode, interpreter request, accessible format and verification-channel preference are saved and shown to staff. The UI does not claim that support, an interpreter, carer identity or verification has been fulfilled. |
| FR-HR-01 | Keep a human-review route available | One of nine closed reasons creates one staff-visible request and audit event. It cannot assign urgency. The patient receives confirmation and the approved emergency boundary. |

The demonstrator’s closed human-review reasons are: symptoms changed; the requested check is unsuitable; help with the check; unclear or contradictory information; concern about the timeframe; a repeat problem; access or vulnerability support; a complex or unsupported pathway; and a safety check that told the patient to stop.

### 9.3 Evidence

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-EV-01 | Request one bounded item from a versioned catalogue | Each request stores type, version, purpose, requesting actor and due state. The patient can complete, decline or request help. |
| FR-EV-02 | Preserve provenance and confirmation | Staff see source, capture time, confirmation time, unit, record kind and algorithm/template version. Unconfirmed values cannot enter the clinical record. |
| FR-EV-03 | Start with low-risk evidence | The pilot supports a closed self-report and manually entered or patient-confirmed home reading. Camera-derived function and face context are disabled in live care. |
| FR-EV-04 | Persist only a compact bounded observation | A received item passes the governed evidence gate and stores a typed compact observation rather than image, video or landmark data. A closed decline reason stores no observation. Externally urgent state blocks receipt without mutation. |
| FR-MED-01 | Record a bounded medication check separately | Closed adherence and concern values are saved with server time and shown to the clinician. They cannot change urgency or medication. |
| FR-SAF-01 | Stop unsuitable tasks before measurement | An approved positive stop response prevents capture, stores no derived result and creates only the route defined by clinical policy. |

### 9.4 Clinician and operations

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-Q-01 | Provide an owned work queue | Staff see only permitted cases. Safety exceptions precede human-review requests, overdue cases and routine evidence. Claim/version control prevents silent simultaneous disposition. |
| FR-Q-02 | Assign an authorised clinician | Assignment is version-checked, auditable and limited to the staff directory supplied by the workforce service. The demonstrator substitutes two fictional closed values and does no capability matching. |
| FR-CLIN-01 | Keep consequential actions human-controlled | Delay, start, message approval, disposition and closure are authorised server commands. Closure requires structured outcome and reason. |
| FR-CLIN-02 | Protect clinical state | Patient and operational commands cannot alter it. Any clinician amendment records permission, reason and prior value. |
| FR-MSG-01 | Deliver a bounded approved message | Only approved templates or permitted clinician-authored content are sent. Lock-screen/SMS copy excludes sensitive detail. Delivery, failure, retry and acknowledgement are visible. |
| FR-OPS-01 | Make failures operationally visible | Staff can find stuck cases, overdue waits, failed notifications and failed write-backs without placing clinical content in application logs. |

### 9.5 Integration and audit

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-NOT-01 | Use one approved notification channel plus in-app fallback | Material events create no more than one delivery attempt chain. Failure is visible and retry is idempotent. Consent and channel rules are respected. The current page-level browser alert is demonstrator feedback, not this production channel. |
| FR-INT-01 | Import the selected pathway context | The case is bound to the correct patient and appointment/invitation using the integration explicitly approved by eMed. Mismatches fail closed. |
| FR-INT-02 | Write one outcome back | The clinician-approved outcome or document is written once. Failure remains visible, retryable and reconcilable. |
| FR-AUD-01 | Retain append-only events | Every event includes case, actor, role, server time, action, prior/new state, reason, rules/template version and correlation ID. Ordinary users cannot alter history. |

### 9.6 AI

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-AI-01 | Limit AI to optional narrative fields | A strict schema permits only approved narrative fields. Deterministic fields are server-owned and cannot be overridden by model output. |
| FR-AI-02 | Minimise model inputs | Direct identifiers and unsupported free text are removed. The allowlist, prompt, schema and model configuration are versioned. |
| FR-AI-03 | Fail without blocking care | Model timeout or invalid output leaves raw evidence and the approved non-AI clinician workflow available. No unrelated or cached patient content is substituted. |
| FR-AI-04 | Preserve review evidence | Stored output records model, prompt/schema version, time, input reference and clinician accept/edit/reject action without putting raw health content in general logs. |

### 9.7 Journey measurement

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-MET-01 | Derive whole-journey measures from authoritative events | The clinician can inspect current single-case operational timings, declared delay and assignment/continuity values. A measure without the required event or service dataset returns `null` with a plain reason; it is never inferred from the screen. Population, equality, safety and workload reporting require governed cohort data. |

## 10. Initial evidence catalogue

| Evidence type | Pilot status | Rules |
|---|---|---|
| Closed patient self-report | Included | Approved questions and options only; free text is displayed to a person but cannot drive automated disposition. |
| Manual home reading | Included | Supported measurement and unit catalogue; patient confirms against the device; no automatic interpretation without an approved rule. |
| Device-display image transcription | Controlled extension | The image must be validated, processed under the agreed data contract and discarded according to retention policy. Every value and unit requires patient confirmation. |
| Camera chair-stand estimate | Evaluation only | Requires intended-purpose decision, clinical validation, device/browser validation, accessibility route, bias analysis and regulatory assessment. |
| Face landmarks or expression context | Excluded | Not required for the core value and creates disproportionate privacy, trust and clinical-interpretation risk. |

## 11. Service-window policy

- The source of truth must be a staffed operational or capacity service, not the browser clock.
- A window is indicative unless eMed explicitly defines it as a service commitment.
- The patient sees the time of the last server update.
- A material change generates one approved notification and remains visible in-app.
- When capacity is unknown or the service is unstaffed, show that plainly and present the approved alternative route.
- Do not show a fixed number of patients ahead; clinical prioritisation can reorder work.
- Continuity is a preference unless the assignment service has confirmed the responsible clinician/team.

## 12. Data model

| Entity | Minimum fields |
|---|---|
| `CareCase` | opaque case ID, patient reference, service/practice, pathway, invitation/appointment reference, operational state, clinical state reference, responsible team, version, created/closed times |
| `Preference` | continuity value, contact route, set by, set time, lock time |
| `ClinicianAssignment` | authorised workforce reference, assignment source, assigning actor and time |
| `EvidenceRequest` | catalogue ID/version, purpose, status, requested by/time, due/expiry, terminal reason |
| `Observation` | evidence request, typed value, unit, source, capture/confirmation times, record kind, algorithm/template version, confirmer |
| `HumanReviewRequest` | reason, status, requested/acknowledged/resolved actors and times |
| `MedicationCheck` | closed adherence value, closed concern value, recorded time and actor |
| `ContactRequest` | callback or reschedule kind, broad time preference, requested time and actor, acknowledgement status, closed ownership/disposition outcome and acknowledgement time |
| `AccessPreference` | completion-support mode, interpreter request, accessible-format request, verification-channel preference, updated time and actor |
| `ClinicalDecision` | disposition, approved next action, rules version, author, reason, time, superseded reference |
| `PatientMessage` | approved template/version or permitted content, approver, delivery state, acknowledgement/barrier |
| `NotificationAttempt` | event, channel, provider reference, status, retry count, times, failure category |
| `IntegrationEvent` | source/destination, operation, idempotency key, status, retry, reconciliation reference |
| `AuditEvent` | actor/role, case, command, prior/new state, reason, version, correlation ID, server time |

Health data must not be copied into operational logs, analytics events or notification previews unless explicitly required and approved.

## 13. System design

```mermaid
flowchart LR
  P[Patient experience] --> A[Identity and access]
  C[Clinician experience] --> A
  A --> CS[Case and state service]
  CS --> EQ[Evidence request service]
  CS --> Q[Clinician work queue]
  EQ --> DR[Versioned deterministic rules]
  DR --> Q
  EQ -. approved structured data .-> AI[Optional OpenAI narrative draft]
  AI -. headline and uncertainty only .-> Q
  Q --> M[Approved messages and notifications]
  CS --> AU[Append-only audit]
  CS <--> EI[eMed appointment and record integration]
```

### Required design constraints

- The server owns identity, time, case binding and every authoritative transition.
- Commands are authorised, idempotent and version-checked.
- Clinical rules use server-retrieved, case-bound data rather than trusting patient-supplied baselines.
- AI is downstream of validated structured data and cannot write state directly.
- Integration and notification side effects use an outbox/retry pattern so a partial failure is visible and recoverable.
- Patient and staff data access is scoped by service and role.

## 14. Safety, privacy and regulatory requirements

### Clinical safety

- Appoint a clinical safety officer and maintain the DCB0129 clinical safety case, hazard log and clinical safety case report.
- The deploying health organisation must complete its DCB0160 responsibilities.
- Version the intended use, clinical rules, evidence catalogue, stop conditions and message templates.
- Simulate normal, failure, delayed, concurrent and urgent scenarios before release.
- Record and review safety incidents and near misses; support rapid feature disablement.

[NHS England DCB0129](https://digital.nhs.uk/data-and-information/information-standards/governance/latest-activity/standards-and-collections/dcb0129-clinical-risk-management-its-application-in-the-manufacture-of-health-it-systems/) applies to development and maintenance of health IT; [DCB0160](https://digital.nhs.uk/data-and-information/information-standards/governance/latest-activity/standards-and-collections/dcb0160-clinical-risk-management-its-application-in-the-deployment-and-use-of-health-it-systems) addresses deployment and use by health organisations. NHS England began a national review of both standards in 2026, so the implementation team must check the current release rather than assume the 2018 documents remain unchanged. [NHS England 2026 review](https://www.england.nhs.uk/long-read/national-review-of-clinical-risk-management-standardsdcb0129-and-dcb0160-supporting-information/).

### Medical-device boundary

- Obtain a documented intended-purpose and classification opinion before live use.
- Treat measurement, automated disposition and patient-specific recommendations as separate regulatory questions.
- Keep experimental camera and transcription features behind separate release and evidence gates.

[Current MHRA borderline guidance](https://www.gov.uk/government/publications/borderlines-with-medical-devices/borderlines-with-medical-devices-and-other-products-in-great-britain) makes intended purpose and mode of action central to determining whether a product is a medical device. [MHRA’s software and AI collection](https://www.gov.uk/government/publications/software-and-artificial-intelligence-ai-as-a-medical-device) provides the wider software-specific context.

### Privacy and information governance

- Complete data-flow mapping, records of processing and a DPIA before real patient use.
- Confirm controller, joint-controller and processor roles for the selected pathway and every sub-processor.
- Establish lawful basis and Article 9 condition, retention, deletion, subject rights, international transfer and incident responsibilities.
- Collect only data necessary for the specific care purpose; use role-based minimum access.
- Provide plain-language patient information, including when AI or image processing is used.
- Complete the applicable NHS Data Security and Protection Toolkit and any API assurance process.

The [ICO requires data protection by design and default](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/accountability-and-governance/guide-to-accountability-and-governance/data-protection-by-design-and-by-default/), explains that [health information is special-category data](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/lawful-basis/special-category-data/what-are-the-rules-on-special-category-data/), and requires a [DPIA for processing likely to result in high risk](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/accountability-and-governance/guide-to-accountability-and-governance/data-protection-impact-assessments/). [NHS England states](https://digital.nhs.uk/cyber-and-data-security/cyber-security-services/data-security-and-protection-toolkit) that organisations with access to NHS patient data and systems must use the DSP Toolkit.

### Provider regulation

The product should operate inside the governance of the existing regulated eMed service. If its role expands into a standalone online primary-care provider, regulatory responsibilities change and require separate legal and CQC review. [CQC regulates online primary-care providers in England when regulated activity is delivered online](https://www.cqc.org.uk/guidance-regulation/gps-online/online-primary-care-services-definition).

## 15. Interoperability

Do not assume GP Connect is automatically available for this product. NHS England describes GP Connect as a national service for authorised access to GP records and includes record, document and patient-facing products. However, its current service page says there is no longer a new-developer onboarding route through GP Connect for Update Record, Send Document and Appointment Management. eMed may instead have an existing assured integration or internal service.

Required discovery:

1. Identify the authoritative eMed patient, appointment and clinician-assignment services.
2. Confirm whether the pilot uses an existing eMed interface, an incumbent supplier route or an NHS England API.
3. Define read/write fields, error handling, idempotency, reconciliation and audit ownership.
4. Complete the applicable supplier conformance and data-sharing assurance.

Sources: [GP Connect overview](https://digital.nhs.uk/services/gp-connect) and [how GP Connect works](https://digital.nhs.uk/services/gp-connect/how-gp-connect-works).

## 16. Non-functional requirements

| Area | Requirement |
|---|---|
| Accessibility | WCAG 2.2 AA; keyboard and screen reader; 200% zoom; reduced motion; clear focus; non-camera and assisted routes; accessibility testing with users |
| Security | Staff MFA/federation, least privilege, encryption in transit/at rest, managed secrets, rate limits, CSRF/session protection, dependency and vulnerability management, penetration test |
| Reliability | Availability and support hours match the clinical service; safe maintenance state; retryable integrations; tested backup and restore; documented RPO/RTO |
| Performance | Proposed target: interactive patient status within 2.5 seconds at the 95th percentile on a representative mobile connection; server transition acknowledgement within 2 seconds, subject to eMed agreement |
| Notifications | Proposed target: dispatch a material status event within 60 seconds at the 95th percentile; show failure to staff and retain in-app state |
| Observability | Correlation IDs, state-transition metrics, failed side effects, queue ageing and service health without clinical content in general logs |
| Localisation | Plain UK English first; translation, interpreter and accessible-contact policy agreed before additional languages |
| Compatibility | Current supported eMed browser/app matrix; real-device validation before release; graceful degradation without camera or push support |

All numerical targets are provisional until eMed confirms operating hours, volumes, clinical criticality and existing platform service levels.

## 17. Analytics and outcome measures

### Product events

- case created and opened;
- preference saved/locked;
- evidence requested, started, received, declined, unsuitable or failed;
- human review requested, acknowledged and resolved;
- checked in, delayed, clinician started and completed;
- message approved, delivery attempted, delivered, acknowledged or barrier reported;
- AI draft requested, valid, rejected, unavailable or edited;
- integration attempt, success, retry and reconciliation.

### Measures

- case completeness at first clinician review;
- patient understanding of status and next step;
- time to evidence completion and clinician start;
- clinician handling time and repeat-contact rate;
- abandonment and failure by access need, device and demographic group;
- notification delivery/fallback rate;
- continuity preference and fulfilment;
- clinical overrides, safety events and near misses;
- AI acceptance/edit/rejection and failure rates;
- percentage of urgency decisions originating only from the approved deterministic route, expected to be 100%.

Analytics must use pseudonymous case references and must not receive free-text clinical content.

The current demonstrator exposes measures only to the clinician view for the one synthetic case. It calculates request-to-check-in, request-to-human-review, request-to-review-start, review-to-completion and declared-delay timings when their source events exist, plus assignment presence and continuity fulfilment when an assignment exists. Missing triage, repeat-contact, routing, missed-appointment, safety, workload and demographic/cohort data is returned as `null` with an explicit reason. This is not a population, equality, safety or workforce dashboard.

## 18. Test and acceptance scenarios

The release cannot rely only on unit tests. It must pass:

1. Patient refreshes or changes authorised device and sees the same case.
2. Patient checks in twice; one server event is created.
3. Patient page polling and focus/tab return pick up a newer case version; a permitted browser alert appears only while the page remains open.
4. Video readiness checks camera and microphone and phone readiness checks microphone, while neither check joins an appointment or saves media/device results.
5. Patient requests each closed human-review reason; the staff view updates and clinical urgency is unchanged.
6. A safety stop stores no derived measurement and persists a `safety-concern` human-review request.
7. Evidence is declined for each closed reason; the case remains visible and no compact observation is stored.
8. Evidence receipt requires the gate, stores a valid compact observation and is rejected without mutation when the externally supplied clinical state is urgent.
9. Medication check, callback/reschedule request, its clinician acknowledgement and access preferences survive refresh and remain separate from urgency and appointment fulfilment. The acknowledgement records ownership/disposition only and cannot represent a placed call or changed appointment.
10. Staff assigns either permitted fictional clinician; an unsupported assignee is rejected and the continuity measure is derived honestly.
11. Staff sends a delay; the window and on-page state update without changing queue priority.
12. Journey measures use event times and return explicit `null` reasons when the required event or service dataset does not exist.
13. Two clinicians act on the same version; the stale action is rejected.
14. AI times out or returns invalid fields; no clinical state changes and the non-AI review remains available.
15. Notification fails; the in-app state remains correct and staff see the failure.
16. Record write-back fails; clinical closure policy and reconciliation follow the agreed rule without silent data loss.
17. A user tries another patient’s case, a patient tries a staff command and expired staff access is used; all fail securely and are logged.
18. Keyboard, screen reader, 200% zoom, low bandwidth and no-camera routes complete the journey.
19. Service capacity is unknown or unstaffed; no unsupported response window is shown.
20. Every scenario can be reconstructed from the audit trail and rules/template version.

## 19. Rollout

### Stage A — internal clinical simulation

- Synthetic cases only.
- Validate workflow, hazards, role boundaries, failure states and audit.
- Keep all experimental evidence modules labelled and isolated.

### Stage B — limited operational pilot

- One pathway, one service owner, one approved notification channel and a small invitation-only adult cohort.
- Manual/confirmed evidence only.
- Feature flags and a documented kill switch.
- Daily operational and scheduled clinical-safety review.

### Stage C — controlled extensions

- Optional AI narrative after the non-AI workflow is proven.
- Device transcription and camera measurement only under separate evidence and release decisions.
- Expand cohort or pathway only after equity, safety and operational measures are reviewed.

## 20. Open decisions

| Decision | Owner required |
|---|---|
| First pathway: NHS GP at Hand, private care or GLP-1 programme | eMed product and clinical operations |
| Meaning and source of the response window | eMed operations |
| Roles allowed to delay, acknowledge, contact, approve and close | Clinical governance |
| Identity, patient-linking and proxy approach | Platform, security and IG |
| Appointment/queue and record integration route | eMed platform and NHS interoperability |
| Notification channel, consent and fallback | Product, operations and IG |
| Clinical rules and emergency boundary | Named clinical owner/CSO |
| Intended purpose and medical-device classification | Regulatory and clinical safety |
| Data-controller roles and OpenAI permissions | IG, legal and security |
| Pilot baseline, success threshold and stopping rules | Product, clinical and analytics |
| Operating hours, capacity, recovery targets and support | Operations and SRE |

## 21. Current prototype versus MVP

| Area | Prototype today | Required for MVP |
|---|---|---|
| Patient/clinician | Two demo views using server-enforced command permissions | Approved eMed patient and workforce identity, patient linking and staff scope |
| Persistence | D1-backed synthetic case, compact bounded observation and append-only waiting-room events; rich measurement, synthesis and message workflow remain browser-session state | Durable full case, governed retention, recovery and authorised cross-device retrieval |
| Service window | Server-owned but synthetic timestamps | Capacity-backed, governed and timestamped |
| Live status | Patient polls every 15 seconds and refreshes on focus/tab return; permissioned page-level browser alerts work only while the page is open | Approved SMS, email, push or other provider, delivery state, consent, fallback and after-close/background behaviour |
| Appointment readiness | Local camera-and-microphone or microphone-only check; no recording, upload, saved result, appointment join or change | Integration with the approved appointment route, support process and validated device/browser matrix |
| Human review | Nine closed reasons, acknowledgement and audit; safety stop persists `safety-concern` without a compact movement result | Real staff task, routed ownership, clinical policy, out-of-browser notification and validated escalation |
| Evidence | Synthetic gate, closed decline reasons, compact typed observation and separate medication check; richer functional/device/context evidence remains local to the browser | Governed versioned catalogue and safety policy; clinically approved low-risk types first |
| Appointment/access requests | Durable callback/reschedule request, closed clinician ownership/disposition acknowledgement, and completion-support, interpreter, format and verification preferences; acknowledgement never represents fulfilment | Actual booking/calling, confirmed outcome, interpreter fulfilment, carer identity/proxy access and verified accessible communications |
| Assignment | Versioned assignment to one of two fictional clinicians | Real workforce directory, capability/capacity matching, availability and service authorisation |
| Clinical rules | Deterministic server route | Case-bound inputs, clinical ownership and stored version |
| AI | Constrained headline/uncertainty draft | Optional, governed, monitored and non-blocking |
| Journey measures | Clinician-only values for one synthetic case, with unavailable measures explicitly `null` and reasoned | Governed multi-case analytics, baselines and cohort equality, safety and workload measures |
| Demo closure | **Close demo review** completes the synthetic operational journey; it stores no contact or clinical outcome and performs no write-back | Structured clinical/contact outcome, reason, authorised closure policy and reconciled record write-back |
| GP integration | None | Confirmed import/write-back route with reconciliation |
| Audit | Append-only actor/event history for the supported case commands; clinical actions are not yet fully persisted | Complete clinical and operational history, retention, search and incident support |
| Tests | Build, API, safety and pure state-transition tests | Real-D1 integration, end-to-end identity, concurrency, accessibility, security and resilience evidence |

The prototype has no real eMed, NHS App, Rapid Health, GP Connect, record, telephony, SMS, email or push integration. It does not create or change an appointment, join a video consultation, match a clinician to workforce capability, fulfil an interpreter or carer-identity route, or calculate cohort equality outcomes. It has not completed production clinical validation, user research or full WCAG assurance.
