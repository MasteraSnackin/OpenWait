import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

delete process.env.OPENAI_API_KEY;

const TEST_DATA_ROOT = new URL("../test-data/", import.meta.url);
const MANIFEST_URL = new URL("manifest.json", TEST_DATA_ROOT);
const FIXTURE_CATEGORIES = [
  "waiting-room",
  "clinical-summary",
  "device-reading",
];
const COMMON_FIXTURE_KEYS = [
  "$schema",
  "schemaVersion",
  "id",
  "category",
  "purpose",
];

let workerPromise;

function readJson(url) {
  return JSON.parse(readFileSync(url, "utf8"));
}

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertRecord(value, label) {
  assert.ok(isRecord(value), `${label} must be an object`);
  return value;
}

function assertExactKeys(value, expected, label) {
  assertRecord(value, label);
  assert.deepEqual(
    Object.keys(value).sort(),
    [...expected].sort(),
    `${label} contains missing or unsupported fields`,
  );
}

function assertOnlyKeys(value, allowed, label) {
  assertRecord(value, label);
  for (const key of Object.keys(value)) {
    assert.ok(allowed.includes(key), `${label}.${key} is not supported`);
  }
}

function assertNonEmptyString(value, label, maxLength = 2_000) {
  assert.equal(typeof value, "string", `${label} must be a string`);
  assert.equal(value, value.trim(), `${label} must not contain outer whitespace`);
  assert.ok(value.length > 0, `${label} must not be empty`);
  assert.ok(value.length <= maxLength, `${label} is too long`);
}

function assertFixtureId(value, label) {
  assertNonEmptyString(value, label, 80);
  assert.match(value, /^[a-z][a-z0-9-]{2,79}$/, `${label} has an invalid format`);
}

function assertTimestamp(value, label) {
  assert.equal(typeof value, "string", `${label} must be a UTC timestamp`);
  assert.match(
    value,
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
    `${label} must be a fixed millisecond-precision UTC timestamp`,
  );
  assert.equal(new Date(value).toISOString(), value, `${label} is invalid`);
}

function assertNullableTimestamp(value, label) {
  if (value !== null) assertTimestamp(value, label);
}

function assertNumberField(source, key, options) {
  const value = source[key];
  if (value === undefined) {
    assert.equal(options.required ?? false, false, `${key} is required`);
    return;
  }
  assert.equal(typeof value, "number", `${key} must be a number`);
  assert.ok(Number.isFinite(value), `${key} must be finite`);
  if (options.integer) assert.ok(Number.isInteger(value), `${key} must be an integer`);
  assert.ok(value >= options.min && value <= options.max, `${key} is out of range`);
}

function assertCommonFixture(fixture, entry) {
  assert.equal(
    fixture.$schema,
    "../schemas/fixture-v1.schema.json",
    `${entry.file} must reference the version 1 fixture schema`,
  );
  assert.equal(fixture.schemaVersion, 1, `${entry.file} has an unsupported version`);
  assert.equal(fixture.id, entry.id, `${entry.file} ID differs from the manifest`);
  assert.equal(
    fixture.category,
    entry.category,
    `${entry.file} category differs from the manifest`,
  );
  assertFixtureId(fixture.id, `${entry.file}.id`);
  assertNonEmptyString(fixture.purpose, `${entry.file}.purpose`, 500);
}

