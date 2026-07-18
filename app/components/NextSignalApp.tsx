"use client";

import {
  Activity,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleDot,
  ClipboardCheck,
  Clock3,
  HeartPulse,
  LockKeyhole,
  MessageSquareText,
  ScanFace,
  ScanLine,
  ShieldCheck,
  Sparkles,
  UserRound,
} from "lucide-react";
import {
  type FormEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  DeviceReadingCapture,
  type ConfirmedDeviceReading,
} from "./DeviceReadingCapture";
import {
  FACE_CHECK_IN_DESCRIPTION_IDS,
  FaceCheckIn,
  type ConfirmedFaceCheckIn,
} from "./FaceCheckIn";
import {
  FunctionalCameraCheck,
  type ChairStandMetrics,
} from "./FunctionalCameraCheck";
import {
  AppointmentReadinessCheck,
  type AppointmentReadinessResult,
} from "./AppointmentReadinessCheck";

type ClinicalSummary = {
  headline: string;
  urgency: "routine" | "priority" | "urgent";
  evidence: string[];
  uncertainty: string;
  proposedNextStep: string;
  patientMessage: string;
  mode: "ai" | "demo";
};

type SummaryState = "idle" | "loading" | "ready" | "unavailable";

type WorkflowStatus =
  | "awaiting-measurement"
  | "review"
  | "message-approved"
  | "patient-acknowledged"
  | "barrier-reported"
  | "safety-acknowledged"
  | "closed";

type WaitingRoomStatus =
  | "booked"
  | "checked-in"
  | "delayed"
  | "clinician-ready"
  | "complete";

type ContinuityPreference = "usual-team" | "soonest";
type ContactMode = "video" | "phone";
type EvidenceStatus =
  | "not-requested"
  | "requested"
  | "received"
  | "declined"
  | "unsuitable"
  | "failed";
type HumanReviewReason =
  | "symptoms-changed"
  | "check-not-suitable"
  | "help-needed"
  | "information-unclear-or-contradictory"
  | "timeframe-concern"
  | "repeat-problem"
  | "access-or-vulnerability-support"
  | "clinical-complexity-or-unsupported-pathway"
  | "safety-concern";

type SyntheticClinicianAssignee =
  | "synthetic-continuity-clinician"
  | "synthetic-duty-clinician";
type EvidenceDeclineReason =
  | "not-comfortable"
  | "access-or-support-needed"
  | "equipment-unavailable"
  | "time-or-space-unavailable"
  | "prefer-human-review";
type MedicationAdherence =
  | "as-planned"
  | "some-missed"
  | "paused-or-stopped"
  | "not-sure";
type MedicationConcern =
  | "none-reported"
  | "new-or-worse-symptoms"
  | "supply-or-access-problem"
  | "not-sure";
type ContactRequestKind = "callback" | "reschedule";
type ContactTimePreference = "morning" | "afternoon" | "no-preference";
type ContactRequestAcknowledgementOutcome =
  | "manual-follow-up-accepted"
  | "patient-contact-needed"
  | "cannot-accommodate";
type SupportModePreference =
  | "independent"
  | "staff-assisted"
  | "carer-supported";
type InterpreterRequest = "none" | "requested";
type AccessibleFormatRequest =
  | "standard"
  | "large-text"
  | "easy-read"
  | "screen-reader-compatible";
type VerificationChannelPreference = "email" | "phone" | "sms";

type EvidenceObservation =
  | {
      kind: "functional";
      repetitions: number;
      durationSeconds: number;
      source: "camera-estimate" | "manual-entry" | "synthetic-demo";
      confidence?: number;
    }
  | {
      kind: "home-reading";
      readingType: "weight";
      value: number;
      unit: "kg" | "lb";
      source:
        | "patient-entered"
        | "patient-confirmed-device-display"
        | "synthetic-demo";
      patientConfirmed: true;
    }
  | {
      kind: "home-reading";
      readingType: "blood-pressure";
      systolic: number;
      diastolic: number;
      unit: "mmHg";
      source:
        | "patient-entered"
        | "patient-confirmed-device-display"
        | "synthetic-demo";
      patientConfirmed: true;
    }
  | {
      kind: "home-reading";
      readingType: "glucose";
      value: number;
      unit: "mg/dL" | "mmol/L";
      source:
        | "patient-entered"
        | "patient-confirmed-device-display"
        | "synthetic-demo";
      patientConfirmed: true;
    }
  | {
      kind: "home-reading";
      readingType: "heart-rate" | "temperature";
      value: number;
      unit: "bpm" | "celsius" | "fahrenheit";
      source:
        | "patient-entered"
        | "patient-confirmed-device-display"
        | "synthetic-demo";
      patientConfirmed: true;
    }
  | {
      kind: "self-report";
      feeling: "better" | "same" | "worse" | "not-sure";
      note?: string;
    };

type HumanReviewRequest =
  | {
      status: "none";
      reason: null;
      requestedAt: null;
      acknowledgedAt: null;
      resolvedAt: null;
    }
  | {
      status: "requested";
      reason: HumanReviewReason;
      requestedAt: string;
      acknowledgedAt: null;
      resolvedAt: null;
    }
  | {
      status: "acknowledged" | "resolved";
      reason: HumanReviewReason;
      requestedAt: string;
      acknowledgedAt: string;
      resolvedAt: string | null;
    };

type DemoRole = "patient" | "clinician";

type CaseSnapshot = {
  caseId: "synthetic-maya-042";
  responsibleService: string;
  operationalStatus: WaitingRoomStatus;
  continuityPreference: ContinuityPreference;
  contactMode: ContactMode;
  checkedInAt: string | null;
  delayMinutes: number | null;
  reviewStartedAt: string | null;
  completedAt: string | null;
  responseWindowStart: string;
  responseWindowEnd: string;
  selectedSignal: SignalId;
  evidenceStatus: EvidenceStatus;
  clinicalUrgency: ClinicalSummary["urgency"] | null;
  clinicianAssignment: {
    assignee: SyntheticClinicianAssignee | null;
    assignedAt: string | null;
  };
  evidenceDecline: {
    reason: EvidenceDeclineReason | null;
    declinedAt: string | null;
  };
  evidenceObservation: EvidenceObservation | null;
  evidenceGate: {
    status: "not-assessed" | "demo-approved" | "blocked";
    approvedAt: string | null;
  };
  medicationCheck: {
    status: "not-recorded" | "recorded";
    adherence: MedicationAdherence | null;
    concern: MedicationConcern | null;
    recordedAt: string | null;
  };
  contactRequest: {
    status: "none" | "requested" | "acknowledged";
    kind: ContactRequestKind | null;
    timePreference: ContactTimePreference | null;
    requestedAt: string | null;
    outcome: ContactRequestAcknowledgementOutcome | null;
    acknowledgedAt: string | null;
  };
  accessPreferences: {
    status: "not-recorded" | "recorded";
    supportMode: SupportModePreference | null;
    interpreterRequest: InterpreterRequest | null;
    accessibleFormatRequest: AccessibleFormatRequest | null;
    verificationChannelPreference: VerificationChannelPreference | null;
    updatedAt: string | null;
  };
  version: number;
  updatedAt: string;
  humanReview: HumanReviewRequest;
};

type CaseCommandIntent =
  | {
      role: "patient";
      command: "set_preferences";
      payload: {
        continuityPreference: ContinuityPreference;
        contactMode: ContactMode;
      };
    }
  | { role: "patient"; command: "check_in"; payload: Record<string, never> }
  | {
      role: "patient";
      command: "request_human_review";
      payload: { reason: HumanReviewReason };
    }
  | {
      role: "patient";
      command: "record_evidence_received";
      payload: { selectedSignal: SignalId; observation?: EvidenceObservation };
    }
  | {
      role: "patient";
      command: "decline_evidence";
      payload: {
        selectedSignal: SignalId;
        reason: EvidenceDeclineReason;
      };
    }
  | {
      role: "patient";
      command: "record_medication_check";
      payload: {
        adherence: MedicationAdherence;
        concern: MedicationConcern;
      };
    }
  | {
      role: "patient";
      command: "request_callback_or_reschedule";
      payload: {
        kind: ContactRequestKind;
        timePreference: ContactTimePreference;
      };
    }
  | {
      role: "patient";
      command: "set_access_preferences";
      payload: {
        supportMode: SupportModePreference;
        interpreterRequest: InterpreterRequest;
        accessibleFormatRequest: AccessibleFormatRequest;
        verificationChannelPreference: VerificationChannelPreference;
      };
    }
  | {
      role: "clinician";
      command: "send_delay";
      payload: { delayMinutes: number };
    }
  | {
      role: "clinician";
      command: "assign_clinician";
      payload: { assignee: SyntheticClinicianAssignee };
    }
  | {
      role: "clinician";
      command: "acknowledge_contact_request";
      payload: { outcome: ContactRequestAcknowledgementOutcome };
    }
  | {
      role: "clinician";
      command: "start_review";
      payload: Record<string, never>;
    }
  | {
      role: "clinician";
      command: "complete_waiting_room";
      payload: Record<string, never>;
    }
  | {
      role: "clinician";
      command: "reset_demo";
      payload: Record<string, never>;
    };

type CaseCommandAttempt = CaseCommandIntent & {
  expectedVersion: number;
  idempotencyKey: string;
};

type CaseFeedback = {
  tone: "neutral" | "success" | "error";
  message: string;
};

type BrowserAlertStatus =
  | "unsupported"
  | "default"
  | "granted"
  | "denied";

type CaseActivityItem = {
  version: number;
  action: CaseCommandIntent["command"];
  actorRole: DemoRole;
  occurredAt: string;
};

type CaseMeasure<T> =
  | { value: T; reason: null }
  | { value: null; reason: string };

type CaseMetricsSnapshot = {
  schemaVersion: "case-metrics-v1";
  caseId: string;
  scope: "single-case-operational";
  asOf: string;
  currentJourneyStartedAt: string;
  measures: {
    requestToCheckInMinutes: CaseMeasure<number>;
    requestToHumanReviewMinutes: CaseMeasure<number>;
    requestToReviewStartMinutes: CaseMeasure<number>;
    reviewToCompletionMinutes: CaseMeasure<number>;
    declaredDelayMinutes: CaseMeasure<number>;
    requestToTriageMinutes: CaseMeasure<never>;
    triageToClinicalActionMinutes: CaseMeasure<never>;
    delayAfterBookedAppointmentMinutes: CaseMeasure<never>;
    assignmentPresent: CaseMeasure<boolean>;
    continuityAssignmentAchieved: CaseMeasure<boolean>;
    repeatContactWithin7Days: CaseMeasure<never>;
    repeatContactWithin14Days: CaseMeasure<never>;
    routingAccuracy: CaseMeasure<never>;
    missedAppointment: CaseMeasure<never>;
    safetyIncident: CaseMeasure<never>;
    staffWorkload: CaseMeasure<never>;
    outcomesByAccessChannel: CaseMeasure<never>;
    outcomesByAge: CaseMeasure<never>;
    outcomesByDisability: CaseMeasure<never>;
    outcomesByLanguage: CaseMeasure<never>;
    outcomesByEthnicity: CaseMeasure<never>;
    outcomesByDeprivation: CaseMeasure<never>;
  };
  eventCounts: { total: number };
};

type ObservationSource =
  | "camera_estimate"
  | "synthetic_demo"
  | "patient_confirmed_device_ocr"
  | "patient_confirmed_manual_entry"
  | "patient_confirmed_local_face_landmarks"
  | "patient_confirmed_self_report_only";

type ObservationProvenance = {
  source: ObservationSource;
  capturedAt: string;
  confirmedAt: string | null;
  algorithmVersion: string;
  recordKind: "prototype_observation" | "synthetic_demo";
};

type HeldObservation<T> = {
  value: T;
  provenance: ObservationProvenance;
};

type SignalId = "functional" | "home-reading" | "self-report";

type NextSignalOption = {
  id: SignalId;
  label: string;
  description: string;
  reason: string;
  unknowns: string[];
  actionLabel: string;
  recommended?: boolean;
};

type BarrierId = "time" | "space" | "technology" | "support";
type LaterCheckInId = "tomorrow-morning" | "tomorrow-evening" | "two-days";

type PatientResponse =
  | { status: "none" }
  | { status: "acknowledged"; respondedAt: string }
  | {
      status: "barrier-reported";
      barrier: BarrierId;
      laterCheckIn: LaterCheckInId;
      respondedAt: string;
    };

type ApprovedMessage = {
  text: string;
  approvedAt: string;
  source: "clinical_summary" | "device_receipt";
};

type SyntheticJourneyPoint = {
  week: number;
  weightKg: number;
  chartHeight: number;
  adherence: "complete" | "partial" | "missed" | "due";
  adherenceLabel: string;
  baselineSignal: string;
  provenance: ObservationProvenance & {
    source: "synthetic_demo";
    recordKind: "synthetic_demo";
  };
};

function isClinicalSummary(value: unknown): value is ClinicalSummary {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<ClinicalSummary>;
  return Boolean(
    typeof candidate.headline === "string" &&
      candidate.headline.trim() &&
      ["routine", "priority", "urgent"].includes(candidate.urgency ?? "") &&
      Array.isArray(candidate.evidence) &&
      candidate.evidence.length > 0 &&
      candidate.evidence.length <= 8 &&
      candidate.evidence.every(
        (item) => typeof item === "string" && item.trim().length > 0,
      ) &&
      typeof candidate.uncertainty === "string" &&
      candidate.uncertainty.trim() &&
      typeof candidate.proposedNextStep === "string" &&
      candidate.proposedNextStep.trim() &&
      typeof candidate.patientMessage === "string" &&
      candidate.patientMessage.trim() &&
      ["ai", "demo"].includes(candidate.mode ?? ""),
  );
}

function isIsoDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    !Number.isNaN(Date.parse(value))
  );
}

function isNullableIsoDate(value: unknown): value is string | null {
  return value === null || isIsoDate(value);
}

function isHumanReviewRequest(value: unknown): value is HumanReviewRequest {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if (candidate.status === "none") {
    return (
      candidate.reason === null &&
      candidate.requestedAt === null &&
      candidate.acknowledgedAt === null &&
      candidate.resolvedAt === null
    );
  }
  if (
    !["requested", "acknowledged", "resolved"].includes(
      String(candidate.status),
    ) ||
    ![
      "symptoms-changed",
      "check-not-suitable",
      "help-needed",
      "information-unclear-or-contradictory",
      "timeframe-concern",
      "repeat-problem",
      "access-or-vulnerability-support",
      "clinical-complexity-or-unsupported-pathway",
      "safety-concern",
    ].includes(String(candidate.reason)) ||
    !isIsoDate(candidate.requestedAt)
  ) {
    return false;
  }
  if (candidate.status === "requested") {
    return candidate.acknowledgedAt === null && candidate.resolvedAt === null;
  }
  return (
    isIsoDate(candidate.acknowledgedAt) &&
    isNullableIsoDate(candidate.resolvedAt) &&
    (candidate.status !== "resolved" || isIsoDate(candidate.resolvedAt))
  );
}

function isEvidenceObservation(value: unknown): value is EvidenceObservation {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if (candidate.kind === "functional") {
    return Boolean(
      Number.isInteger(candidate.repetitions) &&
        Number(candidate.repetitions) >= 0 &&
        typeof candidate.durationSeconds === "number" &&
        Number.isFinite(candidate.durationSeconds) &&
        ["camera-estimate", "manual-entry", "synthetic-demo"].includes(
          String(candidate.source),
        ) &&
        (candidate.confidence === undefined ||
          (typeof candidate.confidence === "number" &&
            candidate.confidence >= 0 &&
            candidate.confidence <= 1)),
    );
  }
  if (candidate.kind === "self-report") {
    return Boolean(
      ["better", "same", "worse", "not-sure"].includes(
        String(candidate.feeling),
      ) &&
        (candidate.note === undefined || typeof candidate.note === "string"),
    );
  }
  if (candidate.kind !== "home-reading") return false;
  const common =
    [
      "patient-entered",
      "patient-confirmed-device-display",
      "synthetic-demo",
    ].includes(String(candidate.source)) && candidate.patientConfirmed === true;
  if (!common) return false;
  if (candidate.readingType === "blood-pressure") {
    return (
      typeof candidate.systolic === "number" &&
      Number.isFinite(candidate.systolic) &&
      typeof candidate.diastolic === "number" &&
      Number.isFinite(candidate.diastolic) &&
      candidate.unit === "mmHg"
    );
  }
  return Boolean(
    ["weight", "glucose", "heart-rate", "temperature"].includes(
      String(candidate.readingType),
    ) &&
      typeof candidate.value === "number" &&
      Number.isFinite(candidate.value) &&
      ["kg", "lb", "mg/dL", "mmol/L", "bpm", "celsius", "fahrenheit"].includes(
        String(candidate.unit),
      ),
  );
}

function isCaseExtensionState(candidate: Record<string, unknown>) {
  const assignment = candidate.clinicianAssignment as
    | Record<string, unknown>
    | null;
  const decline = candidate.evidenceDecline as Record<string, unknown> | null;
  const gate = candidate.evidenceGate as Record<string, unknown> | null;
  const medication = candidate.medicationCheck as
    | Record<string, unknown>
    | null;
  const contact = candidate.contactRequest as Record<string, unknown> | null;
  const access = candidate.accessPreferences as Record<string, unknown> | null;

  return Boolean(
    assignment &&
      (assignment.assignee === null ||
        [
          "synthetic-continuity-clinician",
          "synthetic-duty-clinician",
        ].includes(String(assignment.assignee))) &&
      isNullableIsoDate(assignment.assignedAt) &&
      decline &&
      (decline.reason === null ||
        [
          "not-comfortable",
          "access-or-support-needed",
          "equipment-unavailable",
          "time-or-space-unavailable",
          "prefer-human-review",
        ].includes(String(decline.reason))) &&
      isNullableIsoDate(decline.declinedAt) &&
      (candidate.evidenceObservation === null ||
        isEvidenceObservation(candidate.evidenceObservation)) &&
      gate &&
      ["not-assessed", "demo-approved", "blocked"].includes(
        String(gate.status),
      ) &&
      isNullableIsoDate(gate.approvedAt) &&
      medication &&
      ["not-recorded", "recorded"].includes(String(medication.status)) &&
      (medication.adherence === null ||
        ["as-planned", "some-missed", "paused-or-stopped", "not-sure"].includes(
          String(medication.adherence),
        )) &&
      (medication.concern === null ||
        [
          "none-reported",
          "new-or-worse-symptoms",
          "supply-or-access-problem",
          "not-sure",
        ].includes(String(medication.concern))) &&
      isNullableIsoDate(medication.recordedAt) &&
      contact &&
      ["none", "requested", "acknowledged"].includes(String(contact.status)) &&
      (contact.kind === null ||
        ["callback", "reschedule"].includes(String(contact.kind))) &&
      (contact.timePreference === null ||
        ["morning", "afternoon", "no-preference"].includes(
          String(contact.timePreference),
        )) &&
      isNullableIsoDate(contact.requestedAt) &&
      (contact.outcome === null ||
        [
          "manual-follow-up-accepted",
          "patient-contact-needed",
          "cannot-accommodate",
        ].includes(String(contact.outcome))) &&
      isNullableIsoDate(contact.acknowledgedAt) &&
      access &&
      ["not-recorded", "recorded"].includes(String(access.status)) &&
      (access.supportMode === null ||
        ["independent", "staff-assisted", "carer-supported"].includes(
          String(access.supportMode),
        )) &&
      (access.interpreterRequest === null ||
        ["none", "requested"].includes(String(access.interpreterRequest))) &&
      (access.accessibleFormatRequest === null ||
        [
          "standard",
          "large-text",
          "easy-read",
          "screen-reader-compatible",
        ].includes(String(access.accessibleFormatRequest))) &&
      (access.verificationChannelPreference === null ||
        ["email", "phone", "sms"].includes(
          String(access.verificationChannelPreference),
        )) &&
      isNullableIsoDate(access.updatedAt) &&
      ((assignment.assignee === null && assignment.assignedAt === null) ||
        (assignment.assignee !== null && assignment.assignedAt !== null)) &&
      ((decline.reason === null && decline.declinedAt === null) ||
        (decline.reason !== null && decline.declinedAt !== null)) &&
      (candidate.evidenceStatus === "declined") ===
        (decline.reason !== null) &&
      (candidate.evidenceObservation !== null
        ? candidate.evidenceStatus === "received"
        : true) &&
      (medication.status === "recorded") ===
        (medication.adherence !== null &&
          medication.concern !== null &&
          medication.recordedAt !== null) &&
      (contact.status === "none"
        ? contact.kind === null &&
          contact.timePreference === null &&
          contact.requestedAt === null &&
          contact.outcome === null &&
          contact.acknowledgedAt === null
        : contact.kind !== null &&
          contact.timePreference !== null &&
          contact.requestedAt !== null &&
          (contact.status === "requested"
            ? contact.outcome === null && contact.acknowledgedAt === null
            : contact.outcome !== null && contact.acknowledgedAt !== null)) &&
      (access.status === "recorded") ===
        (access.supportMode !== null &&
          access.interpreterRequest !== null &&
          access.accessibleFormatRequest !== null &&
          access.verificationChannelPreference !== null &&
          access.updatedAt !== null),
  );
}

