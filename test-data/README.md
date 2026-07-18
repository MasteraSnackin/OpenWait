# OpenWait synthetic test data

This pack contains executable, fictional scenarios for the waiting-room state
model and the two evidence APIs. It is intended for development, regression
testing, demonstrations and product walkthroughs. It is not a clinical dataset
and must not be used to make decisions about a real person.

The catalogue contains 20 fixtures: 13 waiting-room scenarios, five clinical
summary scenarios and two device-reading scenarios.

## Run the pack

```bash
npm run test:data
```

The command builds the application, validates every listed fixture and then:

- replays waiting-room steps through the same case reducer used by the synthetic demonstrator;
- sends clinical-summary fixtures through the built API route; and
- sends device-reading fixtures through the built API route.

The normal `npm test` command also runs these checks.

## Contents

| Area | Coverage |
|---|---|
| `waiting-room/` | Booking, access and contact preferences, clinician acknowledgement of a contact request, check-in, human review, assignment, evidence receipt or decline, medication check, delay, clinician review and completion |
| `clinical-summary/` | Routine, priority and urgent deterministic outcomes plus rejected unsupported and face-context inputs |
| `device-reading/` | A non-clinical placeholder image and a declared-MIME mismatch |
| `schemas/` | Strict version 1 fixture and manifest contracts for editor and tooling support |

`manifest.json` is the authoritative inventory. The validation test rejects
unlisted JSON files, missing files, duplicate identifiers and unsupported
fields.

## Scenario catalogue

| Fixture ID | Expected state or outcome |
|---|---|
| `wr-booked-default` | Booked for video with the continuity team; functional evidence requested |
| `wr-check-in-soonest-phone` | Checked in by phone with the first appropriate clinician preference |
| `wr-human-review-requested` | Contradictory information reported for human review while operational state remains booked and urgency remains unset |
| `wr-delayed-review-complete` | Checked in, delayed, reviewed and explicitly completed; human request resolved |
| `wr-evidence-received` | Checked in with a compact synthetic functional observation persisted; urgency remains unset |
| `wr-clinician-assigned` | Open case assigned to a supported synthetic continuity clinician |
| `wr-evidence-declined` | Checked in with evidence declined for a closed access/support reason and no observation stored |
| `wr-medication-check-recorded` | Closed adherence and medication-access values persisted without assigning urgency |
| `wr-callback-requested` | Afternoon callback request persisted without a phone number |
| `wr-reschedule-requested` | Morning reschedule request persisted without creating an appointment |
| `wr-contact-request-acknowledged` | Clinician accepts ownership of an afternoon callback request without placing a call, creating a booking or changing urgency |
| `wr-access-preferences-recorded` | Staff assistance, interpreter, screen-reader format and phone verification preferences persisted |
| `wr-urgent-evidence-blocked` | Evidence receipt rejected without mutation when external governed state already marks the case urgent |
| `cs-routine` | HTTP 200 with deterministic `routine` urgency |
| `cs-priority-functional-decline` | HTTP 200 with deterministic `priority` urgency |
| `cs-urgent-red-flag` | HTTP 200 with deterministic `urgent` urgency from a supported red-flag label |
| `cs-invalid-unsupported-symptom` | HTTP 400; negated free text is rejected |
| `cs-invalid-face-context` | HTTP 400; face context is excluded from clinical synthesis |
| `dr-valid-demo-image` | HTTP 200; unknown reading, no invented values and confirmation required |
| `dr-invalid-mime-mismatch` | HTTP 400; bytes that do not match the declared image type are rejected |

## Data rules

- Every case, name, identifier, reading and timestamp is synthetic.
- Any email address added to this pack must use the reserved `.invalid` domain.
- Do not add NHS numbers, dates of birth, real phone numbers, addresses,
  appointment references or records copied from eMed or a GP system.
- Use fixed UTC timestamps so results remain repeatable.
- Images must be generated test artefacts with no person, face or real device
  display. The included image is a one-pixel placeholder.
- Keep `OPENAI_API_KEY` unset for these scenarios. Expected urgency is produced
  by the deterministic rules; the test runner explicitly removes the key.
- Do not load this pack into D1. The current demonstrator intentionally exposes
  one server-owned synthetic case, and its reset command remains the supported
  way to restore that live demo.

## Add a fixture

1. Copy a fixture from the relevant directory and give it a unique ID.
2. Keep `schemaVersion` at `1` and retain the local `$schema` reference.
3. Add the relative path and category to `manifest.json`.
4. State the expected result explicitly. Invalid API inputs must include the
   expected error text and must not claim an urgency or processing mode.
5. Run `npm run test:data` before using the fixture.

Waiting-room fixtures begin with the production synthetic seed at `baseTime`.
Each step is applied in order using its stated actor role and UTC time. The
complete public snapshot must match `expectedSnapshot`; partial expectations
are deliberately not supported.

`wr-urgent-evidence-blocked` is the sole exception to the normal seed. It sets
only `initialClinicalUrgency` because no patient or clinician waiting-room
command is allowed to create that state. The fixture then proves that the next
evidence command is rejected and that the pre-error snapshot is unchanged.