function validateCommandStep(step, fixtureId, index) {
  const label = `${fixtureId}.steps[${index}]`;
  assertExactKeys(step, ["actorRole", "at", "command", "payload"], label);
  assert.ok(ACTOR_ROLES.includes(step.actorRole), `${label}.actorRole is unsupported`);
  assert.ok(CASE_COMMANDS.includes(step.command), `${label}.command is unsupported`);
  assertTimestamp(step.at, `${label}.at`);
  assertRecord(step.payload, `${label}.payload`);

  const patient = "patient";
  const clinician = "clinician";
  switch (step.command) {
    case "set_preferences":
      assert.equal(step.actorRole, patient, `${label} must use the patient role`);
      assertExactKeys(
        step.payload,
        ["continuityPreference", "contactMode"],
        `${label}.payload`,
      );
      assert.ok(
        CONTINUITY_PREFERENCES.includes(step.payload.continuityPreference),
        `${label}.payload.continuityPreference is unsupported`,
      );
      assert.ok(
        CONTACT_MODES.includes(step.payload.contactMode),
        `${label}.payload.contactMode is unsupported`,
      );
      break;
    case "request_human_review":
      assert.equal(step.actorRole, patient, `${label} must use the patient role`);
      assertExactKeys(step.payload, ["reason"], `${label}.payload`);
      assert.ok(
        HUMAN_REVIEW_REASONS.includes(step.payload.reason),
        `${label}.payload.reason is unsupported`,
      );
      break;
    case "record_evidence_received":
      assert.equal(step.actorRole, patient, `${label} must use the patient role`);
      assertExactKeys(
        step.payload,
        step.payload.observation === undefined
          ? ["selectedSignal"]
          : ["selectedSignal", "observation"],
        `${label}.payload`,
      );
      assert.ok(
        SELECTED_SIGNALS.includes(step.payload.selectedSignal),
        `${label}.payload.selectedSignal is unsupported`,
      );
      if (step.payload.observation !== undefined) {
        assert.ok(
          isEvidenceObservationForSignal(
            step.payload.observation,
            step.payload.selectedSignal,
          ),
          `${label}.payload.observation is invalid for the selected signal`,
        );
      }
      break;
    case "decline_evidence":
      assert.equal(step.actorRole, patient, `${label} must use the patient role`);
      assertExactKeys(
        step.payload,
        ["selectedSignal", "reason"],
        `${label}.payload`,
      );
      assert.ok(SELECTED_SIGNALS.includes(step.payload.selectedSignal));
      assert.ok(EVIDENCE_DECLINE_REASONS.includes(step.payload.reason));
      break;
    case "record_medication_check":
      assert.equal(step.actorRole, patient, `${label} must use the patient role`);
      assertExactKeys(step.payload, ["adherence", "concern"], `${label}.payload`);
      assert.ok(MEDICATION_ADHERENCE_VALUES.includes(step.payload.adherence));
      assert.ok(MEDICATION_CONCERN_VALUES.includes(step.payload.concern));
      break;
    case "request_callback_or_reschedule":
      assert.equal(step.actorRole, patient, `${label} must use the patient role`);
      assertExactKeys(step.payload, ["kind", "timePreference"], `${label}.payload`);
      assert.ok(CONTACT_REQUEST_KINDS.includes(step.payload.kind));
      assert.ok(CONTACT_TIME_PREFERENCES.includes(step.payload.timePreference));
      break;
    case "acknowledge_contact_request":
      assert.equal(step.actorRole, clinician, `${label} must use the clinician role`);
      assertExactKeys(step.payload, ["outcome"], `${label}.payload`);
      assert.ok(
        CONTACT_REQUEST_ACKNOWLEDGEMENT_OUTCOMES.includes(step.payload.outcome),
        `${label}.payload.outcome is unsupported`,
      );
      break;
    case "set_access_preferences":
      assert.equal(step.actorRole, patient, `${label} must use the patient role`);
      assertExactKeys(
        step.payload,
        [
          "supportMode",
          "interpreterRequest",
          "accessibleFormatRequest",
          "verificationChannelPreference",
        ],
        `${label}.payload`,
      );
      assert.ok(SUPPORT_MODE_PREFERENCES.includes(step.payload.supportMode));
      assert.ok(INTERPRETER_REQUESTS.includes(step.payload.interpreterRequest));
      assert.ok(
        ACCESSIBLE_FORMAT_REQUESTS.includes(step.payload.accessibleFormatRequest),
      );
      assert.ok(
        VERIFICATION_CHANNEL_PREFERENCES.includes(
          step.payload.verificationChannelPreference,
        ),
      );
      break;
    case "send_delay":
      assert.equal(step.actorRole, clinician, `${label} must use the clinician role`);
      assertExactKeys(step.payload, ["delayMinutes"], `${label}.payload`);
      assert.ok(
        Number.isInteger(step.payload.delayMinutes) &&
          step.payload.delayMinutes >= 5 &&
          step.payload.delayMinutes <= 120,
        `${label}.payload.delayMinutes must be an integer from 5 to 120`,
      );
      break;
    case "assign_clinician":
      assert.equal(step.actorRole, clinician, `${label} must use the clinician role`);
      assertExactKeys(step.payload, ["assignee"], `${label}.payload`);
      assert.ok(SYNTHETIC_CLINICIAN_ASSIGNEES.includes(step.payload.assignee));
      break;
    case "check_in":
      assert.equal(step.actorRole, patient, `${label} must use the patient role`);
      assertExactKeys(step.payload, [], `${label}.payload`);
      break;
    case "start_review":
    case "complete_waiting_room":
    case "reset_demo":
      assert.equal(step.actorRole, clinician, `${label} must use the clinician role`);
      assertExactKeys(step.payload, [], `${label}.payload`);
      break;
    default:
      assert.fail(`${label}.command is unsupported`);
  }
}

