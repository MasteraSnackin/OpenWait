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

const caseDomainStubUrl = javaScriptDataUrl(`
  export const CASE_COMMANDS = [
    "set_preferences", "check_in", "request_human_review",
    "record_evidence_received", "decline_evidence",
    "record_medication_check", "request_callback_or_reschedule",
    "acknowledge_contact_request", "set_access_preferences", "send_delay",
    "assign_clinician", "start_review",
    "complete_waiting_room", "reset_demo"
  ];
  export const ACCESSIBLE_FORMAT_REQUESTS = ["standard", "large-text", "easy-read", "screen-reader-compatible"];
  export const CONTINUITY_PREFERENCES = ["usual-team", "soonest"];
  export const CONTACT_MODES = ["video", "phone"];
  export const CONTACT_REQUEST_ACKNOWLEDGEMENT_OUTCOMES = ["manual-follow-up-accepted", "patient-contact-needed", "cannot-accommodate"];
  export const CONTACT_REQUEST_KINDS = ["callback", "reschedule"];
  export const CONTACT_TIME_PREFERENCES = ["morning", "afternoon", "no-preference"];
  export const EVIDENCE_DECLINE_REASONS = ["not-comfortable", "access-or-support-needed", "equipment-unavailable", "time-or-space-unavailable", "prefer-human-review"];
  export const EVIDENCE_GATE_STATUSES = ["not-assessed", "demo-approved", "blocked"];
  export const EVIDENCE_STATUSES = [
    "not-requested", "requested", "received", "declined", "unsuitable", "failed"
  ];
  export const HUMAN_REVIEW_REASONS = [
    "symptoms-changed", "check-not-suitable", "help-needed"
  ];
  export const HUMAN_REVIEW_STATUSES = [
    "none", "requested", "acknowledged", "resolved"
  ];
  export const INTERPRETER_REQUESTS = ["none", "requested"];
  export const MEDICATION_ADHERENCE_VALUES = ["as-planned", "some-missed", "paused-or-stopped", "not-sure"];
  export const MEDICATION_CONCERN_VALUES = ["none-reported", "new-or-worse-symptoms", "supply-or-access-problem", "not-sure"];
  export const OPERATIONAL_STATUSES = [
    "booked", "checked-in", "delayed", "clinician-ready", "complete"
  ];
  export const SELECTED_SIGNALS = ["functional", "home-reading", "self-report"];
  export const SUPPORT_MODE_PREFERENCES = ["independent", "staff-assisted", "carer-supported"];
  export const SYNTHETIC_CLINICIAN_ASSIGNEES = ["synthetic-continuity-clinician", "synthetic-duty-clinician"];
  export const VERIFICATION_CHANNEL_PREFERENCES = ["email", "phone", "sms"];
  export function createSyntheticDemoCase() { throw new Error("not used"); }
  export function isEvidenceObservationForSignal() { return false; }
  export function toCaseSnapshot(value) { return value; }
`);
const runtimeStubUrl = javaScriptDataUrl(`
  export async function getD1Binding() { return globalThis.__nextSignalTestD1; }
  export async function isDemoMode() { return false; }
`);

const caseStoreSource = readFileSync(
  new URL("../app/lib/case-store.ts", import.meta.url),
  "utf8",
)
  .replace('from "./case-domain"', `from "${caseDomainStubUrl}"`)
  .replace('from "./runtime-env"', `from "${runtimeStubUrl}"`);
const caseStoreUrl = javaScriptDataUrl(
  transpileTypeScriptModule(caseStoreSource, "case-store.ts"),
);
const {
  CaseStoreError,
  createD1CaseRepository,
  prepareCaseRepository,
} = await import(caseStoreUrl);

function repositoryForActivityRows(rows) {
  const calls = [];
  const d1 = {
    prepare(sql) {
      return {
        bind(...values) {
          calls.push({ sql, values });
          return {
            async all() {
              return { results: structuredClone(rows) };
            },
          };
        },
      };
    },
  };
  return { repository: createD1CaseRepository(d1), calls };
}

