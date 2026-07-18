# OpenWait — Patient and GP Demo Playbook

**Demo status:** Synthetic prototype  
**Audience:** eMed product, clinical, operational and technical stakeholders  
**Core message:** Replace passive waiting with a visible, bounded care route while keeping every clinical decision with a qualified person.

## 1. Truth boundary

State this before any demonstration:

> “This is a synthetic local product demonstrator. Maya, the clinicians and all readings are fictional. It does not create a real appointment, eMed queue item, telephone call, video consultation, GP record, SMS, email or push notification. Patient and clinician use role-specific commands against one persistent synthetic server case. The case can store a compact bounded observation and a staff acknowledgement of appointment-support handling, but that acknowledgement never represents fulfilment. Rich camera metrics, detailed safety responses, synthesis and message workflow remain in this browser session. Close demo review stores no real contact or clinical outcome.”

Do not claim that the demo is integrated with eMed, Rapid Health, GP Connect or a live clinical system. Those are product-discovery decisions in the MVP specification.

## 2. Prepare the demo

- In **Clinician**, use **Reset demo** before each route, then return to **Patient**. Reloading alone deliberately keeps the supported server case fields.
- Confirm the Patient view starts with **Place held**, **Maya’s continuity team**, **Video appointment** and no clinician notification badge.
- Use the labelled synthetic movement demo rather than a live camera for predictable timing.
- The accelerated 30-second synthetic check completes in roughly 11 seconds including countdown.
- For a reliable synthesis path, use no API key, which returns the labelled deterministic demonstration card, or a verified working key.
- If a configured model request fails, approval deliberately remains unavailable. Explain the safe failure; do not work around it.
- The displayed window is generated from server time and remains synthetic. It is a demonstrator window, not a live ETA or capacity promise.
- Browser alerts require permission and work only while the patient page remains open. The reliable demonstration is the visible 15-second polling/focus-refresh copy; do not promise an operating-system alert.
- Device readiness requests local camera/microphone permission. It neither records nor uploads media, saves the result, joins a consultation nor changes an appointment.

## 3. 90-second executive demo

This route proves the active waiting room and shared patient–GP state without depending on measurement or AI.

| Time | Point of view | Action | Expected result | Presenter line | Principle proven |
|---|---|---|---|---|---|
| 0:00–0:12 | Patient | Begin at the top of Patient view. | “Your place is held”, service window, responsible team, requested signal and four-step route are visible. | “The waiting room is an active shared route, not a blank holding screen.” | Honest operational transparency without a fabricated queue number. |
| 0:12–0:28 | Patient | Select **First appropriate clinician**, select **Phone**, then **Check in for phone**. | The synthetic window moves earlier, preferences lock and status becomes **Checked in**. | “The patient can trade continuity for speed and choose an accessible contact route before checking in.” | Patient agency, continuity choice and bounded expectations. |
| 0:28–0:45 | Patient | Select **Something has changed**, choose **Some information is unclear or does not match**, then **Request human review**. | A timestamped request appears and states that the request did not assign clinical urgency. | “The patient can reach a person through a precise, closed reason without an algorithm pretending to assess urgency.” | Human escape hatch separated from clinical triage. |
| 0:45–1:02 | GP/clinician | Select **Clinician** in the top switcher. | Queue shows one case needing attention. Access panel shows phone, continuity choice, outstanding evidence and the review reason. | “The GP receives one coherent access-and-evidence case, not a disconnected waiting-room message.” | Shared state and exception-led work. |
| 1:02–1:17 | GP/clinician | Under **Assign this synthetic case**, choose **Dr Sam Okafor · fictional duty clinician**, then select **Start review**. | The bounded assignment is saved, status becomes **Clinician reviewing** and the human-review request is acknowledged. | “Assignment and review are explicit actions. The names are fictional and no workforce matcher is connected.” | Human accountability and honest assignment boundary. |
| 1:17–1:30 | Patient | Return to **Patient**. | Patient sees **A clinician has opened your case**, **Review in progress** and acknowledgement of the request. | “Both sides now see the same state. This demonstrates visible progress, patient agency and human ownership; it is not a production MVP.” | Closed-loop reassurance. |

Closing line:

> “OpenWait uses waiting time to create clarity and a better-prepared human review, without turning waiting-room activity into clinical judgement.”

## 4. Eight-minute expanded demo

This route exercises the expanded patient and clinician controls. It deliberately distinguishes a saved request or preference from real-world fulfilment.

### Act 1 — Patient: make the wait and technical readiness visible

