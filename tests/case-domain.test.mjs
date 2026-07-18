import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const CASE_CREATED_AT = "2026-07-18T09:00:00.000Z";
const COMMAND_TIME = "2026-07-18T09:05:00.000Z";

const caseDomainSource = readFileSync(
  new URL("../app/lib/case-domain.ts", import.meta.url),
  "utf8",
);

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
  assert.deepEqual(errors, [], `${fileName} must transpile for its tests`);
  return result.outputText;
}

function javaScriptDataUrl(source) {
  return `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
}

const caseDomainModuleUrl = javaScriptDataUrl(
  transpileTypeScriptModule(caseDomainSource, "case-domain.ts"),
);
const domain = await import(caseDomainModuleUrl);
const {
  CaseDomainError,
  applyCaseCommand,
  createSyntheticDemoCase,
  isEvidenceObservationForSignal,
  toCaseSnapshot,
} = domain;

const caseApiSource = readFileSync(
  new URL("../app/lib/case-api.ts", import.meta.url),
  "utf8",
).replace('from "./case-domain"', `from "${caseDomainModuleUrl}"`);
const caseApiModuleUrl = javaScriptDataUrl(
  transpileTypeScriptModule(caseApiSource, "case-api.ts"),
);
const { parseCaseCommandRequest } = await import(caseApiModuleUrl);

const runtimeStubModuleUrl = javaScriptDataUrl(`
  export function isDemoMode() { return true; }
  export function readRuntimeString() { return undefined; }
`);
const caseAuthSource = readFileSync(
  new URL("../app/lib/case-auth.ts", import.meta.url),
  "utf8",
).replace('from "./runtime-env"', `from "${runtimeStubModuleUrl}"`);
const caseAuthModuleUrl = javaScriptDataUrl(
  transpileTypeScriptModule(caseAuthSource, "case-auth.ts"),
);
const caseServiceSource = readFileSync(
  new URL("../app/lib/case-service.ts", import.meta.url),
  "utf8",
)
  .replace('from "./case-auth"', `from "${caseAuthModuleUrl}"`)
  .replace('from "./case-domain"', `from "${caseDomainModuleUrl}"`);
const caseServiceModuleUrl = javaScriptDataUrl(
  transpileTypeScriptModule(caseServiceSource, "case-service.ts"),
);
const { executeCaseCommand } = await import(caseServiceModuleUrl);

function makeCase(overrides = {}) {
  const base = createSyntheticDemoCase(CASE_CREATED_AT);
  return {
    ...base,
    ...overrides,
    humanReview: {
      ...base.humanReview,
      ...(overrides.humanReview ?? {}),
    },
  };
}

function expectDomainError(callback, code) {
  assert.throws(
    callback,
    (error) =>
      error instanceof CaseDomainError &&
      error.code === code &&
      typeof error.message === "string" &&
      error.message.length > 0,
    `Expected CaseDomainError ${code}`,
  );
}

function deepFreeze(value) {
  if (value === null || typeof value !== "object" || Object.isFrozen(value)) {
    return value;
  }

  Object.freeze(value);
  for (const child of Object.values(value)) deepFreeze(child);
  return value;
}

function commandFixture(command) {
  switch (command) {
    case "set_preferences":
      return {
        current: makeCase(),
        input: {
          command,
          payload: { continuityPreference: "soonest", contactMode: "phone" },
        },
        actorRole: "patient",
      };
    case "check_in":
      return {
        current: makeCase(),
        input: { command, payload: {} },
        actorRole: "patient",
      };
    case "request_human_review":
      return {
        current: makeCase(),
        input: { command, payload: { reason: "symptoms-changed" } },
        actorRole: "patient",
      };
    case "record_evidence_received":
      return {
        current: makeCase(),
        input: { command, payload: { selectedSignal: "functional" } },
        actorRole: "patient",
      };
    case "decline_evidence":
      return {
        current: makeCase(),
        input: {
          command,
          payload: {
            selectedSignal: "functional",
            reason: "prefer-human-review",
          },
        },
        actorRole: "patient",
      };
    case "record_medication_check":
      return {
        current: makeCase(),
        input: {
          command,
          payload: {
            adherence: "some-missed",
            concern: "supply-or-access-problem",
          },
        },
        actorRole: "patient",
      };
    case "request_callback_or_reschedule":
      return {
        current: makeCase(),
        input: {
          command,
          payload: { kind: "callback", timePreference: "afternoon" },
        },
        actorRole: "patient",
      };
    case "acknowledge_contact_request":
      return {
        current: makeCase({
          contactRequest: {
            status: "requested",
            kind: "callback",
            timePreference: "afternoon",
            requestedAt: "2026-07-18T09:02:00.000Z",
            outcome: null,
            acknowledgedAt: null,
          },
        }),
        input: {
          command,
          payload: { outcome: "manual-follow-up-accepted" },
        },
        actorRole: "clinician",
      };
    case "set_access_preferences":
      return {
        current: makeCase(),
        input: {
          command,
          payload: {
            supportMode: "carer-supported",
            interpreterRequest: "requested",
            accessibleFormatRequest: "easy-read",
            verificationChannelPreference: "sms",
          },
        },
        actorRole: "patient",
      };
    case "send_delay":
      return {
        current: makeCase({ operationalStatus: "checked-in" }),
        input: { command, payload: { delayMinutes: 15 } },
        actorRole: "clinician",
      };
    case "assign_clinician":
      return {
        current: makeCase(),
        input: {
          command,
          payload: { assignee: "synthetic-continuity-clinician" },
        },
        actorRole: "clinician",
      };
    case "start_review":
      return {
        current: makeCase({ operationalStatus: "checked-in" }),
        input: { command, payload: {} },
        actorRole: "clinician",
      };
    case "complete_waiting_room":
      return {
        current: makeCase({ operationalStatus: "clinician-ready" }),
        input: { command, payload: {} },
        actorRole: "clinician",
      };
    case "reset_demo":
      return {
        current: makeCase({ operationalStatus: "complete" }),
        input: { command, payload: {} },
        actorRole: "clinician",
        demoMode: true,
      };
    default:
      assert.fail(`Missing fixture for ${command}`);
  }
}

function createMemoryRepository(initialCase) {
  let current = structuredClone(initialCase);
  const replays = new Map();
  let commitCount = 0;
  let getCaseCount = 0;

  return {
    async getCase(caseId) {
      getCaseCount += 1;
      return caseId === current.caseId ? structuredClone(current) : null;
    },

    async findCommandReplay(caseId, idempotencyKey) {
      const replay = replays.get(`${caseId}:${idempotencyKey}`);
      return replay ? structuredClone(replay) : null;
    },

    async commitCommand(input) {
      commitCount += 1;
      if (
        input.current.caseId !== current.caseId ||
        input.current.version !== current.version
      ) {
        return false;
      }

      current = structuredClone(input.next);
      replays.set(`${current.caseId}:${input.idempotencyKey}`, {
        actorRole: input.actorRole,
        actorEmail: input.actorEmail,
        command: input.command.command,
        requestFingerprint: input.requestFingerprint,
        case: toCaseSnapshot(current),
      });
      return true;
    },

    inspect() {
      return {
        case: structuredClone(current),
        commitCount,
        getCaseCount,
        replayCount: replays.size,
      };
    },
  };
}

test("case command permissions enforce the complete patient and clinician role matrix", () => {
  const patientCommands = [
    "set_preferences",
    "check_in",
    "request_human_review",
    "record_evidence_received",
    "decline_evidence",
    "record_medication_check",
    "request_callback_or_reschedule",
    "set_access_preferences",
  ];
  const clinicianCommands = [
    "send_delay",
    "assign_clinician",
    "acknowledge_contact_request",
    "start_review",
    "complete_waiting_room",
    "reset_demo",
  ];

  for (const command of [...patientCommands, ...clinicianCommands]) {
    const fixture = commandFixture(command);
    const next = applyCaseCommand(fixture.current, fixture.input, {
      actorRole: fixture.actorRole,
      now: COMMAND_TIME,
      demoMode: fixture.demoMode,
    });
    assert.equal(next.version, fixture.current.version + 1, command);

    const forbiddenRole =
      fixture.actorRole === "patient" ? "clinician" : "patient";
    expectDomainError(
      () =>
        applyCaseCommand(fixture.current, fixture.input, {
          actorRole: forbiddenRole,
          now: COMMAND_TIME,
          demoMode: true,
        }),
      "FORBIDDEN_COMMAND",
    );
  }
});

test("the normal waiting-room path follows server-owned transitions and timestamps", () => {
  let current = makeCase({ clinicalUrgency: "priority" });

  current = applyCaseCommand(
    current,
    {
      command: "set_preferences",
      payload: { continuityPreference: "soonest", contactMode: "phone" },
    },
    { actorRole: "patient", now: "2026-07-18T09:01:00.000Z" },
  );
  assert.equal(current.operationalStatus, "booked");
  assert.equal(current.continuityPreference, "soonest");
  assert.equal(current.contactMode, "phone");
  assert.equal(current.responseWindowStart, "2026-07-18T09:00:00.000Z");
  assert.equal(current.responseWindowEnd, "2026-07-18T09:20:00.000Z");

  current = applyCaseCommand(
    current,
    { command: "check_in", payload: {} },
    { actorRole: "patient", now: "2026-07-18T09:02:00.000Z" },
  );
  assert.equal(current.operationalStatus, "checked-in");
  assert.equal(current.checkedInAt, "2026-07-18T09:02:00.000Z");

  current = applyCaseCommand(
    current,
    { command: "send_delay", payload: { delayMinutes: 15 } },
    { actorRole: "clinician", now: "2026-07-18T09:03:00.000Z" },
  );
  assert.equal(current.operationalStatus, "delayed");
  assert.equal(current.delayMinutes, 15);
  assert.equal(current.responseWindowStart, "2026-07-18T09:15:00.000Z");
  assert.equal(current.responseWindowEnd, "2026-07-18T09:35:00.000Z");

  current = applyCaseCommand(
    current,
    { command: "start_review", payload: {} },
    { actorRole: "clinician", now: "2026-07-18T09:04:00.000Z" },
  );
  assert.equal(current.operationalStatus, "clinician-ready");
  assert.equal(current.reviewStartedAt, "2026-07-18T09:04:00.000Z");

  current = applyCaseCommand(
    current,
    { command: "complete_waiting_room", payload: {} },
    { actorRole: "clinician", now: COMMAND_TIME },
  );
  assert.equal(current.operationalStatus, "complete");
  assert.equal(current.completedAt, COMMAND_TIME);
  assert.equal(current.version, 6);
  assert.equal(current.clinicalUrgency, "priority");
});

test("continuity preference changes shift the service window reversibly without cumulative drift", () => {
  const initial = makeCase();

  const contactOnly = applyCaseCommand(
    initial,
    {
      command: "set_preferences",
      payload: { continuityPreference: "usual-team", contactMode: "phone" },
    },
    { actorRole: "patient", now: "2026-07-18T09:01:00.000Z" },
  );
  assert.equal(contactOnly.responseWindowStart, initial.responseWindowStart);
  assert.equal(contactOnly.responseWindowEnd, initial.responseWindowEnd);

  const soonest = applyCaseCommand(
    contactOnly,
    {
      command: "set_preferences",
      payload: { continuityPreference: "soonest", contactMode: "phone" },
    },
    { actorRole: "patient", now: "2026-07-18T09:02:00.000Z" },
  );
  assert.equal(soonest.responseWindowStart, "2026-07-18T09:00:00.000Z");
  assert.equal(soonest.responseWindowEnd, "2026-07-18T09:20:00.000Z");

  const samePreference = applyCaseCommand(
    soonest,
    {
      command: "set_preferences",
      payload: { continuityPreference: "soonest", contactMode: "video" },
    },
    { actorRole: "patient", now: "2026-07-18T09:03:00.000Z" },
  );
  assert.equal(samePreference.responseWindowStart, soonest.responseWindowStart);
  assert.equal(samePreference.responseWindowEnd, soonest.responseWindowEnd);

  const usualTeamAgain = applyCaseCommand(
    samePreference,
    {
      command: "set_preferences",
      payload: { continuityPreference: "usual-team", contactMode: "video" },
    },
    { actorRole: "patient", now: "2026-07-18T09:04:00.000Z" },
  );
  assert.equal(usualTeamAgain.responseWindowStart, initial.responseWindowStart);
  assert.equal(usualTeamAgain.responseWindowEnd, initial.responseWindowEnd);
});

test("invalid operational transitions fail without changing the aggregate", () => {
  const scenarios = [
    {
      label: "preferences after check-in",
      current: makeCase({ operationalStatus: "checked-in" }),
      input: {
        command: "set_preferences",
        payload: { continuityPreference: "soonest", contactMode: "phone" },
      },
      actorRole: "patient",
    },
    {
      label: "repeat check-in",
      current: makeCase({ operationalStatus: "checked-in" }),
      input: { command: "check_in", payload: {} },
      actorRole: "patient",
    },
    {
      label: "human review after completion",
      current: makeCase({ operationalStatus: "complete" }),
      input: {
        command: "request_human_review",
        payload: { reason: "help-needed" },
      },
      actorRole: "patient",
    },
    {
      label: "delay before check-in",
      current: makeCase(),
      input: { command: "send_delay", payload: { delayMinutes: 10 } },
      actorRole: "clinician",
    },
    {
      label: "review before check-in or human request",
      current: makeCase(),
      input: { command: "start_review", payload: {} },
      actorRole: "clinician",
    },
    {
      label: "completion before clinician review",
      current: makeCase({ operationalStatus: "checked-in" }),
      input: { command: "complete_waiting_room", payload: {} },
      actorRole: "clinician",
    },
    {
      label: "evidence already received",
      current: makeCase({ evidenceStatus: "received" }),
      input: {
        command: "record_evidence_received",
        payload: { selectedSignal: "functional" },
      },
      actorRole: "patient",
    },
  ];

  for (const scenario of scenarios) {
    const before = structuredClone(scenario.current);
    expectDomainError(
      () =>
        applyCaseCommand(scenario.current, scenario.input, {
          actorRole: scenario.actorRole,
          now: COMMAND_TIME,
        }),
      "INVALID_TRANSITION",
    );
    assert.deepEqual(scenario.current, before, scenario.label);
  }
});

test("a human-review request is acknowledged and resolved without assigning urgency", () => {
  const initial = makeCase({ clinicalUrgency: "urgent" });
  const requested = applyCaseCommand(
    initial,
    {
      command: "request_human_review",
      payload: { reason: "symptoms-changed" },
    },
    { actorRole: "patient", now: "2026-07-18T09:01:00.000Z" },
  );
  assert.deepEqual(requested.humanReview, {
    status: "requested",
    reason: "symptoms-changed",
    requestedAt: "2026-07-18T09:01:00.000Z",
    acknowledgedAt: null,
    resolvedAt: null,
  });
  assert.equal(requested.operationalStatus, "booked");
  assert.equal(requested.clinicalUrgency, "urgent");

  const acknowledged = applyCaseCommand(
    requested,
    { command: "start_review", payload: {} },
    { actorRole: "clinician", now: "2026-07-18T09:02:00.000Z" },
  );
  assert.equal(acknowledged.operationalStatus, "clinician-ready");
  assert.equal(acknowledged.humanReview.status, "acknowledged");
  assert.equal(
    acknowledged.humanReview.acknowledgedAt,
    "2026-07-18T09:02:00.000Z",
  );
  assert.equal(acknowledged.clinicalUrgency, "urgent");

  const resolved = applyCaseCommand(
    acknowledged,
    { command: "complete_waiting_room", payload: {} },
    { actorRole: "clinician", now: "2026-07-18T09:03:00.000Z" },
  );
  assert.equal(resolved.humanReview.status, "resolved");
  assert.equal(
    resolved.humanReview.acknowledgedAt,
    acknowledged.humanReview.acknowledgedAt,
  );
  assert.equal(resolved.humanReview.resolvedAt, "2026-07-18T09:03:00.000Z");
  assert.equal(resolved.clinicalUrgency, "urgent");
  assert.equal(resolved.version, initial.version + 3);
});

test("acknowledging a late human-review request preserves the original review start", () => {
  const reviewStartedAt = "2026-07-18T09:02:00.000Z";
  const current = makeCase({
    operationalStatus: "clinician-ready",
    reviewStartedAt,
    humanReview: {
      status: "requested",
      reason: "help-needed",
      requestedAt: "2026-07-18T09:04:00.000Z",
      acknowledgedAt: null,
      resolvedAt: null,
    },
  });

  const acknowledged = applyCaseCommand(
    current,
    { command: "start_review", payload: {} },
    { actorRole: "clinician", now: "2026-07-18T09:05:00.000Z" },
  );

  assert.equal(acknowledged.reviewStartedAt, reviewStartedAt);
  assert.equal(acknowledged.humanReview.status, "acknowledged");
  assert.equal(
    acknowledged.humanReview.acknowledgedAt,
    "2026-07-18T09:05:00.000Z",
  );
});

test("every non-reset command preserves the existing clinical urgency", () => {
  const commands = [
    "set_preferences",
    "check_in",
    "request_human_review",
    "record_evidence_received",
    "decline_evidence",
    "record_medication_check",
    "request_callback_or_reschedule",
    "acknowledge_contact_request",
    "set_access_preferences",
    "send_delay",
    "assign_clinician",
    "start_review",
    "complete_waiting_room",
  ];

  for (const command of commands) {
    const fixture = commandFixture(command);
    const urgency =
      command === "record_evidence_received" ? "priority" : "urgent";
    const current = makeCase({
      ...fixture.current,
      clinicalUrgency: urgency,
    });
    const next = applyCaseCommand(current, fixture.input, {
      actorRole: fixture.actorRole,
      now: COMMAND_TIME,
    });
    assert.equal(next.clinicalUrgency, urgency, command);
    assert.equal(next.version, current.version + 1, command);
  }
});

test("evidence completion accepts only the active requested signal and stores no raw evidence", () => {
  const signals = ["functional", "home-reading", "self-report"];

  for (const selectedSignal of signals) {
    const current = makeCase({
      selectedSignal,
      evidenceStatus: "requested",
      clinicalUrgency: "priority",
    });
    const next = applyCaseCommand(
      current,
      {
        command: "record_evidence_received",
        payload: { selectedSignal },
      },
      { actorRole: "patient", now: COMMAND_TIME },
    );

    assert.equal(next.selectedSignal, selectedSignal);
    assert.equal(next.evidenceStatus, "received");
    assert.equal(next.clinicalUrgency, "priority");
    assert.equal(next.version, current.version + 1);
    assert.deepEqual(Object.keys(next).sort(), Object.keys(current).sort());

    const mismatchedSignal =
      selectedSignal === "functional" ? "home-reading" : "functional";
    expectDomainError(
      () =>
        applyCaseCommand(
          current,
          {
            command: "record_evidence_received",
            payload: { selectedSignal: mismatchedSignal },
          },
          { actorRole: "patient", now: COMMAND_TIME },
        ),
      "INVALID_TRANSITION",
    );
  }

  for (const evidenceStatus of [
    "not-requested",
    "received",
    "declined",
    "unsuitable",
    "failed",
  ]) {
    const current = makeCase({ evidenceStatus });
    expectDomainError(
      () =>
        applyCaseCommand(
          current,
          {
            command: "record_evidence_received",
            payload: { selectedSignal: "functional" },
          },
          { actorRole: "patient", now: COMMAND_TIME },
        ),
      "INVALID_TRANSITION",
    );
  }

  const completedCase = makeCase({
    operationalStatus: "complete",
    evidenceStatus: "requested",
    selectedSignal: "functional",
  });
  expectDomainError(
    () =>
      applyCaseCommand(
        completedCase,
        {
          command: "record_evidence_received",
          payload: { selectedSignal: "functional" },
        },
        { actorRole: "patient", now: COMMAND_TIME },
      ),
    "INVALID_TRANSITION",
  );
});

test("expanded human-review reasons remain operational requests and never assign urgency", () => {
  const reasons = [
    "information-unclear-or-contradictory",
    "timeframe-concern",
    "repeat-problem",
    "access-or-vulnerability-support",
    "clinical-complexity-or-unsupported-pathway",
    "safety-concern",
  ];

  for (const reason of reasons) {
    const current = makeCase({ clinicalUrgency: null });
    const next = applyCaseCommand(
      current,
      { command: "request_human_review", payload: { reason } },
      { actorRole: "patient", now: COMMAND_TIME },
    );
    assert.equal(next.humanReview.reason, reason);
    assert.equal(next.humanReview.status, "requested");
    assert.equal(next.operationalStatus, "booked");
    assert.equal(next.clinicalUrgency, null);
  }
});

test("clinician assignment is closed, synthetic, clinician-only and durable", () => {
  for (const assignee of [
    "synthetic-continuity-clinician",
    "synthetic-duty-clinician",
  ]) {
    const current = makeCase({ clinicalUrgency: "priority" });
    const next = applyCaseCommand(
      current,
      { command: "assign_clinician", payload: { assignee } },
      { actorRole: "clinician", now: COMMAND_TIME },
    );
    assert.deepEqual(next.clinicianAssignment, {
      assignee,
      assignedAt: COMMAND_TIME,
    });
    assert.equal(next.clinicalUrgency, "priority");
  }

  expectDomainError(
    () =>
      applyCaseCommand(
        makeCase({ operationalStatus: "complete" }),
        {
          command: "assign_clinician",
          payload: { assignee: "synthetic-duty-clinician" },
        },
        { actorRole: "clinician", now: COMMAND_TIME },
      ),
    "INVALID_TRANSITION",
  );
});

test("evidence can be declined with a closed reason while urgent receipt remains paused", () => {
  const urgent = makeCase({ clinicalUrgency: "urgent" });
  expectDomainError(
    () =>
      applyCaseCommand(
        urgent,
        {
          command: "record_evidence_received",
          payload: { selectedSignal: "functional" },
        },
        { actorRole: "patient", now: COMMAND_TIME },
      ),
    "INVALID_TRANSITION",
  );

  const declined = applyCaseCommand(
    urgent,
    {
      command: "decline_evidence",
      payload: {
        selectedSignal: "functional",
        reason: "access-or-support-needed",
      },
    },
    { actorRole: "patient", now: COMMAND_TIME },
  );
  assert.equal(declined.evidenceStatus, "declined");
  assert.deepEqual(declined.evidenceDecline, {
    reason: "access-or-support-needed",
    declinedAt: COMMAND_TIME,
  });
  assert.equal(declined.evidenceObservation, null);
  assert.equal(declined.clinicalUrgency, "urgent");

  for (const evidenceGate of [
    { status: "not-assessed", approvedAt: null },
    { status: "blocked", approvedAt: null },
  ]) {
    expectDomainError(
      () =>
        applyCaseCommand(
          makeCase({ evidenceGate }),
          {
            command: "record_evidence_received",
            payload: { selectedSignal: "functional" },
          },
          { actorRole: "patient", now: COMMAND_TIME },
        ),
      "INVALID_TRANSITION",
    );
  }
});

test("signal-specific compact observations persist without images, landmarks or model output", () => {
  const observations = [
    {
      signal: "functional",
      value: {
        kind: "functional",
        repetitions: 12,
        durationSeconds: 30,
        source: "camera-estimate",
        confidence: 0.91,
      },
    },
    {
      signal: "home-reading",
      value: {
        kind: "home-reading",
        readingType: "weight",
        value: 82.4,
        unit: "kg",
        source: "patient-entered",
        patientConfirmed: true,
      },
    },
    {
      signal: "home-reading",
      value: {
        kind: "home-reading",
        readingType: "blood-pressure",
        systolic: 124,
        diastolic: 78,
        unit: "mmHg",
        source: "patient-confirmed-device-display",
        patientConfirmed: true,
      },
    },
    {
      signal: "home-reading",
      value: {
        kind: "home-reading",
        readingType: "glucose",
        value: 6.2,
        unit: "mmol/L",
        source: "patient-entered",
        patientConfirmed: true,
      },
    },
    {
      signal: "self-report",
      value: {
        kind: "self-report",
        feeling: "same",
        note: "No change since the last check.",
      },
    },
  ];

  for (const { signal, value } of observations) {
    assert.equal(isEvidenceObservationForSignal(value, signal), true);
    const current = makeCase({
      selectedSignal: signal,
      evidenceStatus: "requested",
    });
    const next = applyCaseCommand(
      current,
      {
        command: "record_evidence_received",
        payload: { selectedSignal: signal, observation: value },
      },
      { actorRole: "patient", now: COMMAND_TIME },
    );
    assert.deepEqual(next.evidenceObservation, value);
    assert.notEqual(next.evidenceObservation, value);
    assert.equal(next.evidenceStatus, "received");
  }

  const prohibitedShape = {
    kind: "functional",
    repetitions: 12,
    durationSeconds: 30,
    source: "camera-estimate",
    imageData: "not-allowed",
  };
  assert.equal(
    isEvidenceObservationForSignal(prohibitedShape, "functional"),
    false,
  );
  expectDomainError(
    () =>
      applyCaseCommand(
        makeCase(),
        {
          command: "record_evidence_received",
          payload: {
            selectedSignal: "functional",
            observation: prohibitedShape,
          },
        },
        { actorRole: "patient", now: COMMAND_TIME },
      ),
    "INVALID_CASE_STATE",
  );
});

test("medication, callback and access requests persist as closed patient-supplied state", () => {
  let current = makeCase({ clinicalUrgency: "priority" });
  current = applyCaseCommand(
    current,
    {
      command: "record_medication_check",
      payload: {
        adherence: "some-missed",
        concern: "supply-or-access-problem",
      },
    },
    { actorRole: "patient", now: "2026-07-18T09:01:00.000Z" },
  );
  assert.deepEqual(current.medicationCheck, {
    status: "recorded",
    adherence: "some-missed",
    concern: "supply-or-access-problem",
    recordedAt: "2026-07-18T09:01:00.000Z",
  });

  current = applyCaseCommand(
    current,
    {
      command: "request_callback_or_reschedule",
      payload: { kind: "reschedule", timePreference: "morning" },
    },
    { actorRole: "patient", now: "2026-07-18T09:02:00.000Z" },
  );
  assert.deepEqual(current.contactRequest, {
    status: "requested",
    kind: "reschedule",
    timePreference: "morning",
    requestedAt: "2026-07-18T09:02:00.000Z",
    outcome: null,
    acknowledgedAt: null,
  });

  current = applyCaseCommand(
    current,
    {
      command: "set_access_preferences",
      payload: {
        supportMode: "staff-assisted",
        interpreterRequest: "requested",
        accessibleFormatRequest: "screen-reader-compatible",
        verificationChannelPreference: "phone",
      },
    },
    { actorRole: "patient", now: "2026-07-18T09:03:00.000Z" },
  );
  assert.deepEqual(current.accessPreferences, {
    status: "recorded",
    supportMode: "staff-assisted",
    interpreterRequest: "requested",
    accessibleFormatRequest: "screen-reader-compatible",
    verificationChannelPreference: "phone",
    updatedAt: "2026-07-18T09:03:00.000Z",
  });
  assert.equal(current.clinicalUrgency, "priority");

  for (const command of [
    {
      command: "record_medication_check",
      payload: { adherence: "not-sure", concern: "not-sure" },
    },
    {
      command: "request_callback_or_reschedule",
      payload: { kind: "callback", timePreference: "no-preference" },
    },
    {
      command: "set_access_preferences",
      payload: {
        supportMode: "independent",
        interpreterRequest: "none",
        accessibleFormatRequest: "standard",
        verificationChannelPreference: "email",
      },
    },
  ]) {
    expectDomainError(
      () =>
        applyCaseCommand(
          makeCase({ operationalStatus: "complete" }),
          command,
          { actorRole: "patient", now: COMMAND_TIME },
        ),
      "INVALID_TRANSITION",
    );
  }
});

test("a clinician can acknowledge a pending contact request without recording fulfilment", () => {
  for (const outcome of [
    "manual-follow-up-accepted",
    "patient-contact-needed",
    "cannot-accommodate",
  ]) {
    const requested = applyCaseCommand(
      makeCase({ clinicalUrgency: "urgent" }),
      {
        command: "request_callback_or_reschedule",
        payload: { kind: "callback", timePreference: "no-preference" },
      },
      { actorRole: "patient", now: "2026-07-18T09:01:00.000Z" },
    );
    const acknowledged = applyCaseCommand(
      requested,
      { command: "acknowledge_contact_request", payload: { outcome } },
      { actorRole: "clinician", now: COMMAND_TIME },
    );

    assert.deepEqual(acknowledged.contactRequest, {
      status: "acknowledged",
      kind: "callback",
      timePreference: "no-preference",
      requestedAt: "2026-07-18T09:01:00.000Z",
      outcome,
      acknowledgedAt: COMMAND_TIME,
    });
    assert.equal(acknowledged.clinicalUrgency, "urgent");
    assert.equal(acknowledged.operationalStatus, "booked");
    assert.equal(acknowledged.completedAt, null);

    expectDomainError(
      () =>
        applyCaseCommand(
          acknowledged,
          { command: "acknowledge_contact_request", payload: { outcome } },
          { actorRole: "clinician", now: COMMAND_TIME },
        ),
      "INVALID_TRANSITION",
    );
  }

  expectDomainError(
    () =>
      applyCaseCommand(
        makeCase(),
        {
          command: "acknowledge_contact_request",
          payload: { outcome: "patient-contact-needed" },
        },
        { actorRole: "clinician", now: COMMAND_TIME },
      ),
    "INVALID_TRANSITION",
  );
});

test("case API rejects open-ended or malformed new command payloads", async () => {
  async function parse(command, payload) {
    return parseCaseCommandRequest(
      new Request("https://example.test/api/case/commands", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          caseId: "synthetic-maya-042",
          expectedVersion: 1,
          idempotencyKey: `strict-${command}-0001`,
          command,
          payload,
        }),
      }),
    );
  }

  const compatibleReceipt = await parse("record_evidence_received", {
    selectedSignal: "functional",
  });
  assert.equal(compatibleReceipt.ok, true);

  const imagePayload = await parse("record_evidence_received", {
    selectedSignal: "functional",
    observation: {
      kind: "functional",
      repetitions: 12,
      durationSeconds: 30,
      source: "camera-estimate",
      imageData: "forbidden",
    },
  });
  assert.equal(imagePayload.ok, false);
  assert.equal(imagePayload.code, "INVALID_EVIDENCE_OBSERVATION");

  const unconfirmedReading = await parse("record_evidence_received", {
    selectedSignal: "home-reading",
    observation: {
      kind: "home-reading",
      readingType: "glucose",
      value: 6.2,
      unit: "mmol/L",
      source: "patient-entered",
      patientConfirmed: false,
    },
  });
  assert.equal(unconfirmedReading.ok, false);

  for (const outcome of [
    "manual-follow-up-accepted",
    "patient-contact-needed",
    "cannot-accommodate",
  ]) {
    const acknowledgement = await parse("acknowledge_contact_request", {
      outcome,
    });
    assert.equal(acknowledgement.ok, true, outcome);
  }
  const fulfilmentOutcome = await parse("acknowledge_contact_request", {
    outcome: "callback-completed",
  });
  assert.equal(fulfilmentOutcome.ok, false);
  assert.equal(
    fulfilmentOutcome.code,
    "INVALID_CONTACT_ACKNOWLEDGEMENT",
  );

  for (const [command, payload] of [
    [
      "assign_clinician",
      { assignee: "real-clinician", displayName: "Not allowed" },
    ],
    [
      "record_medication_check",
      { adherence: "as-planned", concern: "none-reported", note: "extra" },
    ],
    [
      "acknowledge_contact_request",
      { outcome: "callback-completed", completedAt: COMMAND_TIME },
    ],
    [
      "set_access_preferences",
      {
        supportMode: "staff-assisted",
        interpreterRequest: "requested",
        accessibleFormatRequest: "large-text",
        verificationChannelPreference: "sms",
        phoneNumber: "not-allowed",
      },
    ],
  ]) {
    const result = await parse(command, payload);
    assert.equal(result.ok, false, command);
  }
});

test("demo reset is clinician-only, restores the fixed seed and increments once", () => {
  const current = makeCase({
    operationalStatus: "complete",
    continuityPreference: "soonest",
    contactMode: "phone",
    checkedInAt: "2026-07-18T09:01:00.000Z",
    delayMinutes: 25,
    reviewStartedAt: "2026-07-18T09:02:00.000Z",
    completedAt: "2026-07-18T09:03:00.000Z",
    selectedSignal: "home-reading",
    evidenceStatus: "received",
    evidenceObservation: {
      kind: "home-reading",
      readingType: "glucose",
      value: 6.4,
      unit: "mmol/L",
      source: "patient-entered",
      patientConfirmed: true,
    },
    evidenceGate: { status: "blocked", approvedAt: null },
    clinicianAssignment: {
      assignee: "synthetic-duty-clinician",
      assignedAt: "2026-07-18T09:01:30.000Z",
    },
    medicationCheck: {
      status: "recorded",
      adherence: "some-missed",
      concern: "supply-or-access-problem",
      recordedAt: "2026-07-18T09:01:45.000Z",
    },
    contactRequest: {
      status: "requested",
      kind: "reschedule",
      timePreference: "morning",
      requestedAt: "2026-07-18T09:01:50.000Z",
      outcome: null,
      acknowledgedAt: null,
    },
    accessPreferences: {
      status: "recorded",
      supportMode: "staff-assisted",
      interpreterRequest: "requested",
      accessibleFormatRequest: "large-text",
      verificationChannelPreference: "phone",
      updatedAt: "2026-07-18T09:01:55.000Z",
    },
    clinicalUrgency: "urgent",
    version: 19,
    humanReview: {
      status: "resolved",
      reason: "help-needed",
      requestedAt: "2026-07-18T09:01:00.000Z",
      acknowledgedAt: "2026-07-18T09:02:00.000Z",
      resolvedAt: "2026-07-18T09:03:00.000Z",
    },
  });

  expectDomainError(
    () =>
      applyCaseCommand(
        current,
        { command: "reset_demo", payload: {} },
        { actorRole: "clinician", now: COMMAND_TIME },
      ),
    "DEMO_ONLY_COMMAND",
  );
  expectDomainError(
    () =>
      applyCaseCommand(
        current,
        { command: "reset_demo", payload: {} },
        { actorRole: "patient", now: COMMAND_TIME, demoMode: true },
      ),
    "FORBIDDEN_COMMAND",
  );

  const reset = applyCaseCommand(
    current,
    { command: "reset_demo", payload: {} },
    { actorRole: "clinician", now: COMMAND_TIME, demoMode: true },
  );
  assert.equal(reset.caseId, current.caseId);
  assert.equal(reset.patientEmail, current.patientEmail);
  assert.equal(reset.createdAt, current.createdAt);
  assert.equal(reset.operationalStatus, "booked");
  assert.equal(reset.continuityPreference, "usual-team");
  assert.equal(reset.contactMode, "video");
  assert.equal(reset.checkedInAt, null);
  assert.equal(reset.delayMinutes, null);
  assert.equal(reset.reviewStartedAt, null);
  assert.equal(reset.completedAt, null);
  assert.equal(reset.responseWindowStart, "2026-07-18T09:25:00.000Z");
  assert.equal(reset.responseWindowEnd, "2026-07-18T09:45:00.000Z");
  assert.equal(reset.selectedSignal, "functional");
  assert.equal(reset.evidenceStatus, "requested");
  assert.equal(reset.evidenceObservation, null);
  assert.deepEqual(reset.evidenceGate, {
    status: "demo-approved",
    approvedAt: COMMAND_TIME,
  });
  assert.deepEqual(reset.evidenceDecline, {
    reason: null,
    declinedAt: null,
  });
  assert.deepEqual(reset.clinicianAssignment, {
    assignee: null,
    assignedAt: null,
  });
  assert.deepEqual(reset.medicationCheck, {
    status: "not-recorded",
    adherence: null,
    concern: null,
    recordedAt: null,
  });
  assert.deepEqual(reset.contactRequest, {
    status: "none",
    kind: null,
    timePreference: null,
    requestedAt: null,
    outcome: null,
    acknowledgedAt: null,
  });
  assert.deepEqual(reset.accessPreferences, {
    status: "not-recorded",
    supportMode: null,
    interpreterRequest: null,
    accessibleFormatRequest: null,
    verificationChannelPreference: null,
    updatedAt: null,
  });
  assert.equal(reset.clinicalUrgency, null);
  assert.deepEqual(reset.humanReview, {
    status: "none",
    reason: null,
    requestedAt: null,
    acknowledgedAt: null,
    resolvedAt: null,
  });
  assert.equal(reset.version, 20);
  assert.equal(reset.updatedAt, COMMAND_TIME);
});

test("the reducer never mutates its aggregate input, including nested review state", () => {
  const commands = [
    "set_preferences",
    "check_in",
    "request_human_review",
    "record_evidence_received",
    "decline_evidence",
    "record_medication_check",
    "request_callback_or_reschedule",
    "acknowledge_contact_request",
    "set_access_preferences",
    "send_delay",
    "assign_clinician",
    "start_review",
    "complete_waiting_room",
    "reset_demo",
  ];

  for (const command of commands) {
    const fixture = commandFixture(command);
    const before = structuredClone(fixture.current);
    const frozen = deepFreeze(fixture.current);
    const next = applyCaseCommand(frozen, fixture.input, {
      actorRole: fixture.actorRole,
      now: COMMAND_TIME,
      demoMode: fixture.demoMode,
    });

    assert.deepEqual(frozen, before, command);
    assert.notEqual(next, frozen, command);
    assert.notEqual(next.humanReview, frozen.humanReview, command);
    assert.notEqual(
      next.clinicianAssignment,
      frozen.clinicianAssignment,
      command,
    );
    assert.notEqual(next.evidenceDecline, frozen.evidenceDecline, command);
    assert.notEqual(next.evidenceGate, frozen.evidenceGate, command);
    assert.notEqual(next.medicationCheck, frozen.medicationCheck, command);
    assert.notEqual(next.contactRequest, frozen.contactRequest, command);
    assert.notEqual(next.accessPreferences, frozen.accessPreferences, command);
  }
});

test("the command service replays before version checks and rejects conflicting or stale writes", async () => {
  const initial = makeCase({ clinicalUrgency: "routine" });
  const repository = createMemoryRepository(initial);
  const baseInput = {
    caseId: initial.caseId,
    expectedVersion: initial.version,
    idempotencyKey: "check-in-20260718-001",
    requestFingerprint: "fingerprint-check-in-v1",
    command: { command: "check_in", payload: {} },
    actor: {
      role: "patient",
      email: initial.patientEmail,
      isDemo: true,
    },
    now: COMMAND_TIME,
  };

  const first = await executeCaseCommand(repository, baseInput);
  assert.equal(first.ok, true);
  assert.equal(first.replayed, false);
  assert.equal(first.case.operationalStatus, "checked-in");
  assert.equal(first.case.version, initial.version + 1);
  assert.equal(first.case.clinicalUrgency, "routine");
  assert.deepEqual(repository.inspect(), {
    case: {
      ...initial,
      operationalStatus: "checked-in",
      checkedInAt: COMMAND_TIME,
      version: initial.version + 1,
      updatedAt: COMMAND_TIME,
    },
    commitCount: 1,
    getCaseCount: 1,
    replayCount: 1,
  });

  const replay = await executeCaseCommand(repository, {
    ...baseInput,
    expectedVersion: initial.version,
    now: "2026-07-18T09:06:00.000Z",
  });
  assert.equal(replay.ok, true);
  assert.equal(replay.replayed, true);
  assert.deepEqual(replay.case, first.case);
  assert.equal(
    repository.inspect().getCaseCount,
    1,
    "A replay must be returned before loading or version-checking the case",
  );
  assert.equal(repository.inspect().commitCount, 1);
  assert.equal(repository.inspect().replayCount, 1);

  const alteredReuse = await executeCaseCommand(repository, {
    ...baseInput,
    requestFingerprint: "fingerprint-altered-payload-v2",
  });
  assert.deepEqual(alteredReuse, {
    ok: false,
    status: 409,
    code: "IDEMPOTENCY_KEY_REUSED",
    message: "This idempotency key was already used for a different command.",
  });
  assert.equal(repository.inspect().getCaseCount, 1);
  assert.equal(repository.inspect().commitCount, 1);
  assert.equal(repository.inspect().case.version, initial.version + 1);

  const stale = await executeCaseCommand(repository, {
    ...baseInput,
    idempotencyKey: "check-in-20260718-002",
    requestFingerprint: "fingerprint-second-key-v1",
    command: {
      command: "request_human_review",
      payload: { reason: "help-needed" },
    },
  });
  assert.equal(stale.ok, false);
  assert.equal(stale.status, 409);
  assert.equal(stale.code, "VERSION_CONFLICT");
  assert.equal(stale.case.version, initial.version + 1);
  assert.equal(stale.case.operationalStatus, "checked-in");
  assert.equal(repository.inspect().commitCount, 1);
  assert.equal(repository.inspect().replayCount, 1);
  assert.equal(repository.inspect().case.version, initial.version + 1);
});
