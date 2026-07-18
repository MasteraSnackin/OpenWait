import {
  CASE_COMMANDS,
  ACCESSIBLE_FORMAT_REQUESTS,
  CONTINUITY_PREFERENCES,
  CONTACT_MODES,
  CONTACT_REQUEST_ACKNOWLEDGEMENT_OUTCOMES,
  CONTACT_REQUEST_KINDS,
  CONTACT_TIME_PREFERENCES,
  EVIDENCE_STATUSES,
  EVIDENCE_DECLINE_REASONS,
  EVIDENCE_GATE_STATUSES,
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
  createSyntheticDemoCase,
  isEvidenceObservationForSignal,
  toCaseSnapshot,
  type ActorRole,
  type CaseAggregate,
  type CaseCommand,
  type CaseSnapshot,
  type ClinicalUrgency,
  type EvidenceObservation,
} from "./case-domain";
import { getD1Binding, isDemoMode } from "./runtime-env";

type CaseRow = {
  id: string;
  patient_email: string;
  responsible_service: string;
  operational_status: string;
  continuity_preference: string;
  contact_mode: string;
  checked_in_at: string | null;
  delay_minutes: number | null;
  review_started_at: string | null;
  completed_at: string | null;
  response_window_start: string;
  response_window_end: string;
  selected_signal: string | null;
  evidence_status: string;
  evidence_observation_json: string | null;
  evidence_gate_status: string;
  evidence_gate_approved_at: string | null;
  evidence_decline_reason: string | null;
  evidence_declined_at: string | null;
  clinical_urgency: string | null;
  clinician_assignee: string | null;
  clinician_assigned_at: string | null;
  human_review_status: string;
  human_review_reason: string | null;
  human_review_requested_at: string | null;
  human_review_acknowledged_at: string | null;
  human_review_resolved_at: string | null;
  medication_check_status: string;
  medication_adherence: string | null;
  medication_concern: string | null;
  medication_checked_at: string | null;
  contact_request_status: string;
  contact_request_kind: string | null;
  contact_request_time_preference: string | null;
  contact_requested_at: string | null;
  contact_request_outcome: string | null;
  contact_request_acknowledged_at: string | null;
  access_preferences_status: string;
  support_mode_preference: string | null;
  interpreter_request: string | null;
  accessible_format_request: string | null;
  verification_channel_preference: string | null;
  access_preferences_updated_at: string | null;
  version: number;
  created_at: string;
  updated_at: string;
};

type AuditReplayRow = {
  actor_role: string;
  actor_email: string;
  command: string;
  request_fingerprint: string;
  after_json: string;
};

type ActivityRow = {
  case_version: number;
  command: string;
  actor_role: string;
  occurred_at: string;
};

export type CaseActivityItem = {
  version: number;
  action: CaseCommand["command"];
  actorRole: ActorRole;
  occurredAt: string;
};

export type CommandReplay = {
  actorRole: ActorRole;
  actorEmail: string;
  command: string;
  requestFingerprint: string;
  case: CaseSnapshot;
};

export type CommitCaseCommandInput = {
  current: CaseAggregate;
  next: CaseAggregate;
  actorRole: ActorRole;
  actorEmail: string;
  command: CaseCommand;
  requestFingerprint: string;
  idempotencyKey: string;
  occurredAt: string;
};

export interface CaseRepository {
  getCase(caseId: string): Promise<CaseAggregate | null>;
  listRecentActivity(caseId: string): Promise<CaseActivityItem[]>;
  findCommandReplay(
    caseId: string,
    idempotencyKey: string,
  ): Promise<CommandReplay | null>;
  commitCommand(input: CommitCaseCommandInput): Promise<boolean>;
}

let schemaReady: Promise<void> | null = null;

export async function prepareCaseRepository(): Promise<CaseRepository> {
  const d1 = await getD1Binding();
  if (!schemaReady) {
    schemaReady = initialiseSchema(d1).catch((error) => {
      schemaReady = null;
      throw error;
    });
  }
  await schemaReady;

  const repository = createD1CaseRepository(d1);
  if (await isDemoMode()) {
    await seedSyntheticDemoCase(d1);
    await approveLegacySyntheticEvidenceGate(d1);
  }
  return repository;
}

