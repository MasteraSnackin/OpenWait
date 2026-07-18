# OpenWait

## Product pack

- [MVP scope](./docs/01_MVP_SCOPE.md)
- [Product specification](./docs/02_PRODUCT_SPEC.md)
- [Patient and GP demo playbook](./docs/03_DEMO_PLAYBOOK.md)
- [MVP traceability and build plan](./docs/04_TRACEABILITY.md)
- [Synthetic test-data guide](./test-data/README.md)

OpenWait is a hackathon prototype for evidence-led care between remote
check-ins. An eight-week synthetic GLP-1 journey shows adherence alongside the
patient’s personal baseline. A bounded care rule asks for the smallest useful
next signal: a local camera-guided 30-second movement check, a confirmed home
monitor reading or patient-reported context. The resulting raw evidence is
prepared for clinician review; the clinician can approve a bounded patient
message, and the patient can acknowledge it or report a barrier and request a
later check-in. **Close demo review** completes only the synthetic operational
journey: it stores no real contact or clinical outcome, performs no record
write-back and does not rewrite clinical urgency.

The patient view also includes a synthetic active waiting room. It shows what
has happened, what is expected next and a bounded synthetic service window
without claiming a precise live queue position. The patient can prefer
continuity with Maya’s care team or the first appropriate clinician, choose
phone or video, check local camera and microphone readiness, check in and
request human review from a closed set of reasons. The patient can also decline
the requested evidence, record a closed medication/adherence check, request a
callback or another appointment time, and save access, interpreter, display
format and verification-channel preferences. A clinician can assign one of two
fictional demo clinicians, acknowledge a human-review request, record one of
three closed ownership/disposition outcomes for a callback or reschedule
request, notify a delay and start the review. Appointment-support
acknowledgement does not place a call, create or change an appointment, or
confirm fulfilment. These operational waiting states are deliberately separate
from clinical urgency and the evidence workflow: checking in, reporting a delay
or requesting contact cannot assign urgency, request clinical synthesis or
close the demo review. The waiting-room case is server-owned: these bounded
choices and transitions persist in D1, reject stale versions, deduplicate
retried commands and append an audit event for every accepted change.

While the patient page remains open, it refreshes case state every 15 seconds
and on window focus or return to the tab. With permission, it can issue a
browser notification for a newer delayed, clinician-ready or complete state
while the tab is hidden. This is page-level demonstrator behaviour, not a
background notification service: no alert is sent after the page closes.

The prototype can transcribe a photograph of a supported home monitor; the
patient must verify every value and unit before it is used. An optional face
check-in combines the patient’s own description of how they feel with three
patient-confirmed, observable facial movements. It does not infer emotion.

The prototype uses a synthetic patient record. It is not a medical device and
must not be used to diagnose, prescribe, triage an emergency, or change a care
plan without a qualified clinician.

## Run locally

Requirements: Node.js 22.13 or newer and a browser with camera support.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open the local URL printed by the development server. Camera access normally
requires `localhost` or HTTPS.

`NEXTSIGNAL_DEMO_MODE=true` enables the fictional Maya case and the role-specific
demo headers used by the two views. `OPENAI_API_KEY` is optional. Without it,
the two AI-assisted routes return deterministic, visibly labelled results
derived from the current synthetic input so the complete flow remains
demonstrable. If a configured OpenAI request fails, the summary route returns a
synthesis-unavailable error and keeps approval locked; it does not silently
substitute a card.

## Recommended demo path

1. Start in the active waiting room and compare continuity with Maya’s care
   team against the first appropriate clinician. Note the synthetic service
   window and the absence of a fabricated queue number.
2. Choose phone or video and open the local readiness check. Video checks the
   camera and microphone; phone checks the microphone only. It does not join or
   create an appointment.
3. Save an access preference and a callback or another-time request, then check
   in. Use “Something has changed” to choose one of the expanded human-review
   reasons. The request persists but does not assign urgency.
4. Record the closed medication check, then either decline the requested
   evidence with a reason or complete the functional, home-reading or
   patient-context signal. A completed signal stores only its compact,
   type-checked observation in the server-owned case.
5. Open the clinician view, assign one fictional clinician, inspect the shared
   requests and compact observation, then acknowledge the appointment-support
   request with a closed ownership/disposition outcome. This records staff
   ownership only; it does not fulfil the request. Notify a delay or start
   contact, then inspect the current-journey measures. Missing measures show an
   explicit reason rather than a fabricated value.
6. If the functional route was completed, inspect its detailed browser-session
   evidence and provenance and approve the bounded patient message. Return to
   the patient view to acknowledge it or report a barrier.
7. Select **Close demo review** and show the definite patient endpoint. State
   that this completes only the synthetic waiting-room state and stores no real
   contact or clinical outcome.

## What is implemented

- safety screening before camera access;
- browser-local pose landmark processing for a chair-stand check;
- explicit synthetic fallback when a camera or pose model is unavailable;
- consented, browser-local face landmarks for an optional context check-in;
- patient correction and confirmation before any face-check context is used;
- monitor-display image capture for blood pressure, weight and glucose readings;
- mandatory patient confirmation, unit checks and provenance labels;
- typed observation source, capture, confirmation and algorithm provenance;
- server-side OpenAI Responses API calls with strict structured output
  validation;
- versioned deterministic rules that exclusively own urgency and permitted
  next actions; OpenAI drafts narrative wording only;
