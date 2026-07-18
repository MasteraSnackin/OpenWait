export const OPERATIONAL_STATUSES = [
  "booked",
  "checked-in",
  "delayed",
  "clinician-ready",
  "complete",
] as const;

export const CONTINUITY_PREFERENCES = ["usual-team", "soonest"] as const;
export const CONTACT_MODES = ["video", "phone"] as const;
export const EVIDENCE_STATUSES = [
  "not-requested",
  "requested",
  "received",
  "declined",
  "unsuitable",
  "failed",
] as const;
export const SELECTED_SIGNALS = [
  "functional",
  "home-reading",
  "self-report",
] as const;
export const HUMAN_REVIEW_REASONS = [
  "symptoms-changed",
  "check-not-suitable",
  "help-needed",
  "information-unclear-or-contradictory",
  "timeframe-concern",
  "repeat-problem",
  "access-or-vulnerability-support",
  "clinical-complexity-or-unsupported-pathway",
  "safety-concern",
] as const;
export const HUMAN_REVIEW_STATUSES = [
  "none",
  "requested",
  "acknowledged",
  "resolved",
] as const;
export const ACTOR_ROLES = ["patient", "clinician"] as const;
export const SYNTHETIC_CLINICIAN_ASSIGNEES = [
  "synthetic-continuity-clinician",
  "synthetic-duty-clinician",
] as const;
export const EVIDENCE_DECLINE_REASONS = [
  "not-comfortable",
  "access-or-support-needed",
  "equipment-unavailable",
  "time-or-space-unavailable",
  "prefer-human-review",
] as const;
export const EVIDENCE_GATE_STATUSES = [
  "not-assessed",
  "demo-approved",
  "blocked",
] as const;
export const FUNCTIONAL_OBSERVATION_SOURCES = [
  "camera-estimate",
  "manual-entry",
  "synthetic-demo",
] as const;
export const HOME_READING_SOURCES = [
  "patient-entered",
  "patient-confirmed-device-display",
  "synthetic-demo",
] as const;
export const SELF_REPORT_FEELINGS = [
  "better",
  "same",
  "worse",
  "not-sure",
] as const;
export const MEDICATION_ADHERENCE_VALUES = [
  "as-planned",
  "some-missed",
  "paused-or-stopped",
  "not-sure",
] as const;
export const MEDICATION_CONCERN_VALUES = [
  "none-reported",
  "new-or-worse-symptoms",
  "supply-or-access-problem",
  "not-sure",
] as const;
export const CONTACT_REQUEST_KINDS = ["callback", "reschedule"] as const;
export const CONTACT_TIME_PREFERENCES = [
  "morning",
  "afternoon",
  "no-preference",
] as const;
export const CONTACT_REQUEST_ACKNOWLEDGEMENT_OUTCOMES = [
  "manual-follow-up-accepted",
  "patient-contact-needed",
  "cannot-accommodate",
] as const;
export const SUPPORT_MODE_PREFERENCES = [
  "independent",
  "staff-assisted",
  "carer-supported",
] as const;
export const INTERPRETER_REQUESTS = ["none", "requested"] as const;
export const ACCESSIBLE_FORMAT_REQUESTS = [
  "standard",
  "large-text",
  "easy-read",
  "screen-reader-compatible",
] as const;
export const VERIFICATION_CHANNEL_PREFERENCES = [
  "email",
  "phone",
  "sms",
] as const;
export const CASE_COMMANDS = [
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
] as const;

export type OperationalStatus = (typeof OPERATIONAL_STATUSES)[number];
export type ContinuityPreference = (typeof CONTINUITY_PREFERENCES)[number];
export type ContactMode = (typeof CONTACT_MODES)[number];
export type EvidenceStatus = (typeof EVIDENCE_STATUSES)[number];
export type SelectedSignal = (typeof SELECTED_SIGNALS)[number];
export type HumanReviewReason = (typeof HUMAN_REVIEW_REASONS)[number];
export type HumanReviewStatus = (typeof HUMAN_REVIEW_STATUSES)[number];
export type ActorRole = (typeof ACTOR_ROLES)[number];
export type SyntheticClinicianAssignee =
  (typeof SYNTHETIC_CLINICIAN_ASSIGNEES)[number];