export function createD1CaseRepository(d1: D1Database): CaseRepository {
  return {
    async getCase(caseId) {
      const row = await d1
        .prepare(`${CASE_SELECT_SQL} WHERE id = ? LIMIT 1`)
        .bind(caseId)
        .first<CaseRow>();
      return row ? rowToAggregate(row) : null;
    },

    async listRecentActivity(caseId) {
      const response = await d1
        .prepare(
          `SELECT case_version, command, actor_role, occurred_at
           FROM case_audit_events
           WHERE case_id = ?
             AND case_version >= COALESCE((
               SELECT MAX(case_version)
               FROM case_audit_events
               WHERE case_id = ? AND command = 'reset_demo'
             ), 0)
           ORDER BY case_version DESC
           LIMIT 8`,
        )
        .bind(caseId, caseId)
        .all<ActivityRow>();

      return response.results.slice(0, 8).map(rowToActivityItem);
    },

    async findCommandReplay(caseId, idempotencyKey) {
      const row = await d1
        .prepare(
          `SELECT actor_role, actor_email, command, request_fingerprint, after_json
           FROM case_audit_events
           WHERE case_id = ? AND idempotency_key = ?
           LIMIT 1`,
        )
        .bind(caseId, idempotencyKey)
        .first<AuditReplayRow>();
      if (!row) return null;

      return {
        actorRole: asEnum(row.actor_role, ["patient", "clinician"] as const),
        actorEmail: row.actor_email,
        command: row.command,
        requestFingerprint: row.request_fingerprint,
        case: parseStoredSnapshot(row.after_json),
      };
    },

    async commitCommand(input) {
      const eventId = crypto.randomUUID();
      const next = input.next;
      const currentSnapshot = toCaseSnapshot(input.current);
      const nextSnapshot = toCaseSnapshot(next);
      const results = await d1.batch([
        d1
          .prepare(
            `UPDATE care_cases SET
               operational_status = ?,
               continuity_preference = ?,
               contact_mode = ?,
               checked_in_at = ?,
               delay_minutes = ?,
               review_started_at = ?,
               completed_at = ?,
               response_window_start = ?,
               response_window_end = ?,
               selected_signal = ?,
               evidence_status = ?,
               evidence_observation_json = ?,
               evidence_gate_status = ?,
               evidence_gate_approved_at = ?,
               evidence_decline_reason = ?,
               evidence_declined_at = ?,
               clinical_urgency = ?,
               clinician_assignee = ?,
               clinician_assigned_at = ?,
               human_review_status = ?,
               human_review_reason = ?,
               human_review_requested_at = ?,
               human_review_acknowledged_at = ?,
               human_review_resolved_at = ?,
               medication_check_status = ?,
               medication_adherence = ?,
               medication_concern = ?,
               medication_checked_at = ?,
               contact_request_status = ?,
               contact_request_kind = ?,
               contact_request_time_preference = ?,
               contact_requested_at = ?,
               contact_request_outcome = ?,
               contact_request_acknowledged_at = ?,
               access_preferences_status = ?,
               support_mode_preference = ?,
               interpreter_request = ?,
               accessible_format_request = ?,
               verification_channel_preference = ?,
               access_preferences_updated_at = ?,
               last_command_id = ?,
               version = ?,
               updated_at = ?
             WHERE id = ? AND version = ?`,
          )
          .bind(
            next.operationalStatus,
            next.continuityPreference,
            next.contactMode,
            next.checkedInAt,
            next.delayMinutes,
            next.reviewStartedAt,
            next.completedAt,
            next.responseWindowStart,
            next.responseWindowEnd,
            next.selectedSignal,
            next.evidenceStatus,
            next.evidenceObservation
              ? JSON.stringify(next.evidenceObservation)
              : null,
            next.evidenceGate.status,
            next.evidenceGate.approvedAt,
            next.evidenceDecline.reason,
            next.evidenceDecline.declinedAt,
            next.clinicalUrgency,
            next.clinicianAssignment.assignee,
            next.clinicianAssignment.assignedAt,
            next.humanReview.status,
            next.humanReview.reason,
            next.humanReview.requestedAt,
            next.humanReview.acknowledgedAt,
            next.humanReview.resolvedAt,
            next.medicationCheck.status,
            next.medicationCheck.adherence,
            next.medicationCheck.concern,
            next.medicationCheck.recordedAt,
            next.contactRequest.status,
            next.contactRequest.kind,
            next.contactRequest.timePreference,
            next.contactRequest.requestedAt,
            next.contactRequest.outcome,
            next.contactRequest.acknowledgedAt,
            next.accessPreferences.status,
            next.accessPreferences.supportMode,
            next.accessPreferences.interpreterRequest,
            next.accessPreferences.accessibleFormatRequest,
            next.accessPreferences.verificationChannelPreference,
            next.accessPreferences.updatedAt,
            eventId,
            next.version,
            next.updatedAt,
            currentSnapshot.caseId,
            currentSnapshot.version,
          ),
        d1
          .prepare(
            `INSERT INTO case_audit_events (
               id, case_id, case_version, actor_role, actor_email, command,
               request_fingerprint, idempotency_key, payload_json, before_json,
               after_json, occurred_at
             )
             SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
             FROM care_cases
             WHERE id = ? AND last_command_id = ? AND version = ?`,
          )
          .bind(
            eventId,
            currentSnapshot.caseId,
            nextSnapshot.version,
            input.actorRole,
            input.actorEmail,
            input.command.command,
            input.requestFingerprint,
            input.idempotencyKey,
            JSON.stringify(input.command.payload),
            JSON.stringify(currentSnapshot),
            JSON.stringify(nextSnapshot),
            input.occurredAt,
            currentSnapshot.caseId,
            eventId,
            nextSnapshot.version,
          ),
      ]);

      const updateChanges = resultChanges(results[0]);
      const auditChanges = resultChanges(results[1]);
      if (updateChanges === 0) return false;
      if (auditChanges !== 1) {
        throw new CaseStoreError(
          "AUDIT_WRITE_FAILED",
          "The case changed but its audit event was not written.",
        );
      }
      return true;
    },
  };
}

