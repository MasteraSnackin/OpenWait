import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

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
const caseDomainStubUrl = javaScriptDataUrl(
  `export const CASE_COMMANDS = ${JSON.stringify(commands)};`,
);
const metricsSource = readFileSync(
  new URL("../app/lib/case-metrics.ts", import.meta.url),
  "utf8",
).replace('from "./case-domain"', `from "${caseDomainStubUrl}"`);
const metricsModule = await import(
  javaScriptDataUrl(transpileTypeScriptModule(metricsSource, "case-metrics.ts"))
);
const {
  CaseMetricsError,
  deriveCaseMetrics,
  loadCurrentJourneyMetricEvents,
} = metricsModule;

function makeCase(overrides = {}) {
  return {
    caseId: "synthetic-maya-042",
    patientEmail: "must-not-leave-metrics@example.invalid",
    responsibleService: "Synthetic continuity team",
    operationalStatus: "booked",
    continuityPreference: "usual-team",
    contactMode: "video",
    checkedInAt: null,
    delayMinutes: null,
    reviewStartedAt: null,
    completedAt: null,
    responseWindowStart: "2026-07-18T09:20:00.000Z",
    responseWindowEnd: "2026-07-18T09:40:00.000Z",
    selectedSignal: "functional",
    evidenceStatus: "requested",
    clinicalUrgency: null,
    clinicianAssignment: { assignee: null, assignedAt: null },
    evidenceDecline: { reason: null, declinedAt: null },
    evidenceObservation: null,
    evidenceGate: {
      status: "demo-approved",
      approvedAt: "2026-07-18T09:00:00.000Z",
    },
    medicationCheck: {
      status: "not-recorded",
      adherence: null,
      concern: null,
      recordedAt: null,
    },
    contactRequest: {
      status: "none",
      kind: null,
      timePreference: null,
      requestedAt: null,
      outcome: null,
      acknowledgedAt: null,
    },
    accessPreferences: {
      supportMode: "independent",
      interpreterRequest: "none",
      accessibleFormatRequest: "standard",
      verificationChannelPreference: "email",
      updatedAt: null,
    },
    version: 1,
    createdAt: "2026-07-18T09:00:00.000Z",
    updatedAt: "2026-07-18T09:00:00.000Z",
    humanReview: {
      status: "none",
      reason: null,
      requestedAt: null,
      acknowledgedAt: null,
      resolvedAt: null,
    },
    ...overrides,
  };
}

function event(action, count, firstOccurredAt, lastOccurredAt = firstOccurredAt) {
  return { action, count, firstOccurredAt, lastOccurredAt };
}

test("whole-journey metrics derive only honest current-run operational measures", () => {
  const careCase = makeCase({
    operationalStatus: "complete",
    continuityPreference: "soonest",
    checkedInAt: "2026-07-18T10:05:00.000Z",
    delayMinutes: 10,
    reviewStartedAt: "2026-07-18T10:12:00.000Z",
    completedAt: "2026-07-18T10:30:00.000Z",
    updatedAt: "2026-07-18T10:30:00.000Z",
    humanReview: {
      status: "resolved",
      reason: "symptoms-changed",
      requestedAt: "2026-07-18T10:07:00.000Z",
      acknowledgedAt: "2026-07-18T10:12:00.000Z",
      resolvedAt: "2026-07-18T10:30:00.000Z",
    },
  });
  const metrics = deriveCaseMetrics(careCase, [
    event("reset_demo", 1, "2026-07-18T10:00:00.000Z"),
    event(
      "set_preferences",
      2,
      "2026-07-18T10:01:00.000Z",
      "2026-07-18T10:02:00.000Z",
    ),
    event("check_in", 1, "2026-07-18T10:05:00.000Z"),
    event("request_human_review", 1, "2026-07-18T10:07:00.000Z"),
    event("send_delay", 1, "2026-07-18T10:10:00.000Z"),
    event("start_review", 1, "2026-07-18T10:12:00.000Z"),
    event("record_evidence_received", 1, "2026-07-18T10:15:00.000Z"),
    event("complete_waiting_room", 1, "2026-07-18T10:30:00.000Z"),
  ]);

  assert.equal(metrics.currentJourneyStartedAt, "2026-07-18T10:00:00.000Z");
  assert.deepEqual(metrics.measures.requestToCheckInMinutes, {
    value: 5,
    reason: null,
  });
  assert.deepEqual(metrics.measures.requestToHumanReviewMinutes, {
    value: 7,
    reason: null,
  });
  assert.deepEqual(metrics.measures.requestToReviewStartMinutes, {
    value: 12,
    reason: null,
  });
  assert.deepEqual(metrics.measures.reviewToCompletionMinutes, {
    value: 18,
    reason: null,
  });
  assert.deepEqual(metrics.measures.declaredDelayMinutes, {
    value: 10,
    reason: null,
  });
  assert.deepEqual(metrics.measures.continuityPreference, {
    value: "soonest",
    reason: null,
  });
  assert.equal(metrics.eventCounts.total, 8);
  assert.equal(metrics.eventCounts.byAction.set_preferences, 2);
  assert.equal(metrics.eventCounts.byAction.acknowledge_contact_request, 0);
  assert.equal(metrics.eventCounts.byAction.reset_demo, 1);

  for (const name of [
    "requestToTriageMinutes",
    "triageToClinicalActionMinutes",
    "repeatContactWithin7Days",
    "routingAccuracy",
    "outcomesByDisability",
  ]) {
    assert.equal(metrics.measures[name].value, null, name);
    assert.ok(metrics.measures[name].reason.length > 0, name);
  }

  const serialised = JSON.stringify(metrics);
  assert.doesNotMatch(
    serialised,
    /must-not-leave|patientEmail|actorEmail|payloadJson|beforeJson|afterJson/i,
  );
});