function validateExpectedSnapshot(
  snapshot,
  fixtureId,
  suffix = "expectedSnapshot",
) {
  const label = `${fixtureId}.${suffix}`;
  assertExactKeys(
    snapshot,
    [
      "caseId",
      "responsibleService",
      "operationalStatus",
      "continuityPreference",
      "contactMode",
      "checkedInAt",
      "delayMinutes",
      "reviewStartedAt",
      "completedAt",
      "responseWindowStart",
      "responseWindowEnd",
      "selectedSignal",
      "evidenceStatus",
      "clinicalUrgency",
      "clinicianAssignment",
      "evidenceDecline",
      "evidenceObservation",
      "evidenceGate",
      "medicationCheck",
      "contactRequest",
      "accessPreferences",
      "version",
      "updatedAt",
      "humanReview",
    ],
    label,
  );
  assert.equal(snapshot.caseId, "synthetic-maya-042", `${label}.caseId is unexpected`);
  assertNonEmptyString(snapshot.responsibleService, `${label}.responsibleService`, 200);
  assert.ok(OPERATIONAL_STATUSES.includes(snapshot.operationalStatus));
  assert.ok(CONTINUITY_PREFERENCES.includes(snapshot.continuityPreference));
  assert.ok(CONTACT_MODES.includes(snapshot.contactMode));
  assertNullableTimestamp(snapshot.checkedInAt, `${label}.checkedInAt`);
  assertNullableTimestamp(snapshot.reviewStartedAt, `${label}.reviewStartedAt`);
  assertNullableTimestamp(snapshot.completedAt, `${label}.completedAt`);
  if (snapshot.delayMinutes !== null) {
    assert.ok(
      Number.isInteger(snapshot.delayMinutes) &&
        snapshot.delayMinutes >= 5 &&
        snapshot.delayMinutes <= 120,
      `${label}.delayMinutes is invalid`,
    );
  }
  assertTimestamp(snapshot.responseWindowStart, `${label}.responseWindowStart`);
  assertTimestamp(snapshot.responseWindowEnd, `${label}.responseWindowEnd`);
  assert.ok(
    snapshot.selectedSignal === null || SELECTED_SIGNALS.includes(snapshot.selectedSignal),
    `${label}.selectedSignal is unsupported`,
  );
  assert.ok(EVIDENCE_STATUSES.includes(snapshot.evidenceStatus));
  assert.ok(
    snapshot.clinicalUrgency === null ||
      ["routine", "priority", "urgent"].includes(snapshot.clinicalUrgency),
    `${label}.clinicalUrgency is unsupported`,
  );

  assertExactKeys(
    snapshot.clinicianAssignment,
    ["assignee", "assignedAt"],
    `${label}.clinicianAssignment`,
  );
  assert.ok(
    snapshot.clinicianAssignment.assignee === null ||
      SYNTHETIC_CLINICIAN_ASSIGNEES.includes(
        snapshot.clinicianAssignment.assignee,
      ),
  );
  assertNullableTimestamp(
    snapshot.clinicianAssignment.assignedAt,
    `${label}.clinicianAssignment.assignedAt`,
  );
  assert.equal(
    snapshot.clinicianAssignment.assignee === null,
    snapshot.clinicianAssignment.assignedAt === null,
    `${label}.clinicianAssignment must pair assignee and time`,
  );

  assertExactKeys(
    snapshot.evidenceDecline,
    ["reason", "declinedAt"],
    `${label}.evidenceDecline`,
  );
  assert.ok(
    snapshot.evidenceDecline.reason === null ||
      EVIDENCE_DECLINE_REASONS.includes(snapshot.evidenceDecline.reason),
  );
  assertNullableTimestamp(
    snapshot.evidenceDecline.declinedAt,
    `${label}.evidenceDecline.declinedAt`,
  );
  assert.equal(
    snapshot.evidenceDecline.reason === null,
    snapshot.evidenceDecline.declinedAt === null,
    `${label}.evidenceDecline must pair reason and time`,
  );

  if (snapshot.evidenceObservation !== null) {
    assert.ok(snapshot.selectedSignal !== null);
    assert.ok(
      isEvidenceObservationForSignal(
        snapshot.evidenceObservation,
        snapshot.selectedSignal,
      ),
      `${label}.evidenceObservation is invalid for the selected signal`,
    );
  }
  assertExactKeys(
    snapshot.evidenceGate,
    ["status", "approvedAt"],
    `${label}.evidenceGate`,
  );
  assert.ok(EVIDENCE_GATE_STATUSES.includes(snapshot.evidenceGate.status));
  assertNullableTimestamp(
    snapshot.evidenceGate.approvedAt,
    `${label}.evidenceGate.approvedAt`,
  );
  assert.equal(
    snapshot.evidenceGate.status === "demo-approved",
    snapshot.evidenceGate.approvedAt !== null,
    `${label}.evidenceGate approval status and time must agree`,
  );

  assertExactKeys(
    snapshot.medicationCheck,
    ["status", "adherence", "concern", "recordedAt"],
    `${label}.medicationCheck`,
  );
  assert.ok(["not-recorded", "recorded"].includes(snapshot.medicationCheck.status));
  assert.ok(
    snapshot.medicationCheck.adherence === null ||
      MEDICATION_ADHERENCE_VALUES.includes(snapshot.medicationCheck.adherence),
  );
  assert.ok(
    snapshot.medicationCheck.concern === null ||
      MEDICATION_CONCERN_VALUES.includes(snapshot.medicationCheck.concern),
  );
  assertNullableTimestamp(
    snapshot.medicationCheck.recordedAt,
    `${label}.medicationCheck.recordedAt`,
  );
  const medicationRecorded = snapshot.medicationCheck.status === "recorded";
  assert.equal(snapshot.medicationCheck.adherence !== null, medicationRecorded);
  assert.equal(snapshot.medicationCheck.concern !== null, medicationRecorded);
  assert.equal(snapshot.medicationCheck.recordedAt !== null, medicationRecorded);

  assertExactKeys(
    snapshot.contactRequest,
    [
      "status",
      "kind",
      "timePreference",
      "requestedAt",
      "outcome",
      "acknowledgedAt",
    ],
    `${label}.contactRequest`,
  );
  assert.ok(
    ["none", "requested", "acknowledged"].includes(
      snapshot.contactRequest.status,
    ),
  );
  assert.ok(
    snapshot.contactRequest.kind === null ||
      CONTACT_REQUEST_KINDS.includes(snapshot.contactRequest.kind),
  );
  assert.ok(
    snapshot.contactRequest.timePreference === null ||
      CONTACT_TIME_PREFERENCES.includes(snapshot.contactRequest.timePreference),
  );
  assertNullableTimestamp(
    snapshot.contactRequest.requestedAt,
    `${label}.contactRequest.requestedAt`,
  );
  assert.ok(
    snapshot.contactRequest.outcome === null ||
      CONTACT_REQUEST_ACKNOWLEDGEMENT_OUTCOMES.includes(
        snapshot.contactRequest.outcome,
      ),
  );
  assertNullableTimestamp(
    snapshot.contactRequest.acknowledgedAt,
    `${label}.contactRequest.acknowledgedAt`,
  );
  const contactExists = snapshot.contactRequest.status !== "none";
  const contactAcknowledged = snapshot.contactRequest.status === "acknowledged";
  assert.equal(snapshot.contactRequest.kind !== null, contactExists);
  assert.equal(snapshot.contactRequest.timePreference !== null, contactExists);
  assert.equal(snapshot.contactRequest.requestedAt !== null, contactExists);
  assert.equal(snapshot.contactRequest.outcome !== null, contactAcknowledged);
  assert.equal(
    snapshot.contactRequest.acknowledgedAt !== null,
    contactAcknowledged,
  );

  assertExactKeys(
    snapshot.accessPreferences,
    [
      "status",
      "supportMode",
      "interpreterRequest",
      "accessibleFormatRequest",
      "verificationChannelPreference",
      "updatedAt",
    ],
    `${label}.accessPreferences`,
  );
  assert.ok(
    ["not-recorded", "recorded"].includes(snapshot.accessPreferences.status),
  );
  assert.ok(
    snapshot.accessPreferences.supportMode === null ||
      SUPPORT_MODE_PREFERENCES.includes(snapshot.accessPreferences.supportMode),
  );
  assert.ok(
    snapshot.accessPreferences.interpreterRequest === null ||
      INTERPRETER_REQUESTS.includes(
        snapshot.accessPreferences.interpreterRequest,
      ),
  );
  assert.ok(
    snapshot.accessPreferences.accessibleFormatRequest === null ||
      ACCESSIBLE_FORMAT_REQUESTS.includes(
        snapshot.accessPreferences.accessibleFormatRequest,
      ),
  );
  assert.ok(
    snapshot.accessPreferences.verificationChannelPreference === null ||
      VERIFICATION_CHANNEL_PREFERENCES.includes(
        snapshot.accessPreferences.verificationChannelPreference,
      ),
  );
  assertNullableTimestamp(
    snapshot.accessPreferences.updatedAt,
    `${label}.accessPreferences.updatedAt`,
  );
  const accessRecorded = snapshot.accessPreferences.status === "recorded";
  assert.equal(snapshot.accessPreferences.supportMode !== null, accessRecorded);
  assert.equal(
    snapshot.accessPreferences.interpreterRequest !== null,
    accessRecorded,
  );
  assert.equal(
    snapshot.accessPreferences.accessibleFormatRequest !== null,
    accessRecorded,
  );
  assert.equal(
    snapshot.accessPreferences.verificationChannelPreference !== null,
    accessRecorded,
  );
  assert.equal(snapshot.accessPreferences.updatedAt !== null, accessRecorded);

  assert.ok(Number.isInteger(snapshot.version) && snapshot.version >= 1);
  assertTimestamp(snapshot.updatedAt, `${label}.updatedAt`);

  assertExactKeys(
    snapshot.humanReview,
    ["status", "reason", "requestedAt", "acknowledgedAt", "resolvedAt"],
    `${label}.humanReview`,
  );
  assert.ok(HUMAN_REVIEW_STATUSES.includes(snapshot.humanReview.status));
  assert.ok(
    snapshot.humanReview.reason === null ||
      HUMAN_REVIEW_REASONS.includes(snapshot.humanReview.reason),
  );
  assertNullableTimestamp(
    snapshot.humanReview.requestedAt,
    `${label}.humanReview.requestedAt`,
  );
  assertNullableTimestamp(
    snapshot.humanReview.acknowledgedAt,
    `${label}.humanReview.acknowledgedAt`,
  );
  assertNullableTimestamp(
    snapshot.humanReview.resolvedAt,
    `${label}.humanReview.resolvedAt`,
  );
}