export class CaseStoreError extends Error {
  public readonly code:
    | "INVALID_STORED_CASE"
    | "AUDIT_WRITE_FAILED"
    | "SCHEMA_UPGRADE_FAILED";

  constructor(
    code:
      | "INVALID_STORED_CASE"
      | "AUDIT_WRITE_FAILED"
      | "SCHEMA_UPGRADE_FAILED",
    message: string,
  ) {
    super(message);
    this.name = "CaseStoreError";
    this.code = code;
  }
}

async function initialiseSchema(d1: D1Database): Promise<void> {
  await d1.batch([
    d1.prepare(
      `CREATE TABLE IF NOT EXISTS care_cases (
         id TEXT PRIMARY KEY NOT NULL,
         patient_email TEXT NOT NULL,
         responsible_service TEXT NOT NULL,
         operational_status TEXT NOT NULL,
         continuity_preference TEXT NOT NULL,
         contact_mode TEXT NOT NULL,
         checked_in_at TEXT,
         delay_minutes INTEGER,
         review_started_at TEXT,
         completed_at TEXT,
         response_window_start TEXT NOT NULL,
         response_window_end TEXT NOT NULL,
         selected_signal TEXT,
         evidence_status TEXT NOT NULL,
         evidence_observation_json TEXT,
         evidence_gate_status TEXT NOT NULL DEFAULT 'not-assessed',
         evidence_gate_approved_at TEXT,
         evidence_decline_reason TEXT,
         evidence_declined_at TEXT,
         clinical_urgency TEXT,
         clinician_assignee TEXT,
         clinician_assigned_at TEXT,
         human_review_status TEXT NOT NULL,
         human_review_reason TEXT,
         human_review_requested_at TEXT,
         human_review_acknowledged_at TEXT,
         human_review_resolved_at TEXT,
         medication_check_status TEXT NOT NULL DEFAULT 'not-recorded',
         medication_adherence TEXT,
         medication_concern TEXT,
         medication_checked_at TEXT,
         contact_request_status TEXT NOT NULL DEFAULT 'none',
         contact_request_kind TEXT,
         contact_request_time_preference TEXT,
         contact_requested_at TEXT,
         contact_request_outcome TEXT,
         contact_request_acknowledged_at TEXT,
         access_preferences_status TEXT NOT NULL DEFAULT 'not-recorded',
         support_mode_preference TEXT,
         interpreter_request TEXT,
         accessible_format_request TEXT,
         verification_channel_preference TEXT,
         access_preferences_updated_at TEXT,
         last_command_id TEXT,
         version INTEGER NOT NULL,
         created_at TEXT NOT NULL,
         updated_at TEXT NOT NULL
       )`,
    ),
    d1.prepare(
      `CREATE INDEX IF NOT EXISTS care_cases_patient_email_idx
       ON care_cases (patient_email)`,
    ),
    d1.prepare(
      `CREATE INDEX IF NOT EXISTS care_cases_operational_status_idx
       ON care_cases (operational_status)`,
    ),
    d1.prepare(
      `CREATE TABLE IF NOT EXISTS case_audit_events (
         id TEXT PRIMARY KEY NOT NULL,
         case_id TEXT NOT NULL,
         case_version INTEGER NOT NULL,
         actor_role TEXT NOT NULL,
         actor_email TEXT NOT NULL,
         command TEXT NOT NULL,
         request_fingerprint TEXT NOT NULL,
         idempotency_key TEXT NOT NULL,
         payload_json TEXT NOT NULL,
         before_json TEXT NOT NULL,
         after_json TEXT NOT NULL,
         occurred_at TEXT NOT NULL,
         FOREIGN KEY (case_id) REFERENCES care_cases(id)
       )`,
    ),
    d1.prepare(
      `CREATE UNIQUE INDEX IF NOT EXISTS case_audit_events_case_version_uidx
       ON case_audit_events (case_id, case_version)`,
    ),
    d1.prepare(
      `CREATE UNIQUE INDEX IF NOT EXISTS case_audit_events_idempotency_uidx
       ON case_audit_events (case_id, idempotency_key)`,
    ),
    d1.prepare(
      `CREATE INDEX IF NOT EXISTS case_audit_events_case_time_idx
       ON case_audit_events (case_id, occurred_at)`,
    ),
  ]);
  await ensureCareCaseColumns(d1);
}

