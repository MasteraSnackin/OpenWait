import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const careCases = sqliteTable(
  "care_cases",
  {
    id: text("id").primaryKey(),
    patientEmail: text("patient_email").notNull(),
    responsibleService: text("responsible_service").notNull(),
    operationalStatus: text("operational_status").notNull(),
    continuityPreference: text("continuity_preference").notNull(),
    contactMode: text("contact_mode").notNull(),
    checkedInAt: text("checked_in_at"),
    delayMinutes: integer("delay_minutes"),
    reviewStartedAt: text("review_started_at"),
    completedAt: text("completed_at"),
    responseWindowStart: text("response_window_start").notNull(),
    responseWindowEnd: text("response_window_end").notNull(),
    selectedSignal: text("selected_signal"),
    evidenceStatus: text("evidence_status").notNull(),
    evidenceObservationJson: text("evidence_observation_json"),
    evidenceGateStatus: text("evidence_gate_status")
      .notNull()
      .default("not-assessed"),
    evidenceGateApprovedAt: text("evidence_gate_approved_at"),
    evidenceDeclineReason: text("evidence_decline_reason"),
    evidenceDeclinedAt: text("evidence_declined_at"),
    clinicalUrgency: text("clinical_urgency"),
    clinicianAssignee: text("clinician_assignee"),
    clinicianAssignedAt: text("clinician_assigned_at"),
    humanReviewStatus: text("human_review_status").notNull(),
    humanReviewReason: text("human_review_reason"),
    humanReviewRequestedAt: text("human_review_requested_at"),
    humanReviewAcknowledgedAt: text("human_review_acknowledged_at"),
    humanReviewResolvedAt: text("human_review_resolved_at"),
    medicationCheckStatus: text("medication_check_status")
      .notNull()
      .default("not-recorded"),
    medicationAdherence: text("medication_adherence"),
    medicationConcern: text("medication_concern"),
    medicationCheckedAt: text("medication_checked_at"),
    contactRequestStatus: text("contact_request_status")
      .notNull()
      .default("none"),
    contactRequestKind: text("contact_request_kind"),
    contactRequestTimePreference: text("contact_request_time_preference"),
    contactRequestedAt: text("contact_requested_at"),
    contactRequestOutcome: text("contact_request_outcome"),
    contactRequestAcknowledgedAt: text("contact_request_acknowledged_at"),
    accessPreferencesStatus: text("access_preferences_status")
      .notNull()
      .default("not-recorded"),
    supportModePreference: text("support_mode_preference"),
    interpreterRequest: text("interpreter_request"),
    accessibleFormatRequest: text("accessible_format_request"),
    verificationChannelPreference: text("verification_channel_preference"),
    accessPreferencesUpdatedAt: text("access_preferences_updated_at"),
    lastCommandId: text("last_command_id"),
    version: integer("version").notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("care_cases_patient_email_idx").on(table.patientEmail),
    index("care_cases_operational_status_idx").on(table.operationalStatus),
  ],
);

export const caseAuditEvents = sqliteTable(
  "case_audit_events",
  {
    id: text("id").primaryKey(),
    caseId: text("case_id")
      .notNull()
      .references(() => careCases.id),
    caseVersion: integer("case_version").notNull(),
    actorRole: text("actor_role").notNull(),
    actorEmail: text("actor_email").notNull(),
    command: text("command").notNull(),
    requestFingerprint: text("request_fingerprint").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    payloadJson: text("payload_json").notNull(),
    beforeJson: text("before_json").notNull(),
    afterJson: text("after_json").notNull(),
    occurredAt: text("occurred_at").notNull(),
  },
  (table) => [
    uniqueIndex("case_audit_events_case_version_uidx").on(
      table.caseId,
      table.caseVersion,
    ),
    uniqueIndex("case_audit_events_idempotency_uidx").on(
      table.caseId,
      table.idempotencyKey,
    ),
    index("case_audit_events_case_time_idx").on(
      table.caseId,
      table.occurredAt,
    ),
  ],
);