export type EvidenceDeclineReason =
  (typeof EVIDENCE_DECLINE_REASONS)[number];
export type EvidenceGateStatus = (typeof EVIDENCE_GATE_STATUSES)[number];
export type FunctionalObservationSource =
  (typeof FUNCTIONAL_OBSERVATION_SOURCES)[number];
export type HomeReadingSource = (typeof HOME_READING_SOURCES)[number];
export type SelfReportFeeling = (typeof SELF_REPORT_FEELINGS)[number];
export type MedicationAdherence =
  (typeof MEDICATION_ADHERENCE_VALUES)[number];
export type MedicationConcern = (typeof MEDICATION_CONCERN_VALUES)[number];
export type ContactRequestKind = (typeof CONTACT_REQUEST_KINDS)[number];
export type ContactTimePreference =
  (typeof CONTACT_TIME_PREFERENCES)[number];
export type ContactRequestAcknowledgementOutcome =
  (typeof CONTACT_REQUEST_ACKNOWLEDGEMENT_OUTCOMES)[number];
export type SupportModePreference =
  (typeof SUPPORT_MODE_PREFERENCES)[number];
export type InterpreterRequest = (typeof INTERPRETER_REQUESTS)[number];
export type AccessibleFormatRequest =
  (typeof ACCESSIBLE_FORMAT_REQUESTS)[number];
export type VerificationChannelPreference =
  (typeof VERIFICATION_CHANNEL_PREFERENCES)[number];
export type CaseCommandName = (typeof CASE_COMMANDS)[number];
export type ClinicalUrgency = "routine" | "priority" | "urgent" | null;

export type HumanReviewSnapshot = {
  status: HumanReviewStatus;
  reason: HumanReviewReason | null;
  requestedAt: string | null;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
};

export type ClinicianAssignmentSnapshot = {
  assignee: SyntheticClinicianAssignee | null;
  assignedAt: string | null;
};

export type EvidenceDeclineSnapshot = {
  reason: EvidenceDeclineReason | null;
  declinedAt: string | null;
};

export type EvidenceGateSnapshot = {
  status: EvidenceGateStatus;
  approvedAt: string | null;
};

export type FunctionalEvidenceObservation = {
  kind: "functional";
  repetitions: number;
  durationSeconds: number;
  source: FunctionalObservationSource;
  confidence?: number;
};

export type HomeReadingEvidenceObservation =
  | {
      kind: "home-reading";
      readingType: "weight";
      value: number;
      unit: "kg" | "lb";
      source: HomeReadingSource;
      patientConfirmed: true;
    }
  | {
      kind: "home-reading";
      readingType: "blood-pressure";
      systolic: number;
      diastolic: number;
      unit: "mmHg";
      source: HomeReadingSource;
      patientConfirmed: true;
    }
  | {
      kind: "home-reading";
      readingType: "heart-rate";
      value: number;
      unit: "bpm";
      source: HomeReadingSource;
      patientConfirmed: true;
    }
  | {
      kind: "home-reading";
      readingType: "glucose";
      value: number;
      unit: "mg/dL" | "mmol/L";
      source: HomeReadingSource;
      patientConfirmed: true;
    }
  | {
      kind: "home-reading";
      readingType: "temperature";
      value: number;
      unit: "celsius" | "fahrenheit";
      source: HomeReadingSource;
      patientConfirmed: true;
    };

export type SelfReportEvidenceObservation = {
  kind: "self-report";
  feeling: SelfReportFeeling;
  note?: string;
};

export type EvidenceObservation =
  | FunctionalEvidenceObservation
  | HomeReadingEvidenceObservation
  | SelfReportEvidenceObservation;