test("activity storage returns only the four safe fields and caps output at eight", async () => {
  const unsafeRows = Array.from({ length: 9 }, (_, index) => ({
    case_version: 20 - index,
    command: index === 7 ? "reset_demo" : "check_in",
    actor_role: index % 2 === 0 ? "patient" : "clinician",
    occurred_at: `2026-07-18T09:${String(index).padStart(2, "0")}:00.000Z`,
    actor_email: "must-not-leave-storage@example.invalid",
    idempotency_key: "must-not-leave-storage",
    request_fingerprint: "must-not-leave-storage",
    payload_json: '{"secret":"must-not-leave-storage"}',
    before_json: '{"secret":"must-not-leave-storage"}',
    after_json: '{"secret":"must-not-leave-storage"}',
  }));
  const { repository, calls } = repositoryForActivityRows(unsafeRows);

  const activity = await repository.listRecentActivity("synthetic-maya-042");

  assert.equal(activity.length, 8);
  assert.deepEqual(activity[0], {
    version: 20,
    action: "check_in",
    actorRole: "patient",
    occurredAt: "2026-07-18T09:00:00.000Z",
  });
  for (const item of activity) {
    assert.deepEqual(Object.keys(item).sort(), [
      "action",
      "actorRole",
      "occurredAt",
      "version",
    ]);
  }

  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].values, [
    "synthetic-maya-042",
    "synthetic-maya-042",
  ]);
  assert.match(calls[0].sql, /SELECT\s+case_version, command, actor_role, occurred_at/i);
  assert.match(calls[0].sql, /SELECT MAX\(case_version\)[\s\S]*command = 'reset_demo'/i);
  assert.match(calls[0].sql, /ORDER BY case_version DESC\s+LIMIT 8/i);
  assert.doesNotMatch(
    calls[0].sql,
    /actor_email|idempotency_key|request_fingerprint|payload_json|before_json|after_json/i,
  );
});

test("activity storage rejects unsupported stored actions before returning them", async () => {
  const { repository } = repositoryForActivityRows([
    {
      case_version: 3,
      command: "unrecognised_internal_action",
      actor_role: "clinician",
      occurred_at: "2026-07-18T09:00:00.000Z",
    },
  ]);

  await assert.rejects(
    repository.listRecentActivity("synthetic-maya-042"),
    (error) =>
      error instanceof CaseStoreError && error.code === "INVALID_STORED_CASE",
  );
});

test("runtime schema reconciliation adds only missing D1 columns and survives a concurrent duplicate", async () => {
  const columns = new Map();
  const altered = [];
  let simulatedRace = false;

  globalThis.__nextSignalTestD1 = {
    prepare(sql) {
      return {
        sql,
        bind() {
          return this;
        },
        async all() {
          if (!/PRAGMA table_info/i.test(sql)) {
            throw new Error(`Unexpected all(): ${sql}`);
          }
          return { results: [...columns.values()] };
        },
        async run() {
          const match = sql.match(
            /ALTER TABLE care_cases ADD COLUMN ([a-z_]+) (.+)$/i,
          );
          if (!match) return { meta: { changes: 0 } };
          const [, name, definition] = match;
          const defaultMatch = definition.match(/DEFAULT\s+'([^']+)'/i);
          columns.set(name, {
            name,
            type: "TEXT",
            notnull: /NOT NULL/i.test(definition) ? 1 : 0,
            dflt_value: defaultMatch ? `'${defaultMatch[1]}'` : null,
          });
          altered.push(name);
          if (name === "evidence_gate_status" && !simulatedRace) {
            simulatedRace = true;
            throw new Error("duplicate column name: evidence_gate_status");
          }
          return { meta: { changes: 0 } };
        },
      };
    },
    async batch(statements) {
      return statements.map(() => ({ meta: { changes: 0 } }));
    },
  };

  await prepareCaseRepository();
  assert.equal(columns.size, 23);
  assert.equal(new Set(altered).size, 23);
  assert.equal(simulatedRace, true);
  assert.deepEqual(columns.get("medication_check_status"), {
    name: "medication_check_status",
    type: "TEXT",
    notnull: 1,
    dflt_value: "'not-recorded'",
  });
  assert.deepEqual(columns.get("access_preferences_status"), {
    name: "access_preferences_status",
    type: "TEXT",
    notnull: 1,
    dflt_value: "'not-recorded'",
  });
  assert.deepEqual(columns.get("contact_request_outcome"), {
    name: "contact_request_outcome",
    type: "TEXT",
    notnull: 0,
    dflt_value: null,
  });
  assert.deepEqual(columns.get("contact_request_acknowledged_at"), {
    name: "contact_request_acknowledged_at",
    type: "TEXT",
    notnull: 0,
    dflt_value: null,
  });

  const alterationCount = altered.length;
  await prepareCaseRepository();
  assert.equal(altered.length, alterationCount);
  delete globalThis.__nextSignalTestD1;
});