test("unavailable single-case measures carry reasons instead of synthetic values", () => {
  const metrics = deriveCaseMetrics(makeCase(), []);

  for (const name of [
    "requestToCheckInMinutes",
    "requestToHumanReviewMinutes",
    "requestToReviewStartMinutes",
    "reviewToCompletionMinutes",
    "declaredDelayMinutes",
    "continuityAssignmentAchieved",
    "accessChannel",
    "appointmentRequestPresent",
    "repeatContactWithin14Days",
    "staffWorkload",
    "outcomesByDeprivation",
  ]) {
    assert.equal(metrics.measures[name].value, null, name);
    assert.equal(typeof metrics.measures[name].reason, "string", name);
    assert.ok(metrics.measures[name].reason.length > 0, name);
  }
  assert.equal(metrics.eventCounts.total, 0);
  assert.deepEqual(Object.keys(metrics.eventCounts.byAction), commands);
  assert.deepEqual(metrics.measures.assignmentPresent, {
    value: false,
    reason: null,
  });
  assert.deepEqual(metrics.measures.accessPreferencesRecorded, {
    value: false,
    reason: null,
  });
  assert.deepEqual(metrics.measures.callbackOrRescheduleRequestPresent, {
    value: false,
    reason: null,
  });
});

test("optional future fields expose safe presence and achievement without identifiers", () => {
  const metrics = deriveCaseMetrics(
    makeCase({
      accessChannel: "telephone",
      appointmentRequestId: "appointment-secret-123",
      assignedClinicianId: "clinician-secret-456",
      clinicianAssignment: {
        assignee: "synthetic-continuity-clinician",
        assignedAt: "2026-07-18T09:03:00.000Z",
      },
      accessPreferences: {
        supportMode: "staff-assisted",
        interpreterRequest: "requested",
        accessibleFormatRequest: "easy-read",
        verificationChannelPreference: "sms",
        updatedAt: "2026-07-18T09:02:00.000Z",
      },
      contactRequest: {
        status: "requested",
        kind: "reschedule",
        timePreference: "afternoon",
        requestedAt: "2026-07-18T09:04:00.000Z",
        outcome: null,
        acknowledgedAt: null,
      },
    }),
    [],
  );

  assert.deepEqual(metrics.measures.accessChannel, {
    value: "telephone",
    reason: null,
  });
  assert.deepEqual(metrics.measures.appointmentRequestPresent, {
    value: true,
    reason: null,
  });
  assert.deepEqual(metrics.measures.assignmentPresent, {
    value: true,
    reason: null,
  });
  assert.deepEqual(metrics.measures.continuityAssignmentAchieved, {
    value: true,
    reason: null,
  });
  assert.deepEqual(metrics.measures.accessPreferencesRecorded, {
    value: true,
    reason: null,
  });
  assert.deepEqual(metrics.measures.callbackOrRescheduleRequestPresent, {
    value: true,
    reason: null,
  });
  assert.doesNotMatch(
    JSON.stringify(metrics),
    /appointment-secret|clinician-secret/,
  );
});