function validateWaitingRoomFixture(fixture, entry) {
  const expectsError = Object.hasOwn(fixture, "expectedError");
  assertExactKeys(
    fixture,
    expectsError
      ? [
          ...COMMON_FIXTURE_KEYS,
          "baseTime",
          "initialClinicalUrgency",
          "steps",
          "expectedError",
        ]
      : [...COMMON_FIXTURE_KEYS, "baseTime", "steps", "expectedSnapshot"],
    entry.file,
  );
  assertCommonFixture(fixture, entry);
  assertTimestamp(fixture.baseTime, `${fixture.id}.baseTime`);
  assert.ok(Array.isArray(fixture.steps), `${fixture.id}.steps must be an array`);
  let previousTime = fixture.baseTime;
  fixture.steps.forEach((step, index) => {
    validateCommandStep(step, fixture.id, index);
    assert.ok(
      Date.parse(step.at) > Date.parse(previousTime),
      `${fixture.id}.steps must use strictly increasing times after baseTime`,
    );
    previousTime = step.at;
  });
  if (expectsError) {
    assert.equal(fixture.initialClinicalUrgency, "urgent");
    assertExactKeys(
      fixture.expectedError,
      ["stepIndex", "code", "messageIncludes", "snapshotBeforeError"],
      `${fixture.id}.expectedError`,
    );
    assert.ok(
      Number.isInteger(fixture.expectedError.stepIndex) &&
        fixture.expectedError.stepIndex >= 0 &&
        fixture.expectedError.stepIndex < fixture.steps.length,
      `${fixture.id}.expectedError.stepIndex is outside the step list`,
    );
    assert.ok(
      [
        "FORBIDDEN_COMMAND",
        "INVALID_TRANSITION",
        "DEMO_ONLY_COMMAND",
        "INVALID_CASE_STATE",
      ].includes(fixture.expectedError.code),
    );
    assertNonEmptyString(
      fixture.expectedError.messageIncludes,
      `${fixture.id}.expectedError.messageIncludes`,
      500,
    );
    validateExpectedSnapshot(
      fixture.expectedError.snapshotBeforeError,
      fixture.id,
      "expectedError.snapshotBeforeError",
    );
    assert.equal(
      fixture.expectedError.snapshotBeforeError.version,
      fixture.expectedError.stepIndex + 1,
      `${fixture.id} must advance only the steps before the expected error`,
    );
    assert.equal(
      fixture.expectedError.snapshotBeforeError.updatedAt,
      fixture.steps[fixture.expectedError.stepIndex - 1]?.at ?? fixture.baseTime,
    );
    return;
  }

  validateExpectedSnapshot(fixture.expectedSnapshot, fixture.id);
  assert.equal(
    fixture.expectedSnapshot.version,
    fixture.steps.length + 1,
    `${fixture.id} version must advance once per step`,
  );
  assert.equal(
    fixture.expectedSnapshot.updatedAt,
    fixture.steps.at(-1)?.at ?? fixture.baseTime,
    `${fixture.id} updatedAt must match its final action`,
  );
}