test("D1 command persistence binds every extended aggregate field and its audit atomically", async () => {
  const prepared = [];
  const d1 = {
    prepare(sql) {
      return {
        bind(...values) {
          const statement = { sql, values };
          prepared.push(statement);
          return statement;
        },
      };
    },
    async batch(statements) {
      assert.equal(statements.length, 2);
      return [
        { meta: { changes: 1 } },
        { meta: { changes: 1 } },
      ];
    },
  };
  const repository = createD1CaseRepository(d1);
  const base = {
    caseId: "synthetic-maya-042",
    patientEmail: "maya.chen@example.invalid",
    responsibleService: "Maya’s continuity team",
    operationalStatus: "booked",
    continuityPreference: "usual-team",
    contactMode: "video",
    checkedInAt: null,
    delayMinutes: null,
    reviewStartedAt: null,
    completedAt: null,
    responseWindowStart: "2026-07-18T09:20:00.000Z",
    responseWindowEnd: "2026-07-18T09:40:00.000Z",
    selectedSignal: "home-reading",
    evidenceStatus: "requested",
    evidenceObservation: null,
    evidenceGate: {
      status: "demo-approved",
      approvedAt: "2026-07-18T09:00:00.000Z",
    },
    evidenceDecline: { reason: null, declinedAt: null },
    clinicalUrgency: null,
    clinicianAssignment: { assignee: null, assignedAt: null },
    humanReview: {
      status: "none",
      reason: null,
      requestedAt: null,
      acknowledgedAt: null,
      resolvedAt: null,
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
      status: "not-recorded",
      supportMode: null,
      interpreterRequest: null,
      accessibleFormatRequest: null,
      verificationChannelPreference: null,
      updatedAt: null,
    },
    version: 1,
    createdAt: "2026-07-18T09:00:00.000Z",
    updatedAt: "2026-07-18T09:00:00.000Z",
  };
  const observation = {
    kind: "home-reading",
    readingType: "glucose",
    value: 6.2,
    unit: "mmol/L",
    source: "patient-entered",
    patientConfirmed: true,
  };
  const next = {
    ...base,
    evidenceStatus: "received",
    evidenceObservation: observation,
    clinicianAssignment: {
      assignee: "synthetic-duty-clinician",
      assignedAt: "2026-07-18T09:04:00.000Z",
    },
    medicationCheck: {
      status: "recorded",
      adherence: "as-planned",
      concern: "none-reported",
      recordedAt: "2026-07-18T09:03:00.000Z",
    },
    contactRequest: {
      status: "acknowledged",
      kind: "callback",
      timePreference: "afternoon",
      requestedAt: "2026-07-18T09:02:00.000Z",
      outcome: "manual-follow-up-accepted",
      acknowledgedAt: "2026-07-18T09:04:30.000Z",
    },
    accessPreferences: {
      status: "recorded",
      supportMode: "carer-supported",
      interpreterRequest: "requested",
      accessibleFormatRequest: "easy-read",
      verificationChannelPreference: "sms",
      updatedAt: "2026-07-18T09:01:00.000Z",
    },
    version: 2,
    updatedAt: "2026-07-18T09:05:00.000Z",
  };

  const committed = await repository.commitCommand({
    current: base,
    next,
    actorRole: "patient",
    actorEmail: base.patientEmail,
    command: {
      command: "record_evidence_received",
      payload: { selectedSignal: "home-reading", observation },
    },
    requestFingerprint: "fingerprint",
    idempotencyKey: "extended-persistence-0001",
    occurredAt: next.updatedAt,
  });

  assert.equal(committed, true);
  assert.equal(prepared.length, 2);
  for (const statement of prepared) {
    assert.equal(
      (statement.sql.match(/\?/g) ?? []).length,
      statement.values.length,
      "Every prepared placeholder must have exactly one bound value",
    );
  }
  assert.match(prepared[0].sql, /evidence_observation_json = \?/);
  assert.match(prepared[0].sql, /clinician_assignee = \?/);
  assert.match(prepared[0].sql, /medication_check_status = \?/);
  assert.match(prepared[0].sql, /contact_request_status = \?/);
  assert.match(prepared[0].sql, /contact_request_outcome = \?/);
  assert.match(prepared[0].sql, /contact_request_acknowledged_at = \?/);
  assert.match(prepared[0].sql, /access_preferences_status = \?/);
  assert.ok(prepared[0].values.includes(JSON.stringify(observation)));
  assert.ok(prepared[0].values.includes("manual-follow-up-accepted"));
});