export type MedicationCheckSnapshot = {
  status: "not-recorded" | "recorded";
  adherence: MedicationAdherence | null;
  concern: MedicationConcern | null;
  recordedAt: string | null;
};

export type ContactRequestSnapshot = {
  status: "none" | "requested" | "acknowledged";
  kind: ContactRequestKind | null;
  timePreference: ContactTimePreference | null;
  requestedAt: string | null;
  outcome: ContactRequestAcknowledgementOutcome | null;
  acknowledgedAt: string | null;
};

export type AccessPreferencesSnapshot = {
  status: "not-recorded" | "recorded";
  supportMode: SupportModePreference | null;
  interpreterRequest: InterpreterRequest | null;
  accessibleFormatRequest: AccessibleFormatRequest | null;
  verificationChannelPreference: VerificationChannelPreference | null;
  updatedAt: string | null;
};

export type CaseSnapshot = {
  caseId: string;
  responsibleService: string;
  operationalStatus: OperationalStatus;
  continuityPreference: ContinuityPreference;
  contactMode: ContactMode;
  checkedInAt: string | null;
  delayMinutes: number | null;
  reviewStartedAt: string | null;
  completedAt: string | null;
  responseWindowStart: string;
  responseWindowEnd: string;
  selectedSignal: SelectedSignal | null;
  evidenceStatus: EvidenceStatus;
  clinicalUrgency: ClinicalUrgency;
  clinicianAssignment: ClinicianAssignmentSnapshot;
  evidenceDecline: EvidenceDeclineSnapshot;
  evidenceObservation: EvidenceObservation | null;
  evidenceGate: EvidenceGateSnapshot;
  medicationCheck: MedicationCheckSnapshot;
  contactRequest: ContactRequestSnapshot;
  accessPreferences: AccessPreferencesSnapshot;
  version: number;
  updatedAt: string;
  humanReview: HumanReviewSnapshot;
};

export type CaseAggregate = CaseSnapshot & {
  patientEmail: string;
  createdAt: string;
};

export type CaseCommand =
  | {
      command: "set_preferences";
      payload: {
        continuityPreference: ContinuityPreference;
        contactMode: ContactMode;
      };
    }
  | { command: "check_in"; payload: Record<string, never> }
  | {
      command: "request_human_review";
      payload: { reason: HumanReviewReason };
    }
  | {
      command: "record_evidence_received";
      payload: {
        selectedSignal: SelectedSignal;
        observation?: EvidenceObservation;
      };
    }
  | {
      command: "decline_evidence";
      payload: {
        selectedSignal: SelectedSignal;
        reason: EvidenceDeclineReason;
      };
    }
  | {
      command: "record_medication_check";
      payload: {
        adherence: MedicationAdherence;
        concern: MedicationConcern;
      };
    }
  | {
      command: "request_callback_or_reschedule";
      payload: {
        kind: ContactRequestKind;
        timePreference: ContactTimePreference;
      };
    }
  | {
      command: "acknowledge_contact_request";
      payload: {
        outcome: ContactRequestAcknowledgementOutcome;
      };
    }
  | {
      command: "set_access_preferences";
      payload: {
        supportMode: SupportModePreference;
        interpreterRequest: InterpreterRequest;
        accessibleFormatRequest: AccessibleFormatRequest;
        verificationChannelPreference: VerificationChannelPreference;
      };
    }
  | { command: "send_delay"; payload: { delayMinutes: number } }
  | {
      command: "assign_clinician";
      payload: { assignee: SyntheticClinicianAssignee };
    }
  | { command: "start_review"; payload: Record<string, never> }
  | { command: "complete_waiting_room"; payload: Record<string, never> }
  | { command: "reset_demo"; payload: Record<string, never> };

export type ApplyCaseCommandOptions = {
  actorRole: ActorRole;
  now: string;
  demoMode?: boolean;
};