type TableInfoRow = {
  name: string;
  type: string;
  notnull: number;
  dflt_value: string | null;
};

type AdditiveColumn = {
  name: string;
  definition: string;
  notNull: boolean;
  defaultValue: string | null;
};

const CARE_CASE_ADDITIVE_COLUMNS: AdditiveColumn[] = [
  { name: "evidence_observation_json", definition: "TEXT", notNull: false, defaultValue: null },
  { name: "evidence_gate_status", definition: "TEXT NOT NULL DEFAULT 'not-assessed'", notNull: true, defaultValue: "not-assessed" },
  { name: "evidence_gate_approved_at", definition: "TEXT", notNull: false, defaultValue: null },
  { name: "evidence_decline_reason", definition: "TEXT", notNull: false, defaultValue: null },
  { name: "evidence_declined_at", definition: "TEXT", notNull: false, defaultValue: null },
  { name: "clinician_assignee", definition: "TEXT", notNull: false, defaultValue: null },
  { name: "clinician_assigned_at", definition: "TEXT", notNull: false, defaultValue: null },
  { name: "medication_check_status", definition: "TEXT NOT NULL DEFAULT 'not-recorded'", notNull: true, defaultValue: "not-recorded" },
  { name: "medication_adherence", definition: "TEXT", notNull: false, defaultValue: null },
  { name: "medication_concern", definition: "TEXT", notNull: false, defaultValue: null },
  { name: "medication_checked_at", definition: "TEXT", notNull: false, defaultValue: null },
  { name: "contact_request_status", definition: "TEXT NOT NULL DEFAULT 'none'", notNull: true, defaultValue: "none" },
  { name: "contact_request_kind", definition: "TEXT", notNull: false, defaultValue: null },
  { name: "contact_request_time_preference", definition: "TEXT", notNull: false, defaultValue: null },
  { name: "contact_requested_at", definition: "TEXT", notNull: false, defaultValue: null },
  { name: "contact_request_outcome", definition: "TEXT", notNull: false, defaultValue: null },
  { name: "contact_request_acknowledged_at", definition: "TEXT", notNull: false, defaultValue: null },
  { name: "access_preferences_status", definition: "TEXT NOT NULL DEFAULT 'not-recorded'", notNull: true, defaultValue: "not-recorded" },
  { name: "support_mode_preference", definition: "TEXT", notNull: false, defaultValue: null },
  { name: "interpreter_request", definition: "TEXT", notNull: false, defaultValue: null },
  { name: "accessible_format_request", definition: "TEXT", notNull: false, defaultValue: null },
  { name: "verification_channel_preference", definition: "TEXT", notNull: false, defaultValue: null },
  { name: "access_preferences_updated_at", definition: "TEXT", notNull: false, defaultValue: null },
];

async function ensureCareCaseColumns(d1: D1Database): Promise<void> {
  let columns = await readCareCaseColumns(d1);

  for (const column of CARE_CASE_ADDITIVE_COLUMNS) {
    if (columnMatches(columns.get(column.name), column)) continue;
    if (columns.has(column.name)) {
      throw schemaColumnError(column.name);
    }

    try {
      await d1
        .prepare(
          `ALTER TABLE care_cases ADD COLUMN ${column.name} ${column.definition}`,
        )
        .run();
    } catch (error) {
      columns = await readCareCaseColumns(d1);
      if (!columnMatches(columns.get(column.name), column)) throw error;
      continue;
    }

    columns = await readCareCaseColumns(d1);
    if (!columnMatches(columns.get(column.name), column)) {
      throw schemaColumnError(column.name);
    }
  }

  columns = await readCareCaseColumns(d1);
  for (const column of CARE_CASE_ADDITIVE_COLUMNS) {
    if (!columnMatches(columns.get(column.name), column)) {
      throw schemaColumnError(column.name);
    }
  }
}

