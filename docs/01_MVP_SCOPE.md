# OpenWait — Active Waiting Room MVP

**Status:** Draft for eMed product, clinical, operational and technical validation  
**Date:** 18 July 2026  
**Product decision:** Build an operational layer inside an existing eMed care pathway; do not launch it as a separate GP service or an autonomous clinical decision-maker.

## 1. MVP in one sentence

When a patient is waiting for remote review, OpenWait shows what is happening, requests at most one useful piece of evidence, provides an always-available route to human review, and gives the responsible clinician a complete, auditable case without allowing AI or waiting-room actions to make clinical decisions.

## 2. Why this is relevant to eMed

eMed describes GP at Hand as a digital-first NHS general practice where registered patients normally receive video or phone consultations first. eMed also describes digitally enabled GLP-1 pathways supported by a multidisciplinary clinical team. Those facts make the active-waiting-room concept relevant, but they do **not** prove that the required identity, appointment, queue, notification or clinical-record interfaces exist. Those interfaces must be confirmed with eMed before implementation.

Sources:

- [eMed UK terms, including GP at Hand](https://emed.com/uk/terms-of-use)
- [eMed for the NHS: GLP-1 infrastructure](https://www.emed.com/uk/nhs)
- [eMed UK privacy and health-data roles](https://www.emed.com/uk/privacy-policy)

## 3. Target users

### Initial pilot

- Adult patients already accepted into an eMed-managed remote care pathway.
- GPs, pharmacists, nurses or other clinicians already authorised to review those patients.
- Care operations staff who monitor service state but do not make clinical decisions.

### Explicitly not assumed

- Children or proxy users. GP at Hand supports child registration, but the MVP should not include minors until safeguarding, consent and proxy-access requirements are designed and approved.
- Unregistered members of the public.
- Emergency or urgent-care demand.
- A new standalone clinical service operated by the software team.

## 4. The minimum viable loop

1. The patient enters from an authenticated eMed journey with a known care request.
2. The service creates one persistent case with a responsible team and a bounded response window.
3. The patient sees the current state, what happens next and whether continuity or the first appropriate clinician is preferred.
4. The service requests no more than one approved evidence item at a time, only after the applicable safety gate; the patient may complete, decline or request help.
5. The patient may check local appointment-device readiness, check in, change the phone/video preference, record a bounded medication check, request callback or rescheduling support, save access preferences or request human review using a closed set of reasons.
6. The clinician sees the same operational state, the compact evidence observation, medication/contact/access requests, fictional assignment and any human-review request. In the demonstrator, the clinician may acknowledge ownership or disposition of a callback/reschedule request, but that acknowledgement never represents fulfilment.
7. Approved deterministic rules may assign a clinical workflow state; waiting-room actions may not.
8. AI may draft limited narrative wording, but cannot assign urgency, diagnose, prescribe, change treatment or close a case.
9. A clinician explicitly starts review, approves any patient message and closes the case.
10. Every state transition and clinical action is auditable; the patient receives confirmation without a fabricated numerical queue position.

## 5. Must ship

| Capability | MVP requirement |
|---|---|
| Identity and access | Reuse an approved eMed identity/session or an agreed equivalent. Enforce patient, clinician and operations roles. |
| Persistent case | Store one server-side case, its operational state, clinical state, timestamps and responsible service. Refreshing or changing device must not lose it. |
| Visible route | Show received, evidence requested/received, checked in, delayed, clinician reviewing and complete states using a bounded service window. |
| Continuity preference | Allow usual team or first appropriate clinician; state clearly that this is a preference rather than a guarantee. |
| Contact preference | Support phone or video selection. Reuse the existing consultation platform; do not build video calling. |
| Appointment readiness | Check the local camera and microphone for video, or microphone for phone, without recording, uploading or joining a consultation. |
| One evidence request | Initially support a structured self-report or a manually entered, patient-confirmed home reading. Every value and unit must be confirmed. |
| Evidence choice and context | Require an approved evidence gate, persist a compact typed observation or closed decline reason, and record a closed medication/adherence check separately from urgency and treatment. |
| Human review | Keep “Something has changed” reachable throughout every open state. Cover uncertainty or contradiction, timeframe concern, repeat contact, access or vulnerability support, complexity or unsupported pathways and safety stops as well as changed symptoms and task support. A request must enter the clinician queue without assigning urgency. |
| Appointment and access requests | Persist callback/another-time requests and completion-support, interpreter, accessible-format and verification-channel preferences. Permit an authorised clinician to record a bounded handling outcome, but treat acknowledgement as ownership/disposition only until the responsible service separately confirms fulfilment. |
| Safety route | Use clinician-approved deterministic rules and explicit emergency boundaries. AI output must never create or suppress escalation. |
| Clinician queue | Present the responsible team, elapsed state, response window, evidence completeness, medication/contact/access requests, human-review request, assignment and clinical exception. Safety exceptions take precedence. |
| Human control | Require explicit clinician actions to start review, approve outbound clinical wording and close the case. |
| Notifications | Send approved status events through an existing eMed channel, with delivery state and an in-app fallback. The actual channel is an integration decision. |
| Journey measurement | Derive operational timings from durable events. Represent an unavailable measure as `null` with a reason; do not infer cohort, equality, clinical-safety or workload measures from one case. |
| Audit and support | Record actor, action, prior state, new state, reason, rules version and timestamp. Provide operational search and incident support. |
| Accessibility | Meet WCAG 2.2 AA, support keyboard and screen-reader use, 200% zoom, plain UK English and a non-camera route. |

## 6. Deliberate non-goals

- No diagnosis, prescribing, dosage, medication or care-plan change.
- No autonomous triage, urgency or prioritisation from AI.
- No fixed queue number or continuously changing countdown.
- No new video-consultation platform or appointment scheduler.
- No general symptom checker or emergency service.
- No facial-expression, emotion, identity or biometric analysis.
- No live camera-derived functional score in the first production MVP. The chair-stand module remains a controlled evaluation feature until intended use, clinical evidence and regulatory classification are resolved.
- No automatic GP-record write-back until the permitted eMed/EHR integration route is confirmed.
- No unsupported claim that continuity with a named clinician is guaranteed.

## 7. AI boundary

The operational and clinical product must remain useful when the AI service is unavailable.

AI may:

- draft a concise headline and uncertainty statement from approved structured inputs;
- assist with transcription of a supported device display in a later controlled release, with mandatory patient confirmation.

AI must not:

- set or change urgency, disposition, response time or queue order;
- create evidence that was not supplied;
- diagnose, infer cause, recommend treatment or generate medication instructions;
- send a patient message or close a case;
- receive direct identifiers when they are not required for the narrowly defined task.

## 8. What the current prototype proves

- A coherent patient and clinician journey can be demonstrated against one server-owned synthetic case.
- Waiting-room preferences, operational state, fictional assignment, evidence gate and decline, compact typed observation, medication check, callback/another-time request, its closed clinician acknowledgement outcome and access preferences survive refresh through D1 persistence.
- Patient and clinician commands are permission-checked, version-checked and idempotent at the server boundary.
- Every accepted waiting-room transition writes an append-only audit event containing its actor, before/after state and timestamp.
- Waiting-room status can be kept separate from clinical workflow state.
- A human-review request selected from nine closed reasons can enter the clinician view without changing urgency; a functional safety stop submits the persisted `safety-concern` reason while saving no movement observation.
- One bounded evidence item can be gated, confirmed and stored as a compact observation, or declined with a closed reason. An externally governed urgent state blocks evidence receipt.
- A local appointment-readiness component checks camera and microphone availability for video, or microphone availability for phone, without recording, uploading, booking or joining a consultation.
- The patient page refreshes every 15 seconds and on focus/visibility return. Permissioned browser notifications can report a newer status only while the page remains open.
- A clinician can choose one of two fictional assignees from a closed demo list. This proves state and audit behaviour, not workforce or capability matching.
- A clinician-only endpoint and view derive current single-case operational timings from durable events; unavailable measures are `null` with explicit reasons.
- Deterministic rules can retain control of urgency and permitted next steps while AI drafts only limited narrative wording.
- A clinician can approve a bounded patient message in browser-session state and select **Close demo review** to complete the synthetic operational journey. That demo closure stores no real contact or clinical outcome.

The prototype does **not** prove real eMed identity or patient linking, NHS App or queue integration, live capacity-backed service windows, GP-record integration, telephony, SMS, email or background push delivery, appointment booking, video consultation, workforce/capability matching, interpreter provision, carer identity, cohort equality analytics, clinical effectiveness, regulatory status or production security. Acknowledging a callback or reschedule request records ownership/disposition only and does not fulfil it. **Close demo review** stores no contact or clinical outcome. Full camera metrics, detailed provenance, generated summaries, clinician message approval and the wider clinical workflow remain browser-session state even though the compact observation and bounded request fields are durable. It has selected automated accessibility checks, but no representative user research or full WCAG 2.2 AA assurance.

## 9. Pilot success measures

Targets must be agreed after a baseline is measured. The MVP should collect:

- percentage of eligible requests that reach review with the minimum evidence complete;
- patient-reported understanding of current status and next step;
- time from request to evidence completion, human-review acknowledgement and clinician start;
- clinician handling time and number of contacts needed to reach a decision;
- continuity preference selected and fulfilled, without disadvantaging patients who choose it;
- notification delivery and fallback rates;
- abandonment and failure rate by device, access need, language and demographic group;
- clinical overrides, safety incidents, near misses and AI-output rejection rate;
- percentage of clinical urgency decisions originating only from the approved deterministic route, expected to remain 100%.

The demonstrator currently calculates only current-journey, single-case operational values such as request-to-check-in, request-to-human-review, request-to-review-start, review-to-completion and declared delay. Repeat-contact, routing, missed-appointment, safety, workload and demographic/equality measures intentionally remain `null` with a stated data limitation; they are not synthetic estimates.

## 10. Launch gates

The MVP is not ready for real patients until all of the following are true:

- eMed confirms the target pathway, operating owner, supported users and service hours;
- identity, appointment, queue, notification and record-integration contracts are documented;
- a named clinical safety officer owns a DCB0129 safety case, hazard log and release approval, while the deploying health organisation completes its DCB0160 responsibilities;
- the intended purpose and MHRA software/medical-device classification are documented, particularly for any measurement or recommendation feature;
- controller/processor roles, lawful basis, retention, international transfers, sub-processors, DPIA and patient information are approved;
- NHS data access and security obligations, including the applicable DSP Toolkit and API assurance route, are satisfied;
- accessibility, usability, clinical simulation, penetration, resilience, recovery and incident-response testing pass;
- every clinical rule, patient message and emergency boundary has a clinical owner and version;
- the service has an operational fallback for AI, notification and integration failure;
- no unresolved critical or high-severity clinical-safety or security hazard remains.

Authoritative context:

- [NHS England DCB0129](https://digital.nhs.uk/data-and-information/information-standards/governance/latest-activity/standards-and-collections/dcb0129-clinical-risk-management-its-application-in-the-manufacture-of-health-it-systems/)
- [NHS England DCB0160](https://digital.nhs.uk/data-and-information/information-standards/governance/latest-activity/standards-and-collections/dcb0160-clinical-risk-management-its-application-in-the-deployment-and-use-of-health-it-systems)
- [ICO: data protection by design and default](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/accountability-and-governance/guide-to-accountability-and-governance/data-protection-by-design-and-by-default/)
- [MHRA: medical-device borderline and intended-purpose guidance](https://www.gov.uk/government/publications/borderlines-with-medical-devices/borderlines-with-medical-devices-and-other-products-in-great-britain)
- [MHRA: software and AI as a medical device](https://www.gov.uk/government/publications/software-and-artificial-intelligence-ai-as-a-medical-device)
- [NHS England Data Security and Protection Toolkit](https://digital.nhs.uk/cyber-and-data-security/cyber-security-services/data-security-and-protection-toolkit)

## 11. Decisions needed from eMed

| Decision | Why it blocks delivery |
|---|---|
| NHS GP at Hand, private care or GLP-1 programme first? | Determines users, commissioning, records, safety ownership and service window. |
| What is the source of truth for appointment and queue state? | Prevents conflicting status and false expectations. |
| Which identity and role service is available? | Determines authentication, proxy access and staff authorisation. |
| Which notification channels and templates are approved? | Determines out-of-browser reliability and consent requirements. |
| How is the responsible team assigned? | Determines whether continuity can be offered truthfully. |
| What is the permitted record read/write route? | GP Connect capabilities and onboarding vary; it must not be assumed to be the route. |
| Who owns clinical rules and service-window policy? | Required for safety governance, versioning and incident review. |
| Is chair-stand measurement inside the intended purpose? | Determines evidence, clinical validation and potential medical-device obligations. |

## 12. Recommended release order

1. **Operational pilot:** persistent status, check-in, human review, clinician queue, manual evidence, audit and approved notifications.
2. **Narrative assistance:** constrained AI headline/uncertainty drafting behind clinician review, with deterministic fallback.
3. **Controlled evidence extensions:** device-image transcription and camera-derived function only after separate safety, usability, bias and regulatory evidence.
4. **Scaled integration:** record access/write-back and wider appointment integration through the route explicitly approved by eMed and NHS assurance.