export class CaseDomainError extends Error {
  public readonly code:
    | "FORBIDDEN_COMMAND"
    | "INVALID_TRANSITION"
    | "DEMO_ONLY_COMMAND"
    | "INVALID_CASE_STATE";

  constructor(
    code:
      | "FORBIDDEN_COMMAND"
      | "INVALID_TRANSITION"
      | "DEMO_ONLY_COMMAND"
      | "INVALID_CASE_STATE",
    message: string,
  ) {
    super(message);
    this.name = "CaseDomainError";
    this.code = code;
  }
}

const PATIENT_COMMANDS = new Set<CaseCommandName>([
  "set_preferences",
  "check_in",
  "request_human_review",
  "record_evidence_received",
  "decline_evidence",
  "record_medication_check",
  "request_callback_or_reschedule",
  "set_access_preferences",
]);

const CLINICIAN_COMMANDS = new Set<CaseCommandName>([
  "send_delay",
  "assign_clinician",
  "acknowledge_contact_request",
  "start_review",
  "complete_waiting_room",
  "reset_demo",
]);

/**
 * The server-owned reducer for the waiting-room aggregate. It has no database,
 * request or clock dependencies so transition and safety invariants can be
 * tested directly.
 */
export function applyCaseCommand(
  current: CaseAggregate,
  input: CaseCommand,
  options: ApplyCaseCommandOptions,
): CaseAggregate {
  requireValidIsoTimestamp(options.now);
  requirePermission(input.command, options.actorRole);

  const next: CaseAggregate = {
    ...current,
    humanReview: { ...current.humanReview },
    clinicianAssignment: { ...current.clinicianAssignment },
    evidenceDecline: { ...current.evidenceDecline },
    evidenceObservation: current.evidenceObservation
      ? { ...current.evidenceObservation }
      : null,
    evidenceGate: { ...current.evidenceGate },
    medicationCheck: { ...current.medicationCheck },
    contactRequest: { ...current.contactRequest },
    accessPreferences: { ...current.accessPreferences },
    version: current.version + 1,
    updatedAt: options.now,
  };

  switch (input.command) {
    case "set_preferences": {
      requireStatus(current, "booked", "Preferences are locked after check-in.");
      if (
        current.continuityPreference === "usual-team" &&
        input.payload.continuityPreference === "soonest"
      ) {
        next.responseWindowStart = shiftIsoTimestamp(
          current.responseWindowStart,
          -20,
        );
        next.responseWindowEnd = shiftIsoTimestamp(
          current.responseWindowEnd,
          -20,
        );
      } else if (
        current.continuityPreference === "soonest" &&
        input.payload.continuityPreference === "usual-team"
      ) {
        next.responseWindowStart = shiftIsoTimestamp(
          current.responseWindowStart,
          20,
        );
        next.responseWindowEnd = shiftIsoTimestamp(
          current.responseWindowEnd,
          20,
        );
      }
      next.continuityPreference = input.payload.continuityPreference;
      next.contactMode = input.payload.contactMode;
      return next;
    }

    case "check_in": {
      requireStatus(current, "booked", "This case cannot be checked in from its current state.");
      next.operationalStatus = "checked-in";
      next.checkedInAt = options.now;
      return next;
    }

    case "request_human_review": {
      if (current.operationalStatus === "complete") {
        throw new CaseDomainError(
          "INVALID_TRANSITION",
          "Human review cannot be requested after the waiting room is complete.",
        );
      }
      next.humanReview = {
        status: "requested",
        reason: input.payload.reason,
        requestedAt: options.now,
        acknowledgedAt: null,
        resolvedAt: null,
      };
      // Deliberately do not derive, clear or otherwise mutate clinicalUrgency.
      return next;
    }

    case "record_evidence_received": {
      if (current.clinicalUrgency === "urgent") {
        throw new CaseDomainError(
          "INVALID_TRANSITION",
          "Evidence receipt is paused for an urgent case.",
        );
      }
      if (
        current.evidenceGate.status !== "demo-approved" ||
        current.evidenceGate.approvedAt === null
      ) {
        throw new CaseDomainError(
          "INVALID_TRANSITION",
          "The approved demo evidence-safety gate is not complete.",
        );
      }
      if (
        current.operationalStatus === "complete" ||
        current.evidenceStatus !== "requested" ||
        current.selectedSignal !== input.payload.selectedSignal
      ) {
        throw new CaseDomainError(
          "INVALID_TRANSITION",
          "Evidence can only be recorded for the case's active requested signal.",
        );
      }
      if (
        input.payload.observation !== undefined &&
        !isEvidenceObservationForSignal(
          input.payload.observation,
          input.payload.selectedSignal,
        )
      ) {
        throw new CaseDomainError(
          "INVALID_CASE_STATE",
          "The compact evidence observation is invalid for the selected signal.",
        );
      }
      next.evidenceStatus = "received";
      next.evidenceDecline = emptyEvidenceDecline();
      next.evidenceObservation = input.payload.observation
        ? { ...input.payload.observation }
        : null;
      return next;
    }

    case "decline_evidence": {
      if (
        current.operationalStatus === "complete" ||
        current.evidenceStatus !== "requested" ||
        current.selectedSignal !== input.payload.selectedSignal
      ) {
        throw new CaseDomainError(
          "INVALID_TRANSITION",
          "Evidence can only be declined for the case's active requested signal.",
        );
      }
      next.evidenceStatus = "declined";
      next.evidenceObservation = null;
      next.evidenceDecline = {
        reason: input.payload.reason,
        declinedAt: options.now,
      };
      return next;
    }

    case "record_medication_check": {
      requireOpenCase(current, "A medication check cannot be recorded after completion.");
      next.medicationCheck = {
        status: "recorded",
        adherence: input.payload.adherence,
        concern: input.payload.concern,
        recordedAt: options.now,
      };
      return next;
    }

    case "request_callback_or_reschedule": {
      requireOpenCase(current, "A callback or reschedule request cannot be made after completion.");
      next.contactRequest = {
        status: "requested",
        kind: input.payload.kind,
        timePreference: input.payload.timePreference,
        requestedAt: options.now,
        outcome: null,
        acknowledgedAt: null,
      };
      return next;
    }

    case "acknowledge_contact_request": {
      requireOpenCase(
        current,
        "A callback or reschedule request cannot be acknowledged after completion.",
      );
      if (current.contactRequest.status !== "requested") {
        throw new CaseDomainError(
          "INVALID_TRANSITION",
          "Only an existing unacknowledged callback or reschedule request can be acknowledged.",
        );
      }
      next.contactRequest = {
        ...current.contactRequest,
        status: "acknowledged",
        outcome: input.payload.outcome,
        acknowledgedAt: options.now,
      };
      // This records triage ownership only; it does not record a booking or call.
      return next;
    }

    case "set_access_preferences": {
      requireOpenCase(current, "Access preferences cannot be changed after completion.");
      next.accessPreferences = {
        status: "recorded",
        supportMode: input.payload.supportMode,
        interpreterRequest: input.payload.interpreterRequest,
        accessibleFormatRequest: input.payload.accessibleFormatRequest,
        verificationChannelPreference:
          input.payload.verificationChannelPreference,
        updatedAt: options.now,
      };
      return next;
    }

    case "send_delay": {
      requireStatus(current, "checked-in", "A delay can only be sent after check-in.");
      next.operationalStatus = "delayed";
      next.delayMinutes = input.payload.delayMinutes;
      next.responseWindowStart = shiftIsoTimestamp(
        current.responseWindowStart,
        input.payload.delayMinutes,
      );
      next.responseWindowEnd = shiftIsoTimestamp(
        current.responseWindowEnd,
        input.payload.delayMinutes,
      );
      return next;
    }

    case "assign_clinician": {
      requireOpenCase(current, "A clinician cannot be assigned after completion.");
      next.clinicianAssignment = {
        assignee: input.payload.assignee,
        assignedAt: options.now,
      };
      return next;
    }

    case "start_review": {
      const canStartFromWaitingState =
        current.operationalStatus === "checked-in" ||
        current.operationalStatus === "delayed";
      const hasPendingHumanRequest =
        current.humanReview.status === "requested";
      if (!canStartFromWaitingState && !hasPendingHumanRequest) {
        throw new CaseDomainError(
          "INVALID_TRANSITION",
          "Review can start after check-in, a delay, or a pending human-review request.",
        );
      }
      next.operationalStatus = "clinician-ready";
      next.reviewStartedAt = current.reviewStartedAt ?? options.now;
      if (hasPendingHumanRequest) {
        next.humanReview = {
          ...current.humanReview,
          status: "acknowledged",
          acknowledgedAt: options.now,
        };
      }
      return next;
    }

    case "complete_waiting_room": {
      requireStatus(
        current,
        "clinician-ready",
        "Only a waiting room under clinician review can be completed.",
      );
      next.operationalStatus = "complete";
      next.completedAt = options.now;
      if (
        current.humanReview.status === "requested" ||
        current.humanReview.status === "acknowledged"
      ) {
        next.humanReview = {
          ...current.humanReview,
          status: "resolved",
          acknowledgedAt:
            current.humanReview.acknowledgedAt ?? options.now,
          resolvedAt: options.now,
        };
      }
      return next;
    }

    case "reset_demo": {
      if (!options.demoMode) {
        throw new CaseDomainError(
          "DEMO_ONLY_COMMAND",
          "Demo reset is unavailable outside demo mode.",
        );
      }
      const responseWindowStart = addMinutes(options.now, 20);
      return {
        ...current,
        operationalStatus: "booked",
        continuityPreference: "usual-team",
        contactMode: "video",
        checkedInAt: null,
        delayMinutes: null,
        reviewStartedAt: null,
        completedAt: null,
        responseWindowStart,
        responseWindowEnd: addMinutes(options.now, 40),
        selectedSignal: "functional",
        evidenceStatus: "requested",
        clinicianAssignment: emptyClinicianAssignment(),
        evidenceDecline: emptyEvidenceDecline(),
        evidenceObservation: null,
        evidenceGate: {
          status: "demo-approved",
          approvedAt: options.now,
        },
        medicationCheck: emptyMedicationCheck(),
        contactRequest: emptyContactRequest(),
        accessPreferences: defaultAccessPreferences(),
        clinicalUrgency: null,
        humanReview: emptyHumanReview(),
        version: current.version + 1,
        updatedAt: options.now,
      };
    }
  }
}