test("acknowledged contact requests remain valid operational presence", () => {
  const acknowledgedAt = "2026-07-18T09:06:00.000Z";
  const rescheduleMetrics = deriveCaseMetrics(
    makeCase({
      contactRequest: {
        status: "acknowledged",
        kind: "reschedule",
        timePreference: "afternoon",
        requestedAt: "2026-07-18T09:04:00.000Z",
        outcome: "manual-follow-up-accepted",
        acknowledgedAt,
      },
    }),
    [],
  );

  assert.deepEqual(
    rescheduleMetrics.measures.callbackOrRescheduleRequestPresent,
    { value: true, reason: null },
  );
  assert.deepEqual(rescheduleMetrics.measures.appointmentRequestPresent, {
    value: true,
    reason: null,
  });

  const callbackMetrics = deriveCaseMetrics(
    makeCase({
      contactRequest: {
        status: "acknowledged",
        kind: "callback",
        timePreference: "morning",
        requestedAt: "2026-07-18T09:04:00.000Z",
        outcome: "patient-contact-needed",
        acknowledgedAt,
      },
    }),
    [],
  );

  assert.deepEqual(callbackMetrics.measures.callbackOrRescheduleRequestPresent, {
    value: true,
    reason: null,
  });
  assert.equal(callbackMetrics.measures.appointmentRequestPresent.value, null);
  assert.match(
    callbackMetrics.measures.appointmentRequestPresent.reason,
    /callback.*does not establish an appointment request/i,
  );
});

test("operational event total excludes the reset boundary event", () => {
  const metrics = deriveCaseMetrics(makeCase(), [
    event("reset_demo", 1, "2026-07-18T09:00:00.000Z"),
    event("acknowledge_contact_request", 1, "2026-07-18T09:06:00.000Z"),
  ]);

  assert.equal(metrics.eventCounts.total, 1);
  assert.equal(metrics.eventCounts.byAction.reset_demo, 1);
  assert.equal(metrics.eventCounts.byAction.acknowledge_contact_request, 1);
});

test("D1 metrics reader selects only aggregate command counts and timestamps", async () => {
  const calls = [];
  const d1 = {
    prepare(sql) {
      return {
        bind(...values) {
          calls.push({ sql, values });
          return {
            async all() {
              return {
                results: [
                  {
                    command: "check_in",
                    event_count: 1,
                    first_occurred_at: "2026-07-18T09:05:00.000Z",
                    last_occurred_at: "2026-07-18T09:05:00.000Z",
                  },
                ],
              };
            },
          };
        },
      };
    },
  };

  const events = await loadCurrentJourneyMetricEvents(
    d1,
    "synthetic-maya-042",
  );
  assert.deepEqual(events, [
    event("check_in", 1, "2026-07-18T09:05:00.000Z"),
  ]);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].values, [
    "synthetic-maya-042",
    "synthetic-maya-042",
  ]);
  assert.match(calls[0].sql, /COUNT\(\*\) AS event_count/i);
  assert.match(calls[0].sql, /MAX\(case_version\)[\s\S]*reset_demo/i);
  assert.doesNotMatch(
    calls[0].sql,
    /actor_email|patient_email|payload_json|before_json|after_json|request_fingerprint|idempotency_key/i,
  );
});

test("D1 metrics reader fails closed on unsupported stored activity", async () => {
  const d1 = {
    prepare() {
      return {
        bind() {
          return {
            async all() {
              return {
                results: [
                  {
                    command: "invented_metric_event",
                    event_count: 1,
                    first_occurred_at: "2026-07-18T09:05:00.000Z",
                    last_occurred_at: "2026-07-18T09:05:00.000Z",
                  },
                ],
              };
            },
          };
        },
      };
    },
  };

  await assert.rejects(
    loadCurrentJourneyMetricEvents(d1, "synthetic-maya-042"),
    (error) =>
      error instanceof CaseMetricsError &&
      error.code === "INVALID_METRICS_EVENT",
  );
});

const routeSource = readFileSync(
  new URL("../app/api/case/metrics/route.ts", import.meta.url),
  "utf8",
);