const CHAIR_STAND_KEYS = [
  "validRepetitions",
  "baselineRepetitions",
  "durationSeconds",
  "medianStandTimeSeconds",
  "paceChangePercent",
  "partialRepetitions",
  "usedHands",
  "captureConfidence",
];
const PATIENT_CONTEXT_KEYS = [
  "patientId",
  "displayName",
  "treatmentWeek",
  "weightChangeKg",
  "symptoms",
  "notes",
];

function validateChairStandRequest(chair, label) {
  assertOnlyKeys(chair, CHAIR_STAND_KEYS, label);
  assertNumberField(chair, "validRepetitions", {
    required: true,
    integer: true,
    min: 0,
    max: 100,
  });
  assertNumberField(chair, "baselineRepetitions", {
    integer: true,
    min: 0,
    max: 100,
  });
  assertNumberField(chair, "durationSeconds", {
    required: true,
    min: 1,
    max: 180,
  });
  assertNumberField(chair, "medianStandTimeSeconds", { min: 0.1, max: 60 });
  assertNumberField(chair, "paceChangePercent", { min: -100, max: 1_000 });
  assertNumberField(chair, "partialRepetitions", {
    integer: true,
    min: 0,
    max: 100,
  });
  assertNumberField(chair, "captureConfidence", { min: 0, max: 1 });
  if (chair.usedHands !== undefined) {
    assert.equal(typeof chair.usedHands, "boolean", `${label}.usedHands must be boolean`);
  }
}

function validatePatientContextRequest(context, label) {
  assertOnlyKeys(context, PATIENT_CONTEXT_KEYS, label);
  for (const [key, maxLength] of [
    ["patientId", 100],
    ["displayName", 80],
    ["notes", 2_000],
  ]) {
    if (context[key] !== undefined) {
      assertNonEmptyString(context[key], `${label}.${key}`, maxLength);
    }
  }
  if (context.patientId !== undefined) {
    assert.match(
      context.patientId,
      /^synthetic-/,
      `${label}.patientId must be visibly synthetic`,
    );
  }
  assertNumberField(context, "treatmentWeek", {
    integer: true,
    min: 0,
    max: 520,
  });
  assertNumberField(context, "weightChangeKg", { min: -200, max: 200 });
  if (context.symptoms !== undefined) {
    assert.ok(Array.isArray(context.symptoms), `${label}.symptoms must be an array`);
    assert.ok(context.symptoms.length <= 20, `${label}.symptoms has too many items`);
    context.symptoms.forEach((symptom, index) =>
      assertNonEmptyString(symptom, `${label}.symptoms[${index}]`, 200),
    );
  }
}