export function createSyntheticDemoCase(now: string): CaseAggregate {
  requireValidIsoTimestamp(now);
  return {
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
    responseWindowStart: addMinutes(now, 20),
    responseWindowEnd: addMinutes(now, 40),
    selectedSignal: "functional",
    evidenceStatus: "requested",
    clinicianAssignment: emptyClinicianAssignment(),
    evidenceDecline: emptyEvidenceDecline(),
    evidenceObservation: null,
    evidenceGate: {
      status: "demo-approved",
      approvedAt: now,
    },
    medicationCheck: emptyMedicationCheck(),
    contactRequest: emptyContactRequest(),
    accessPreferences: defaultAccessPreferences(),
    clinicalUrgency: null,
    version: 1,
    createdAt: now,
    updatedAt: now,
    humanReview: emptyHumanReview(),
  };
}

export function toCaseSnapshot(aggregate: CaseAggregate): CaseSnapshot {
  return {
    caseId: aggregate.caseId,
    responsibleService: aggregate.responsibleService,
    operationalStatus: aggregate.operationalStatus,
    continuityPreference: aggregate.continuityPreference,
    contactMode: aggregate.contactMode,
    checkedInAt: aggregate.checkedInAt,
    delayMinutes: aggregate.delayMinutes,
    reviewStartedAt: aggregate.reviewStartedAt,
    completedAt: aggregate.completedAt,
    responseWindowStart: aggregate.responseWindowStart,
    responseWindowEnd: aggregate.responseWindowEnd,
    selectedSignal: aggregate.selectedSignal,
    evidenceStatus: aggregate.evidenceStatus,
    clinicalUrgency: aggregate.clinicalUrgency,
    clinicianAssignment: { ...aggregate.clinicianAssignment },
    evidenceDecline: { ...aggregate.evidenceDecline },
    evidenceObservation: aggregate.evidenceObservation
      ? { ...aggregate.evidenceObservation }
      : null,
    evidenceGate: { ...aggregate.evidenceGate },
    medicationCheck: { ...aggregate.medicationCheck },
    contactRequest: { ...aggregate.contactRequest },
    accessPreferences: { ...aggregate.accessPreferences },
    version: aggregate.version,
    updatedAt: aggregate.updatedAt,
    humanReview: { ...aggregate.humanReview },
  };
}