- a closed taxonomy of structured patient symptom labels, with unsupported
  free text rejected before any model call;
- safe synthesis failure that leaves raw metrics visible and approval locked;
- a synthetic active waiting room with an explicit request-to-review timeline
  and service window rather than a fabricated live queue position;
- continuity preference between the named care team and the first appropriate
  clinician, plus a phone or video contact preference;
- patient check-in, a closed-reason human-review request, clinician delay
  notification and explicit start-of-review controls;
- nine human-review reasons covering changed symptoms, unsuitable evidence,
  help, unclear or contradictory information, timeframe concern, repeat
  contact, access or vulnerability support, complexity or unsupported pathway,
  and a safety stop;
- a functional safety stop that stores no movement observation and submits the
  closed `safety-concern` human-review request to the server-owned case;
- a D1-backed operational case with server timestamps, optimistic version
  checks, idempotent command replay and append-only audit events;
- a durable synthetic evidence-safety gate, urgent-case evidence block,
  patient decline with a closed reason, and compact typed functional,
  home-reading or self-report observations;
- a durable closed medication/adherence check that cannot change treatment or
  urgency;
- durable callback or another-time requests, a durable clinician
  ownership/disposition acknowledgement that never represents fulfilment, and
  durable completion-support, interpreter, accessible-format and preferred
  verification-channel choices;
- a local appointment-readiness check for camera and microphone access, with no
  recording, upload, booking or call join;
- patient polling every 15 seconds, focus/visibility refresh and optional
  browser notifications while the page remains open;
- clinician-only assignment to one of two explicitly fictional demo clinicians;
- a clinician-only, single-case operational measurement view derived from the
  current journey’s durable events; unavailable measures carry explicit
  reasons instead of synthetic values;
- server-enforced patient and clinician command permissions, with an explicit
  synthetic-demo mode and an adapter for authenticated platform users;
- operational waiting-room state kept separate from clinical urgency,
  evidence synthesis and real clinical closure;
- eight-week adherence history, bounded next-signal selection and a complete
  clinician-approval-to-patient-response loop;
- clinician evidence, uncertainty, a bounded read-only message template and
  human approval views;
- an independent clinician evidence path for a patient-confirmed home reading;
- immutable clinical urgency and explicit **Close demo review** completion,
  without a stored contact or clinical outcome;
- persistent bounded waiting-room, evidence, medication, contact and access
  fields across refresh; detailed camera metrics, detailed provenance,
  generated summaries, message approval and the wider clinical workflow remain
  browser-session only;
- no real appointment booking or video call, eMed/NHS App/GP-record connection,
  telephony, SMS, email, background push delivery, workforce or capability
  matching, interpreter booking, carer identity verification or cohort
  equality analytics.

Body and face landmark processing stays inside the browser. No face image,
embedding, landmark array or identity template is stored or uploaded. After
explicit consent, the browser downloads the pinned MediaPipe software and face
model from their third-party asset hosts; camera frames do not leave the
browser. Only chair-stand metrics and non-facial patient context are sent to the
summary route, and patient identifiers are removed before any OpenAI request.
The patient-confirmed face check-in is appended locally after synthesis and
cannot affect urgency, queue state or the proposed action. A monitor photo is
sent to the server-side transcription route and may be passed to OpenAI when an
API key is configured; the image is not added to the synthetic case. After the
patient confirms it, a bounded typed observation containing the supported
value, unit and source may be stored in the server-owned case. The image and
richer browser-side transcription and provenance state remain outside that
durable case.

Waiting-room times, fictional clinician availability, delay notices and
acknowledgements are synthetic server states. Their persistence demonstrates
the product workflow; it does not make them live eMed data. A clinician can
acknowledge a callback or reschedule request with a closed
ownership/disposition outcome, but this records handling responsibility only.
Callback, reschedule, interpreter, access-format and verification-channel
entries are requests or preferences only: the prototype does not fulfil them.
It does not contact a practice, reserve or change a real appointment, start a
real video call, monitor a real queue or notify the patient outside the open
browser page.

This repository does not establish production clinical validation, full WCAG
2.2 AA assurance or representative user research. The camera, evidence and
workflow modules remain synthetic evaluation features until their intended
purpose, clinical evidence, accessibility and regulatory position are approved.

## Commands

```bash
npm run dev
npm run lint
npm run build
npm run test:data
npm test
```

`npm run test:data` validates the 20 versioned fictional scenarios under
`test-data/`, replays waiting-room journeys through the same case reducer used
by the synthetic demonstrator, and exercises the built clinical-summary and
device-reading routes. The pack is
offline test material only: it does not seed D1 or create live patient records.

Manual camera testing is still required on each target browser and device.
At minimum, check permission denial, camera cancellation, positive safety
answers, synthetic fallback, iPhone/Safari photo capture, keyboard navigation
and 200% zoom. The face check-in also needs testing with no face, two faces,
glasses, different skin tones and lighting, camera cancellation and corrections
made before confirmation.

## Environment

```text
OPENAI_API_KEY=optional-server-side-secret
OPENAI_MODEL=gpt-5.6
NEXTSIGNAL_DEMO_MODE=true
NEXTSIGNAL_PATIENT_EMAILS=comma-separated-production-allowlist
NEXTSIGNAL_CLINICIAN_EMAILS=comma-separated-production-allowlist
```

The case service also requires a D1 binding named `DB`. Never expose the API
key through a `NEXT_PUBLIC_` variable. Demo mode must remain disabled for any
real-user environment.