function validateClinicalFixture(fixture, entry) {
  assertExactKeys(
    fixture,
    [...COMMON_FIXTURE_KEYS, "request", "expected"],
    entry.file,
  );
  assertCommonFixture(fixture, entry);
  const request = assertRecord(fixture.request, `${fixture.id}.request`);
  const topLevelKeys = Object.hasOwn(request, "faceCheckIn")
    ? ["chairStand", "patientContext", "faceCheckIn"]
    : ["chairStand", "patientContext"];
  assertExactKeys(request, topLevelKeys, `${fixture.id}.request`);
  validateChairStandRequest(
    assertRecord(request.chairStand, `${fixture.id}.request.chairStand`),
    `${fixture.id}.request.chairStand`,
  );
  validatePatientContextRequest(
    assertRecord(request.patientContext, `${fixture.id}.request.patientContext`),
    `${fixture.id}.request.patientContext`,
  );
  if (request.faceCheckIn !== undefined) {
    assertExactKeys(
      request.faceCheckIn,
      ["selfReportedFeeling", "observedMovements"],
      `${fixture.id}.request.faceCheckIn`,
    );
    assertNonEmptyString(
      request.faceCheckIn.selfReportedFeeling,
      `${fixture.id}.request.faceCheckIn.selfReportedFeeling`,
      200,
    );
    assertExactKeys(
      request.faceCheckIn.observedMovements,
      ["browMovement"],
      `${fixture.id}.request.faceCheckIn.observedMovements`,
    );
    assert.equal(typeof request.faceCheckIn.observedMovements.browMovement, "boolean");
  }

  const expected = assertRecord(fixture.expected, `${fixture.id}.expected`);
  assertExactKeys(
    expected,
    ["status", "mode", "urgency", "evidenceIncludes", "errorIncludes"],
    `${fixture.id}.expected`,
  );
  assert.ok(Number.isInteger(expected.status) && expected.status >= 200 && expected.status <= 599);
  assert.ok(Array.isArray(expected.evidenceIncludes));
  expected.evidenceIncludes.forEach((snippet, index) =>
    assertNonEmptyString(snippet, `${fixture.id}.expected.evidenceIncludes[${index}]`, 500),
  );
  if (expected.status < 400) {
    assert.equal(expected.status, 200);
    assert.equal(expected.mode, "demo");
    assert.ok(["routine", "priority", "urgent"].includes(expected.urgency));
    assert.equal(expected.errorIncludes, null);
  } else {
    assert.equal(expected.mode, null);
    assert.equal(expected.urgency, null);
    assert.deepEqual(expected.evidenceIncludes, []);
    assertNonEmptyString(expected.errorIncludes, `${fixture.id}.expected.errorIncludes`, 500);
  }
}

function validateDeviceFixture(fixture, entry) {
  assertExactKeys(
    fixture,
    [...COMMON_FIXTURE_KEYS, "request", "expected"],
    entry.file,
  );
  assertCommonFixture(fixture, entry);
  assertExactKeys(fixture.request, ["image"], `${fixture.id}.request`);
  assert.equal(typeof fixture.request.image, "string");
  assert.match(
    fixture.request.image,
    /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/i,
  );
  assertExactKeys(
    fixture.expected,
    ["status", "mode", "measurementType", "needsConfirmation", "errorIncludes"],
    `${fixture.id}.expected`,
  );
  assert.ok(
    Number.isInteger(fixture.expected.status) &&
      fixture.expected.status >= 200 &&
      fixture.expected.status <= 599,
  );
  if (fixture.expected.status < 400) {
    assert.equal(fixture.expected.status, 200);
    assert.equal(fixture.expected.mode, "demo");
    assert.ok(["bp", "weight", "glucose", "unknown"].includes(fixture.expected.measurementType));
    assert.equal(fixture.expected.needsConfirmation, true);
    assert.equal(fixture.expected.errorIncludes, null);
  } else {
    assert.equal(fixture.expected.mode, null);
    assert.equal(fixture.expected.measurementType, null);
    assert.equal(fixture.expected.needsConfirmation, null);
    assertNonEmptyString(
      fixture.expected.errorIncludes,
      `${fixture.id}.expected.errorIncludes`,
      500,
    );
  }
}