function emptyHumanReview(): HumanReviewSnapshot {
  return {
    status: "none",
    reason: null,
    requestedAt: null,
    acknowledgedAt: null,
    resolvedAt: null,
  };
}

function emptyClinicianAssignment(): ClinicianAssignmentSnapshot {
  return { assignee: null, assignedAt: null };
}

function emptyEvidenceDecline(): EvidenceDeclineSnapshot {
  return { reason: null, declinedAt: null };
}

function emptyMedicationCheck(): MedicationCheckSnapshot {
  return {
    status: "not-recorded",
    adherence: null,
    concern: null,
    recordedAt: null,
  };
}

function emptyContactRequest(): ContactRequestSnapshot {
  return {
    status: "none",
    kind: null,
    timePreference: null,
    requestedAt: null,
    outcome: null,
    acknowledgedAt: null,
  };
}

function defaultAccessPreferences(): AccessPreferencesSnapshot {
  return {
    status: "not-recorded",
    supportMode: null,
    interpreterRequest: null,
    accessibleFormatRequest: null,
    verificationChannelPreference: null,
    updatedAt: null,
  };
}

export function isEvidenceObservationForSignal(
  value: unknown,
  selectedSignal: SelectedSignal,
): value is EvidenceObservation {
  if (!isRecord(value) || value.kind !== selectedSignal) return false;

  if (selectedSignal === "functional") {
    const allowedKeys = [
      "kind",
      "repetitions",
      "durationSeconds",
      "source",
      "confidence",
    ];
    return (
      hasOnlyKeys(value, allowedKeys) &&
      hasRequiredKeys(value, [
        "kind",
        "repetitions",
        "durationSeconds",
        "source",
      ]) &&
      isIntegerInRange(value.repetitions, 0, 100) &&
      isNumberInRange(value.durationSeconds, 1, 180) &&
      isAllowedString(value.source, FUNCTIONAL_OBSERVATION_SOURCES) &&
      (value.confidence === undefined ||
        isNumberInRange(value.confidence, 0, 1))
    );
  }

  if (selectedSignal === "self-report") {
    if (
      !hasOnlyKeys(value, ["kind", "feeling", "note"]) ||
      !hasRequiredKeys(value, ["kind", "feeling"]) ||
      !isAllowedString(value.feeling, SELF_REPORT_FEELINGS)
    ) {
      return false;
    }
    return (
      value.note === undefined ||
      (typeof value.note === "string" &&
        value.note.length >= 1 &&
        value.note.length <= 160 &&
        value.note.trim() === value.note)
    );
  }

  if (
    !isAllowedString(value.source, HOME_READING_SOURCES) ||
    value.patientConfirmed !== true ||
    typeof value.readingType !== "string"
  ) {
    return false;
  }

  switch (value.readingType) {
    case "weight":
      return (
        hasExactKeys(value, [
          "kind",
          "readingType",
          "value",
          "unit",
          "source",
          "patientConfirmed",
        ]) &&
        ((value.unit === "kg" && isNumberInRange(value.value, 20, 400)) ||
          (value.unit === "lb" && isNumberInRange(value.value, 44, 880)))
      );
    case "blood-pressure":
      return (
        hasExactKeys(value, [
          "kind",
          "readingType",
          "systolic",
          "diastolic",
          "unit",
          "source",
          "patientConfirmed",
        ]) &&
        value.unit === "mmHg" &&
        isNumberInRange(value.systolic, 50, 300) &&
        isNumberInRange(value.diastolic, 30, 200) &&
        typeof value.systolic === "number" &&
        typeof value.diastolic === "number" &&
        value.systolic > value.diastolic
      );
    case "heart-rate":
      return (
        hasExactKeys(value, [
          "kind",
          "readingType",
          "value",
          "unit",
          "source",
          "patientConfirmed",
        ]) &&
        value.unit === "bpm" &&
        isNumberInRange(value.value, 20, 250)
      );
    case "glucose":
      return (
        hasExactKeys(value, [
          "kind",
          "readingType",
          "value",
          "unit",
          "source",
          "patientConfirmed",
        ]) &&
        ((value.unit === "mg/dL" &&
          isNumberInRange(value.value, 18, 720)) ||
          (value.unit === "mmol/L" &&
            isNumberInRange(value.value, 1, 40)))
      );
    case "temperature":
      return (
        hasExactKeys(value, [
          "kind",
          "readingType",
          "value",
          "unit",
          "source",
          "patientConfirmed",
        ]) &&
        ((value.unit === "celsius" &&
          isNumberInRange(value.value, 30, 45)) ||
          (value.unit === "fahrenheit" &&
            isNumberInRange(value.value, 86, 113)))
      );
    default:
      return false;
  }
}