async function loadMetricsRoute({ role = "clinician", hasCase = true } = {}) {
  const caseApiStubUrl = javaScriptDataUrl(`
    export function parseCaseIdFromUrl(request) {
      const url = new URL(request.url);
      const keys = [...url.searchParams.keys()];
      const values = url.searchParams.getAll("caseId");
      if (keys.length !== 1 || keys[0] !== "caseId") {
        return { ok: false, status: 400, code: "INVALID_QUERY", message: "Exactly one caseId query parameter is required." };
      }
      if (values.length !== 1 || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(values[0])) {
        return { ok: false, status: 400, code: "INVALID_CASE_ID", message: "caseId has an unsupported format." };
      }
      return { ok: true, value: values[0] };
    }
    export function caseErrorResponse(status, code, message) {
      return Response.json({ error: { code, message } }, { status, headers: { "Cache-Control": "no-store" } });
    }
  `);
  const caseAuthStubUrl = javaScriptDataUrl(`
    export class CaseAuthError extends Error {
      constructor(status, code, message) { super(message); this.status = status; this.code = code; }
    }
    export async function authenticateCaseActor() {
      return { role: "${role}", email: "actor@example.invalid", isDemo: true };
    }
    export function assertCaseAccess() {}
  `);
  const caseMetricsStubUrl = javaScriptDataUrl(`
    export class CaseMetricsError extends Error {}
    export async function loadCurrentJourneyMetricEvents() {
      return [{ action: "check_in", count: 1, firstOccurredAt: "2026-07-18T09:05:00.000Z", lastOccurredAt: "2026-07-18T09:05:00.000Z" }];
    }
    export function deriveCaseMetrics(careCase) {
      return {
        schemaVersion: "case-metrics-v1",
        caseId: careCase.caseId,
        scope: "single-case-operational",
        measures: { repeatContactWithin7Days: { value: null, reason: "No linked history." } }
      };
    }
  `);
  const caseStoreStubUrl = javaScriptDataUrl(`
    export class CaseStoreError extends Error {}
    export async function prepareCaseRepository() {
      return {
        async getCase() {
          return ${hasCase ? '{ caseId: "synthetic-maya-042" }' : "null"};
        }
      };
    }
  `);
  const runtimeStubUrl = javaScriptDataUrl(`
    export class RuntimeBindingError extends Error {}
    export async function getD1Binding() { return {}; }
  `);
  const compiled = transpileTypeScriptModule(
    routeSource
      .replace('from "@/app/lib/case-api"', `from "${caseApiStubUrl}"`)
      .replace('from "@/app/lib/case-auth"', `from "${caseAuthStubUrl}"`)
      .replace('from "@/app/lib/case-metrics"', `from "${caseMetricsStubUrl}"`)
      .replace('from "@/app/lib/case-store"', `from "${caseStoreStubUrl}"`)
      .replace('from "@/app/lib/runtime-env"', `from "${runtimeStubUrl}"`),
    "case-metrics-route.ts",
  );
  return import(javaScriptDataUrl(compiled));
}

test("metrics endpoint is clinician-only", async () => {
  const route = await loadMetricsRoute({ role: "patient" });
  const response = await route.GET(
    new Request(
      "http://localhost/api/case/metrics?caseId=synthetic-maya-042",
    ),
  );

  assert.equal(response.status, 403);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), {
    error: {
      code: "ROLE_NOT_AUTHORISED",
      message: "Clinician access is required for case metrics.",
    },
  });
});

test("metrics endpoint rejects non-exact case queries", async () => {
  const route = await loadMetricsRoute();
  const response = await route.GET(
    new Request(
      "http://localhost/api/case/metrics?caseId=synthetic-maya-042&extra=1",
    ),
  );

  assert.equal(response.status, 400);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal((await response.json()).error.code, "INVALID_QUERY");
});

test("metrics endpoint returns a no-store safe envelope for one case", async () => {
  const route = await loadMetricsRoute();
  const response = await route.GET(
    new Request(
      "http://localhost/api/case/metrics?caseId=synthetic-maya-042",
    ),
  );
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(body.metrics.schemaVersion, "case-metrics-v1");
  assert.equal(body.metrics.caseId, "synthetic-maya-042");
  assert.equal(body.metrics.measures.repeatContactWithin7Days.value, null);
  assert.doesNotMatch(
    JSON.stringify(body),
    /actor@example|patientEmail|actorEmail|payloadJson|beforeJson|afterJson/i,
  );
});

test("metrics endpoint returns a no-store not-found response", async () => {
  const route = await loadMetricsRoute({ hasCase: false });
  const response = await route.GET(
    new Request(
      "http://localhost/api/case/metrics?caseId=synthetic-maya-042",
    ),
  );

  assert.equal(response.status, 404);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal((await response.json()).error.code, "CASE_NOT_FOUND");
});