function isCaseSnapshot(value: unknown): value is CaseSnapshot {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return Boolean(
    candidate.caseId === DEMO_CASE_ID &&
      typeof candidate.responsibleService === "string" &&
      candidate.responsibleService.trim() &&
      ["booked", "checked-in", "delayed", "clinician-ready", "complete"].includes(
        String(candidate.operationalStatus),
      ) &&
      ["usual-team", "soonest"].includes(
        String(candidate.continuityPreference),
      ) &&
      ["video", "phone"].includes(String(candidate.contactMode)) &&
      isNullableIsoDate(candidate.checkedInAt) &&
      (candidate.delayMinutes === null ||
        (Number.isInteger(candidate.delayMinutes) &&
          Number(candidate.delayMinutes) >= 5 &&
          Number(candidate.delayMinutes) <= 120)) &&
      isNullableIsoDate(candidate.reviewStartedAt) &&
      isNullableIsoDate(candidate.completedAt) &&
      isIsoDate(candidate.responseWindowStart) &&
      isIsoDate(candidate.responseWindowEnd) &&
      ["functional", "home-reading", "self-report"].includes(
        String(candidate.selectedSignal),
      ) &&
      [
        "not-requested",
        "requested",
        "received",
        "declined",
        "unsuitable",
        "failed",
      ].includes(String(candidate.evidenceStatus)) &&
      (candidate.clinicalUrgency === null ||
        ["routine", "priority", "urgent"].includes(
          String(candidate.clinicalUrgency),
        )) &&
      isCaseExtensionState(candidate) &&
      Number.isInteger(candidate.version) &&
      Number(candidate.version) >= 1 &&
      isIsoDate(candidate.updatedAt) &&
      isHumanReviewRequest(candidate.humanReview),
  );
}

function readCaseEnvelope(value: unknown): CaseSnapshot | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as { case?: unknown };
  return isCaseSnapshot(candidate.case) ? candidate.case : null;
}

function readCaseError(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const candidate = value as {
    error?: { code?: unknown; message?: unknown };
    case?: unknown;
  };
  if (
    !candidate.error ||
    typeof candidate.error.code !== "string" ||
    typeof candidate.error.message !== "string"
  ) {
    return null;
  }
  return {
    code: candidate.error.code,
    message: candidate.error.message,
    case: isCaseSnapshot(candidate.case) ? candidate.case : null,
  };
}

function isCaseMeasure(
  value: unknown,
  expectedType: "number" | "boolean" | "unavailable",
): value is CaseMeasure<unknown> {
  if (!value || typeof value !== "object") return false;
  const candidate = value as { value?: unknown; reason?: unknown };
  if (!Object.hasOwn(candidate, "value")) return false;
  if (candidate.value === null) {
    return typeof candidate.reason === "string" && candidate.reason.length > 0;
  }
  if (candidate.reason !== null || expectedType === "unavailable") return false;
  if (expectedType === "number") {
    return typeof candidate.value === "number" && Number.isFinite(candidate.value);
  }
  return typeof candidate.value === "boolean";
}

function isCaseMetricsSnapshot(value: unknown): value is CaseMetricsSnapshot {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<CaseMetricsSnapshot>;
  const measures = candidate.measures as
    | Record<string, unknown>
    | null
    | undefined;
  const numberMeasures = [
    "requestToCheckInMinutes",
    "requestToHumanReviewMinutes",
    "requestToReviewStartMinutes",
    "reviewToCompletionMinutes",
    "declaredDelayMinutes",
  ];
  const booleanMeasures = [
    "assignmentPresent",
    "continuityAssignmentAchieved",
  ];
  const unavailableMeasures = [
    "requestToTriageMinutes",
    "triageToClinicalActionMinutes",
    "delayAfterBookedAppointmentMinutes",
    "repeatContactWithin7Days",
    "repeatContactWithin14Days",
    "routingAccuracy",
    "missedAppointment",
    "safetyIncident",
    "staffWorkload",
    "outcomesByAccessChannel",
    "outcomesByAge",
    "outcomesByDisability",
    "outcomesByLanguage",
    "outcomesByEthnicity",
    "outcomesByDeprivation",
  ];
  return Boolean(
    candidate.schemaVersion === "case-metrics-v1" &&
      candidate.caseId === DEMO_CASE_ID &&
      candidate.scope === "single-case-operational" &&
      isIsoDate(candidate.asOf) &&
      isIsoDate(candidate.currentJourneyStartedAt) &&
      measures &&
      numberMeasures.every((key) => isCaseMeasure(measures[key], "number")) &&
      booleanMeasures.every((key) =>
        isCaseMeasure(measures[key], "boolean"),
      ) &&
      unavailableMeasures.every((key) =>
        isCaseMeasure(measures[key], "unavailable"),
      ) &&
      candidate.eventCounts &&
      Number.isSafeInteger(candidate.eventCounts.total) &&
      candidate.eventCounts.total >= 0,
  );
}

function formatWindowDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "Europe/London",
  }).format(new Date(value));
}

function formatWindowTime(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Europe/London",
  }).format(new Date(value));
}

const SYNTHETIC_JOURNEY: SyntheticJourneyPoint[] = [
  {
    week: 1,
    weightKg: 92.4,
    chartHeight: 30,
    adherence: "complete",
    adherenceLabel: "Plan complete",
    baselineSignal: "14 stands · personal baseline",
    provenance: {
      source: "synthetic_demo",
      capturedAt: "2026-05-27T09:00:00.000Z",
      confirmedAt: null,
      algorithmVersion: "synthetic-journey-scenario-v1",
      recordKind: "synthetic_demo",
    },
  },
  {
    week: 2,
    weightKg: 91.6,
    chartHeight: 38,
    adherence: "complete",
    adherenceLabel: "Plan complete",
    baselineSignal: "No repeat check due",
    provenance: {
      source: "synthetic_demo",
      capturedAt: "2026-06-03T09:00:00.000Z",
      confirmedAt: null,
      algorithmVersion: "synthetic-journey-scenario-v1",
      recordKind: "synthetic_demo",
    },
  },
  {
    week: 3,
    weightKg: 90.3,
    chartHeight: 48,
    adherence: "complete",
    adherenceLabel: "Plan complete",
    baselineSignal: "Weekly report steady",
    provenance: {
      source: "synthetic_demo",
      capturedAt: "2026-06-10T09:00:00.000Z",
      confirmedAt: null,
      algorithmVersion: "synthetic-journey-scenario-v1",
      recordKind: "synthetic_demo",
    },
  },
  {
    week: 4,
    weightKg: 89.1,
    chartHeight: 57,
    adherence: "partial",
    adherenceLabel: "One task missed",
    baselineSignal: "No functional check due",
    provenance: {
      source: "synthetic_demo",
      capturedAt: "2026-06-17T09:00:00.000Z",
      confirmedAt: null,
      algorithmVersion: "synthetic-journey-scenario-v1",
      recordKind: "synthetic_demo",
    },
  },
  {
    week: 5,
    weightKg: 88.2,
    chartHeight: 65,
    adherence: "complete",
    adherenceLabel: "Plan complete",
    baselineSignal: "14 stands · on baseline",
    provenance: {
      source: "synthetic_demo",
      capturedAt: "2026-06-24T09:00:00.000Z",
      confirmedAt: null,
      algorithmVersion: "synthetic-journey-scenario-v1",
      recordKind: "synthetic_demo",
    },
  },
  {
    week: 6,
    weightKg: 87.1,
    chartHeight: 73,
    adherence: "partial",
    adherenceLabel: "One task missed",
    baselineSignal: "Strength plan partly complete",
    provenance: {
      source: "synthetic_demo",
      capturedAt: "2026-07-01T09:00:00.000Z",
      confirmedAt: null,
      algorithmVersion: "synthetic-journey-scenario-v1",
      recordKind: "synthetic_demo",
    },
  },
  {
    week: 7,
    weightKg: 86.3,
    chartHeight: 82,
    adherence: "missed",
    adherenceLabel: "Two tasks missed",
    baselineSignal: "Lower energy reported",
    provenance: {
      source: "synthetic_demo",
      capturedAt: "2026-07-08T09:00:00.000Z",
      confirmedAt: null,
      algorithmVersion: "synthetic-journey-scenario-v1",
      recordKind: "synthetic_demo",
    },
  },
  {
    week: 8,
    weightKg: 85.7,
    chartHeight: 88,
    adherence: "due",
    adherenceLabel: "Check due",
    baselineSignal: "Function unknown · next signal",
    provenance: {
      source: "synthetic_demo",
      capturedAt: "2026-07-15T09:00:00.000Z",
      confirmedAt: null,
      algorithmVersion: "synthetic-journey-scenario-v1",
      recordKind: "synthetic_demo",
    },
  },
];

const NEXT_SIGNAL_OPTIONS: NextSignalOption[] = [
  {
    id: "functional",
    label: "30-second functional check",
    description: "Use the camera locally to count chair stands.",
    reason:
      "A fixed care rule selected this because weight has changed, lower energy was reported and Maya has a personal functional baseline.",
    unknowns: [
      "Whether current function differs from the 14-stand baseline",
      "Whether the camera can capture a reliable result today",
    ],
    actionLabel: "Start functional check",
    recommended: true,
  },
  {
    id: "home-reading",
    label: "Confirmed home reading",
    description: "Photograph or enter a reading from a supported home monitor.",
    reason:
      "This is useful when a current blood pressure, weight or glucose reading is already available and can be checked against the device.",
    unknowns: [
      "Whether a supported monitor and current reading are available",
      "Whether every digit and unit can be confirmed by the patient",
    ],
    actionLabel: "Add home reading",
  },
  {
    id: "self-report",
    label: "Patient context check-in",
    description: "Record how the patient says they feel; camera use is optional.",
    reason:
      "This can add patient-confirmed context when the measurement cannot be completed. It never changes urgency by itself.",
    unknowns: [
      "What is making the planned tasks harder this week",
      "Whether the patient wants to add optional observable movements",
    ],
    actionLabel: "Add patient context",
  },
];

const HUMAN_REVIEW_REASON_LABELS: Record<HumanReviewReason, string> = {
  "symptoms-changed": "My symptoms have changed",
  "check-not-suitable": "The requested check is not suitable for me",
  "help-needed": "I need help before I continue",
  "information-unclear-or-contradictory":
    "Some information is unclear or does not match",
  "timeframe-concern": "I am concerned about the suggested timeframe",
  "repeat-problem": "I have contacted the service about this problem before",
  "access-or-vulnerability-support":
    "I need access, communication or vulnerability support",
  "clinical-complexity-or-unsupported-pathway":
    "My situation is complex or this pathway does not fit",
  "safety-concern": "A safety check told me to stop",
};

const CLINICIAN_ASSIGNEE_LABELS: Record<SyntheticClinicianAssignee, string> = {
  "synthetic-continuity-clinician": "Dr Rowan Ellis · fictional continuity clinician",
  "synthetic-duty-clinician": "Dr Sam Okafor · fictional duty clinician",
};

const EVIDENCE_DECLINE_LABELS: Record<EvidenceDeclineReason, string> = {
  "not-comfortable": "I am not comfortable completing this check",
  "access-or-support-needed": "I need access or practical support",
  "equipment-unavailable": "I do not have the required equipment",
  "time-or-space-unavailable": "I do not have enough time or a safe space",
  "prefer-human-review": "I would prefer to speak to a person",
};

const MEDICATION_ADHERENCE_LABELS: Record<MedicationAdherence, string> = {
  "as-planned": "Taken as planned",
  "some-missed": "Some doses missed",
  "paused-or-stopped": "Paused or stopped",
  "not-sure": "Not sure",
};

const MEDICATION_CONCERN_LABELS: Record<MedicationConcern, string> = {
  "none-reported": "No concern reported",
  "new-or-worse-symptoms": "New or worsening symptoms",
  "supply-or-access-problem": "Supply or access problem",
  "not-sure": "Not sure",
};

const CONTACT_REQUEST_LABELS: Record<ContactRequestKind, string> = {
  callback: "Callback requested",
  reschedule: "Another appointment time requested",
};

const CONTACT_TIME_LABELS: Record<ContactTimePreference, string> = {
  morning: "Morning",
  afternoon: "Afternoon",
  "no-preference": "No preference",
};

const CONTACT_ACKNOWLEDGEMENT_LABELS: Record<
  ContactRequestAcknowledgementOutcome,
  string
> = {
  "manual-follow-up-accepted": "Accepted for manual follow-up",
  "patient-contact-needed": "Patient contact needed before disposition",
  "cannot-accommodate": "Cannot accommodate this request",
};

const SUPPORT_MODE_LABELS: Record<SupportModePreference, string> = {
  independent: "I can complete this independently",
  "staff-assisted": "I need staff-assisted completion",
  "carer-supported": "I will have support from a carer",
};

const ACCESSIBLE_FORMAT_LABELS: Record<AccessibleFormatRequest, string> = {
  standard: "Standard display",
  "large-text": "Large text",
  "easy-read": "Easy Read requested",
  "screen-reader-compatible": "Screen-reader support requested",
};

const WAITING_ROOM_STATUS_LABELS: Record<WaitingRoomStatus, string> = {
  booked: "Place held",
  "checked-in": "Checked in",
  delayed: "Delay notified",
  "clinician-ready": "Clinician reviewing",
  complete: "Complete",
};

const EVIDENCE_STATUS_LABELS: Record<EvidenceStatus, string> = {
  "not-requested": "Not requested",
  requested: "Due",
  received: "Received",
  declined: "Declined by patient",
  unsuitable: "Not suitable",
  failed: "Attempt failed",
};

const CASE_COMMAND_LABELS: Record<CaseCommandIntent["command"], string> = {
  set_preferences: "Saving your preferences",
  check_in: "Checking you in",
  request_human_review: "Requesting human review",
  record_evidence_received: "Recording that evidence was received",
  decline_evidence: "Recording your evidence choice",
  record_medication_check: "Saving the medication check",
  request_callback_or_reschedule: "Saving the appointment request",
  acknowledge_contact_request: "Acknowledging the appointment request",
  set_access_preferences: "Saving access preferences",
  send_delay: "Sending the delay update",
  assign_clinician: "Saving the synthetic clinician assignment",
  start_review: "Starting clinician review",
  complete_waiting_room: "Completing the waiting-room journey",
  reset_demo: "Resetting the synthetic case",
};

const CASE_ACTIVITY_LABELS: Record<CaseCommandIntent["command"], string> = {
  set_preferences: "Patient preferences updated",
  check_in: "Patient checked in",
  request_human_review: "Human review requested",
  record_evidence_received: "Requested evidence received",
  decline_evidence: "Requested evidence declined",
  record_medication_check: "Medication check recorded",
  request_callback_or_reschedule: "Appointment support requested",
  acknowledge_contact_request: "Appointment support acknowledged",
  set_access_preferences: "Access preferences updated",
  send_delay: "Delay update sent",
  assign_clinician: "Synthetic clinician assigned",
  start_review: "Clinician review started",
  complete_waiting_room: "Waiting-room journey completed",
  reset_demo: "Synthetic case reset",
};

const DEMO_CASE_ID = "synthetic-maya-042" as const;

const STATIC_CASE_SNAPSHOT: CaseSnapshot = {
  caseId: DEMO_CASE_ID,
  responsibleService: "Maya’s continuity team",
  operationalStatus: "booked",
  continuityPreference: "usual-team",
  contactMode: "video",
  checkedInAt: null,
  delayMinutes: null,
  reviewStartedAt: null,
  completedAt: null,
  responseWindowStart: "2026-07-18T15:10:00.000Z",
  responseWindowEnd: "2026-07-18T15:30:00.000Z",
  selectedSignal: "functional",
  evidenceStatus: "requested",
  clinicalUrgency: null,
  clinicianAssignment: { assignee: null, assignedAt: null },
  evidenceDecline: { reason: null, declinedAt: null },
  evidenceObservation: null,
  evidenceGate: {
    status: "demo-approved",
    approvedAt: "2026-07-18T14:50:00.000Z",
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
  updatedAt: "2026-07-18T14:50:00.000Z",
  humanReview: {
    status: "none",
    reason: null,
    requestedAt: null,
    acknowledgedAt: null,
    resolvedAt: null,
  },
};

const BARRIER_LABELS: Record<BarrierId, string> = {
  time: "I do not have time now",
  space: "I do not have a safe space or suitable chair",
  technology: "The camera or device is not working",
  support: "I would like help before I continue",
};

const LATER_CHECK_IN_LABELS: Record<LaterCheckInId, string> = {
  "tomorrow-morning": "Tomorrow morning",
  "tomorrow-evening": "Tomorrow evening",
  "two-days": "In two days",
};

const DEVICE_RECEIPT_MESSAGE =
  "Your confirmed home reading has been received for care-team review. This receipt does not interpret the value and does not change medication or your care plan.";

function formatConfidence(value: number) {
  return `${Math.round(value * 100)}%`;
}

function describeDeviceReading(reading: ConfirmedDeviceReading) {
  if (
    reading.measurementType === "bp" &&
    reading.systolic !== null &&
    reading.diastolic !== null
  ) {
    return `${reading.systolic}/${reading.diastolic} mmHg${
      reading.pulse ? ` · pulse ${reading.pulse} bpm` : ""
    }`;
  }
  if (reading.measurementType === "weight" && reading.weightKg !== null) {
    return `${reading.weightKg} kg`;
  }
  if (reading.measurementType === "glucose" && reading.glucose !== null) {
    return `${reading.glucose} ${reading.glucoseUnit ?? "unit not recorded"}`;
  }
  return "Reading saved for care-team review";
}

function describeDeviceSource(reading: ConfirmedDeviceReading) {
  if (reading.source === "synthetic_demo") return "synthetic_demo";
  if (reading.source === "manual_entry") return "patient_confirmed_manual_entry";
  return "patient_confirmed_device_ocr";
}

const FEELING_LABELS: Record<ConfirmedFaceCheckIn["selfReportedFeeling"], string> = {
  calm: "calm",
  low: "low",
  anxious: "anxious",
  uncomfortable: "uncomfortable",
  other: "something else",
};

function describeFaceMovements(checkIn: ConfirmedFaceCheckIn) {
  const statusLabel = {
    observed: "observed",
    not_observed: "not observed",
    unsure: "unsure",
  } as const;
  return [
    `brow movement ${statusLabel[checkIn.observedMovements.browMovement]}`,
    `mouth-corner movement ${statusLabel[checkIn.observedMovements.mouthCornerMovement]}`,
    `eye closure ${statusLabel[checkIn.observedMovements.eyeClosure]}`,
  ].join(", ");
}

function describeFaceSource(checkIn: ConfirmedFaceCheckIn) {
  if (checkIn.source === "patient_confirmed_self_report")
    return "patient_confirmed_self_report_only";
  return "patient_confirmed_local_face_landmarks";
}

function deviceObservationSource(
  reading: ConfirmedDeviceReading,
): ObservationSource {
  if (reading.source === "synthetic_demo") return "synthetic_demo";
  if (reading.source === "manual_entry")
    return "patient_confirmed_manual_entry";
  return "patient_confirmed_device_ocr";
}

function faceObservationSource(checkIn: ConfirmedFaceCheckIn): ObservationSource {
  if (checkIn.source === "patient_confirmed_self_report")
    return "patient_confirmed_self_report_only";
  return "patient_confirmed_local_face_landmarks";
}

function compactDeviceObservation(
  reading: ConfirmedDeviceReading,
): EvidenceObservation | undefined {
  const source =
    reading.source === "synthetic_demo"
      ? "synthetic-demo"
      : reading.source === "manual_entry"
        ? "patient-entered"
        : "patient-confirmed-device-display";
  if (
    reading.measurementType === "bp" &&
    reading.systolic !== null &&
    reading.diastolic !== null
  ) {
    return {
      kind: "home-reading",
      readingType: "blood-pressure",
      systolic: reading.systolic,
      diastolic: reading.diastolic,
      unit: "mmHg",
      source,
      patientConfirmed: true,
    };
  }
  if (reading.measurementType === "weight" && reading.weightKg !== null) {
    return {
      kind: "home-reading",
      readingType: "weight",
      value: reading.weightKg,
      unit: "kg",
      source,
      patientConfirmed: true,
    };
  }
  if (
    reading.measurementType === "glucose" &&
    reading.glucose !== null &&
    reading.glucoseUnit !== null
  ) {
    return {
      kind: "home-reading",
      readingType: "glucose",
      value: reading.glucose,
      unit: reading.glucoseUnit,
      source,
      patientConfirmed: true,
    };
  }
  return undefined;
}

function compactSelfReportObservation(
  checkIn: ConfirmedFaceCheckIn,
): EvidenceObservation {
  const feeling =
    checkIn.selfReportedFeeling === "calm"
      ? "same"
      : checkIn.selfReportedFeeling === "other"
        ? "not-sure"
        : "worse";
  const note = checkIn.selfReportedNote.trim().slice(0, 160);
  return {
    kind: "self-report",
    feeling,
    ...(note ? { note } : {}),
  };
}

function describeEvidenceObservation(observation: EvidenceObservation) {
  if (observation.kind === "functional") {
    return `${observation.repetitions} repetitions in ${observation.durationSeconds} seconds`;
  }
  if (observation.kind === "self-report") {
    return `Patient reports feeling ${observation.feeling.replace("-", " ")}${
      observation.note ? ` · ${observation.note}` : ""
    }`;
  }
  if (observation.readingType === "blood-pressure") {
    return `${observation.systolic}/${observation.diastolic} ${observation.unit}`;
  }
  return `${observation.value} ${observation.unit}`;
}

function formatObservationTime(value: string) {
  return new Date(value).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/London",
  });
}

function formatMinutesMeasure(measure: CaseMeasure<number>) {
  if (measure.value === null) return unavailableMeasureLabel(measure.reason);
  return `${measure.value.toLocaleString("en-GB", {
    maximumFractionDigits: 2,
  })} min`;
}

function formatBooleanMeasure(measure: CaseMeasure<boolean>) {
  if (measure.value === null) return unavailableMeasureLabel(measure.reason);
  return measure.value ? "Yes" : "No";
}