function requirePermission(command: CaseCommandName, role: ActorRole) {
  const permitted =
    role === "patient"
      ? PATIENT_COMMANDS.has(command)
      : CLINICIAN_COMMANDS.has(command);
  if (!permitted) {
    throw new CaseDomainError(
      "FORBIDDEN_COMMAND",
      `The ${role} role cannot run ${command}.`,
    );
  }
}

function requireStatus(
  current: CaseAggregate,
  required: OperationalStatus,
  message: string,
) {
  if (current.operationalStatus !== required) {
    throw new CaseDomainError("INVALID_TRANSITION", message);
  }
}

function requireOpenCase(current: CaseAggregate, message: string) {
  if (current.operationalStatus === "complete") {
    throw new CaseDomainError("INVALID_TRANSITION", message);
  }
}

function shiftIsoTimestamp(value: string, minutes: number): string {
  requireValidIsoTimestamp(value);
  return addMinutes(value, minutes);
}

function addMinutes(value: string, minutes: number): string {
  const date = new Date(value);
  date.setUTCMinutes(date.getUTCMinutes() + minutes);
  return date.toISOString();
}

function requireValidIsoTimestamp(value: string) {
  if (!value || !Number.isFinite(Date.parse(value))) {
    throw new CaseDomainError(
      "INVALID_CASE_STATE",
      "The case contains an invalid server timestamp.",
    );
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOnlyKeys(value: Record<string, unknown>, allowed: string[]) {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function hasRequiredKeys(value: Record<string, unknown>, required: string[]) {
  return required.every((key) => Object.hasOwn(value, key));
}

function hasExactKeys(value: Record<string, unknown>, expected: string[]) {
  const keys = Object.keys(value);
  return (
    keys.length === expected.length &&
    expected.every((key) => keys.includes(key))
  );
}

function isAllowedString<const T extends readonly string[]>(
  value: unknown,
  allowed: T,
): value is T[number] {
  return (
    typeof value === "string" &&
    (allowed as readonly string[]).includes(value)
  );
}

function isNumberInRange(value: unknown, min: number, max: number) {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max
  );
}

function isIntegerInRange(value: unknown, min: number, max: number) {
  return Number.isInteger(value) && isNumberInRange(value, min, max);
}