async function readCareCaseColumns(
  d1: D1Database,
): Promise<Map<string, TableInfoRow>> {
  const result = await d1
    .prepare('PRAGMA table_info("care_cases")')
    .all<TableInfoRow>();
  return new Map(result.results.map((row) => [row.name, row]));
}

function columnMatches(
  actual: TableInfoRow | undefined,
  expected: AdditiveColumn,
): boolean {
  if (!actual || actual.type.toUpperCase() !== "TEXT") return false;
  if (Boolean(actual.notnull) !== expected.notNull) return false;
  return normaliseSqlDefault(actual.dflt_value) === expected.defaultValue;
}

function normaliseSqlDefault(value: string | null): string | null {
  if (value === null) return null;
  const trimmed = value.trim();
  if (
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function schemaColumnError(column: string): CaseStoreError {
  return new CaseStoreError(
    "SCHEMA_UPGRADE_FAILED",
    `The care-case schema is incompatible at column ${column}.`,
  );
}

async function seedSyntheticDemoCase(d1: D1Database): Promise<void> {
  const demoCase = createSyntheticDemoCase(new Date().toISOString());
  await d1
    .prepare(
      `INSERT OR IGNORE INTO care_cases (
         id, patient_email, responsible_service, operational_status,
         continuity_preference, contact_mode, checked_in_at, delay_minutes,
         review_started_at, completed_at, response_window_start,
         response_window_end, selected_signal, evidence_status,
         evidence_observation_json, evidence_gate_status,
         evidence_gate_approved_at, evidence_decline_reason,
         evidence_declined_at, clinical_urgency, clinician_assignee,
         clinician_assigned_at, human_review_status, human_review_reason,
         human_review_requested_at, human_review_acknowledged_at,
         human_review_resolved_at, medication_check_status,
         medication_adherence, medication_concern, medication_checked_at,
         contact_request_status, contact_request_kind,
         contact_request_time_preference, contact_requested_at,
         contact_request_outcome,
         contact_request_acknowledged_at,
         access_preferences_status, support_mode_preference,
         interpreter_request, accessible_format_request,
         verification_channel_preference, access_preferences_updated_at,
         last_command_id, version, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      demoCase.caseId,
      demoCase.patientEmail,
      demoCase.responsibleService,
      demoCase.operationalStatus,
      demoCase.continuityPreference,
      demoCase.contactMode,
      demoCase.checkedInAt,
      demoCase.delayMinutes,
      demoCase.reviewStartedAt,
      demoCase.completedAt,
      demoCase.responseWindowStart,
      demoCase.responseWindowEnd,
      demoCase.selectedSignal,
      demoCase.evidenceStatus,
      demoCase.evidenceObservation
        ? JSON.stringify(demoCase.evidenceObservation)
        : null,
      demoCase.evidenceGate.status,
      demoCase.evidenceGate.approvedAt,
      demoCase.evidenceDecline.reason,
      demoCase.evidenceDecline.declinedAt,
      demoCase.clinicalUrgency,
      demoCase.clinicianAssignment.assignee,
      demoCase.clinicianAssignment.assignedAt,
      demoCase.humanReview.status,
      demoCase.humanReview.reason,
      demoCase.humanReview.requestedAt,
      demoCase.humanReview.acknowledgedAt,
      demoCase.humanReview.resolvedAt,
      demoCase.medicationCheck.status,
      demoCase.medicationCheck.adherence,
      demoCase.medicationCheck.concern,
      demoCase.medicationCheck.recordedAt,
      demoCase.contactRequest.status,
      demoCase.contactRequest.kind,
      demoCase.contactRequest.timePreference,
      demoCase.contactRequest.requestedAt,
      demoCase.contactRequest.outcome,
      demoCase.contactRequest.acknowledgedAt,
      demoCase.accessPreferences.status,
      demoCase.accessPreferences.supportMode,
      demoCase.accessPreferences.interpreterRequest,
      demoCase.accessPreferences.accessibleFormatRequest,
      demoCase.accessPreferences.verificationChannelPreference,
      demoCase.accessPreferences.updatedAt,
      null,
      demoCase.version,
      demoCase.createdAt,
      demoCase.updatedAt,
    )
    .run();
}

async function approveLegacySyntheticEvidenceGate(
  d1: D1Database,
): Promise<void> {
  await d1
    .prepare(
      `UPDATE care_cases
       SET evidence_gate_status = 'demo-approved',
           evidence_gate_approved_at = COALESCE(evidence_gate_approved_at, created_at)
       WHERE id = 'synthetic-maya-042'
         AND evidence_gate_status = 'not-assessed'
         AND clinical_urgency IS NULL`,
    )
    .run();
}

const CASE_SELECT_SQL = `SELECT
  id, patient_email, responsible_service, operational_status,
  continuity_preference, contact_mode, checked_in_at, delay_minutes,
  review_started_at, completed_at, response_window_start, response_window_end,
  selected_signal, evidence_status, evidence_observation_json,
  evidence_gate_status, evidence_gate_approved_at, evidence_decline_reason,
  evidence_declined_at, clinical_urgency, clinician_assignee,
  clinician_assigned_at, human_review_status, human_review_reason,
  human_review_requested_at, human_review_acknowledged_at,
  human_review_resolved_at, medication_check_status, medication_adherence,
  medication_concern, medication_checked_at, contact_request_status,
  contact_request_kind, contact_request_time_preference, contact_requested_at,
  contact_request_outcome, contact_request_acknowledged_at,
  access_preferences_status, support_mode_preference, interpreter_request,
  accessible_format_request, verification_channel_preference,
  access_preferences_updated_at, version, created_at, updated_at
FROM care_cases`;

function rowToAggregate(row: CaseRow): CaseAggregate {
  const selectedSignal =
    row.selected_signal === null
      ? null
      : asEnum(row.selected_signal, SELECTED_SIGNALS);
  const aggregate: CaseAggregate = {
    caseId: row.id,
    patientEmail: row.patient_email,
    responsibleService: row.responsible_service,
    operationalStatus: asEnum(row.operational_status, OPERATIONAL_STATUSES),
    continuityPreference: asEnum(
      row.continuity_preference,
      CONTINUITY_PREFERENCES,
    ),
    contactMode: asEnum(row.contact_mode, CONTACT_MODES),
    checkedInAt: row.checked_in_at,
    delayMinutes: row.delay_minutes,
    reviewStartedAt: row.review_started_at,
    completedAt: row.completed_at,
    responseWindowStart: row.response_window_start,
    responseWindowEnd: row.response_window_end,
    selectedSignal,
    evidenceStatus: asEnum(row.evidence_status, EVIDENCE_STATUSES),
    evidenceObservation: parseEvidenceObservationJson(
      row.evidence_observation_json,
      selectedSignal,
    ),
    evidenceGate: {
      status: asEnum(row.evidence_gate_status, EVIDENCE_GATE_STATUSES),
      approvedAt: row.evidence_gate_approved_at,
    },
    evidenceDecline: {
      reason: asNullableEnum(
        row.evidence_decline_reason,
        EVIDENCE_DECLINE_REASONS,
      ),
      declinedAt: row.evidence_declined_at,
    },
    clinicalUrgency: asClinicalUrgency(row.clinical_urgency),
    clinicianAssignment: {
      assignee: asNullableEnum(
        row.clinician_assignee,
        SYNTHETIC_CLINICIAN_ASSIGNEES,
      ),
      assignedAt: row.clinician_assigned_at,
    },
    humanReview: {
      status: asEnum(row.human_review_status, HUMAN_REVIEW_STATUSES),
      reason:
        row.human_review_reason === null
          ? null
          : asEnum(row.human_review_reason, HUMAN_REVIEW_REASONS),
      requestedAt: row.human_review_requested_at,
      acknowledgedAt: row.human_review_acknowledged_at,
      resolvedAt: row.human_review_resolved_at,
    },
    medicationCheck: {
      status: asEnum(row.medication_check_status, [
        "not-recorded",
        "recorded",
      ] as const),
      adherence: asNullableEnum(
        row.medication_adherence,
        MEDICATION_ADHERENCE_VALUES,
      ),
      concern: asNullableEnum(
        row.medication_concern,
        MEDICATION_CONCERN_VALUES,
      ),
      recordedAt: row.medication_checked_at,
    },
    contactRequest: {
      status: asEnum(row.contact_request_status, [
        "none",
        "requested",
        "acknowledged",
      ] as const),
      kind: asNullableEnum(row.contact_request_kind, CONTACT_REQUEST_KINDS),
      timePreference: asNullableEnum(
        row.contact_request_time_preference,
        CONTACT_TIME_PREFERENCES,
      ),
      requestedAt: row.contact_requested_at,
      outcome: asNullableEnum(
        row.contact_request_outcome,
        CONTACT_REQUEST_ACKNOWLEDGEMENT_OUTCOMES,
      ),
      acknowledgedAt: row.contact_request_acknowledged_at,
    },
    accessPreferences: {
      status: asEnum(row.access_preferences_status, [
        "not-recorded",
        "recorded",
      ] as const),
      supportMode: asNullableEnum(
        row.support_mode_preference,
        SUPPORT_MODE_PREFERENCES,
      ),
      interpreterRequest: asNullableEnum(
        row.interpreter_request,
        INTERPRETER_REQUESTS,
      ),
      accessibleFormatRequest: asNullableEnum(
        row.accessible_format_request,
        ACCESSIBLE_FORMAT_REQUESTS,
      ),
      verificationChannelPreference: asNullableEnum(
        row.verification_channel_preference,
        VERIFICATION_CHANNEL_PREFERENCES,
      ),
      updatedAt: row.access_preferences_updated_at,
    },
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
  validateAggregateExtensions(aggregate);
  return aggregate;
}

function validateAggregateExtensions(aggregate: CaseAggregate): void {
  const hasAssignment = aggregate.clinicianAssignment.assignee !== null;
  if (
    hasAssignment !== (aggregate.clinicianAssignment.assignedAt !== null)
  ) {
    throw invalidStoredExtension("clinician assignment");
  }

  const hasDecline = aggregate.evidenceDecline.reason !== null;
  if (
    hasDecline !== (aggregate.evidenceDecline.declinedAt !== null) ||
    (aggregate.evidenceStatus === "declined") !== hasDecline
  ) {
    throw invalidStoredExtension("evidence decline");
  }
  if (
    aggregate.evidenceObservation !== null &&
    aggregate.evidenceStatus !== "received"
  ) {
    throw invalidStoredExtension("evidence observation");
  }

  if (
    aggregate.evidenceGate.status === "demo-approved" &&
    aggregate.evidenceGate.approvedAt === null
  ) {
    throw invalidStoredExtension("evidence gate");
  }

  const medicationRecorded = aggregate.medicationCheck.status === "recorded";
  if (
    medicationRecorded !== (aggregate.medicationCheck.adherence !== null) ||
    medicationRecorded !== (aggregate.medicationCheck.concern !== null) ||
    medicationRecorded !== (aggregate.medicationCheck.recordedAt !== null)
  ) {
    throw invalidStoredExtension("medication check");
  }

  const hasContactRequest = aggregate.contactRequest.status !== "none";
  const contactAcknowledged =
    aggregate.contactRequest.status === "acknowledged";
  if (
    hasContactRequest !== (aggregate.contactRequest.kind !== null) ||
    hasContactRequest !==
      (aggregate.contactRequest.timePreference !== null) ||
    hasContactRequest !== (aggregate.contactRequest.requestedAt !== null) ||
    contactAcknowledged !==
      (aggregate.contactRequest.outcome !== null) ||
    contactAcknowledged !==
      (aggregate.contactRequest.acknowledgedAt !== null)
  ) {
    throw invalidStoredExtension("callback or reschedule request");
  }

  const accessRecorded = aggregate.accessPreferences.status === "recorded";
  if (
    accessRecorded !== (aggregate.accessPreferences.supportMode !== null) ||
    accessRecorded !==
      (aggregate.accessPreferences.interpreterRequest !== null) ||
    accessRecorded !==
      (aggregate.accessPreferences.accessibleFormatRequest !== null) ||
    accessRecorded !==
      (aggregate.accessPreferences.verificationChannelPreference !== null) ||
    accessRecorded !== (aggregate.accessPreferences.updatedAt !== null)
  ) {
    throw invalidStoredExtension("access preferences");
  }
}

function invalidStoredExtension(label: string): CaseStoreError {
  return new CaseStoreError(
    "INVALID_STORED_CASE",
    `The stored case contains an inconsistent ${label}.`,
  );
}

function rowToActivityItem(row: ActivityRow): CaseActivityItem {
  if (!Number.isSafeInteger(row.case_version) || row.case_version < 1) {
    throw new CaseStoreError(
      "INVALID_STORED_CASE",
      "A stored activity event contains an invalid case version.",
    );
  }
  if (
    !row.occurred_at ||
    Number.isNaN(Date.parse(row.occurred_at))
  ) {
    throw new CaseStoreError(
      "INVALID_STORED_CASE",
      "A stored activity event contains an invalid timestamp.",
    );
  }

  return {
    version: row.case_version,
    action: asEnum(row.command, CASE_COMMANDS),
    actorRole: asEnum(row.actor_role, ["patient", "clinician"] as const),
    occurredAt: row.occurred_at,
  };
}

function parseStoredSnapshot(value: string): CaseSnapshot {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value) as unknown;
  } catch {
    throw new CaseStoreError(
      "INVALID_STORED_CASE",
      "A stored command result could not be read.",
    );
  }
  if (!isRecord(parsed)) {
    throw invalidStoredExtension("command result");
  }

  const base = parsed as unknown as CaseSnapshot;
  const selectedSignal = base.selectedSignal;
  const evidenceObservation = parsed.evidenceObservation;
  if (
    evidenceObservation !== undefined &&
    evidenceObservation !== null &&
    (selectedSignal === null ||
      !isEvidenceObservationForSignal(evidenceObservation, selectedSignal))
  ) {
    throw invalidStoredExtension("evidence observation");
  }

  return {
    ...base,
    clinicianAssignment: storedRecordOrDefault(
      parsed.clinicianAssignment,
      { assignee: null, assignedAt: null },
    ) as CaseSnapshot["clinicianAssignment"],
    evidenceDecline: storedRecordOrDefault(parsed.evidenceDecline, {
      reason: null,
      declinedAt: null,
    }) as CaseSnapshot["evidenceDecline"],
    evidenceObservation:
      evidenceObservation === undefined
        ? null
        : (evidenceObservation as EvidenceObservation | null),
    evidenceGate: storedRecordOrDefault(parsed.evidenceGate, {
      status: "not-assessed",
      approvedAt: null,
    }) as CaseSnapshot["evidenceGate"],
    medicationCheck: storedRecordOrDefault(parsed.medicationCheck, {
      status: "not-recorded",
      adherence: null,
      concern: null,
      recordedAt: null,
    }) as CaseSnapshot["medicationCheck"],
    contactRequest: {
      outcome: null,
      acknowledgedAt: null,
      ...storedRecordOrDefault(parsed.contactRequest, {
        status: "none",
        kind: null,
        timePreference: null,
        requestedAt: null,
      }),
    } as CaseSnapshot["contactRequest"],
    accessPreferences: storedRecordOrDefault(parsed.accessPreferences, {
      status: "not-recorded",
      supportMode: null,
      interpreterRequest: null,
      accessibleFormatRequest: null,
      verificationChannelPreference: null,
      updatedAt: null,
    }) as CaseSnapshot["accessPreferences"],
  };
}

function storedRecordOrDefault(
  value: unknown,
  fallback: Record<string, unknown>,
): Record<string, unknown> {
  if (value === undefined) return fallback;
  if (!isRecord(value)) throw invalidStoredExtension("command result");
  return value;
}

function asEnum<const T extends readonly string[]>(
  value: string,
  allowed: T,
): T[number] {
  if ((allowed as readonly string[]).includes(value)) return value as T[number];
  throw new CaseStoreError(
    "INVALID_STORED_CASE",
    `The stored case contains an unsupported value for ${value}.`,
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asNullableEnum<const T extends readonly string[]>(
  value: string | null,
  allowed: T,
): T[number] | null {
  return value === null ? null : asEnum(value, allowed);
}

function parseEvidenceObservationJson(
  value: string | null,
  selectedSignal: CaseAggregate["selectedSignal"],
): EvidenceObservation | null {
  if (value === null) return null;
  if (value.length > 2_048 || selectedSignal === null) {
    throw new CaseStoreError(
      "INVALID_STORED_CASE",
      "A stored evidence observation is invalid.",
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(value) as unknown;
  } catch {
    throw new CaseStoreError(
      "INVALID_STORED_CASE",
      "A stored evidence observation could not be read.",
    );
  }
  if (!isEvidenceObservationForSignal(parsed, selectedSignal)) {
    throw new CaseStoreError(
      "INVALID_STORED_CASE",
      "A stored evidence observation does not match its selected signal.",
    );
  }
  return parsed;
}

function asClinicalUrgency(value: string | null): ClinicalUrgency {
  if (value === null || value === "routine" || value === "priority" || value === "urgent") {
    return value;
  }
  throw new CaseStoreError(
    "INVALID_STORED_CASE",
    "The stored case contains an unsupported clinical urgency.",
  );
}

function resultChanges(result: D1Result<unknown> | undefined): number {
  return Number(result?.meta?.changes ?? 0);
}