| Time | Action | Expected result | Presenter line |
|---|---|---|---|
| 0:00–0:25 | Point to **Active waiting room**, service window, responsible team, requested signal and visible route. | Initial status is **Place held** and there is no numerical queue position. | “The patient can see who is responsible, what is outstanding and what should happen next.” |
| 0:25–0:50 | Under **Device readiness**, choose **Test device**, run **Test camera and microphone**, then close the check. If permission is unavailable, show the clear failure instead. | The browser tests local devices. The panel states that it neither records nor uploads media, saves the result, joins a consultation nor changes an appointment. | “Readiness can be checked before the window, with a visible privacy and fulfilment boundary.” |
| 0:50–1:10 | Point to **Live status** and choose **Enable browser alerts** if permission is available. | Copy states that the page polls every 15 seconds and on tab return; alerts work only while this page remains open. | “The page can notice a newer case version. This is not SMS, email, push or background delivery.” |
| 1:10–1:30 | Select **First appropriate clinician**, select **Phone**, then **Check in for phone**. | The synthetic window moves earlier, preferences lock and status becomes **Checked in**. | “Continuity, speed and contact route are explicit choices, not a fabricated queue position.” |

Principles proven: visible ownership, local readiness, bounded live status, informed preference and no false precision.

### Act 2 — Patient: record access and appointment needs

| Time | Action | Expected result | Presenter line |
|---|---|---|---|
| 1:30–1:55 | In **Communication and access preferences**, select **I need staff-assisted completion**, **Interpreter requested**, **Screen-reader support requested** and **Telephone**, then choose **Save access preferences**. | A durable confirmation appears and the values will be visible to the clinician. | “The system records bounded access needs in the same case. It has not booked an interpreter, authenticated a carer or sent verification.” |
| 1:55–2:15 | In **Request a callback or another time**, select **Callback** and **Afternoon**, then **Save request**. | **Callback requested** is saved with its time preference. | “This is a durable request for the responsible team; no telephone call is placed.” |
| 2:15–2:35 | In **Evidence and medication check**, retain **Taken as planned** and **No concern reported**, then choose **Save medication check**. | The bounded medication report is saved separately. | “Patient-reported adherence context is visible, but it cannot change treatment or urgency.” |

Principles proven: access needs travel with the case, requests remain distinct from fulfilment, and medication reporting is bounded.

### Act 3 — Patient: add one useful signal and request a person

| Time | Action | Expected result | Presenter line |
|---|---|---|---|
| 2:35–2:55 | Select **Start requested check**. Retain the active **Functional check**, then choose **Start functional check**. | The interface explains why this signal was selected and what remains unknown. | “The current reset seeds one requested functional signal; other fixture scenarios cover confirmed readings and context.” |
| 2:55–3:40 | Answer **No** to all four safety questions, choose **Continue to camera setup**, **Use synthetic demo instead**, then **Start 30-second check**. | Safety is completed before capture. The result is visibly labelled synthetic. | “Safety gates precede capture, local processing remains visible and synthetic output stays labelled.” |
| 3:40–4:00 | Return to Patient and show **Compact observation stored**. | The server case retains a compact functional observation and states that no image, video or landmark data was retained. | “The bounded result survives refresh; the richer camera trace does not become a hidden clinical record.” |
| 4:00–4:20 | Choose **Something has changed**, select **Some information is unclear or does not match**, then **Request human review**. | The request is timestamped and urgency remains unset. | “Evidence and a request to speak to someone are separate facts.” |

Principles proven: proportionate evidence, a governed gate, compact persistence, provenance and a human route separated from urgency.

### Act 4 — GP/clinician: own and inspect the case