function fixtureFilesOnDisk() {
  return FIXTURE_CATEGORIES.flatMap((category) =>
    readdirSync(new URL(`${category}/`, TEST_DATA_ROOT), { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
      .map((entry) => `${category}/${entry.name}`),
  ).sort();
}

function fixtureForEntry(entry) {
  return readJson(new URL(entry.file, TEST_DATA_ROOT));
}

function transpileTypeScriptModule(source, fileName) {
  const result = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
    fileName,
    reportDiagnostics: true,
  });
  const errors = (result.diagnostics ?? []).filter(
    (diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error,
  );
  assert.deepEqual(errors, [], `${fileName} must transpile for fixture tests`);
  return result.outputText;
}

function javaScriptDataUrl(source) {
  return `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
}

const caseDomainSource = readFileSync(
  new URL("../app/lib/case-domain.ts", import.meta.url),
  "utf8",
);
const domain = await import(
  javaScriptDataUrl(transpileTypeScriptModule(caseDomainSource, "case-domain.ts"))
);
const {
  ACCESSIBLE_FORMAT_REQUESTS,
  ACTOR_ROLES,
  CASE_COMMANDS,
  CONTACT_MODES,
  CONTACT_REQUEST_ACKNOWLEDGEMENT_OUTCOMES,
  CONTACT_REQUEST_KINDS,
  CONTACT_TIME_PREFERENCES,
  CONTINUITY_PREFERENCES,
  EVIDENCE_DECLINE_REASONS,
  EVIDENCE_GATE_STATUSES,
  EVIDENCE_STATUSES,
  HUMAN_REVIEW_REASONS,
  HUMAN_REVIEW_STATUSES,
  INTERPRETER_REQUESTS,
  MEDICATION_ADHERENCE_VALUES,
  MEDICATION_CONCERN_VALUES,
  OPERATIONAL_STATUSES,
  SELECTED_SIGNALS,
  SUPPORT_MODE_PREFERENCES,
  SYNTHETIC_CLINICIAN_ASSIGNEES,
  VERIFICATION_CHANNEL_PREFERENCES,
  CaseDomainError,
  applyCaseCommand,
  createSyntheticDemoCase,
  isEvidenceObservationForSignal,
  toCaseSnapshot,
} = domain;

async function getWorker() {
  workerPromise ??= import(
    new URL(
      `../dist/server/index.js?test-data=${process.pid}-${Date.now()}`,
      import.meta.url,
    ).href
  ).then((module) => module.default);
  return workerPromise;
}

async function postJson(path, value) {
  const worker = await getWorker();
  return worker.fetch(
    new Request(`http://localhost${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(value),
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

const manifest = readJson(MANIFEST_URL);
const fixtureEntries = Array.isArray(manifest.fixtures) ? manifest.fixtures : [];

test("test-data manifest and versioned schemas are strict and complete", () => {
  assertExactKeys(
    manifest,
    ["$schema", "schemaVersion", "description", "fictional", "fixtures"],
    "test-data/manifest.json",
  );
  assert.equal(manifest.$schema, "./schemas/manifest-v1.schema.json");
  assert.equal(manifest.schemaVersion, 1);
  assert.equal(manifest.fictional, true);
  assertNonEmptyString(manifest.description, "manifest.description", 500);
  assert.ok(fixtureEntries.length > 0, "manifest must list at least one fixture");

  const manifestSchema = readJson(
    new URL("schemas/manifest-v1.schema.json", TEST_DATA_ROOT),
  );
  const fixtureSchema = readJson(
    new URL("schemas/fixture-v1.schema.json", TEST_DATA_ROOT),
  );
  assert.equal(manifestSchema.$schema, "https://json-schema.org/draft/2020-12/schema");
  assert.equal(manifestSchema.additionalProperties, false);
  assert.equal(fixtureSchema.$schema, "https://json-schema.org/draft/2020-12/schema");
  assert.equal(fixtureSchema.oneOf.length, 3);
  for (const definition of [
    "waitingRoomFixture",
    "clinicalSummaryFixture",
    "deviceReadingFixture",
    "caseSnapshot",
    "clinicianAssignmentSnapshot",
    "evidenceDeclineSnapshot",
    "evidenceGateSnapshot",
    "medicationCheckSnapshot",
    "contactRequestAcknowledgementStep",
    "contactRequestSnapshot",
    "accessPreferencesSnapshot",
    "functionalEvidenceObservation",
    "expectedDomainError",
    "clinicalRequest",
    "clinicalRequestWithRejectedFaceContext",
    "deviceFixtureRequest",
  ]) {
    assert.equal(
      fixtureSchema.$defs[definition].additionalProperties,
      false,
      `${definition} must reject unsupported fields`,
    );
  }
  assert.equal(
    fixtureSchema.$defs.waitingRoomStep.oneOf.length,
    CASE_COMMANDS.length,
    "fixture schema must include every production case command",
  );
  assert.deepEqual(
    fixtureSchema.$defs.humanReviewStep.properties.payload.properties.reason.enum,
    [...HUMAN_REVIEW_REASONS],
  );
  assert.deepEqual(
    fixtureSchema.$defs.humanReviewSnapshot.properties.reason.enum.filter(
      (reason) => reason !== null,
    ),
    [...HUMAN_REVIEW_REASONS],
  );
  assert.deepEqual(
    fixtureSchema.$defs.contactRequestAcknowledgementStep.properties.payload
      .properties.outcome.enum,
    [...CONTACT_REQUEST_ACKNOWLEDGEMENT_OUTCOMES],
  );
  assert.deepEqual(
    fixtureSchema.$defs.contactRequestSnapshot.properties.outcome.enum.filter(
      (outcome) => outcome !== null,
    ),
    [...CONTACT_REQUEST_ACKNOWLEDGEMENT_OUTCOMES],
  );
  assert.deepEqual(
    [...fixtureSchema.$defs.caseSnapshot.required].sort(),
    [
      "caseId",
      "responsibleService",
      "operationalStatus",
      "continuityPreference",
      "contactMode",
      "checkedInAt",
      "delayMinutes",
      "reviewStartedAt",
      "completedAt",
      "responseWindowStart",
      "responseWindowEnd",
      "selectedSignal",
      "evidenceStatus",
      "clinicalUrgency",
      "clinicianAssignment",
      "evidenceDecline",
      "evidenceObservation",
      "evidenceGate",
      "medicationCheck",
      "contactRequest",
      "accessPreferences",
      "version",
      "updatedAt",
      "humanReview",
    ].sort(),
    "fixture schema must require the complete production snapshot",
  );

  const ids = new Set();
  const files = new Set();
  for (const entry of fixtureEntries) {
    assertExactKeys(entry, ["id", "category", "file"], "manifest fixture entry");
    assertFixtureId(entry.id, "manifest fixture ID");
    assert.ok(FIXTURE_CATEGORIES.includes(entry.category));
    assert.match(
      entry.file,
      /^(waiting-room|clinical-summary|device-reading)\/[a-z0-9-]+\.json$/,
    );
    assert.equal(entry.file.split("/", 1)[0], entry.category);
    assert.equal(ids.has(entry.id), false, `duplicate fixture ID ${entry.id}`);
    assert.equal(files.has(entry.file), false, `duplicate fixture file ${entry.file}`);
    ids.add(entry.id);
    files.add(entry.file);

    const source = readFileSync(new URL(entry.file, TEST_DATA_ROOT), "utf8");
    assert.doesNotMatch(
      source,
      /"(?:phoneNumber|telephoneNumber|nhsNumber|dateOfBirth|postalAddress)"\s*:/i,
      `${entry.file} contains a prohibited direct identifier field`,
    );
    assert.doesNotMatch(
      source,
      /(?:\+44\s?7\d{3}|07\d{3})\s?\d{3}\s?\d{3}/,
      `${entry.file} contains a UK mobile number`,
    );
    if (entry.category !== "device-reading") {
      assert.doesNotMatch(
        source,
        /data:image\//i,
        `${entry.file} must not contain raw image data`,
      );
    }
    const emails = source.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+/gi) ?? [];
    for (const email of emails) {
      assert.match(email, /\.invalid$/i, `${entry.file} contains a non-reserved email`);
    }
    const fixture = JSON.parse(source);
    assertCommonFixture(fixture, entry);
  }

  assert.deepEqual(
    fixtureFilesOnDisk(),
    [...files].sort(),
    "manifest must list every fixture file exactly once",
  );
});

for (const entry of fixtureEntries.filter(
  (candidate) => candidate.category === "waiting-room",
)) {
  test(`waiting-room fixture replays through production rules: ${entry.id}`, () => {
    const fixture = fixtureForEntry(entry);
    validateWaitingRoomFixture(fixture, entry);

    let current = createSyntheticDemoCase(fixture.baseTime);
    if (fixture.initialClinicalUrgency !== undefined) {
      current = {
        ...current,
        clinicalUrgency: fixture.initialClinicalUrgency,
      };
    }
    assert.match(
      current.patientEmail,
      /@example\.invalid$/,
      `${fixture.id} seed must use a reserved fictional email`,
    );
    const initialUrgency = current.clinicalUrgency;
    let observedExpectedError = false;
    for (const [index, step] of fixture.steps.entries()) {
      if (fixture.expectedError?.stepIndex === index) {
        assert.deepEqual(
          toCaseSnapshot(current),
          fixture.expectedError.snapshotBeforeError,
        );
        const beforeError = structuredClone(current);
        assert.throws(
          () =>
            applyCaseCommand(
              current,
              { command: step.command, payload: step.payload },
              { actorRole: step.actorRole, now: step.at, demoMode: true },
            ),
          (error) =>
            error instanceof CaseDomainError &&
            error.code === fixture.expectedError.code &&
            error.message.includes(fixture.expectedError.messageIncludes),
          `${fixture.id} must reject ${step.command} with the expected domain error`,
        );
        assert.deepEqual(
          current,
          beforeError,
          `${fixture.id} expected error must not mutate the aggregate`,
        );
        observedExpectedError = true;
        break;
      }
      current = applyCaseCommand(
        current,
        { command: step.command, payload: step.payload },
        { actorRole: step.actorRole, now: step.at, demoMode: true },
      );
      assert.equal(
        current.clinicalUrgency,
        initialUrgency,
        `${fixture.id}:${step.command} must not assign clinical urgency`,
      );
    }

    if (fixture.expectedError !== undefined) {
      assert.equal(observedExpectedError, true);
      return;
    }

    assert.deepEqual(toCaseSnapshot(current), fixture.expectedSnapshot);
  });
}

for (const entry of fixtureEntries.filter(
  (candidate) => candidate.category === "clinical-summary",
)) {
  test(`clinical-summary fixture uses the built contract: ${entry.id}`, async () => {
    const fixture = fixtureForEntry(entry);
    validateClinicalFixture(fixture, entry);

    const response = await postJson("/api/clinical-summary", fixture.request);
    assert.equal(response.status, fixture.expected.status);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.ok(response.headers.get("x-clinical-rules-version"));
    const body = await response.json();

    if (fixture.expected.errorIncludes !== null) {
      assert.equal(typeof body.error, "string");
      assert.match(
        body.error,
        new RegExp(fixture.expected.errorIncludes, "i"),
      );
      assert.equal(Object.hasOwn(body, "mode"), false);
      assert.equal(Object.hasOwn(body, "urgency"), false);
      assert.equal(Object.hasOwn(body, "evidence"), false);
      return;
    }

    assert.equal(body.mode, fixture.expected.mode);
    assert.equal(body.urgency, fixture.expected.urgency);
    assert.ok(Array.isArray(body.evidence));
    for (const snippet of fixture.expected.evidenceIncludes) {
      assert.ok(
        body.evidence.some((item) =>
          String(item).toLowerCase().includes(snippet.toLowerCase()),
        ),
        `${fixture.id} evidence must include ${JSON.stringify(snippet)}`,
      );
    }
  });
}

for (const entry of fixtureEntries.filter(
  (candidate) => candidate.category === "device-reading",
)) {
  test(`device-reading fixture uses the built contract: ${entry.id}`, async () => {
    const fixture = fixtureForEntry(entry);
    validateDeviceFixture(fixture, entry);

    const response = await postJson("/api/device-reading", fixture.request);
    assert.equal(response.status, fixture.expected.status);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const body = await response.json();

    if (fixture.expected.errorIncludes !== null) {
      assert.equal(typeof body.error, "string");
      assert.match(
        body.error,
        new RegExp(fixture.expected.errorIncludes, "i"),
      );
      assert.equal(Object.hasOwn(body, "mode"), false);
      assert.equal(Object.hasOwn(body, "measurementType"), false);
      return;
    }

    assert.equal(body.mode, fixture.expected.mode);
    assert.equal(body.measurementType, fixture.expected.measurementType);
    assert.equal(body.needsConfirmation, fixture.expected.needsConfirmation);
    assertRecord(body.values, `${fixture.id} response values`);
    assert.ok(
      Object.values(body.values).every((value) => value === null),
      `${fixture.id} demo response must not invent a reading`,
    );
  });
}