function unavailableMeasureLabel(reason: string) {
  if (
    /not checked in|no human-review request|has not started|has not been completed|no operational delay/i.test(
      reason,
    )
  ) {
    return "Not yet";
  }
  if (/single case|linked|cohort|workload|staffing|capacity/i.test(reason)) {
    return "Needs service data";
  }
  return "Not modelled";
}

function ResponseWindow({ start, end }: { start: string; end: string }) {
  return (
    <span className="response-window">
      <span>{formatWindowDate(start)}, </span>
      <time dateTime={start}>{formatWindowTime(start)}</time>
      <span className="visually-hidden"> to </span>
      <span aria-hidden="true"> – </span>
      <time dateTime={end}>{formatWindowTime(end)}</time>
    </span>
  );
}

function ObservationProvenanceDetails({
  provenance,
}: {
  provenance: ObservationProvenance;
}) {
  return (
    <details className="provenance-detail">
      <summary>How this result was recorded</summary>
      <dl>
        <div>
          <dt>Source</dt>
          <dd>{provenance.source}</dd>
        </div>
        <div>
          <dt>Captured</dt>
          <dd>
            <time dateTime={provenance.capturedAt}>
              {formatObservationTime(provenance.capturedAt)}
            </time>
          </dd>
        </div>
        <div>
          <dt>Confirmed</dt>
          <dd>
            {provenance.confirmedAt ? (
              <time dateTime={provenance.confirmedAt}>
                {formatObservationTime(provenance.confirmedAt)}
              </time>
            ) : (
              "Not patient-confirmed"
            )}
          </dd>
        </div>
        <div>
          <dt>Algorithm</dt>
          <dd>{provenance.algorithmVersion}</dd>
        </div>
      </dl>
    </details>
  );
}