| Time | Action | Expected result | Presenter line |
|---|---|---|---|
| 4:20–4:45 | Select **Clinician**, review **Access, continuity and evidence status**, then acknowledge the callback as **Accepted for manual follow-up**. | One case combines contact route, access request, interpreter status, callback, medication report, evidence and human-review reason. The acknowledgement and server time persist, while the callback remains unfulfilled. | “The clinician records ownership of the next manual step, not that a call was placed or an appointment changed.” |
| 4:45–5:05 | Under **Assign this synthetic case**, choose **Dr Sam Okafor · fictional duty clinician**. | The assignment and server time are saved. | “This proves explicit assignment and continuity comparison only; no workforce roster or capability matching is connected.” |
| 5:05–5:35 | Choose **Send 10-minute delay**. Return briefly to Patient, or wait for polling/refocus, then return to Clinician. | Both views show the same delayed state and shifted synthetic window. If permitted and the patient tab was hidden, a page-level alert may appear while the page remains open. | “A changed wait becomes visible without claiming a live ETA or background notification service.” |
| 5:35–5:50 | Choose **Start review**. | Status becomes **Clinician reviewing** and the human-review request is acknowledged. | “Review begins through an explicit clinician action.” |
| 5:50–6:15 | Show **Current-case operational measures**. Expand **Measures that still need service data**. | Available single-case timings and assignment/continuity values come from durable events; unsupported measures are `null` with reasons. | “The demonstrator reports what it can derive and states what it cannot. This is not cohort equality, safety or workload analytics.” |
| 6:15–6:55 | Show the compact observation and, if available in this browser session, raw synthetic metrics, provenance, uncertainty and proposed next step. Then choose **Approve message**. | Persisted and browser-session sources stay distinguishable. Approval changes the local workflow to **Message approved**. | “Rules own urgency and permitted actions. Narrative support cannot replace raw evidence or clinician approval.” |

Principles proven: exception-led work, explicit ownership without false fulfilment, honest measurement limits, provenance and bounded human-reviewed synthesis.

### Act 5 — Patient and clinician: close the loop

| Time | Point of view | Action | Expected result | Presenter line |
|---|---|---|---|---|
| 6:55–7:30 | Patient | Choose **Open patient view**. At **Clinician-approved follow-up**, choose **I need another time**, select **The camera or device is not working**, choose **Tomorrow evening**, then **Send barrier and request**. | The browser-session message response records the barrier and requested time. | “The product concept keeps follow-up two-way; this message workflow is not yet part of the durable server case.” |
| 7:30–7:50 | GP/clinician | Choose **View clinician queue**, show the barrier response, then choose **Close demo review**. | The synthetic operational review remains open until the explicit demo completion action. | “Patient acknowledgement is not silently treated as completion; Close demo review stores no real contact or clinical outcome.” |
| 7:50–8:00 | Patient | Return to **Patient**. | Waiting-room title reads **This review is complete** and no further waiting-room action is requested. | “The patient sees a definite endpoint, but no external record write-back has occurred.” |

Principles proven: two-way care, explicit demo completion and a clear patient endpoint without a fabricated contact outcome.

## 5. Alternative safety-stop demo

Run this after using **Reset demo** in the clinician view. Do not reuse a completed case.

| Point of view | Action | Expected result | Presenter line | Principle proven |
|---|---|---|---|---|
| Patient | Start the functional check. | The four-question safety gate appears before camera setup. | “Capture cannot begin until every safety question is answered.” | Safety before collection. |
| Patient | Select **Yes** for **New breathlessness** and **No** for the other questions. | A stop notice appears and the main action becomes **Stop this check**. | “A positive response is an exception, not a low-quality measurement.” | Safety responses cannot be normalised into routine metrics. |
| Patient | Choose **Stop this check**. | No movement result is saved. The durable case receives a human-review request with the reason **A safety check told me to stop**. The detailed safety card remains in this browser session. | “The camera remains off, no compact observation is stored and the bounded safety-stop request survives refresh.” | Data minimisation and fail-safe behaviour. |
| GP/clinician | Choose **View safety card**. | Clinician view shows the demo-local reason card, a persisted `safety-concern` human-review request and no movement metrics. | “The demonstrator opens a human route; it does not infer emergency severity or claim a production escalation.” | Human ownership and evidence integrity. |
| GP/clinician | Choose **Acknowledge follow-up**. | Follow-up is acknowledged but the case remains open. | “Acknowledging the work and completing it are different states.” | Explicit operational accountability. |
| GP/clinician | Explain that the approved organisational escalation would happen outside the demo, then choose **Close demo review**. | The synthetic review closes; no real clinical outcome is recorded. | “The prototype supports the hand-off; it does not replace clinical assessment or emergency procedures.” | Clear product boundary and human closure. |

## 6. Selected synthetic fixture routes

The executable catalogue contains 20 fictional fixtures. The following ten
waiting-room fixtures are the most useful for demonstrating the expanded flow
without completing every branch in one live case:

| Fixture | Use it to demonstrate |
|---|---|
| `wr-human-review-requested` | Unclear or contradictory information saved for human review without assigning urgency |
| `wr-evidence-received` | A compact functional observation persisted after the evidence gate |
| `wr-clinician-assigned` | A closed fictional continuity-clinician assignment |
| `wr-evidence-declined` | A saved decline reason with no observation |
| `wr-medication-check-recorded` | Bounded adherence and medication-access context |
| `wr-callback-requested` | A durable afternoon callback request without a call being placed |
| `wr-reschedule-requested` | A durable morning reschedule request without an appointment being created |
| `wr-contact-request-acknowledged` | A fictional afternoon callback acknowledged as accepted for manual follow-up; this records ownership only and does not place a call, create a booking, alter waiting-room status or assign urgency |
| `wr-access-preferences-recorded` | Staff assistance, interpreter, screen-reader format and phone-verification preferences |
| `wr-urgent-evidence-blocked` | Evidence receipt rejected without mutation when external governed state is already urgent |

These fixtures replay the same case reducer used by the synthetic demonstrator;
they are not loaded into the live D1 demo case and are not clinical data.

## 7. Recovery guide

| Problem | What to do | What to say |
|---|---|---|
| Wrong operational state or prior actions visible | Use **Reset demo** in Clinician view | “The supported case fields persist deliberately and reset is itself an authorised, audited demo command.” |
| Live camera unavailable | Cancel and use the labelled synthetic demo | “The demonstration result is deliberately synthetic and never presented as a patient measurement.” |
| Device readiness permission denied | Close the device check and continue with the explicit failure state | “The check reports the local barrier; it neither blocks the waiting-room route nor claims the appointment was changed.” |
| Browser alert does not appear | Show **Live status**, then refocus the patient tab or wait for the next 15-second refresh | “Alerts depend on permission and an open page; visible refresh remains the reliable demonstrator behaviour.” |
| Synthesis unavailable | Do not bypass the disabled approval; reload with no API key or use a verified configuration | “Clinical data remains visible and the failure cannot silently create a summary or enable approval.” |
| Delay button missing | Confirm the patient checked in before opening Clinician view | “Delay is an operational transition available only after check-in.” |
| Start review already completed | Reset the synthetic case before repeating the executive route | “The state advances only through explicit, version-checked actions.” |
| Window appears later than expected | Reset the synthetic case | “The window is server-owned but synthetic; it is not derived from live eMed capacity.” |

## 8. Questions to invite after the demo

- Which eMed pathway should be first: GP at Hand, private care or GLP-1 follow-up?
- What should the displayed service window mean operationally?
- Which current system owns patient identity, appointment, clinician assignment and notification state?
- Is continuity an assignment constraint, a preference or simply explanatory information?
- Which one evidence item would save the most clinician time in the first pilot?
- Who owns the clinical rules, safety case and patient-message templates?
- What is the approved integration route for importing context and writing back the outcome?
- Which outcome matters most: patient confidence, fewer abandoned waits, more complete cases, shorter handling time or fewer repeat contacts?

## 9. Claims that are safe to make

- “The prototype separates operational waiting state from clinical state.”
- “A human-review request cannot assign urgency in this implementation.”
- “A safety stop persists a closed human-review reason and stores no compact movement observation.”
- “The patient page polls every 15 seconds and can show permissioned page-level browser alerts while it remains open.”
- “Bounded evidence choice, medication, appointment-support and access-preference fields persist in the synthetic case.”
- “A clinician can acknowledge ownership or disposition of a callback or reschedule request, but acknowledgement never means that the request was fulfilled.”
- “Close demo review completes only the synthetic operational journey and stores no real contact or clinical outcome.”
- “Clinician journey measures cover one synthetic case and state why unsupported measures are unavailable.”
- “The current server route keeps deterministic rules in control of urgency and permitted actions.”
- “The camera demo processes pose landmarks locally and labels synthetic output.”
- “The demonstrator persists supported case fields and audits role-specific commands; approved eMed identity, external notifications and a confirmed record-integration route remain production requirements.”

## 10. Claims not to make

- “This is connected to eMed or a GP record.”
- “A real clinician has received the request.”
- “A callback, reschedule, interpreter, accessible format or verification request has been fulfilled.”
- “An appointment-support acknowledgement means that a call was placed or a booking was created or changed.”
- “Close demo review records a clinical or contact outcome.”
- “The browser alert works after the page closes or replaces SMS, email or push delivery.”
- “The fictional assignment matches workforce skill, capacity or availability.”
- “The journey measures are cohort equality, safety or workload analytics.”
- “The service window is a live ETA or guaranteed appointment time.”
- “AI triages the patient or decides urgency.”
- “The chair-stand check is clinically validated or a medical device.”
- “GP Connect can be used for this product without further onboarding and assurance.”
- “The current browser prototype is ready for real patient data.”
- “All seven proposals are production-complete.”