const routeSource = readFileSync(
  new URL("../app/api/case/activity/route.ts", import.meta.url),
  "utf8",
);

function loadActivityRoute({ role, repositorySource }) {
  const caseApiStubUrl = javaScriptDataUrl(`
    export function parseCaseIdFromUrl(request) {
      const values = new URL(request.url).searchParams.getAll("caseId");
      return values.length === 1 && values[0]
        ? { ok: true, value: values[0] }
        : { ok: false, status: 400, code: "INVALID_QUERY", message: "caseId required" };
    }
    export function caseErrorResponse(status, code, message) {
      return Response.json(
        { error: { code, message } },
        { status, headers: { "Cache-Control": "no-store" } },
      );
    }
  `);
  const caseAuthStubUrl = javaScriptDataUrl(`
    export class CaseAuthError extends Error {
      constructor(status, code, message) {
        super(message);
        this.status = status;
        this.code = code;
      }
    }
    export async function authenticateCaseActor() {
      return { role: "${role}", email: "actor@example.invalid", isDemo: true };
    }
  `);
  const caseStoreStubUrl = javaScriptDataUrl(`
    export class CaseStoreError extends Error {}
    ${repositorySource}
  `);
  const runtimeStubUrl = javaScriptDataUrl(`
    export class RuntimeBindingError extends Error {}
  `);
  const compiled = transpileTypeScriptModule(
    routeSource
      .replace('from "@/app/lib/case-api"', `from "${caseApiStubUrl}"`)
      .replace('from "@/app/lib/case-auth"', `from "${caseAuthStubUrl}"`)
      .replace('from "@/app/lib/case-store"', `from "${caseStoreStubUrl}"`)
      .replace('from "@/app/lib/runtime-env"', `from "${runtimeStubUrl}"`),
    "case-activity-route.ts",
  );
  return import(javaScriptDataUrl(compiled));
}

test("the activity endpoint is clinician-only", async () => {
  const route = await loadActivityRoute({
    role: "patient",
    repositorySource:
      'export async function prepareCaseRepository() { throw new Error("repository must not be opened"); }',
  });

  const response = await route.GET(
    new Request("http://localhost/api/case/activity?caseId=synthetic-maya-042"),
  );

  assert.equal(response.status, 403);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), {
    error: {
      code: "ROLE_NOT_AUTHORISED",
      message: "Clinician access is required for case activity.",
    },
  });
});

test("the activity endpoint returns its safe activity envelope without caching", async () => {
  const route = await loadActivityRoute({
    role: "clinician",
    repositorySource: `
      export async function prepareCaseRepository() {
        return {
          async getCase(caseId) { return caseId === "synthetic-maya-042" ? { caseId } : null; },
          async listRecentActivity() {
            return [{
              version: 4,
              action: "start_review",
              actorRole: "clinician",
              occurredAt: "2026-07-18T09:04:00.000Z"
            }];
          }
        };
      }
    `,
  });

  const response = await route.GET(
    new Request("http://localhost/api/case/activity?caseId=synthetic-maya-042"),
  );

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), {
    activity: [
      {
        version: 4,
        action: "start_review",
        actorRole: "clinician",
        occurredAt: "2026-07-18T09:04:00.000Z",
      },
    ],
  });
});