export function NextSignalApp() {
  const modalRef = useRef<HTMLDivElement>(null);
  const patientPrimaryActionRef = useRef<HTMLButtonElement>(null);
  const functionalStageRef = useRef<HTMLElement>(null);
  const resultsSectionRef = useRef<HTMLElement>(null);
  const humanReviewConfirmationRef = useRef<HTMLDivElement>(null);
  const clinicalAccessRef = useRef<HTMLElement>(null);
  const summaryAbortRef = useRef<AbortController | null>(null);
  const pendingCaseCommandRef = useRef<CaseCommandAttempt | null>(null);
  const lastObservedCaseVersionRef = useRef<number | null>(null);
  const [view, setView] = useState<DemoRole>("patient");
  const [caseSnapshot, setCaseSnapshot] = useState<CaseSnapshot>(
    STATIC_CASE_SNAPSHOT,
  );
  const [caseLoadStatus, setCaseLoadStatus] = useState<
    "loading" | "ready" | "error"
  >("loading");
  const [hasConfirmedCaseSnapshot, setHasConfirmedCaseSnapshot] =
    useState(false);
  const [caseLoadError, setCaseLoadError] = useState<string | null>(null);
  const [caseFeedback, setCaseFeedback] = useState<CaseFeedback | null>(null);
  const [browserAlertStatus, setBrowserAlertStatus] =
    useState<BrowserAlertStatus>("default");
  const [pendingCaseCommand, setPendingCaseCommand] =
    useState<CaseCommandAttempt | null>(null);
  const [retryableCaseCommand, setRetryableCaseCommand] =
    useState<CaseCommandAttempt | null>(null);
  const [caseActivity, setCaseActivity] = useState<CaseActivityItem[]>([]);
  const [caseActivityStatus, setCaseActivityStatus] = useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");
  const [caseMetrics, setCaseMetrics] =
    useState<CaseMetricsSnapshot | null>(null);
  const [caseMetricsStatus, setCaseMetricsStatus] = useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");
  const [showFunctionalCheck, setShowFunctionalCheck] = useState(false);
  const [showDeviceCapture, setShowDeviceCapture] = useState(false);
  const [showFaceCheckIn, setShowFaceCheckIn] = useState(false);
  const [showAppointmentReadiness, setShowAppointmentReadiness] =
    useState(false);
  const [appointmentReadinessResult, setAppointmentReadinessResult] =
    useState<AppointmentReadinessResult | null>(null);
  const [chairStandObservation, setChairStandObservation] =
    useState<HeldObservation<ChairStandMetrics> | null>(null);
  const [safetyException, setSafetyException] = useState<string | null>(null);
  const [deviceObservation, setDeviceObservation] =
    useState<HeldObservation<ConfirmedDeviceReading> | null>(null);
  const [faceObservation, setFaceCheckIn] =
    useState<HeldObservation<ConfirmedFaceCheckIn> | null>(null);
  const [summary, setSummary] = useState<ClinicalSummary | null>(null);
  const [clinicalUrgency, setClinicalUrgency] =
    useState<ClinicalSummary["urgency"] | null>(null);
  const [summaryState, setSummaryState] = useState<SummaryState>("idle");
  const [questionQueued, setQuestionQueued] = useState(false);
  const [workflowStatus, setWorkflowStatus] =
    useState<WorkflowStatus>("awaiting-measurement");
  const [approvedMessage, setApprovedMessage] =
    useState<ApprovedMessage | null>(null);
  const [patientResponse, setPatientResponse] = useState<PatientResponse>({
    status: "none",
  });
  const [showBarrierForm, setShowBarrierForm] = useState(false);
  const [barrierChoice, setBarrierChoice] = useState<BarrierId>("time");
  const [laterCheckIn, setLaterCheckIn] =
    useState<LaterCheckInId>("tomorrow-morning");
  const [showHumanReviewForm, setShowHumanReviewForm] = useState(false);
  const [humanReviewReason, setHumanReviewReason] =
    useState<HumanReviewReason>("symptoms-changed");
  const {
    operationalStatus: waitingRoomStatus,
    continuityPreference,
    contactMode,
    checkedInAt,
    delayMinutes,
    responseWindowStart,
    responseWindowEnd,
    selectedSignal,
    evidenceStatus,
    clinicianAssignment,
    evidenceDecline,
    evidenceObservation,
    evidenceGate,
    medicationCheck,
    contactRequest,
    accessPreferences,
    humanReview: humanReviewRequest,
  } = caseSnapshot;
  const caseControlsDisabled =
    caseLoadStatus !== "ready" ||
    pendingCaseCommand !== null ||
    retryableCaseCommand?.role === view;
  const isCaseComplete = waitingRoomStatus === "complete";
  const canCompleteWaitingRoom = waitingRoomStatus === "clinician-ready";
  const modalOpen =
    showDeviceCapture || showFaceCheckIn || showAppointmentReadiness;
  const metrics = chairStandObservation?.value ?? null;
  const deviceReading = deviceObservation?.value ?? null;
  const faceCheckIn = faceObservation?.value ?? null;
  const summaryLoading = summaryState === "loading";
  const selectedSignalOption =
    NEXT_SIGNAL_OPTIONS.find((option) => option.id === selectedSignal) ??
    NEXT_SIGNAL_OPTIONS[0];
  const selectedSignalComplete = evidenceStatus === "received";
  const evidenceNeedsReview = [
    "received",
    "declined",
    "unsuitable",
    "failed",
  ].includes(evidenceStatus);
  const hasReviewQueueItem =
    !isCaseComplete &&
    (evidenceNeedsReview ||
      (workflowStatus !== "awaiting-measurement" && workflowStatus !== "closed"));
  const hasMedicationReviewItem =
    !isCaseComplete &&
    medicationCheck.status === "recorded" &&
    medicationCheck.concern !== "none-reported";
  const hasAccessOrAppointmentRequest =
    !isCaseComplete &&
    (contactRequest.status !== "none" ||
      accessPreferences.interpreterRequest === "requested" ||
      accessPreferences.supportMode === "staff-assisted" ||
      accessPreferences.supportMode === "carer-supported");
  const hasOpenWaitingRoom = !isCaseComplete;
  const needsClinicianAttention =
    hasReviewQueueItem ||
    hasMedicationReviewItem ||
    hasAccessOrAppointmentRequest ||
    humanReviewRequest.status === "requested" ||
    (waitingRoomStatus !== "booked" && hasOpenWaitingRoom);
  const baseEvidenceCount = summary?.evidence.length ?? (metrics ? 3 : 0);

  const applyCaseSnapshot = useCallback((incoming: CaseSnapshot) => {
    if (incoming.caseId !== DEMO_CASE_ID) return;
    setCaseSnapshot((current) =>
      incoming.version >= current.version ? incoming : current,
    );
  }, []);

  const loadCase = useCallback(
    async (role: DemoRole, signal?: AbortSignal, quiet = false) => {
      if (!quiet) {
        setCaseLoadStatus("loading");
        setCaseLoadError(null);
        setCaseFeedback(null);
      }
      try {
        const response = await fetch(
          `/api/case?caseId=${encodeURIComponent(DEMO_CASE_ID)}`,
          {
            headers: { "x-nextsignal-demo-role": role },
            signal,
          },
        );
        const responseData: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          const serverError = readCaseError(responseData);
          throw new Error(serverError?.message ?? "Case status is unavailable.");
        }
        const incoming = readCaseEnvelope(responseData);
        if (!incoming) throw new Error("The server returned an invalid case.");
        if (signal?.aborted) return;
        applyCaseSnapshot(incoming);
        setHasConfirmedCaseSnapshot(true);
        if (!quiet) setCaseLoadStatus("ready");
      } catch (error) {
        if (signal?.aborted) return;
        if (quiet) return;
        setCaseLoadStatus("error");
        setCaseLoadError(
          error instanceof Error
            ? error.message
            : "The latest case status could not be loaded.",
        );
      }
    },
    [applyCaseSnapshot],
  );

  const loadCaseActivity = useCallback(
    async (signal?: AbortSignal, quiet = false) => {
      if (!quiet) setCaseActivityStatus("loading");
      try {
        const response = await fetch(
          `/api/case/activity?caseId=${encodeURIComponent(DEMO_CASE_ID)}`,
          {
            headers: { "x-nextsignal-demo-role": "clinician" },
            signal,
          },
        );
        const responseData: unknown = await response.json().catch(() => null);
        if (!response.ok || !responseData || typeof responseData !== "object") {
          throw new Error("Activity is unavailable.");
        }
        const rawActivity = (responseData as { activity?: unknown }).activity;
        if (!Array.isArray(rawActivity)) throw new Error("Activity is invalid.");
        const activity = rawActivity.filter(
          (item): item is CaseActivityItem =>
            Boolean(
              item &&
                typeof item === "object" &&
                Number.isSafeInteger((item as CaseActivityItem).version) &&
                typeof (item as CaseActivityItem).action === "string" &&
                Object.hasOwn(
                  CASE_COMMAND_LABELS,
                  (item as CaseActivityItem).action,
                ) &&
                ["patient", "clinician"].includes(
                  (item as CaseActivityItem).actorRole,
                ) &&
                typeof (item as CaseActivityItem).occurredAt === "string" &&
                !Number.isNaN(
                  Date.parse((item as CaseActivityItem).occurredAt),
                ),
            ),
        );
        if (signal?.aborted) return;
        setCaseActivity(activity);
        setCaseActivityStatus("ready");
      } catch {
        if (signal?.aborted || quiet) return;
        setCaseActivityStatus("error");
      }
    },
    [],
  );

  const loadCaseMetrics = useCallback(
    async (signal?: AbortSignal, quiet = false) => {
      if (!quiet) setCaseMetricsStatus("loading");
      try {
        const response = await fetch(
          `/api/case/metrics?caseId=${encodeURIComponent(DEMO_CASE_ID)}`,
          {
            headers: { "x-nextsignal-demo-role": "clinician" },
            signal,
          },
        );
        const responseData: unknown = await response.json().catch(() => null);
        const metrics =
          responseData && typeof responseData === "object"
            ? (responseData as { metrics?: unknown }).metrics
            : null;
        if (!response.ok || !isCaseMetricsSnapshot(metrics)) {
          throw new Error("Journey measures are unavailable.");
        }
        if (signal?.aborted) return;
        setCaseMetrics(metrics);
        setCaseMetricsStatus("ready");
      } catch {
        if (signal?.aborted || quiet) return;
        setCaseMetricsStatus("error");
      }
    },
    [],
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void loadCase(view, controller.signal);
    }, 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadCase, view]);

  useEffect(() => {
    const controller = new AbortController();
    const initialTimer =
      view === "clinician"
        ? window.setTimeout(() => {
            void loadCaseActivity(controller.signal);
            void loadCaseMetrics(controller.signal);
          }, 0)
        : null;
    const refresh = () => {
      void loadCase(view, undefined, true);
      if (view === "clinician") {
        void loadCaseActivity(undefined, true);
        void loadCaseMetrics(undefined, true);
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const timer = window.setInterval(refresh, view === "patient" ? 15_000 : 25_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      controller.abort();
      if (initialTimer !== null) window.clearTimeout(initialTimer);
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [loadCase, loadCaseActivity, loadCaseMetrics, view]);

  useEffect(() => {
    const previousVersion = lastObservedCaseVersionRef.current;
    lastObservedCaseVersionRef.current = caseSnapshot.version;
    if (
      previousVersion === null ||
      caseSnapshot.version <= previousVersion ||
      view !== "patient" ||
      !("Notification" in window) ||
      Notification.permission !== "granted" ||
      document.visibilityState === "visible"
    ) {
      return;
    }

    const body =
      caseSnapshot.operationalStatus === "delayed"
        ? `The response window moved by ${caseSnapshot.delayMinutes ?? 10} minutes.`
        : caseSnapshot.operationalStatus === "clinician-ready"
          ? "A clinician has opened the synthetic case."
          : caseSnapshot.operationalStatus === "complete"
            ? "The synthetic waiting-room journey is complete."
            : "The synthetic case status has changed.";
    try {
      new Notification("OpenWait status updated", {
        body,
        tag: `${caseSnapshot.caseId}-status`,
      });
    } catch {
      // Automatic on-page refresh remains the fallback when the platform
      // refuses a page-level notification.
    }
  }, [caseSnapshot, view]);

  useEffect(() => {
    if (caseFeedback?.tone !== "success") return;
    const timer = window.setTimeout(() => setCaseFeedback(null), 2400);
    return () => window.clearTimeout(timer);
  }, [caseFeedback]);

  useEffect(
    () => () => {
      summaryAbortRef.current?.abort();
    },
    [],
  );

  useEffect(() => {
    if (!modalOpen || !modalRef.current) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    const dialog = modalRef.current;
    document.body.style.overflow = "hidden";

    const focusableSelector =
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const frame = requestAnimationFrame(() => {
      dialog.querySelector<HTMLElement>(focusableSelector)?.focus();
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setShowDeviceCapture(false);
        setShowFaceCheckIn(false);
        setShowAppointmentReadiness(false);
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(focusableSelector),
      ).filter((element) => element.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus();
    };
  }, [modalOpen]);

  useEffect(() => {
    if (!showFunctionalCheck || !functionalStageRef.current) return;
    const frame = window.requestAnimationFrame(() => {
      functionalStageRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
      functionalStageRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [showFunctionalCheck]);

  const resetLocalClinicalDemo = () => {
    summaryAbortRef.current?.abort();
    summaryAbortRef.current = null;
    setShowFunctionalCheck(false);
    setShowDeviceCapture(false);
    setShowFaceCheckIn(false);
    setShowAppointmentReadiness(false);
    setAppointmentReadinessResult(null);
    setChairStandObservation(null);
    setSafetyException(null);
    setDeviceObservation(null);
    setFaceCheckIn(null);
    setSummary(null);
    setClinicalUrgency(null);
    setSummaryState("idle");
    setQuestionQueued(false);
    setWorkflowStatus("awaiting-measurement");
    setApprovedMessage(null);
    setPatientResponse({ status: "none" });
    setShowBarrierForm(false);
    setBarrierChoice("time");
    setLaterCheckIn("tomorrow-morning");
    setShowHumanReviewForm(false);
    setHumanReviewReason("symptoms-changed");
  };

  const applySuccessfulCaseCommand = (
    attempt: CaseCommandAttempt,
    incoming: CaseSnapshot,
  ) => {
    applyCaseSnapshot(incoming);
    if (attempt.role === "clinician") {
      void loadCaseActivity(undefined, true);
      void loadCaseMetrics(undefined, true);
    }
    if (attempt.command === "reset_demo") {
      resetLocalClinicalDemo();
    } else if (
      attempt.command === "complete_waiting_room" &&
      incoming.operationalStatus === "complete"
    ) {
      setWorkflowStatus("closed");
    }
  };

  const submitCaseCommand = async (
    attempt: CaseCommandAttempt,
  ): Promise<CaseSnapshot | null> => {
    if (pendingCaseCommandRef.current) return null;
    if (view !== attempt.role) {
      setCaseFeedback({
        tone: "error",
        message: `Open the ${attempt.role} view before retrying this change.`,
      });
      return null;
    }

    pendingCaseCommandRef.current = attempt;
    setPendingCaseCommand(attempt);
    setRetryableCaseCommand(null);
    setCaseFeedback(null);

    try {
      const response = await fetch("/api/case/commands", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-nextsignal-demo-role": attempt.role,
        },
        body: JSON.stringify({
          caseId: DEMO_CASE_ID,
          expectedVersion: attempt.expectedVersion,
          idempotencyKey: attempt.idempotencyKey,
          command: attempt.command,
          payload: attempt.payload,
        }),
      });
      const responseData: unknown = await response.json().catch(() => null);

      if (response.ok) {
        const incoming = readCaseEnvelope(responseData);
        if (!incoming) {
          setRetryableCaseCommand(attempt);
          setCaseFeedback({
            tone: "error",
            message:
              "The server response could not be confirmed. Retry safely to check the result.",
          });
          return null;
        }
        applySuccessfulCaseCommand(attempt, incoming);
        setCaseLoadStatus("ready");
        setCaseLoadError(null);
        setCaseFeedback({
          tone: "success",
          message:
            attempt.command === "reset_demo"
              ? "Demo reset complete."
              : "Change saved.",
        });
        return incoming;
      }

      const serverError = readCaseError(responseData);
      if (serverError?.case) applyCaseSnapshot(serverError.case);

      if (response.status === 409) {
        setCaseFeedback({
          tone: "error",
          message:
            serverError?.code === "VERSION_CONFLICT"
              ? "This case changed while you were viewing it. The latest server status is shown; review it before trying again."
              : "The server rejected this transition. The latest status is shown; review it before trying again.",
        });
        return null;
      }

      if (response.status === 401 || response.status === 403) {
        setCaseFeedback({
          tone: "error",
          message:
            "This view is not authorised to make that change. Nothing was changed by this request.",
        });
        return null;
      }

      if (response.status >= 500) {
        setRetryableCaseCommand(attempt);
        setCaseFeedback({
          tone: "error",
          message:
            "The result could not be confirmed. Retry safely with the same request reference.",
        });
        return null;
      }

      setCaseFeedback({
        tone: "error",
        message:
          serverError?.message ??
          "The server could not save that change. Review the current status before trying again.",
      });
      return null;
    } catch {
      setRetryableCaseCommand(attempt);
      setCaseFeedback({
        tone: "error",
        message:
          "The result could not be confirmed. Retry safely with the same request reference.",
      });
      return null;
    } finally {
      pendingCaseCommandRef.current = null;
      setPendingCaseCommand(null);
    }
  };

  const runCaseCommand = async (
    intent: CaseCommandIntent,
  ): Promise<CaseSnapshot | null> => {
    if (caseControlsDisabled || view !== intent.role) {
      if (view !== intent.role) {
        setCaseFeedback({
          tone: "error",
          message: `Open the ${intent.role} view to make that change.`,
        });
      }
      return null;
    }
    const attempt: CaseCommandAttempt = {
      ...intent,
      expectedVersion: caseSnapshot.version,
      idempotencyKey: crypto.randomUUID(),
    };
    return submitCaseCommand(attempt);
  };

  const updatePreferences = async (
    nextContinuityPreference: ContinuityPreference,
    nextContactMode: ContactMode,
  ) => {
    const updated = await runCaseCommand({
      role: "patient",
      command: "set_preferences",
      payload: {
        continuityPreference: nextContinuityPreference,
        contactMode: nextContactMode,
      },
    });
    if (updated && nextContactMode !== contactMode) {
      setAppointmentReadinessResult(null);
    }
  };

  const requestBrowserAlerts = async () => {
    if (!("Notification" in window)) {
      setBrowserAlertStatus("unsupported");
      return;
    }
    const permission = await Notification.requestPermission();
    setBrowserAlertStatus(permission);
  };

  const recordEvidenceReceived = async (
    signal: SignalId,
    observation?: EvidenceObservation,
  ) => {
    if (selectedSignal !== signal || evidenceStatus !== "requested") return;
    await runCaseCommand({
      role: "patient",
      command: "record_evidence_received",
      payload: { selectedSignal: signal, ...(observation ? { observation } : {}) },
    });
  };

  const createClinicalSummary = async (
    result: ChairStandMetrics,
    includedDeviceReading: ConfirmedDeviceReading | null = deviceReading,
  ) => {
    summaryAbortRef.current?.abort();
    const controller = new AbortController();
    summaryAbortRef.current = controller;
    setSummary(null);
    setSummaryState("loading");
    setApprovedMessage(null);
    setPatientResponse({ status: "none" });
    setShowBarrierForm(false);
    try {
      const deviceNote = includedDeviceReading
        ? ` Confirmed home device reading: ${describeDeviceReading(includedDeviceReading)}; provenance ${describeDeviceSource(includedDeviceReading)}.`
        : "";
      const measurementSourceNote =
        result.source === "demo"
          ? " Chair-stand metrics are synthetic demonstration data; no person was measured."
          : " Chair-stand metrics are an on-device camera estimate and require human review.";
      const response = await fetch("/api/clinical-summary", {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          chairStand: {
            validRepetitions: result.validRepetitions,
            baselineRepetitions: 14,
            durationSeconds: result.durationSeconds,
            medianStandTimeSeconds: result.medianStandTimeSeconds,
            paceChangePercent: result.paceChangePercent,
            partialRepetitions: result.partialRepetitions,
            usedHands: result.usedHands,
            ...(result.source === "camera"
              ? { captureConfidence: result.captureConfidence }
              : {}),
          },
          patientContext: {
            patientId: "synthetic-maya-042",
            displayName: "Maya",
            treatmentWeek: 8,
            weightChangeKg: -6.7,
            symptoms: ["lower energy", "reduced appetite"],
            notes:
              `Synthetic scenario: patient reports two missed strength sessions. No dizziness, chest pain, new breathlessness or unsteadiness before the test. The personal baseline is 14 chair stands.${measurementSourceNote}${deviceNote}`,
          },
        }),
      });
      if (!response.ok) throw new Error("summary unavailable");
      const responseData: unknown = await response.json();
      if (!isClinicalSummary(responseData)) throw new Error("invalid summary");
      if (!controller.signal.aborted) {
        setSummary(responseData);
        setSummaryState("ready");
        setClinicalUrgency((current) => current ?? responseData.urgency);
      }
    } catch {
      if (!controller.signal.aborted) {
        setSummary(null);
        setSummaryState("unavailable");
      }
    } finally {
      if (summaryAbortRef.current === controller) {
        summaryAbortRef.current = null;
      }
    }
  };

  const handleFunctionalComplete = (result: ChairStandMetrics) => {
    const capturedAt = new Date().toISOString();
    setChairStandObservation({
      value: result,
      provenance: {
        source: result.source === "demo" ? "synthetic_demo" : "camera_estimate",
        capturedAt,
        confirmedAt: null,
        algorithmVersion: "local-pose-chair-stand-prototype-v1",
        recordKind:
          result.source === "demo" ? "synthetic_demo" : "prototype_observation",
      },
    });
    setSafetyException(null);
    setShowFunctionalCheck(false);
    setClinicalUrgency(null);
    setWorkflowStatus("review");
    setQuestionQueued(false);
    void recordEvidenceReceived("functional", {
      kind: "functional",
      repetitions: result.validRepetitions,
      durationSeconds: result.durationSeconds,
      source: result.source === "demo" ? "synthetic-demo" : "camera-estimate",
      confidence: result.captureConfidence,
    });
    void createClinicalSummary(result, deviceReading);
    window.requestAnimationFrame(() => resultsSectionRef.current?.focus());
  };

  const cancelFunctionalCheck = () => {
    setShowFunctionalCheck(false);
    window.requestAnimationFrame(() => patientPrimaryActionRef.current?.focus());
  };

  const handleSafetyStop = (reason: string) => {
    summaryAbortRef.current?.abort();
    summaryAbortRef.current = null;
    setSummaryState("idle");
    setSummary(null);
    setChairStandObservation(null);
    setClinicalUrgency("priority");
    setApprovedMessage(null);
    setPatientResponse({ status: "none" });
    setShowBarrierForm(false);
    setSafetyException(reason);
    setWorkflowStatus("review");
    setQuestionQueued(false);
    void runCaseCommand({
      role: "patient",
      command: "request_human_review",
      payload: { reason: "safety-concern" },
    });
  };

  const handleDeviceConfirmed = (reading: ConfirmedDeviceReading) => {
    const confirmedAt = new Date().toISOString();
    setDeviceObservation({
      value: reading,
      provenance: {
        source: deviceObservationSource(reading),
        capturedAt: confirmedAt,
        confirmedAt,
        algorithmVersion:
          reading.source === "manual_entry"
            ? "patient-entry-v1"
            : "display-transcription-prototype-v1",
        recordKind:
          reading.source === "synthetic_demo"
            ? "synthetic_demo"
            : "prototype_observation",
      },
    });
    setShowDeviceCapture(false);
    setApprovedMessage(null);
    setPatientResponse({ status: "none" });
    setShowBarrierForm(false);
    setWorkflowStatus("review");
    void recordEvidenceReceived(
      "home-reading",
      compactDeviceObservation(reading),
    );
    if (metrics) {
      setQuestionQueued(false);
      void createClinicalSummary(metrics, reading);
    } else {
      setSummary(null);
      setSummaryState("idle");
      if (!safetyException) setClinicalUrgency(null);
    }
  };

  const handleFaceCheckInComplete = (checkIn: ConfirmedFaceCheckIn) => {
    const confirmedAt = new Date().toISOString();
    setFaceCheckIn({
      value: checkIn,
      provenance: {
        source: faceObservationSource(checkIn),
        capturedAt: confirmedAt,
        confirmedAt,
        algorithmVersion:
          checkIn.source === "patient_confirmed_self_report"
            ? "patient-self-report-v1"
            : "local-face-movement-prototype-v1",
        recordKind: "prototype_observation",
      },
    });
    setShowFaceCheckIn(false);
    void recordEvidenceReceived(
      "self-report",
      compactSelfReportObservation(checkIn),
    );
  };

  const runSelectedSignal = () => {
    if (selectedSignal === "functional") {
      setShowFunctionalCheck(true);
      return;
    }
    if (selectedSignal === "home-reading") {
      setShowDeviceCapture(true);
      return;
    }
    setShowFaceCheckIn(true);
  };

  const requestHumanReview = async () => {
    const updated = await runCaseCommand({
      role: "patient",
      command: "request_human_review",
      payload: { reason: humanReviewReason },
    });
    if (updated) {
      setShowHumanReviewForm(false);
      window.requestAnimationFrame(() =>
        humanReviewConfirmationRef.current?.focus(),
      );
    }
  };

  const declineRequestedEvidence = async (
    event: FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    if (evidenceStatus !== "requested") return;
    const reason = new FormData(event.currentTarget).get("declineReason");
    if (
      typeof reason !== "string" ||
      !Object.hasOwn(EVIDENCE_DECLINE_LABELS, reason)
    ) {
      return;
    }
    await runCaseCommand({
      role: "patient",
      command: "decline_evidence",
      payload: {
        selectedSignal,
        reason: reason as EvidenceDeclineReason,
      },
    });
  };

  const saveMedicationCheck = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const adherence = formData.get("adherence");
    const concern = formData.get("concern");
    if (
      typeof adherence !== "string" ||
      !Object.hasOwn(MEDICATION_ADHERENCE_LABELS, adherence) ||
      typeof concern !== "string" ||
      !Object.hasOwn(MEDICATION_CONCERN_LABELS, concern)
    ) {
      return;
    }
    await runCaseCommand({
      role: "patient",
      command: "record_medication_check",
      payload: {
        adherence: adherence as MedicationAdherence,
        concern: concern as MedicationConcern,
      },
    });
  };

  const saveContactRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const kind = formData.get("requestKind");
    const timePreference = formData.get("timePreference");
    if (
      (kind !== "callback" && kind !== "reschedule") ||
      !["morning", "afternoon", "no-preference"].includes(
        String(timePreference),
      )
    ) {
      return;
    }
    await runCaseCommand({
      role: "patient",
      command: "request_callback_or_reschedule",
      payload: {
        kind,
        timePreference: timePreference as ContactTimePreference,
      },
    });
  };

  const acknowledgeContactRequest = async (
    outcome: ContactRequestAcknowledgementOutcome,
  ) => {
    await runCaseCommand({
      role: "clinician",
      command: "acknowledge_contact_request",
      payload: { outcome },
    });
  };

  const saveAccessPreferences = async (
    event: FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const supportMode = formData.get("supportMode");
    const interpreterRequest = formData.get("interpreterRequest");
    const accessibleFormatRequest = formData.get("accessibleFormatRequest");
    const verificationChannelPreference = formData.get(
      "verificationChannelPreference",
    );
    if (
      !["independent", "staff-assisted", "carer-supported"].includes(
        String(supportMode),
      ) ||
      !["none", "requested"].includes(String(interpreterRequest)) ||
      ![
        "standard",
        "large-text",
        "easy-read",
        "screen-reader-compatible",
      ].includes(String(accessibleFormatRequest)) ||
      !["email", "phone", "sms"].includes(
        String(verificationChannelPreference),
      )
    ) {
      return;
    }
    await runCaseCommand({
      role: "patient",
      command: "set_access_preferences",
      payload: {
        supportMode: supportMode as SupportModePreference,
        interpreterRequest: interpreterRequest as InterpreterRequest,
        accessibleFormatRequest:
          accessibleFormatRequest as AccessibleFormatRequest,
        verificationChannelPreference:
          verificationChannelPreference as VerificationChannelPreference,
      },
    });
  };

  const checkInToWaitingRoom = async () => {
    if (waitingRoomStatus !== "booked" || isCaseComplete) return;
    const updated = await runCaseCommand({
      role: "patient",
      command: "check_in",
      payload: {},
    });
    if (updated) {
      window.requestAnimationFrame(() => patientPrimaryActionRef.current?.focus());
    }
  };

  const sendWaitingRoomDelay = async () => {
    if (waitingRoomStatus !== "checked-in" || isCaseComplete) return;
    const updated = await runCaseCommand({
      role: "clinician",
      command: "send_delay",
      payload: { delayMinutes: 10 },
    });
    if (updated) {
      window.requestAnimationFrame(() => clinicalAccessRef.current?.focus());
    }
  };

  const assignSyntheticClinician = async (
    assignee: SyntheticClinicianAssignee,
  ) => {
    if (isCaseComplete) return;
    const updated = await runCaseCommand({
      role: "clinician",
      command: "assign_clinician",
      payload: { assignee },
    });
    if (updated) {
      window.requestAnimationFrame(() => clinicalAccessRef.current?.focus());
    }
  };

  const startClinicianReview = async () => {
    const canStart =
      waitingRoomStatus === "checked-in" ||
      waitingRoomStatus === "delayed" ||
      humanReviewRequest.status === "requested";
    if (!canStart || isCaseComplete) return;
    const updated = await runCaseCommand({
      role: "clinician",
      command: "start_review",
      payload: {},
    });
    if (updated) {
      window.requestAnimationFrame(() => clinicalAccessRef.current?.focus());
    }
  };

  const approvePatientMessage = () => {
    if (summaryState !== "ready" || !summary) return;
    setApprovedMessage({
      text: summary.patientMessage,
      approvedAt: new Date().toISOString(),
      source: "clinical_summary",
    });
    setWorkflowStatus("message-approved");
    setPatientResponse({ status: "none" });
    setQuestionQueued(false);
  };

  const approveDeviceReceipt = () => {
    if (!deviceReading || metrics || safetyException) return;
    setApprovedMessage({
      text: DEVICE_RECEIPT_MESSAGE,
      approvedAt: new Date().toISOString(),
      source: "device_receipt",
    });
    setWorkflowStatus("message-approved");
    setPatientResponse({ status: "none" });
  };

  const acknowledgePatientMessage = () => {
    setPatientResponse({
      status: "acknowledged",
      respondedAt: new Date().toISOString(),
    });
    setShowBarrierForm(false);
    setWorkflowStatus("patient-acknowledged");
  };

  const reportPatientBarrier = () => {
    setPatientResponse({
      status: "barrier-reported",
      barrier: barrierChoice,
      laterCheckIn,
      respondedAt: new Date().toISOString(),
    });
    setShowBarrierForm(false);
    setWorkflowStatus("barrier-reported");
  };

  const completeWaitingRoom = async () => {
    if (!canCompleteWaitingRoom || isCaseComplete) return;
    const updated = await runCaseCommand({
      role: "clinician",
      command: "complete_waiting_room",
      payload: {},
    });
    if (updated) {
      window.requestAnimationFrame(() => clinicalAccessRef.current?.focus());
    }
  };

  const closeCase = async () => {
    const clinicalWorkCanClose = [
      "message-approved",
      "patient-acknowledged",
      "barrier-reported",
      "safety-acknowledged",
    ].includes(workflowStatus);
    if (canCompleteWaitingRoom && clinicalWorkCanClose) {
      await completeWaitingRoom();
    }
  };

  const resetSyntheticCase = async () => {
    await runCaseCommand({
      role: "clinician",
      command: "reset_demo",
      payload: {},
    });
  };

  const workflowStatusLabel = isCaseComplete
    ? "Waiting room complete"
    : waitingRoomStatus === "clinician-ready" &&
        workflowStatus === "awaiting-measurement"
      ? "Clinician review open"
    : selectedSignalComplete && workflowStatus === "awaiting-measurement"
      ? "Evidence received · review pending"
    : workflowStatus === "review"
      ? summaryLoading
        ? "Synthesis in progress"
        : summaryState === "unavailable"
          ? "Synthesis unavailable · review open"
          : deviceReading && !metrics
            ? "Device reading · review open"
            : "Review open"
      : workflowStatus === "message-approved"
        ? "Message approved · review open"
        : workflowStatus === "patient-acknowledged"
          ? "Patient acknowledged · review open"
          : workflowStatus === "barrier-reported"
            ? "Barrier reported · review open"
            : workflowStatus === "safety-acknowledged"
              ? "Safety follow-up acknowledged · review open"
              : workflowStatus === "closed"
                ? "Closed"
                : "Awaiting measurement";

  const effectiveClinicalUrgency =
    clinicalUrgency ?? caseSnapshot.clinicalUrgency;
  const urgencyBadgeTone = effectiveClinicalUrgency ?? "awaiting-measurement";
  const urgencyBadgeLabel = effectiveClinicalUrgency
    ? `${effectiveClinicalUrgency} · ${workflowStatusLabel}`
    : deviceReading && !metrics
      ? `No clinical urgency assigned · ${workflowStatusLabel}`
      : humanReviewRequest.status !== "none"
        ? `No urgency assigned · Human review ${
            humanReviewRequest.status === "requested"
              ? "requested"
              : humanReviewRequest.status === "resolved"
                ? "resolved"
                : "acknowledged"
          }`
      : workflowStatusLabel;

  const waitingRoomTitle =
    isCaseComplete
      ? "This review is complete."
      : waitingRoomStatus === "clinician-ready"
        ? "A clinician has opened your case."
        : waitingRoomStatus === "delayed"
          ? `The care team is running about ${delayMinutes ?? 10} minutes late.`
          : waitingRoomStatus === "checked-in"
            ? "You are checked in. Wait where you are."
            : humanReviewRequest.status === "requested"
              ? "Your request for human review is in the queue."
              : selectedSignalComplete || workflowStatus === "review"
                ? "Your evidence is ready for human review."
                : "Your appointment is ready for check-in.";

  const hasCheckedIn = waitingRoomStatus !== "booked";
  const evidenceChoiceRecorded = [
    "received",
    "declined",
    "unsuitable",
    "failed",
  ].includes(evidenceStatus);
  const checkInTimelineState = hasCheckedIn ? "complete" : "current";
  const safetyGateTimelineState = !hasCheckedIn
    ? "upcoming"
    : evidenceGate.status === "demo-approved"
      ? "complete"
      : evidenceGate.status === "blocked"
        ? "paused"
        : "current";
  const evidenceTimelineState = evidenceStatus === "received"
    ? "complete"
    : evidenceChoiceRecorded
      ? "alternative"
      : !hasCheckedIn
        ? "upcoming"
        : evidenceGate.status === "blocked"
          ? "paused"
          : evidenceGate.status === "demo-approved"
            ? "current"
            : "upcoming";
  const reviewTimelineState = isCaseComplete
    ? "complete"
    : waitingRoomStatus === "clinician-ready" ||
        humanReviewRequest.status !== "none" ||
        evidenceChoiceRecorded ||
        workflowStatus === "review"
      ? "current"
      : "upcoming";
  const continuityLabel =
    continuityPreference === "usual-team"
      ? "Maya’s continuity team"
      : "First appropriate clinician";
  const assignedClinicianLabel = clinicianAssignment.assignee
    ? CLINICIAN_ASSIGNEE_LABELS[clinicianAssignment.assignee]
    : "Not yet assigned";
  const evidenceStatusLabel = EVIDENCE_STATUS_LABELS[evidenceStatus];
  const readinessMatchesContactMode =
    appointmentReadinessResult?.mode === contactMode;
  const appointmentDevicesReady = Boolean(
    readinessMatchesContactMode &&
      appointmentReadinessResult?.microphone === "passed" &&
      (contactMode === "phone" ||
        appointmentReadinessResult?.camera === "passed"),
  );
  const waitingRoomOperationalStatus = hasConfirmedCaseSnapshot
    ? WAITING_ROOM_STATUS_LABELS[waitingRoomStatus]
    : "Unconfirmed preview";
  const requestedCheckActionLabel =
    selectedSignal === "functional"
      ? "Start 30-second movement check"
      : selectedSignalOption.actionLabel;
  const canStartRequestedCheck =
    evidenceStatus === "requested" &&
    evidenceGate.status === "demo-approved" &&
    caseSnapshot.clinicalUrgency !== "urgent" &&
    (waitingRoomStatus === "checked-in" || waitingRoomStatus === "delayed");
  const patientNextStepTitle = isCaseComplete
    ? "No further waiting-room action is needed"
    : waitingRoomStatus === "booked"
      ? "Choose your contact route, then check in"
      : canStartRequestedCheck
        ? requestedCheckActionLabel
        : evidenceGate.status === "blocked"
          ? "Wait for a clinician to review the safety pause"
          : evidenceStatus === "declined"
            ? "Wait for the team to review your evidence choice"
            : humanReviewRequest.status === "requested"
              ? "Wait for the team to acknowledge your request"
              : waitingRoomStatus === "clinician-ready"
                ? `Keep your ${contactMode} route available`
                : selectedSignalComplete
                  ? "Wait for the clinician to review your evidence"
                  : "Keep this page open for the next update";
  const patientNextStepDescription = isCaseComplete
    ? "The synthetic review has been closed by the clinician."
    : waitingRoomStatus === "booked"
      ? "Your continuity and contact preferences lock after check-in."
      : canStartRequestedCheck
        ? "This is the one requested evidence item; you can also decline it or ask for help."
        : evidenceGate.status === "blocked"
          ? "Do not collect evidence while the stored safety state is urgent."
          : "OpenWait refreshes this status automatically while the page remains open.";
  const patientSupportItemCount =
    Number(evidenceStatus === "declined") +
    Number(medicationCheck.status === "recorded") +
    Number(contactRequest.status !== "none") +
    Number(accessPreferences.status === "recorded");
  const clinicalEvidenceEmptyTitle =
    evidenceGate.status === "blocked"
      ? "Evidence collection is paused."
      : evidenceStatus === "declined"
        ? "The patient declined the requested evidence."
        : evidenceStatus === "unsuitable"
          ? "The requested evidence was unsuitable."
          : evidenceStatus === "failed"
            ? "The evidence check did not complete."
            : evidenceStatus === "not-requested"
              ? "No evidence has been requested."
              : `Awaiting ${selectedSignalOption.label.toLowerCase()}.`;
  const clinicalEvidenceEmptyDescription =
    evidenceGate.status === "blocked"
      ? "Use the human-review route. Do not ask the patient to continue this evidence task."
      : evidenceStatus === "declined"
        ? "Review the saved reason and agree a suitable human alternative without requesting the same evidence again."
        : evidenceStatus === "unsuitable" || evidenceStatus === "failed"
          ? "Review what prevented completion and choose a suitable alternative before closing the case."
          : evidenceStatus === "not-requested"
            ? "There is no outstanding evidence task for this synthetic case."
            : "The patient has not yet supplied a compact observation. The waiting-room status remains separate from clinical urgency.";
  const caseSyncVisible =
    caseLoadStatus !== "ready" ||
    pendingCaseCommand !== null ||
    retryableCaseCommand !== null ||
    caseFeedback !== null;
  const caseSyncTone =
    caseLoadStatus === "error" || caseFeedback?.tone === "error"
      ? "error"
      : pendingCaseCommand || caseLoadStatus === "loading"
        ? "neutral"
        : caseFeedback?.tone ?? "success";
  const caseSyncMessage = pendingCaseCommand
    ? `${CASE_COMMAND_LABELS[pendingCaseCommand.command]}…`
    : caseLoadStatus === "loading"
      ? hasConfirmedCaseSnapshot
        ? `Refreshing the latest ${view} view…`
        : "Connecting to the case service. The seeded values below are an unconfirmed preview."
      : caseLoadStatus === "error"
        ? hasConfirmedCaseSnapshot
          ? `Refresh failed. Showing the last confirmed status from ${formatObservationTime(caseSnapshot.updatedAt)}. ${caseLoadError ?? "Retry before making a change."}`
          : `Case status is unavailable. The seeded values below are not current and all actions are disabled. ${caseLoadError ?? "Retry to load the server-owned case."}`
        : caseFeedback?.message ?? "Status is up to date.";
  const clinicianHeadline = isCaseComplete
    ? "No case needs action."
    : safetyException
      ? "Safety follow-up needs review."
      : humanReviewRequest.status === "requested"
        ? "Maya requested human review."
        : evidenceStatus === "declined"
          ? "Maya declined the requested evidence."
          : hasMedicationReviewItem
            ? "Medication context needs review."
            : contactRequest.status === "acknowledged"
              ? "Appointment support was acknowledged."
            : hasAccessOrAppointmentRequest
              ? "Access or appointment support is requested."
        : waitingRoomStatus === "clinician-ready"
          ? "Review in progress."
          : selectedSignalComplete
            ? "Evidence receipt needs review."
            : waitingRoomStatus === "checked-in" || waitingRoomStatus === "delayed"
              ? "Maya is waiting."
              : "Waiting for patient check-in.";
  const clinicianDescription = isCaseComplete
    ? "The synthetic waiting-room journey is closed; its evidence remains available for review."
    : safetyException
      ? "The patient stopped the check; review the reported symptom before requesting another measurement."
    : humanReviewRequest.status === "requested"
      ? "Review the patient’s reason and acknowledge the request before continuing."
      : evidenceStatus === "declined"
        ? "Review the recorded reason and continue through a suitable human route without requesting the same evidence again."
        : hasMedicationReviewItem
          ? "Review the patient-reported medication concern; this record has not changed urgency or treatment."
          : contactRequest.status === "acknowledged"
            ? "A bounded outcome is recorded, but a callback, booking change or completed service is not confirmed."
          : hasAccessOrAppointmentRequest
            ? "Confirm what support can actually be provided; saved preferences are requests, not fulfilled services."
      : waitingRoomStatus === "clinician-ready"
        ? "A clinician has started the review; the case remains open until the required follow-up is complete."
      : selectedSignalComplete
        ? "The requested check has been received and is ready for a person to assess."
        : waitingRoomStatus === "checked-in" || waitingRoomStatus === "delayed"
          ? "The patient is checked in; the requested check is still outstanding."
          : "The appointment is booked, but the patient has not checked in yet.";
  const clinicianCaseStatusLabel = isCaseComplete
    ? "Closed"
    : safetyException
      ? "Safety stop"
      : humanReviewRequest.status === "requested"
        ? "Human review requested"
        : evidenceStatus === "declined"
          ? "Evidence declined"
          : hasMedicationReviewItem
            ? "Medication concern recorded"
            : contactRequest.status === "acknowledged"
              ? "Support acknowledged"
            : hasAccessOrAppointmentRequest
              ? "Support requested"
        : waitingRoomStatus === "clinician-ready"
          ? "Clinician reviewing"
          : selectedSignalComplete
            ? "Evidence received"
            : waitingRoomStatus === "delayed"
              ? "Checked in · delay notified"
              : waitingRoomStatus === "checked-in"
                ? "Checked in · check outstanding"
                : workflowStatus === "message-approved"
                  ? "Message approved"
                  : workflowStatus === "patient-acknowledged"
                    ? "Patient acknowledged"
                    : workflowStatus === "barrier-reported"
                      ? "Barrier reported"
                      : workflowStatus === "safety-acknowledged"
                        ? "Safety follow-up acknowledged"
                        : "Waiting for check-in";

  return (
    <div
      className={[
        "app-shell",
        accessPreferences.accessibleFormatRequest === "large-text"
          ? "app-shell--large-text"
          : accessPreferences.accessibleFormatRequest === "easy-read"
            ? "app-shell--easy-read"
            : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div
        className="app-content"
        inert={modalOpen ? true : undefined}
        aria-hidden={modalOpen ? true : undefined}
      >
        <a className="skip-link" href="#main-content">
          Skip to main content
        </a>
        <header className="topbar">
        <a className="brand" href="#main-content" aria-label="OpenWait home">
          <span className="brand__mark" aria-hidden="true">
            <CircleDot size={18} />
          </span>
          <span>
            <strong>OpenWait</strong>
          </span>
        </a>

        <nav className="view-switcher" aria-label="Prototype view">
          <button
            className={view === "patient" ? "is-active" : ""}
            onClick={() => setView("patient")}
            aria-pressed={view === "patient"}
            disabled={pendingCaseCommand !== null}
          >
            <UserRound size={16} aria-hidden="true" />
            Patient
          </button>
          <button
            className={view === "clinician" ? "is-active" : ""}
            onClick={() => setView("clinician")}
            aria-pressed={view === "clinician"}
            disabled={pendingCaseCommand !== null}
          >
            <ClipboardCheck size={16} aria-hidden="true" />
            Clinician
            {needsClinicianAttention && (
              <span className="nav-badge" aria-label="One case needs attention">
                1
              </span>
            )}
          </button>
        </nav>

        <div className="prototype-status">
          <span aria-hidden="true" />
          Synthetic scenario
        </div>
        </header>

        {caseSyncVisible && (
          <div
            className={`case-sync-status case-sync-status--${caseSyncTone}`}
            role={caseLoadStatus === "error" ? "alert" : "status"}
            aria-live={caseLoadStatus === "error" ? "assertive" : "polite"}
            aria-atomic="true"
          >
            <div>
              <strong>{caseSyncMessage}</strong>
              <small>
                Last updated {formatObservationTime(caseSnapshot.updatedAt)}
              </small>
            </div>
            {caseLoadStatus === "error" && (
              <button
                type="button"
                className="button button--secondary"
                onClick={() => void loadCase(view)}
              >
                Retry status
              </button>
            )}
            {retryableCaseCommand && caseLoadStatus !== "error" && (
              <button
                type="button"
                className="button button--secondary"
                disabled={
                  pendingCaseCommand !== null ||
                  retryableCaseCommand.role !== view
                }
                onClick={() => void submitCaseCommand(retryableCaseCommand)}
              >
                Retry change
              </button>
            )}
          </div>
        )}

      {view === "patient" ? (
        <main id="main-content" className="patient-page" tabIndex={-1}>
          <section
            className="active-waiting-room"
            aria-labelledby="waiting-room-title"
            aria-busy={caseLoadStatus === "loading" || pendingCaseCommand !== null}
          >
            <div className="waiting-room__main">
              <div className="waiting-room__topline">
                <span className="eyebrow">Active waiting room</span>
                <span
                  className={`waiting-room__status-chip${
                    waitingRoomStatus === "delayed"
                      ? " waiting-room__status-chip--delay"
                      : waitingRoomStatus === "clinician-ready" ||
                          isCaseComplete
                        ? " waiting-room__status-chip--ready"
                        : ""
                  }`}
                >
                  {waitingRoomOperationalStatus}
                </span>
              </div>

              <h1 id="waiting-room-title">{waitingRoomTitle}</h1>
              <p className="waiting-room__lead">
                Your status stays visible while you complete one short check. A
                clinician remains responsible for every clinical decision.
              </p>

              <div className="patient-next-step" role="status" aria-live="polite">
                <span className="eyebrow">What you need to do now</span>
                <strong>{patientNextStepTitle}</strong>
                <p>{patientNextStepDescription}</p>
              </div>

              <dl className="waiting-room__meta">
                <div className="waiting-room__meta-item">
                  <dt>
                    {hasConfirmedCaseSnapshot
                      ? "Expected response"
                      : "Preview response window"}
                  </dt>
                  <dd>
                    <ResponseWindow
                      start={responseWindowStart}
                      end={responseWindowEnd}
                    />
                  </dd>
                </div>
                <div className="waiting-room__meta-item">
                  <dt>Responsible team</dt>
                  <dd>{caseSnapshot.responsibleService}</dd>
                </div>
                <div className="waiting-room__meta-item">
                  <dt>Requested check</dt>
                  <dd>
                    {selectedSignalOption.label} · {evidenceStatusLabel.toLowerCase()}
                  </dd>
                </div>
                <div className="waiting-room__meta-item">
                  <dt>Assigned clinician</dt>
                  <dd>{assignedClinicianLabel}</dd>
                </div>
              </dl>

              {waitingRoomStatus === "booked" ? (
                <>
                  <fieldset
                    className="continuity-choice"
                    disabled={caseControlsDisabled}
                    aria-describedby="continuity-boundary"
                  >
                    <legend>Who should review this?</legend>
                    <label className="continuity-choice__option">
                      <input
                        type="radio"
                        name="continuity-preference"
                        value="usual-team"
                        checked={continuityPreference === "usual-team"}
                        onChange={() =>
                          void updatePreferences("usual-team", contactMode)
                        }
                      />
                      <span>
                        <strong>Maya’s continuity team</strong>
                        <small>Keep context with the team shown in this demo.</small>
                      </span>
                    </label>
                    <label className="continuity-choice__option">
                      <input
                        type="radio"
                        name="continuity-preference"
                        value="soonest"
                        checked={continuityPreference === "soonest"}
                        onChange={() =>
                          void updatePreferences("soonest", contactMode)
                        }
                      />
                      <span>
                        <strong>First appropriate clinician</strong>
                        <small>Use the earlier demo response window.</small>
                      </span>
                    </label>
                  </fieldset>
                  <p
                    id="continuity-boundary"
                    className="next-signal-panel__boundary"
                  >
                    This is a preference, not a guaranteed clinician assignment.
                    It locks after check-in.
                  </p>
                </>
              ) : (
                <dl className="waiting-room__preference-summary">
                  <div>
                    <dt>Appointment</dt>
                    <dd>{contactMode === "video" ? "Video" : "Phone"}</dd>
                  </div>
                  <div>
                    <dt>Review preference</dt>
                    <dd>{continuityLabel}</dd>
                  </div>
                  <div>
                    <dt>Checked in</dt>
                    <dd>
                      {checkedInAt
                        ? formatObservationTime(checkedInAt)
                        : "Status updated by the care team"}
                    </dd>
                  </div>
                </dl>
              )}

              {!isCaseComplete && (
                <div className="waiting-room__actions">
                  {waitingRoomStatus === "booked" ? (
                    <button
                      ref={patientPrimaryActionRef}
                      type="button"
                      className="button button--primary"
                      onClick={() => void checkInToWaitingRoom()}
                      disabled={caseControlsDisabled}
                    >
                      Check in for {contactMode}
                      <ArrowRight size={16} aria-hidden="true" />
                    </button>
                  ) : canStartRequestedCheck ? (
                    <button
                      ref={patientPrimaryActionRef}
                      type="button"
                    className="button button--primary"
                      onClick={runSelectedSignal}
                      disabled={caseControlsDisabled}
                    >
                      {requestedCheckActionLabel}
                      <ArrowRight size={16} aria-hidden="true" />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="button button--secondary"
                    onClick={() => setShowHumanReviewForm((current) => !current)}
                    aria-expanded={showHumanReviewForm}
                    aria-controls="human-review-form"
                    disabled={caseControlsDisabled}
                  >
                    <MessageSquareText size={17} aria-hidden="true" />
                    Something has changed
                  </button>
                </div>
              )}

              {showHumanReviewForm && !isCaseComplete && (
                <form
                  id="human-review-form"
                  className="human-review-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void requestHumanReview();
                  }}
                >
                  <fieldset disabled={caseControlsDisabled}>
                    <legend>What should a person review?</legend>
                    {(
                      Object.entries(HUMAN_REVIEW_REASON_LABELS) as [
                        HumanReviewReason,
                        string,
                      ][]
                    ).map(([reason, label]) => (
                      <label key={reason}>
                        <input
                          type="radio"
                          name="human-review-reason"
                          value={reason}
                          checked={humanReviewReason === reason}
                          onChange={() => setHumanReviewReason(reason)}
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </fieldset>
                  <p>
                    This sends a request for human review. It does not assess
                    urgency or contact emergency services. If you think it is an
                    emergency, contact emergency services now.
                  </p>
                  <div>
                    <button
                      type="submit"
                      className="button button--primary"
                      disabled={caseControlsDisabled}
                    >
                      Request human review
                    </button>
                    <button
                      type="button"
                      className="button button--secondary"
                      onClick={() => setShowHumanReviewForm(false)}
                      disabled={pendingCaseCommand !== null}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {humanReviewRequest.status !== "none" && (
                <div
                  ref={humanReviewConfirmationRef}
                  className="human-review-confirmation"
                  role="status"
                  tabIndex={-1}
                >
                  <UserRound size={18} aria-hidden="true" />
                  <div>
                    <strong>
                      {humanReviewRequest.status === "requested"
                        ? "Human review requested"
                        : humanReviewRequest.status === "resolved"
                          ? "Your human-review request was resolved"
                          : "A clinician has acknowledged your request"}
                    </strong>
                    <p>
                      {HUMAN_REVIEW_REASON_LABELS[humanReviewRequest.reason]} · {" "}
                      {formatObservationTime(humanReviewRequest.requestedAt)}. No
                      clinical urgency has been assigned by this request.
                    </p>
                  </div>
                </div>
              )}
            </div>

            <aside className="waiting-room__route" aria-labelledby="care-route-title">
              <span className="eyebrow">Visible route</span>
              <h2 id="care-route-title">What is happening now</h2>
              <ol className="care-timeline">
                <li className="care-timeline__step care-timeline__step--complete">
                  <span className="care-timeline__marker">
                    <Check size={14} aria-hidden="true" />
                  </span>
                  <span>
                    <strong>Request received</strong>
                    <small>Place held in the synthetic service</small>
                  </span>
                </li>
                <li
                  className={`care-timeline__step care-timeline__step--${checkInTimelineState}`}
                  aria-current={checkInTimelineState === "current" ? "step" : undefined}
                >
                  <span className="care-timeline__marker">
                    {checkInTimelineState === "complete" ? (
                      <Check size={14} aria-hidden="true" />
                    ) : (
                      "2"
                    )}
                  </span>
                  <span>
                    <strong>{hasCheckedIn ? "Checked in" : "Check in"}</strong>
                    <small>
                      {hasCheckedIn
                        ? `${contactMode === "video" ? "Video" : "Phone"} route selected`
                        : "Choose continuity and contact preferences first"}
                    </small>
                  </span>
                </li>
                <li
                  className={`care-timeline__step care-timeline__step--${safetyGateTimelineState}`}
                  aria-current={safetyGateTimelineState === "current" ? "step" : undefined}
                >
                  <span className="care-timeline__marker">
                    {safetyGateTimelineState === "complete" ? (
                      <Check size={14} aria-hidden="true" />
                    ) : safetyGateTimelineState === "paused" ? (
                      "—"
                    ) : (
                      "3"
                    )}
                  </span>
                  <span>
                    <strong>
                      {evidenceGate.status === "demo-approved"
                        ? "Evidence safety gate approved"
                        : evidenceGate.status === "blocked"
                          ? "Evidence collection paused"
                          : "Evidence safety gate pending"}
                    </strong>
                    <small>
                      {evidenceGate.approvedAt
                        ? `Approved ${formatObservationTime(evidenceGate.approvedAt)}`
                        : "No evidence should be collected until approved"}
                    </small>
                  </span>
                </li>
                <li
                  className={`care-timeline__step care-timeline__step--${evidenceTimelineState}`}
                  aria-current={evidenceTimelineState === "current" ? "step" : undefined}
                >
                  <span className="care-timeline__marker">
                    {evidenceTimelineState === "complete" ? (
                      <Check size={14} aria-hidden="true" />
                    ) : evidenceTimelineState === "paused" ||
                      evidenceTimelineState === "alternative" ? (
                      "—"
                    ) : (
                      "4"
                    )}
                  </span>
                  <span>
                    <strong>
                      {evidenceStatus === "received"
                        ? "Requested evidence received"
                        : evidenceStatus === "declined"
                          ? "Patient chose not to provide this evidence"
                          : evidenceStatus === "unsuitable" || evidenceStatus === "failed"
                            ? "Alternative evidence route needed"
                            : "Requested check"}
                    </strong>
                    <small>
                      {selectedSignalOption.label} · {evidenceStatusLabel.toLowerCase()}
                    </small>
                  </span>
                </li>
                <li
                  className={`care-timeline__step care-timeline__step--${reviewTimelineState}`}
                  aria-current={reviewTimelineState === "current" ? "step" : undefined}
                >
                  <span className="care-timeline__marker">
                    {reviewTimelineState === "complete" ? (
                      <Check size={14} aria-hidden="true" />
                    ) : (
                      "5"
                    )}
                  </span>
                  <span>
                    <strong>
                      {isCaseComplete
                        ? "Clinician review complete"
                        : waitingRoomStatus === "clinician-ready"
                          ? "Clinician reviewing"
                          : humanReviewRequest.status === "requested"
                            ? "Human review requested"
                            : "Clinician review"}
                    </strong>
                    <small>Clinical decisions stay with a person</small>
                  </span>
                </li>
              </ol>

              <div className="appointment-panel">
                <span className="eyebrow">Appointment check-in</span>
                <h3>{contactMode === "video" ? "Video appointment" : "Phone appointment"}</h3>
                <p>
                  {waitingRoomStatus === "booked"
                    ? "Choose the contact route before checking in."
                    : "Keep this contact route available during the response window."}
                  {" "}There is no fixed queue position because clinical priority
                  can change.
                </p>
                {waitingRoomStatus === "booked" && (
                  <fieldset
                    className="contact-mode-choice"
                    disabled={caseControlsDisabled}
                  >
                    <legend>Contact route</legend>
                    <label>
                      <input
                        type="radio"
                        name="contact-mode"
                        value="video"
                        checked={contactMode === "video"}
                        onChange={() =>
                          void updatePreferences(continuityPreference, "video")
                        }
                      />
                      Video
                    </label>
                    <label>
                      <input
                        type="radio"
                        name="contact-mode"
                        value="phone"
                        checked={contactMode === "phone"}
                        onChange={() =>
                          void updatePreferences(continuityPreference, "phone")
                        }
                      />
                      Phone
                    </label>
                  </fieldset>
                )}

                <div className="appointment-panel__device-check">
                  <div>
                    <strong>Device readiness</strong>
                    <span>
                      {appointmentDevicesReady
                        ? contactMode === "video"
                          ? "Camera and microphone passed on this device"
                          : "Microphone passed on this device"
                        : readinessMatchesContactMode
                          ? "One or more devices need attention"
                          : "Not tested on this device"}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="button button--secondary"
                    onClick={() => setShowAppointmentReadiness(true)}
                    disabled={isCaseComplete}
                  >
                    {readinessMatchesContactMode ? "Test again" : "Test device"}
                  </button>
                  <small>
                    This local check does not join or change an appointment.
                  </small>
                </div>

                {waitingRoomStatus !== "booked" && (
                  <div className="appointment-panel__status" role="status" aria-live="polite">
                    <strong>{waitingRoomOperationalStatus}</strong>
                    <span>
                      {isCaseComplete
                        ? "No further waiting-room action is needed."
                        : waitingRoomStatus === "clinician-ready"
                          ? `Keep this ${contactMode} route available.`
                          : checkedInAt
                            ? `Checked in ${formatObservationTime(checkedInAt)}.`
                            : "Status updated by the care team."}
                    </span>
                  </div>
                )}

                {waitingRoomStatus === "delayed" && (
                  <div className="delay-notice" role="status" aria-live="polite">
                    <Clock3 size={17} aria-hidden="true" />
                    <span>
                      <strong>Delay notified</strong>
                      The service window moved by {delayMinutes ?? 10} minutes.
                    </span>
                  </div>
                )}

                <div className="appointment-panel__live-status">
                  <strong>Live status</strong>
                  <p>
                    This page checks for updates every 15 seconds and whenever
                    you return to the tab.
                  </p>
                  {browserAlertStatus === "granted" ? (
                    <span role="status">
                      Browser alerts are enabled while this page remains open.
                    </span>
                  ) : browserAlertStatus === "unsupported" ? (
                    <span>This browser does not support page-level alerts.</span>
                  ) : browserAlertStatus === "denied" ? (
                    <span>
                      Browser alerts are blocked. Automatic on-page updates are
                      still active.
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="button button--secondary"
                      onClick={() => void requestBrowserAlerts()}
                    >
                      Enable browser alerts
                    </button>
                  )}
                  <small>
                    Demonstrator boundary: this does not send SMS, email or an
                    alert after the page has been closed.
                  </small>
                </div>
              </div>
            </aside>
          </section>

          <details className="patient-support-hub">
            <summary>
              <span className="patient-support-hub__copy">
                <span className="eyebrow">Optional support</span>
                <strong>Medication, appointment and access</strong>
                <small>
                  Decline evidence, record medication context or tell the team
                  what support you need.
                </small>
              </span>
              <span className="patient-support-hub__status">
                {patientSupportItemCount > 0
                  ? `${patientSupportItemCount} saved`
                  : "Open options"}
              </span>
              <ChevronRight
                className="patient-support-hub__chevron"
                size={19}
                aria-hidden="true"
              />
            </summary>
            <section
              className="patient-service-grid"
              aria-label="Evidence, appointment and access options"
            >
            <article className="patient-service-card">
              <div className="patient-service-card__heading">
                <ClipboardCheck size={20} aria-hidden="true" />
                <div>
                  <span className="eyebrow">Optional evidence</span>
                  <h2>Evidence and medication check</h2>
                </div>
              </div>
              <p>
                The care team requested one minimum useful signal. You may
                decline it without losing your place or record a short
                medication check separately.
              </p>

              <dl className="patient-service-card__status">
                <div>
                  <dt>Evidence gate</dt>
                  <dd>
                    {evidenceGate.status === "demo-approved"
                      ? "Approved for this synthetic non-emergency request"
                      : evidenceGate.status === "blocked"
                        ? "Paused"
                        : "Not assessed"}
                  </dd>
                </div>
                <div>
                  <dt>Requested signal</dt>
                  <dd>{evidenceStatusLabel}</dd>
                </div>
              </dl>

              {evidenceStatus === "requested" && !isCaseComplete && (
                <form
                  className="patient-service-form"
                  onSubmit={(event) => void declineRequestedEvidence(event)}
                >
                  <label>
                    If you do not want to complete this check
                    <select name="declineReason" defaultValue="not-comfortable">
                      {(
                        Object.entries(EVIDENCE_DECLINE_LABELS) as [
                          EvidenceDeclineReason,
                          string,
                        ][]
                      ).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="submit"
                    className="button button--secondary"
                    disabled={caseControlsDisabled}
                  >
                    Decline requested check
                  </button>
                </form>
              )}

              {evidenceStatus === "declined" && evidenceDecline.reason && (
                <div className="patient-service-card__confirmation" role="status">
                  <strong>Evidence choice saved</strong>
                  <span>
                    {EVIDENCE_DECLINE_LABELS[evidenceDecline.reason]}
                    {evidenceDecline.declinedAt
                      ? ` · ${formatObservationTime(evidenceDecline.declinedAt)}`
                      : ""}
                  </span>
                </div>
              )}

              {evidenceStatus === "received" && evidenceObservation && (
                <div className="patient-service-card__confirmation" role="status">
                  <strong>Compact observation stored</strong>
                  <span>
                    {evidenceObservation.kind.replace("-", " ")} · no image,
                    video or landmark data retained
                  </span>
                </div>
              )}

              {!isCaseComplete && (
                <form
                  key={medicationCheck.recordedAt ?? "new-medication-check"}
                  className="patient-service-form patient-service-form--split"
                  onSubmit={(event) => void saveMedicationCheck(event)}
                >
                  <label>
                    Medication use
                    <select
                      name="adherence"
                      defaultValue={medicationCheck.adherence ?? "as-planned"}
                    >
                      {(
                        Object.entries(MEDICATION_ADHERENCE_LABELS) as [
                          MedicationAdherence,
                          string,
                        ][]
                      ).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Medication concern
                    <select
                      name="concern"
                      defaultValue={
                        medicationCheck.concern ?? "none-reported"
                      }
                    >
                      {(
                        Object.entries(MEDICATION_CONCERN_LABELS) as [
                          MedicationConcern,
                          string,
                        ][]
                      ).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="submit"
                    className="button button--primary"
                    disabled={caseControlsDisabled}
                  >
                    {medicationCheck.status === "recorded"
                      ? "Update medication check"
                      : "Save medication check"}
                  </button>
                </form>
              )}
              <small className="patient-service-card__boundary">
                This records what you report. It does not change medication,
                treatment or clinical urgency.
              </small>
            </article>

            <article className="patient-service-card">
              <div className="patient-service-card__heading">
                <Clock3 size={20} aria-hidden="true" />
                <div>
                  <span className="eyebrow">Appointment support</span>
                  <h2>Request a callback or another time</h2>
                </div>
              </div>
              <p>
                Record what you need without leaving the waiting room. The
                responsible team must still confirm any callback or new slot.
              </p>

              {contactRequest.status !== "none" && contactRequest.kind && (
                <div className="patient-service-card__confirmation" role="status">
                  <strong>
                    {contactRequest.status === "acknowledged" &&
                    contactRequest.outcome
                      ? CONTACT_ACKNOWLEDGEMENT_LABELS[contactRequest.outcome]
                      : CONTACT_REQUEST_LABELS[contactRequest.kind]}
                  </strong>
                  <span>
                    {CONTACT_REQUEST_LABELS[contactRequest.kind]} · {" "}
                    {contactRequest.timePreference
                      ? CONTACT_TIME_LABELS[contactRequest.timePreference]
                      : "No time recorded"}
                    {contactRequest.status === "acknowledged" &&
                    contactRequest.acknowledgedAt
                      ? ` · acknowledged ${formatObservationTime(contactRequest.acknowledgedAt)}`
                      : contactRequest.requestedAt
                        ? ` · requested ${formatObservationTime(contactRequest.requestedAt)}`
                        : ""}
                  </span>
                </div>
              )}

              {!isCaseComplete && (
                <form
                  key={contactRequest.requestedAt ?? "new-contact-request"}
                  className="patient-service-form patient-service-form--split"
                  onSubmit={(event) => void saveContactRequest(event)}
                >
                  <label>
                    Request
                    <select
                      name="requestKind"
                      defaultValue={contactRequest.kind ?? "callback"}
                    >
                      <option value="callback">Callback</option>
                      <option value="reschedule">Another appointment time</option>
                    </select>
                  </label>
                  <label>
                    Preferred time
                    <select
                      name="timePreference"
                      defaultValue={
                        contactRequest.timePreference ?? "no-preference"
                      }
                    >
                      {(
                        Object.entries(CONTACT_TIME_LABELS) as [
                          ContactTimePreference,
                          string,
                        ][]
                      ).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="submit"
                    className="button button--primary"
                    disabled={caseControlsDisabled}
                  >
                    {contactRequest.status === "none"
                      ? "Save request"
                      : "Update request"}
                  </button>
                </form>
              )}
              <small className="patient-service-card__boundary">
                Demonstrator boundary: no telephone call is placed and no clinic
                booking is changed by this request.
              </small>
            </article>

            <article className="patient-service-card">
              <div className="patient-service-card__heading">
                <UserRound size={20} aria-hidden="true" />
                <div>
                  <span className="eyebrow">Access preferences</span>
                  <h2>Communication and access preferences</h2>
                </div>
              </div>
              <p>
                Tell the team how this journey needs to work for you. These
                preferences enter the same durable case as the online request.
              </p>

              {!isCaseComplete && (
                <form
                  key={accessPreferences.updatedAt ?? "new-access-preferences"}
                  className="patient-service-form patient-service-form--split"
                  onSubmit={(event) => void saveAccessPreferences(event)}
                >
                  <label>
                    Completion support
                    <select
                      name="supportMode"
                      defaultValue={
                        accessPreferences.supportMode ?? "independent"
                      }
                    >
                      {(
                        Object.entries(SUPPORT_MODE_LABELS) as [
                          SupportModePreference,
                          string,
                        ][]
                      ).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Interpreter
                    <select
                      name="interpreterRequest"
                      defaultValue={
                        accessPreferences.interpreterRequest ?? "none"
                      }
                    >
                      <option value="none">Not requested</option>
                      <option value="requested">Interpreter requested</option>
                    </select>
                  </label>
                  <label>
                    Display format
                    <select
                      name="accessibleFormatRequest"
                      defaultValue={
                        accessPreferences.accessibleFormatRequest ?? "standard"
                      }
                    >
                      {(
                        Object.entries(ACCESSIBLE_FORMAT_LABELS) as [
                          AccessibleFormatRequest,
                          string,
                        ][]
                      ).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Preferred verification channel
                    <select
                      name="verificationChannelPreference"
                      defaultValue={
                        accessPreferences.verificationChannelPreference ??
                        "email"
                      }
                    >
                      <option value="email">Email</option>
                      <option value="phone">Telephone</option>
                      <option value="sms">SMS</option>
                    </select>
                  </label>
                  <button
                    type="submit"
                    className="button button--primary"
                    disabled={caseControlsDisabled}
                  >
                    {accessPreferences.status === "recorded"
                      ? "Update access preferences"
                      : "Save access preferences"}
                  </button>
                </form>
              )}

              {accessPreferences.status === "recorded" && (
                <div className="patient-service-card__confirmation" role="status">
                  <strong>Access preferences saved</strong>
                  <span>
                    {accessPreferences.accessibleFormatRequest
                      ? ACCESSIBLE_FORMAT_LABELS[
                          accessPreferences.accessibleFormatRequest
                        ]
                      : "Standard display"}
                    {accessPreferences.interpreterRequest === "requested"
                      ? " · interpreter requested"
                      : ""}
                  </span>
                </div>
              )}
              <small className="patient-service-card__boundary">
                Requests are visible to the clinician. This demonstrator does
                not book an interpreter, authenticate a carer or send telephone
                or SMS verification.
              </small>
            </article>
            </section>
          </details>

          <section className="patient-hero">
            <div className="patient-hero__copy">
              <div className="context-row">
                <span className="context-avatar" aria-hidden="true">M</span>
                <span>Week 8 of Maya’s care plan</span>
                <span className="context-separator" aria-hidden="true" />
                <span>Synthetic GLP-1 support scenario</span>
              </div>
              <span className="eyebrow">Your requested check</span>
              <h2>
                Your weight is changing.
                <br />
                Let’s check what the scale can’t see.
              </h2>
              <p>
                A short camera-guided movement check can show whether everyday
                function is keeping pace with your treatment journey.
              </p>

              {metrics ? (
                <div className="hero-result-pill">
                  <CheckCircle2 size={18} aria-hidden="true" />
                  Movement check complete
                </div>
              ) : (
                <div className="hero-task-note">
                  <Clock3 size={17} aria-hidden="true" />
                  <span>
                    <strong>About two minutes including setup</strong>
                    {waitingRoomStatus === "booked"
                      ? "Check in before starting this requested check."
                      : "Use the primary action in your waiting-room card to begin."}
                  </span>
                </div>
              )}
            </div>

            <div className="signal-card" aria-label="Treatment progress summary">
              <div className="signal-card__header">
                <div>
                <span className="eyebrow">Treatment trajectory</span>
                <h2>Progress needs context</h2>
                </div>
                <span className="signal-card__week">W8</span>
              </div>

              <div className="weight-summary">
                <div>
                  <strong>−6.7 kg</strong>
                  <span>since starting</span>
                </div>
                <div className="weight-summary__status">
                  <Sparkles size={15} aria-hidden="true" />
                  Change detected
                </div>
              </div>

              <div
                className="mini-chart"
                role="img"
                aria-label="Weight changed from 92.4 to 86.3 kilograms over seven weeks, then to 85.7 kilograms in synthetic week eight"
              >
                {SYNTHETIC_JOURNEY.map((point) => (
                  <div
                    className="mini-chart__column"
                    key={point.week}
                    aria-hidden="true"
                  >
                    <span
                      className="mini-chart__bar"
                      style={{ height: `${point.chartHeight}%` }}
                      title={`Synthetic week ${point.week}: ${point.weightKg} kg`}
                    />
                    <small>W{point.week}</small>
                  </div>
                ))}
              </div>

              <div className="signal-card__comparison">
                <div>
                  <span>Weight</span>
                  <strong>85.7 kg</strong>
                  <small>Synthetic week 8</small>
                </div>
                <div>
                  <span>Function</span>
                  <strong>
                    {metrics ? `${metrics.validRepetitions} stands` : "Not checked"}
                  </strong>
                  <small>{metrics ? "Baseline: 14" : "Baseline: 14 stands"}</small>
                </div>
              </div>
            </div>
          </section>

          <section className="decision-section" aria-labelledby="journey-heading">
            <div
              className="journey-panel"
              data-record-kind="synthetic_demo"
            >
              <div className="journey-panel__heading">
                <div>
                  <span className="eyebrow">Eight-week journey</span>
                  <h2 id="journey-heading">Signals across the programme</h2>
                  <p>
                    Adherence is considered alongside Maya’s own baseline, not a
                    population score.
                  </p>
                </div>
                <span className="synthetic-label">Synthetic journey</span>
              </div>

              <details className="journey-details">
                <summary>View the eight-week history</summary>
                <ol
                  className="journey-grid"
                  aria-label="Synthetic eight-week GLP-1 journey"
                >
                  {SYNTHETIC_JOURNEY.map((point) => (
                    <li
                      key={point.week}
                      className={`journey-week journey-week--${point.adherence}`}
                      data-source={point.provenance.source}
                    >
                      <div className="journey-week__topline">
                        <span>Week {point.week}</span>
                        <span
                          className={`adherence-chip adherence-chip--${point.adherence}`}
                        >
                          {point.adherenceLabel}
                        </span>
                      </div>
                      <strong>{point.weightKg.toFixed(1)} kg</strong>
                      <small>{point.baselineSignal}</small>
                    </li>
                  ))}
                </ol>

                <div className="baseline-callout">
                  <Activity size={18} aria-hidden="true" />
                  <p>
                    <strong>Personal baseline: 14 stands.</strong> Week 8 function
                    is unknown, so a fixed care rule recommends one low-burden
                    check.
                  </p>
                </div>
              </details>
            </div>

            <aside className="next-signal-panel" aria-labelledby="next-signal-heading">
              <div className="next-signal-panel__heading">
                <div>
                  <span className="eyebrow">Requested by your care team</span>
                  <h2 id="next-signal-heading">Your requested check</h2>
                </div>
                <span className="requested-check__status">
                  {selectedSignalComplete ? "Received" : "Due"}
                </span>
              </div>

              <div className="requested-check">
                <CheckCircle2 size={21} aria-hidden="true" />
                <div>
                  <strong>{selectedSignalOption.label}</strong>
                  <p>{selectedSignalOption.description}</p>
                  <small>
                    {selectedSignal === "functional"
                      ? "About two minutes including setup"
                      : "Complete only the check shown here"}
                  </small>
                </div>
              </div>

              <details className="requested-check__details">
                <summary>Why was this check requested?</summary>
                <div className="signal-rationale">
                  <strong>Why this check</strong>
                  <p>{selectedSignalOption.reason}</p>
                  <strong>What remains unknown</strong>
                  <ul>
                    {selectedSignalOption.unknowns.map((unknown) => (
                      <li key={unknown}>{unknown}</li>
                    ))}
                  </ul>
                </div>
              </details>
              <p className="next-signal-panel__boundary">
                Your care team requested this check. It supports their review; it
                does not make a clinical decision.
              </p>
            </aside>
          </section>

          {showFunctionalCheck && (
            <section
              ref={functionalStageRef}
              className="feature-stage feature-stage--camera"
              tabIndex={-1}
            >
              <FunctionalCameraCheck
                baselineRepetitions={14}
                onComplete={handleFunctionalComplete}
                onCancel={cancelFunctionalCheck}
                onSafetyStop={handleSafetyStop}
              />
            </section>
          )}

          {safetyException && !showFunctionalCheck && (
            <section className="patient-safety-notice" aria-live="polite">
              <ShieldCheck size={22} aria-hidden="true" />
              <div>
                <span className="eyebrow">Check stopped safely</span>
                <h2>No movement result was saved.</h2>
                <p>
                  A safety follow-up has been placed in the synthetic clinician
                  queue. Do not repeat the movement check until the symptom has
                  been reviewed.
                </p>
              </div>
              <button
                className="button button--secondary"
                onClick={() => setView("clinician")}
              >
                View safety card
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </section>
          )}

          {approvedMessage && !safetyException && (
            <section className="care-loop-card" aria-labelledby="care-loop-heading">
              <div className="care-loop-card__heading">
                <div className="patient-message-card__icon">
                  <MessageSquareText size={22} aria-hidden="true" />
                </div>
                <div>
                  <span className="eyebrow">Clinician-approved follow-up</span>
                  <h2 id="care-loop-heading">Your care team has reviewed the check</h2>
                  <p>
                    This is a synthetic message exchange for the prototype. No
                    message has been sent to a real patient or clinical system.
                  </p>
                </div>
                <span className="synthetic-label">Demo message</span>
              </div>

              <blockquote>{approvedMessage.text}</blockquote>
              <small className="care-loop-card__approval">
                Clinician approved · {formatObservationTime(approvedMessage.approvedAt)}
              </small>

              {patientResponse.status === "none" &&
                !showBarrierForm &&
                !isCaseComplete && (
                <div className="care-loop-actions">
                  <button
                    type="button"
                    className="button button--primary"
                    onClick={acknowledgePatientMessage}
                  >
                    <Check size={17} aria-hidden="true" />
                    I understand this
                  </button>
                  <button
                    type="button"
                    className="button button--secondary"
                    onClick={() => setShowBarrierForm(true)}
                  >
                    I need another time
                  </button>
                </div>
              )}

              {showBarrierForm &&
                patientResponse.status === "none" &&
                !isCaseComplete && (
                <form
                  className="barrier-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    reportPatientBarrier();
                  }}
                >
                  <fieldset>
                    <legend>What is getting in the way?</legend>
                    <div className="barrier-options">
                      {(Object.entries(BARRIER_LABELS) as Array<[BarrierId, string]>).map(
                        ([value, label]) => (
                          <label key={value}>
                            <input
                              type="radio"
                              name="patient-barrier"
                              value={value}
                              checked={barrierChoice === value}
                              onChange={() => setBarrierChoice(value)}
                            />
                            <span>{label}</span>
                          </label>
                        ),
                      )}
                    </div>
                  </fieldset>
                  <label className="later-check-in-label" htmlFor="later-check-in">
                    Choose a later check-in
                    <select
                      id="later-check-in"
                      value={laterCheckIn}
                      onChange={(event) =>
                        setLaterCheckIn(event.target.value as LaterCheckInId)
                      }
                    >
                      {(Object.entries(LATER_CHECK_IN_LABELS) as Array<
                        [LaterCheckInId, string]
                      >).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="care-loop-actions">
                    <button type="submit" className="button button--primary">
                      Send barrier and request
                    </button>
                    <button
                      type="button"
                      className="button button--secondary"
                      onClick={() => setShowBarrierForm(false)}
                    >
                      Back
                    </button>
                  </div>
                </form>
              )}

              {patientResponse.status === "acknowledged" && (
                <div className="patient-loop-status" role="status">
                  <CheckCircle2 size={19} aria-hidden="true" />
                  <div>
                    <strong>Response acknowledged</strong>
                    <p>
                      The synthetic clinician queue now shows your response and
                      remains open until a clinician closes it.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="button button--secondary"
                    onClick={() => setView("clinician")}
                  >
                    View clinician update
                  </button>
                </div>
              )}

              {patientResponse.status === "barrier-reported" && (
                <div className="patient-loop-status patient-loop-status--barrier" role="status">
                  <Clock3 size={19} aria-hidden="true" />
                  <div>
                    <strong>Barrier sent to the synthetic care team</strong>
                    <p>
                      {BARRIER_LABELS[patientResponse.barrier]}. Requested check-in: {" "}
                      {LATER_CHECK_IN_LABELS[patientResponse.laterCheckIn]}.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="button button--secondary"
                    onClick={() => setView("clinician")}
                  >
                    View clinician queue
                  </button>
                </div>
              )}

              {isCaseComplete && (
                <div className="patient-loop-status" role="status">
                  <CheckCircle2 size={19} aria-hidden="true" />
                  <div>
                    <strong>Demo review closed by the synthetic care team</strong>
                    <p>The clinical urgency label and evidence remain unchanged.</p>
                  </div>
                </div>
              )}
            </section>
          )}

          {metrics && (
            <section
              ref={resultsSectionRef}
              className="results-section"
              aria-labelledby="result-heading"
              tabIndex={-1}
            >
              <div className="section-heading">
                <div>
                  <span className="eyebrow">Camera-estimated movement</span>
                  <h2 id="result-heading">Today’s functional check</h2>
                </div>
                <span className={`source-pill source-pill--${metrics.source}`}>
                  {metrics.source === "camera" ? "Live camera" : "Synthetic demo"}
                </span>
              </div>

              <div className="metric-grid">
                <article>
                  <span>Valid stands</span>
                  <strong>{metrics.validRepetitions}</strong>
                  <small>Personal baseline 14</small>
                </article>
                <article>
                  <span>Median rise</span>
                  <strong>{metrics.medianStandTimeSeconds.toFixed(1)}s</strong>
                  <small>Observable movement timing</small>
                </article>
                <article>
                  <span>Pace change</span>
                  <strong>
                    {metrics.paceChangePercent > 0 ? "+" : ""}
                    {Math.round(metrics.paceChangePercent)}%
                  </strong>
                  <small>First half vs second half</small>
                </article>
                <article>
                  <span>Capture quality</span>
                  <strong>
                    {metrics.source === "camera"
                      ? formatConfidence(metrics.captureConfidence)
                      : "Simulated"}
                  </strong>
                  <small>
                    {metrics.source === "camera"
                      ? `${metrics.partialRepetitions} partial repetitions`
                      : "No person was measured"}
                  </small>
                </article>
              </div>

              {chairStandObservation && (
                <ObservationProvenanceDetails
                  provenance={chairStandObservation.provenance}
                />
              )}

              <div
                className={`patient-message-card${
                  summaryState === "unavailable"
                    ? " patient-message-card--unavailable"
                    : ""
                }`}
                aria-live="polite"
              >
                <div className="patient-message-card__icon">
                  <HeartPulse size={22} aria-hidden="true" />
                </div>
                <div>
                  <span className="eyebrow">What happens next</span>
                  <h3>
                    {summaryLoading
                      ? "Preparing a review for your care team"
                      : summary
                        ? summary.patientMessage
                        : "Synthesis unavailable — your raw measurement remains visible for review."}
                  </h3>
                  <p>
                    {summaryState === "unavailable"
                      ? "No follow-up message can be approved until a valid synthesis is available."
                      : "This is not a diagnosis. Do not change medication or exercise based on this result alone."}
                  </p>
                </div>
                <button
                  className="button button--secondary"
                  onClick={() => setView("clinician")}
                >
                  View evidence card
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </div>
            </section>
          )}

          <section className="evidence-strip" aria-labelledby="why-heading">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Why now</span>
                <h2 id="why-heading">The evidence behind this request</h2>
              </div>
              <span className="rules-chip">
                <ShieldCheck size={15} aria-hidden="true" />
                Approved care rules
              </span>
            </div>

            <div className="evidence-strip__grid">
              <article>
                <span className="evidence-number">01</span>
                <div>
                  <strong>Weight trajectory changed</strong>
                  <p>6.7 kg across seven weeks in this synthetic journey.</p>
                </div>
              </article>
              <article>
                <span className="evidence-number">02</span>
                <div>
                  <strong>Lower energy reported</strong>
                  <p>Captured in the latest weekly check-in.</p>
                </div>
              </article>
              <article>
                <span className="evidence-number">03</span>
                <div>
                  <strong>Activity pattern changed</strong>
                  <p>Two planned resistance sessions were missed.</p>
                </div>
              </article>
            </div>
          </section>

          <section className={`secondary-grid secondary-grid--${selectedSignal}`}>
            {selectedSignal === "self-report" && (
            <article className="device-card face-card">
              <div className="device-card__icon face-card__icon">
                <ScanFace size={24} aria-hidden="true" />
              </div>
              <div>
                <span className="eyebrow">Optional patient context</span>
                <h2>Add a face check-in</h2>
                <p>
                  Tell us how you feel, then optionally check three observable
                  facial movements. You correct and confirm the result; the
                  camera does not decide your emotion.
                </p>
                {faceCheckIn ? (
                  <>
                    <div className="confirmed-reading confirmed-reading--face">
                      <Check size={16} aria-hidden="true" />
                      <span className="confirmed-reading__copy">
                        <strong>
                          Feeling: {FEELING_LABELS[faceCheckIn.selfReportedFeeling]}
                        </strong>
                        {describeFaceMovements(faceCheckIn)} ·{" "}
                        {describeFaceSource(faceCheckIn)}
                      </span>
                      <button
                        className="text-button"
                        onClick={() => setShowFaceCheckIn(true)}
                      >
                        Replace
                      </button>
                    </div>
                    {faceObservation && (
                      <ObservationProvenanceDetails
                        provenance={faceObservation.provenance}
                      />
                    )}
                  </>
                ) : (
                  <button
                    className="button button--secondary"
                    onClick={() => setShowFaceCheckIn(true)}
                  >
                    Start optional check-in
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                )}
              </div>
            </article>
            )}

            {selectedSignal === "home-reading" && (
            <article className="device-card">
              <div className="device-card__icon">
                <ScanLine size={24} aria-hidden="true" />
              </div>
              <div>
                <span className="eyebrow">One less form</span>
                <h2>Scan a home monitor display</h2>
                <p>
                  Capture a validated device reading, check the transcription and
                  send the confirmed values with clear provenance.
                </p>
                {deviceReading ? (
                  <>
                    <div className="confirmed-reading">
                      <Check size={16} aria-hidden="true" />
                      <span className="confirmed-reading__copy">
                        <strong>{describeDeviceReading(deviceReading)}</strong>
                        {describeDeviceSource(deviceReading)}
                        {deviceReading.source === "device_reading_via_ocr"
                          ? ` · ${formatConfidence(deviceReading.confidence)} capture confidence`
                          : ""}
                      </span>
                      <button
                        className="text-button"
                        onClick={() => setShowDeviceCapture(true)}
                      >
                        Replace
                      </button>
                    </div>
                    {deviceObservation && (
                      <ObservationProvenanceDetails
                        provenance={deviceObservation.provenance}
                      />
                    )}
                  </>
                ) : (
                  <button
                    className="button button--secondary"
                    onClick={() => setShowDeviceCapture(true)}
                  >
                    Add device reading
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                )}
              </div>
            </article>
            )}

            <article className="privacy-card">
              <div className="privacy-card__top">
                <LockKeyhole size={22} aria-hidden="true" />
                <span>Private by design</span>
              </div>
              <h2>Your video stays on this device.</h2>
              <p>
                OpenWait processes body and face landmarks locally. It saves no face
                image, embedding or identity template. Only structured movement
                metrics and patient-confirmed context enter this prototype case.
              </p>
              <div className="privacy-card__flow" aria-label="Privacy data flow">
                <span>Camera</span>
                <ArrowRight size={14} aria-hidden="true" />
                <span>Local landmarks</span>
                <ArrowRight size={14} aria-hidden="true" />
                <span>Confirmed context</span>
              </div>
            </article>
          </section>

        </main>
      ) : (
        <main id="main-content" className="clinician-page" tabIndex={-1}>
          <section className="clinician-heading">
            <div>
              <span className="eyebrow">Current queue state</span>
              <h1>{clinicianHeadline}</h1>
              <p>{clinicianDescription}</p>
            </div>
            <div className="queue-summary" aria-label="Review queue summary">
              <div>
                <strong>{needsClinicianAttention ? "1" : "0"}</strong>
                <span>Needs action</span>
              </div>
              <div>
                <strong>
                  {waitingRoomStatus === "checked-in" || waitingRoomStatus === "delayed"
                    ? "1"
                    : "0"}
                </strong>
                <span>Waiting now</span>
              </div>
              <div>
                <strong>{waitingRoomStatus === "clinician-ready" ? "1" : "0"}</strong>
                <span>In review</span>
              </div>
            </div>
          </section>

          <div className="synthetic-boundary" role="note">
            <ShieldCheck size={18} aria-hidden="true" />
            <div>
              <strong>Synthetic scenario boundary</strong>
              <p>
                Maya, all times and all pre-filled record values are fictional.
              </p>
            </div>
            <button
              type="button"
              className="button button--secondary synthetic-boundary__reset"
              onClick={() => void resetSyntheticCase()}
              disabled={caseControlsDisabled}
            >
              Reset demo
            </button>
          </div>

          <section className="clinician-layout">
            <aside className="case-list" aria-label="Patient cases">
              <div className="case-list__header">
                <span>Review queue</span>
                <small>1 synthetic patient</small>
              </div>
              <div className="case-list__item is-active" aria-current="true">
                <span className="context-avatar" aria-hidden="true">M</span>
                <span>
                  <strong>Maya R.</strong>
                  <small>{clinicianCaseStatusLabel}</small>
                </span>
                <span className={`case-dot case-dot--${workflowStatus}`} />
              </div>
              <div className="case-list__empty">
                <CheckCircle2 size={17} aria-hidden="true" />
                No other exceptions
              </div>
            </aside>

            <article className="clinical-card" aria-labelledby="clinical-card-title">
              <div className="clinical-card__topline">
                <div className="clinical-patient">
                  <span
                    className="context-avatar context-avatar--large"
                    aria-hidden="true"
                  >
                    M
                  </span>
                  <div>
                    <h2 id="clinical-card-title">Maya R.</h2>
                    <p>42 years · GLP-1 week 8 · synthetic record</p>
                  </div>
                </div>
                <span
                  className={`urgency-badge urgency-badge--${urgencyBadgeTone}`}
                >
                  {urgencyBadgeLabel}
                </span>
              </div>

              <section
                ref={clinicalAccessRef}
                className="clinical-access-panel"
                aria-labelledby="clinical-waiting-room-title"
                tabIndex={-1}
              >
                <div className="clinical-access-panel__header">
                  <div>
                    <span className="eyebrow">Active waiting room</span>
                    <h3 id="clinical-waiting-room-title">
                      Access, continuity and evidence status
                    </h3>
                  </div>
                  <span
                    className={`waiting-room__status-chip${
                      waitingRoomStatus === "delayed"
                        ? " waiting-room__status-chip--delay"
                        : waitingRoomStatus === "clinician-ready" ||
                            isCaseComplete
                          ? " waiting-room__status-chip--ready"
                          : ""
                    }`}
                  >
                    {waitingRoomOperationalStatus}
                  </span>
                </div>

                {evidenceStatus === "declined" && evidenceDecline.reason && (
                  <div className="clinical-human-review">
                    <ClipboardCheck size={19} aria-hidden="true" />
                    <div>
                      <strong>Patient declined the requested evidence</strong>
                      <p>{EVIDENCE_DECLINE_LABELS[evidenceDecline.reason]}</p>
                      <small>
                        Continue through a suitable human route · do not treat
                        this as a clinical urgency decision
                      </small>
                    </div>
                  </div>
                )}

                {contactRequest.status !== "none" && contactRequest.kind && (
                  <div
                    className={`clinical-human-review clinical-contact-request${
                      contactRequest.status === "acknowledged"
                        ? " clinical-contact-request--acknowledged"
                        : ""
                    }`}
                  >
                    <Clock3 size={19} aria-hidden="true" />
                    <div>
                      <strong>
                        {contactRequest.status === "acknowledged" &&
                        contactRequest.outcome
                          ? CONTACT_ACKNOWLEDGEMENT_LABELS[
                              contactRequest.outcome
                            ]
                          : CONTACT_REQUEST_LABELS[contactRequest.kind]}
                      </strong>
                      <p>
                        {CONTACT_REQUEST_LABELS[contactRequest.kind]} · {" "}
                        {contactRequest.timePreference
                          ? CONTACT_TIME_LABELS[contactRequest.timePreference]
                          : "No time preference"}
                        {contactRequest.requestedAt
                          ? ` · requested ${formatObservationTime(contactRequest.requestedAt)}`
                          : ""}
                      </p>
                      {contactRequest.status === "requested" && (
                        <div className="clinical-contact-request__actions">
                          {(
                            Object.entries(
                              CONTACT_ACKNOWLEDGEMENT_LABELS,
                            ) as [
                              ContactRequestAcknowledgementOutcome,
                              string,
                            ][]
                          ).map(([outcome, label]) => (
                            <button
                              key={outcome}
                              type="button"
                              className="button button--secondary"
                              onClick={() =>
                                void acknowledgeContactRequest(outcome)
                              }
                              disabled={caseControlsDisabled}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      )}
                      <small>
                        {contactRequest.status === "acknowledged" &&
                        contactRequest.acknowledgedAt
                          ? `Acknowledged ${formatObservationTime(contactRequest.acknowledgedAt)} · `
                          : ""}
                        Records ownership or disposition only · no call is placed
                        and no booking is changed
                      </small>
                    </div>
                  </div>
                )}

                {humanReviewRequest.status !== "none" && (
                  <div className="clinical-human-review">
                    <MessageSquareText size={19} aria-hidden="true" />
                    <div>
                      <strong>
                        {humanReviewRequest.status === "requested"
                          ? "Patient requested human review"
                          : humanReviewRequest.status === "resolved"
                            ? "Human-review request resolved"
                            : "Human-review request acknowledged"}
                      </strong>
                      <p>
                        {HUMAN_REVIEW_REASON_LABELS[humanReviewRequest.reason]} · {" "}
                        requested {formatObservationTime(humanReviewRequest.requestedAt)}.
                      </p>
                      <small>
                        Administrative request only · no clinical urgency assigned
                      </small>
                    </div>
                  </div>
                )}

                {!isCaseComplete && (
                  <div className="clinical-assignment-control">
                    <div>
                      <strong>Assign this synthetic case</strong>
                      <small>
                        Local demonstrator assignment only; no workforce roster
                        or eMed routing service is connected.
                      </small>
                    </div>
                    {(
                      Object.entries(CLINICIAN_ASSIGNEE_LABELS) as [
                        SyntheticClinicianAssignee,
                        string,
                      ][]
                    ).map(([assignee, label]) => (
                      <button
                        key={assignee}
                        type="button"
                        className="button button--secondary"
                        aria-pressed={clinicianAssignment.assignee === assignee}
                        onClick={() => void assignSyntheticClinician(assignee)}
                        disabled={caseControlsDisabled}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}

                <div className="clinical-waiting-controls">
                  {isCaseComplete ? (
                    <span className="approved-chip">
                      <CheckCircle2 size={17} aria-hidden="true" />
                      Waiting-room journey complete
                    </span>
                  ) : waitingRoomStatus === "clinician-ready" ? (
                    <>
                      <span className="approved-chip">
                        <UserRound size={17} aria-hidden="true" />
                        Clinician review started
                      </span>
                      {humanReviewRequest.status === "requested" ? (
                        <button
                          type="button"
                          className="button button--primary"
                          onClick={() => void startClinicianReview()}
                          disabled={caseControlsDisabled}
                        >
                          <Check size={17} aria-hidden="true" />
                          Acknowledge request
                        </button>
                      ) : humanReviewRequest.status === "acknowledged" &&
                        !metrics &&
                        !deviceReading &&
                        !safetyException ? (
                        <>
                          <span className="clinical-access-panel__waiting-copy">
                            This closes the synthetic waiting-room review only;
                            no contact outcome is stored.
                          </span>
                          <button
                            type="button"
                            className="button button--primary"
                            onClick={() => void completeWaitingRoom()}
                            disabled={caseControlsDisabled}
                          >
                            <CheckCircle2 size={17} aria-hidden="true" />
                            Close waiting-room demo
                          </button>
                        </>
                      ) : null}
                    </>
                  ) : (
                    <>
                      {waitingRoomStatus === "checked-in" && (
                        <button
                          type="button"
                          className="button button--secondary"
                          onClick={() => void sendWaitingRoomDelay()}
                          disabled={caseControlsDisabled}
                        >
                          <Clock3 size={17} aria-hidden="true" />
                          Send 10-minute delay
                        </button>
                      )}
                      {(waitingRoomStatus === "checked-in" ||
                        waitingRoomStatus === "delayed" ||
                        humanReviewRequest.status === "requested") && (
                        <button
                          type="button"
                          className="button button--primary"
                          onClick={() => void startClinicianReview()}
                          disabled={caseControlsDisabled}
                        >
                          <UserRound size={17} aria-hidden="true" />
                          {humanReviewRequest.status === "requested" &&
                          waitingRoomStatus === "booked"
                            ? "Start patient contact"
                            : "Start review"}
                        </button>
                      )}
                      {waitingRoomStatus === "booked" &&
                        humanReviewRequest.status === "none" && (
                          <span className="clinical-access-panel__waiting-copy">
                            Waiting for patient check-in or a human-review request.
                          </span>
                        )}
                    </>
                  )}
                </div>

                <details className="clinical-case-details">
                  <summary>
                    <span>
                      <strong>Case details</strong>
                      <small>
                        Continuity, contact, evidence, medication and access
                      </small>
                    </span>
                    <span>9 fields</span>
                    <ChevronRight size={18} aria-hidden="true" />
                  </summary>
                  <dl className="clinical-access-grid">
                    <div className="clinical-access-item">
                      <dt>Continuity preference</dt>
                      <dd>{continuityLabel}</dd>
                      <small>
                        {clinicianAssignment.assignee
                          ? "Compared with the saved synthetic assignment"
                          : "Preference only; not yet assigned"}
                      </small>
                    </div>
                    <div className="clinical-access-item">
                      <dt>Synthetic clinician assignment</dt>
                      <dd>{assignedClinicianLabel}</dd>
                      <small>
                        {clinicianAssignment.assignedAt
                          ? `Assigned ${formatObservationTime(clinicianAssignment.assignedAt)}`
                          : "No live workforce or capability matching"}
                      </small>
                    </div>
                    <div className="clinical-access-item">
                      <dt>Contact route</dt>
                      <dd>{contactMode === "video" ? "Video" : "Phone"}</dd>
                      <small>
                        {checkedInAt
                          ? `Checked in ${formatObservationTime(checkedInAt)}`
                          : "Not checked in"}
                      </small>
                    </div>
                    <div className="clinical-access-item">
                      <dt>Requested evidence</dt>
                      <dd>{selectedSignalOption.label}</dd>
                      <small>{evidenceStatusLabel}</small>
                    </div>
                    <div className="clinical-access-item">
                      <dt>Evidence safety gate</dt>
                      <dd>
                        {evidenceGate.status === "demo-approved"
                          ? "Demo approved"
                          : evidenceGate.status === "blocked"
                            ? "Blocked"
                            : "Not assessed"}
                      </dd>
                      <small>
                        {evidenceGate.approvedAt
                          ? formatObservationTime(evidenceGate.approvedAt)
                          : "Evidence receipt is disabled"}
                      </small>
                    </div>
                    <div className="clinical-access-item">
                      <dt>Medication check</dt>
                      <dd>
                        {medicationCheck.adherence
                          ? MEDICATION_ADHERENCE_LABELS[
                              medicationCheck.adherence
                            ]
                          : "Not recorded"}
                      </dd>
                      <small>
                        {medicationCheck.concern
                          ? MEDICATION_CONCERN_LABELS[medicationCheck.concern]
                          : "No patient-reported medication context"}
                      </small>
                    </div>
                    <div className="clinical-access-item">
                      <dt>Appointment support</dt>
                      <dd>
                        {contactRequest.status === "acknowledged" &&
                        contactRequest.outcome
                          ? CONTACT_ACKNOWLEDGEMENT_LABELS[
                              contactRequest.outcome
                            ]
                          : contactRequest.kind
                            ? CONTACT_REQUEST_LABELS[contactRequest.kind]
                            : "No request"}
                      </dd>
                      <small>
                        {contactRequest.status === "acknowledged" &&
                        contactRequest.acknowledgedAt
                          ? `Acknowledged ${formatObservationTime(contactRequest.acknowledgedAt)} · service delivery not confirmed`
                          : contactRequest.timePreference
                            ? `${CONTACT_TIME_LABELS[contactRequest.timePreference]} · confirmation still required`
                            : "No callback or reschedule request"}
                      </small>
                    </div>
                    <div className="clinical-access-item">
                      <dt>Access and communication</dt>
                      <dd>
                        {accessPreferences.supportMode
                          ? SUPPORT_MODE_LABELS[accessPreferences.supportMode]
                          : "Not recorded"}
                      </dd>
                      <small>
                        {accessPreferences.interpreterRequest === "requested"
                          ? "Interpreter requested · not booked"
                          : accessPreferences.accessibleFormatRequest
                            ? ACCESSIBLE_FORMAT_LABELS[
                                accessPreferences.accessibleFormatRequest
                              ]
                            : "No additional request"}
                      </small>
                    </div>
                    <div className="clinical-access-item">
                      <dt>Synthetic service window</dt>
                      <dd>
                        <ResponseWindow
                          start={responseWindowStart}
                          end={responseWindowEnd}
                        />
                      </dd>
                      <small>No numerical queue position</small>
                    </div>
                  </dl>
                </details>
              </section>

              <details className="case-activity">
                <summary>
                  Recent operational activity
                  {caseActivity.length > 0 && (
                    <span>{caseActivity.length}</span>
                  )}
                </summary>
                {caseActivityStatus === "loading" ||
                caseActivityStatus === "idle" ? (
                  <p>Loading recent activity…</p>
                ) : caseActivityStatus === "error" ? (
                  <div className="case-activity__error">
                    <p>Recent activity could not be loaded.</p>
                    <button
                      type="button"
                      className="button button--secondary"
                      onClick={() => void loadCaseActivity()}
                    >
                      Retry activity
                    </button>
                  </div>
                ) : caseActivity.length === 0 ? (
                  <p>No activity has been recorded for this demo run.</p>
                ) : (
                  <ol>
                    {caseActivity.map((item) => (
                      <li key={`${item.version}-${item.action}`}>
                        <span className="case-activity__marker" aria-hidden="true" />
                        <div>
                          <strong>{CASE_ACTIVITY_LABELS[item.action]}</strong>
                          <small>
                            {item.actorRole === "patient" ? "Patient" : "Clinician"}
                            {" · "}
                            <time dateTime={item.occurredAt}>
                              {formatObservationTime(item.occurredAt)}
                            </time>
                            {" · "}version {item.version}
                          </small>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </details>

              <section
                className="journey-measures"
                aria-labelledby="journey-measures-title"
              >
                <div className="journey-measures__header">
                  <div>
                    <span className="eyebrow">Current-case operational measures</span>
                    <h3 id="journey-measures-title">Current synthetic case</h3>
                    <p>
                      Since demo reset {formatObservationTime(
                        caseMetrics?.currentJourneyStartedAt ?? caseSnapshot.updatedAt
                      )} · updated {formatObservationTime(
                        caseMetrics?.asOf ?? caseSnapshot.updatedAt
                      )}. Timings come from durable operational events.
                    </p>
                  </div>
                  {caseMetrics && (
                    <span>
                      {caseMetrics.eventCounts.total} operational {caseMetrics.eventCounts.total === 1 ? "event" : "events"} since reset
                    </span>
                  )}
                </div>

                {caseMetricsStatus === "loading" ||
                caseMetricsStatus === "idle" ? (
                  <p
                    className="journey-measures__state"
                    role="status"
                    aria-live="polite"
                  >
                    Loading operational measures…
                  </p>
                ) : caseMetricsStatus === "error" || !caseMetrics ? (
                  <div className="case-activity__error" role="alert">
                    <p>Operational measures could not be loaded.</p>
                    <button
                      type="button"
                      className="button button--secondary"
                      onClick={() => void loadCaseMetrics()}
                    >
                      Retry measures
                    </button>
                  </div>
                ) : (
                  <>
                    <dl className="journey-measures__grid">
                      <div>
                        <dt>Request to check-in</dt>
                        <dd>
                          {formatMinutesMeasure(
                            caseMetrics.measures.requestToCheckInMinutes,
                          )}
                        </dd>
                        {caseMetrics.measures.requestToCheckInMinutes.reason && (
                          <small>
                            {caseMetrics.measures.requestToCheckInMinutes.reason}
                          </small>
                        )}
                      </div>
                      <div>
                        <dt>Request to human review</dt>
                        <dd>
                          {formatMinutesMeasure(
                            caseMetrics.measures.requestToHumanReviewMinutes,
                          )}
                        </dd>
                        {caseMetrics.measures.requestToHumanReviewMinutes.reason && (
                          <small>
                            {
                              caseMetrics.measures.requestToHumanReviewMinutes
                                .reason
                            }
                          </small>
                        )}
                      </div>
                      <div>
                        <dt>Request to review start</dt>
                        <dd>
                          {formatMinutesMeasure(
                            caseMetrics.measures.requestToReviewStartMinutes,
                          )}
                        </dd>
                        {caseMetrics.measures.requestToReviewStartMinutes.reason && (
                          <small>
                            {
                              caseMetrics.measures.requestToReviewStartMinutes
                                .reason
                            }
                          </small>
                        )}
                      </div>
                      <div>
                        <dt>Review to completion</dt>
                        <dd>
                          {formatMinutesMeasure(
                            caseMetrics.measures.reviewToCompletionMinutes,
                          )}
                        </dd>
                        {caseMetrics.measures.reviewToCompletionMinutes.reason && (
                          <small>
                            {
                              caseMetrics.measures.reviewToCompletionMinutes
                                .reason
                            }
                          </small>
                        )}
                      </div>
                      <div>
                        <dt>Declared delay</dt>
                        <dd>
                          {formatMinutesMeasure(
                            caseMetrics.measures.declaredDelayMinutes,
                          )}
                        </dd>
                        {caseMetrics.measures.declaredDelayMinutes.reason && (
                          <small>
                            {caseMetrics.measures.declaredDelayMinutes.reason}
                          </small>
                        )}
                      </div>
                      <div>
                        <dt>Continuity fulfilled</dt>
                        <dd>
                          {formatBooleanMeasure(
                            caseMetrics.measures.continuityAssignmentAchieved,
                          )}
                        </dd>
                        {caseMetrics.measures.continuityAssignmentAchieved.reason && (
                          <small>
                            {
                              caseMetrics.measures.continuityAssignmentAchieved
                                .reason
                            }
                          </small>
                        )}
                      </div>
                    </dl>

                    <details className="journey-measures__limits">
                      <summary>Measures that are not modelled in this case</summary>
                      <ul>
                        <li>
                          <strong>Triage and clinical-action timing:</strong>{" "}
                          {caseMetrics.measures.requestToTriageMinutes.reason}{" "}
                          {caseMetrics.measures.triageToClinicalActionMinutes.reason}
                        </li>
                        <li>
                          <strong>Appointments, repeat contact and routing:</strong>{" "}
                          {caseMetrics.measures.delayAfterBookedAppointmentMinutes.reason}{" "}
                          {caseMetrics.measures.repeatContactWithin7Days.reason}{" "}
                          {caseMetrics.measures.routingAccuracy.reason}{" "}
                          {caseMetrics.measures.missedAppointment.reason}
                        </li>
                        <li>
                          <strong>Safety and workload:</strong>{" "}
                          {caseMetrics.measures.safetyIncident.reason}{" "}
                          {caseMetrics.measures.staffWorkload.reason}
                        </li>
                        <li>
                          <strong>Equality outcomes:</strong>{" "}
                          {caseMetrics.measures.outcomesByAccessChannel.reason}{" "}
                          {caseMetrics.measures.outcomesByAge.reason}{" "}
                          {caseMetrics.measures.outcomesByDisability.reason}{" "}
                          {caseMetrics.measures.outcomesByLanguage.reason}{" "}
                          {caseMetrics.measures.outcomesByEthnicity.reason}{" "}
                          {caseMetrics.measures.outcomesByDeprivation.reason}
                        </li>
                      </ul>
                    </details>
                    <p className="journey-measures__boundary">
                      Single-case operational view only. It is not a population,
                      equality, safety or workload dashboard.
                    </p>
                  </>
                )}
              </section>

              {faceCheckIn && !metrics && (
                <div className="clinical-face-context" aria-label="Confirmed patient context">
                  <ScanFace size={20} aria-hidden="true" />
                  <div>
                    <strong>Optional patient-confirmed context</strong>
                    <p>
                      Patient reports feeling{" "}
                      {FEELING_LABELS[faceCheckIn.selfReportedFeeling]}. Confirmed
                      visible movements: {describeFaceMovements(faceCheckIn)}.
                      {faceCheckIn.selfReportedNote
                        ? ` Patient note: “${faceCheckIn.selfReportedNote}”`
                        : ""}
                    </p>
                    <small>
                      {describeFaceSource(faceCheckIn)} · context_only ·
                      no_emotion_inference · no_change_to_status_or_urgency
                    </small>
                  </div>
                </div>
              )}

              {safetyException && !metrics ? (
                <div className="safety-exception-card">
                  <div className="safety-exception-card__heading">
                    <div className="clinical-empty-state__icon clinical-empty-state__icon--safety">
                      <ShieldCheck size={26} aria-hidden="true" />
                    </div>
                    <div>
                      <span className="eyebrow">Safety exception · no movement metrics</span>
                      <h3>The chair-stand check was stopped safely.</h3>
                      <p>
                        The camera is off and no chair-stand result was added to
                        the record. The care team should review the reported
                        symptom before another functional check.
                      </p>
                    </div>
                  </div>
                  <div className="safety-exception-card__evidence">
                    <strong>Recorded reason</strong>
                    <p>{safetyException}</p>
                    <small>patient_safety_gate · patient_report · no_camera_result</small>
                  </div>
                  <div className="proposed-action">
                    <div>
                      <span className="eyebrow">Proposed next step</span>
                      <h4>
                        Contact the patient to review the symptom before asking
                        them to repeat the movement check.
                      </h4>
                      <p>
                        This prototype does not determine emergency severity. Use
                        the organisation’s approved escalation process.
                      </p>
                    </div>
                    {isCaseComplete ? (
                      <span className="approved-chip">
                        <CheckCircle2 size={17} aria-hidden="true" />
                        Demo review closed
                      </span>
                    ) : workflowStatus === "safety-acknowledged" ? (
                      <div className="clinical-actions">
                        <span className="approved-chip">
                          <CheckCircle2 size={17} aria-hidden="true" />
                          Follow-up acknowledged
                        </span>
                        {canCompleteWaitingRoom ? (
                          <button
                            type="button"
                            className="button button--primary"
                            onClick={() => void closeCase()}
                            disabled={caseControlsDisabled}
                          >
                            Close demo review
                          </button>
                        ) : (
                          <span className="clinical-access-panel__waiting-copy">
                            Start clinician review before closing the demo review.
                          </span>
                        )}
                      </div>
                    ) : (
                      <button
                        className="button button--primary"
                        onClick={() => setWorkflowStatus("safety-acknowledged")}
                      >
                        <Check size={17} aria-hidden="true" />
                        Acknowledge follow-up
                      </button>
                    )}
                  </div>
                </div>
              ) : deviceReading && !metrics ? (
                <div className="device-evidence-branch">
                  <div className="device-evidence-branch__heading">
                    <div className="device-card__icon">
                      <ScanLine size={24} aria-hidden="true" />
                    </div>
                    <div>
                      <span className="eyebrow">Independent home evidence</span>
                      <h3>Confirmed device reading received</h3>
                      <p>
                        This branch records and acknowledges a patient-confirmed
                        reading. It does not interpret the value or assign clinical
                        urgency.
                      </p>
                    </div>
                    <span className={`source-pill source-pill--${
                      deviceObservation?.provenance.recordKind === "synthetic_demo"
                        ? "demo"
                        : "camera"
                    }`}>
                      {deviceObservation?.provenance.recordKind === "synthetic_demo"
                        ? "Synthetic demo"
                        : "Patient confirmed"}
                    </span>
                  </div>

                  <div className="device-evidence-value">
                    <span>Confirmed reading</span>
                    <strong>{describeDeviceReading(deviceReading)}</strong>
                    <small>{describeDeviceSource(deviceReading)}</small>
                  </div>

                  {deviceObservation && (
                    <ObservationProvenanceDetails
                      provenance={deviceObservation.provenance}
                    />
                  )}

                  <div className="message-template">
                    <div className="message-template__heading">
                      <div>
                        <span className="eyebrow">Patient receipt</span>
                        <h4>Fixed, read-only receipt message</h4>
                      </div>
                      {approvedMessage?.source === "device_receipt" && (
                        <span className="approved-chip">
                          <CheckCircle2 size={16} aria-hidden="true" />
                          Approved
                        </span>
                      )}
                    </div>
                    <blockquote>{DEVICE_RECEIPT_MESSAGE}</blockquote>
                    <p>
                      fixed_server_template · no_interpretation · no_urgency_change
                    </p>
                  </div>

                  {patientResponse.status !== "none" && approvedMessage && (
                    <div
                      className={`clinician-patient-response${
                        patientResponse.status === "barrier-reported"
                          ? " clinician-patient-response--barrier"
                          : ""
                      }`}
                    >
                      <MessageSquareText size={18} aria-hidden="true" />
                      <div>
                        <strong>
                          {patientResponse.status === "acknowledged"
                            ? "Patient acknowledged the receipt"
                            : "Patient reported a barrier"}
                        </strong>
                        <p>
                          {patientResponse.status === "acknowledged"
                            ? `Response recorded ${formatObservationTime(patientResponse.respondedAt)}.`
                            : `${BARRIER_LABELS[patientResponse.barrier]}. Requested check-in: ${LATER_CHECK_IN_LABELS[patientResponse.laterCheckIn]}.`}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="proposed-action">
                    <div>
                      <span className="eyebrow">Queue workflow</span>
                      <h4>
                        {isCaseComplete
                          ? "This device-reading demo review is closed."
                          : "Approve the fixed receipt, review any patient response, then close explicitly."}
                      </h4>
                      <p>No clinical urgency is assigned from the receipt workflow.</p>
                    </div>
                    {isCaseComplete ? (
                      <span className="approved-chip">
                        <CheckCircle2 size={17} aria-hidden="true" />
                        Demo review closed
                      </span>
                    ) : approvedMessage?.source === "device_receipt" ? (
                      <div className="clinical-actions">
                        <button
                          type="button"
                          className="button button--secondary"
                          onClick={() => setView("patient")}
                        >
                          Open patient view
                        </button>
                        {canCompleteWaitingRoom ? (
                          <button
                            type="button"
                            className="button button--primary"
                            onClick={() => void closeCase()}
                            disabled={caseControlsDisabled}
                          >
                            Close demo review
                          </button>
                        ) : (
                          <span className="clinical-access-panel__waiting-copy">
                            Start clinician review before closing the demo review.
                          </span>
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="button button--primary"
                        onClick={approveDeviceReceipt}
                      >
                        <Check size={17} aria-hidden="true" />
                        Approve receipt
                      </button>
                    )}
                  </div>
                </div>
              ) : evidenceObservation ? (
                <div
                  className="clinical-persisted-evidence"
                  aria-label="Persisted compact evidence observation"
                >
                  <ClipboardCheck size={20} aria-hidden="true" />
                  <div>
                    <strong>Compact observation available</strong>
                    <p>{describeEvidenceObservation(evidenceObservation)}</p>
                    <small>
                      {evidenceObservation.kind} · structured values only · no
                      image, video or landmark data stored · detailed
                      browser-session evidence is unavailable after refresh ·
                      human review required
                    </small>
                  </div>
                </div>
              ) : !metrics ? (
                <div className="clinical-empty-state">
                  <div className="clinical-empty-state__icon">
                    {selectedSignal === "functional" ? (
                      <Camera size={26} aria-hidden="true" />
                    ) : selectedSignal === "home-reading" ? (
                      <ScanLine size={26} aria-hidden="true" />
                    ) : (
                      <MessageSquareText size={26} aria-hidden="true" />
                    )}
                  </div>
                  <h3>{clinicalEvidenceEmptyTitle}</h3>
                  <p>{clinicalEvidenceEmptyDescription}</p>
                  {evidenceStatus === "requested" &&
                    evidenceGate.status === "demo-approved" &&
                    !isCaseComplete && (
                      <button
                        className="button button--primary"
                        onClick={() => setView("patient")}
                      >
                        Open patient view
                        <ArrowRight size={16} aria-hidden="true" />
                      </button>
                    )}
                </div>
              ) : (
                <>
                  <div className="clinical-summary">
                    <span className="eyebrow">OpenAI-assisted synthesis</span>
                    <h3>
                      {summaryLoading
                        ? "Preparing the evidence card…"
                        : summary
                          ? summary.headline
                          : "Synthesis unavailable"}
                    </h3>
                    <div
                      className={`clinical-summary__mode${
                        summaryState === "unavailable" ? " is-unavailable" : ""
                      }`}
                    >
                      <Sparkles size={14} aria-hidden="true" />
                      {summaryLoading
                        ? "Synthesis in progress · raw metrics remain authoritative"
                        : summary?.mode === "ai"
                          ? "Structured with the OpenAI Responses API · clinician review required"
                          : summary
                            ? "Deterministic synthesis · clinician review required"
                            : "No generated narrative is available · raw metrics remain visible · approval locked"}
                    </div>
                  </div>

                  <div className="clinical-metrics">
                    <div>
                      <span>Weight change</span>
                      <strong>−6.7 kg</strong>
                      <small>synthetic_care_record</small>
                    </div>
                    <div>
                      <span>Chair stands</span>
                      <strong>
                        {metrics.validRepetitions}
                        <em> / 14</em>
                      </strong>
                      <small>{metrics.source === "camera" ? "camera_estimate" : "synthetic_demo"}</small>
                    </div>
                    <div>
                      <span>Median rise</span>
                      <strong>{metrics.medianStandTimeSeconds.toFixed(1)}s</strong>
                      <small>
                        {metrics.source === "camera"
                          ? "camera_estimate"
                          : "synthetic_demo"}
                      </small>
                    </div>
                    <div>
                      <span>Capture quality</span>
                      <strong>
                        {metrics.source === "camera"
                          ? formatConfidence(metrics.captureConfidence)
                          : "Simulated"}
                      </strong>
                      <small>
                        {metrics.source === "camera"
                          ? "quality_signal"
                          : "synthetic_demo"}
                      </small>
                    </div>
                  </div>

                  {chairStandObservation && (
                    <div className="clinical-provenance">
                      <ObservationProvenanceDetails
                        provenance={chairStandObservation.provenance}
                      />
                    </div>
                  )}

                  <div className="clinical-grid">
                    <section aria-labelledby="evidence-title">
                      <div className="clinical-section-title">
                        <Activity size={17} aria-hidden="true" />
                        <h4 id="evidence-title">Evidence</h4>
                      </div>
                      <ul className="evidence-list">
                        {summaryLoading ? (
                          <li>
                            <span>…</span>
                            <div>
                              Validating the narrative against the structured
                              movement metrics.
                              <small>processing · approval unavailable</small>
                            </div>
                          </li>
                        ) : summary ? (
                          summary.evidence.map((item, index) => (
                              <li key={item}>
                                <span>{index + 1}</span>
                                <div>
                                  {item}
                                  <small>
                                    {summary.mode === "ai"
                                      ? "ai_synthesis · review_required"
                                      : "deterministic_rule · review_required"}
                                  </small>
                                </div>
                              </li>
                            ))
                        ) : (
                          <>
                            <li>
                              <span>1</span>
                              <div>
                                {metrics.validRepetitions} valid chair stands in {" "}
                                {metrics.durationSeconds} seconds.
                                <small>raw_observation · no_synthesis</small>
                              </div>
                            </li>
                            <li>
                              <span>2</span>
                              <div>
                                Personal baseline: 14 valid chair stands.
                                <small>synthetic_care_record · no_synthesis</small>
                              </div>
                            </li>
                            <li>
                              <span>3</span>
                              <div>
                                Median rise {metrics.medianStandTimeSeconds.toFixed(1)} seconds; {" "}
                                {metrics.partialRepetitions} partial repetitions.
                                <small>raw_observation · no_synthesis</small>
                              </div>
                            </li>
                          </>
                        )}
                        {deviceReading && (
                          <li>
                            <span>{baseEvidenceCount + 1}</span>
                            <div>
                              Confirmed home device reading:{" "}
                              {describeDeviceReading(deviceReading)}.
                              <small>
                                {describeDeviceSource(deviceReading)} · included in
                                latest synthesis request
                              </small>
                            </div>
                          </li>
                        )}
                        {faceCheckIn && (
                          <li>
                            <span>
                              {baseEvidenceCount + (deviceReading ? 2 : 1)}
                            </span>
                            <div>
                              Patient self-report: feeling{" "}
                              {FEELING_LABELS[faceCheckIn.selfReportedFeeling]}.
                              Patient-confirmed visible movements:{" "}
                              {describeFaceMovements(faceCheckIn)}.
                              {faceCheckIn.selfReportedNote
                                ? ` Patient note: “${faceCheckIn.selfReportedNote}”`
                                : ""}
                              <small>
                                {describeFaceSource(faceCheckIn)} · context_only ·
                                no_emotion_inference · appended after synthesis ·
                                excluded_from_ai_urgency
                              </small>
                            </div>
                          </li>
                        )}
                      </ul>
                    </section>

                    <section aria-labelledby="patient-context-title">
                      <div className="clinical-section-title">
                        <MessageSquareText size={17} aria-hidden="true" />
                        <h4 id="patient-context-title">Patient context</h4>
                      </div>
                      <blockquote>
                        “I’ve had less energy and haven’t managed my usual strength
                        sessions. I’m eating less because I don’t feel as hungry.”
                      </blockquote>
                      <small>patient_report · weekly check-in</small>
                    </section>
                  </div>

                  <div className="uncertainty-note">
                    <ShieldCheck size={18} aria-hidden="true" />
                    <div>
                      <strong>Known uncertainty</strong>
                      <p>
                        {summary
                          ? summary.uncertainty
                          : "The generated synthesis could not be validated or retrieved. Review the raw observations without assigning urgency from this unavailable output."}
                      </p>
                    </div>
                  </div>

                  <div className="message-template">
                    <div className="message-template__heading">
                      <div>
                        <span className="eyebrow">Patient message</span>
                        <h4>Server-supplied deterministic template</h4>
                      </div>
                      {approvedMessage?.source === "clinical_summary" && (
                        <span className="approved-chip">
                          <CheckCircle2 size={16} aria-hidden="true" />
                          Approved
                        </span>
                      )}
                    </div>
                    <blockquote>
                      {summary?.patientMessage ??
                        "No patient message is available until synthesis succeeds."}
                    </blockquote>
                    <p>
                      read_only_server_template · deterministic_safety_fields ·
                      clinician_approval_required
                    </p>
                  </div>

                  {patientResponse.status !== "none" && approvedMessage && (
                    <div
                      className={`clinician-patient-response${
                        patientResponse.status === "barrier-reported"
                          ? " clinician-patient-response--barrier"
                          : ""
                      }`}
                    >
                      <MessageSquareText size={18} aria-hidden="true" />
                      <div>
                        <strong>
                          {patientResponse.status === "acknowledged"
                            ? "Patient acknowledged the message"
                            : "Patient reported a barrier"}
                        </strong>
                        <p>
                          {patientResponse.status === "acknowledged"
                            ? `Response recorded ${formatObservationTime(patientResponse.respondedAt)}.`
                            : `${BARRIER_LABELS[patientResponse.barrier]}. Requested check-in: ${LATER_CHECK_IN_LABELS[patientResponse.laterCheckIn]}.`}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="proposed-action">
                    <div>
                      <span className="eyebrow">Proposed next step</span>
                      <h4>
                        {summary
                          ? summary.proposedNextStep
                          : "No proposed next step is available. Review the raw metrics and retry synthesis."}
                      </h4>
                      <p>
                        Generated for clinician review. No medication or care-plan
                        change is applied automatically.
                      </p>
                    </div>
                    {isCaseComplete ? (
                      <span className="approved-chip">
                        <CheckCircle2 size={17} aria-hidden="true" />
                        Demo review closed
                      </span>
                    ) : approvedMessage?.source === "clinical_summary" ? (
                      <div className="clinical-actions">
                        <span className="approved-chip">
                          <CheckCircle2 size={17} aria-hidden="true" />
                          Message approved
                        </span>
                        <button
                          type="button"
                          className="button button--secondary"
                          onClick={() => setView("patient")}
                        >
                          Open patient view
                        </button>
                        {canCompleteWaitingRoom ? (
                          <button
                            type="button"
                            className="button button--primary"
                            onClick={() => void closeCase()}
                            disabled={caseControlsDisabled}
                          >
                            Close demo review
                          </button>
                        ) : (
                          <span className="clinical-access-panel__waiting-copy">
                            Start clinician review before closing the demo review.
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="clinical-actions">
                        <button
                          className="button button--primary"
                          disabled={summaryLoading || !summary}
                          onClick={approvePatientMessage}
                        >
                          <Check size={17} aria-hidden="true" />
                          {summaryState === "unavailable"
                            ? "Synthesis unavailable"
                            : summaryLoading || !summary
                              ? "Waiting for synthesis"
                              : "Approve message"}
                        </button>
                        <button
                          className="button button--secondary"
                          disabled={summaryState !== "ready" || !summary || questionQueued}
                          onClick={() => setQuestionQueued(true)}
                        >
                          {questionQueued ? "Question queued" : "Ask a question"}
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </article>
          </section>
        </main>
      )}

        <footer className="app-footer">
          <span>OpenWait · Hackathon prototype</span>
          <span>
            Not a medical device · Synthetic patient data · Human review required
            · Demo case persists on this server · Clinician reset available
          </span>
        </footer>
      </div>

      {showAppointmentReadiness && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setShowAppointmentReadiness(false);
            }
          }}
        >
          <div
            ref={modalRef}
            className="modal-shell modal-shell--readiness"
            role="dialog"
            aria-modal="true"
            aria-label="Appointment device readiness check"
          >
            <AppointmentReadinessCheck
              mode={contactMode}
              onResult={setAppointmentReadinessResult}
              onRetry={() => setAppointmentReadinessResult(null)}
              onClose={() => setShowAppointmentReadiness(false)}
            />
          </div>
        </div>
      )}

      {showDeviceCapture && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowDeviceCapture(false);
          }}
        >
          <div
            ref={modalRef}
            className="modal-shell"
            role="dialog"
            aria-modal="true"
            aria-labelledby="device-reading-title"
          >
            <DeviceReadingCapture
              onConfirmed={handleDeviceConfirmed}
              onClose={() => setShowDeviceCapture(false)}
            />
          </div>
        </div>
      )}

      {showFaceCheckIn && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowFaceCheckIn(false);
          }}
        >
          <div
            ref={modalRef}
            className="modal-shell modal-shell--face"
            role="dialog"
            aria-modal="true"
            aria-label="Optional face check-in"
            aria-describedby={FACE_CHECK_IN_DESCRIPTION_IDS}
          >
            <FaceCheckIn
              onComplete={handleFaceCheckInComplete}
              onCancel={() => setShowFaceCheckIn(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
