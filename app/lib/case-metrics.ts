import {
  CASE_COMMANDS,
  type CaseAggregate,
  type CaseCommandName,
  type ContinuityPreference,
} from "./case-domain";

const MINUTE_MS = 60_000;
const ACCESS_CHANNELS = [
  "online",
  "nhs-app",
  "telephone",
  "reception",
  "staff-assisted",
] as const;

type AccessChannel = (typeof ACCESS_CHANNELS)[number];

export type AvailableMeasure<T> = {
  value: T;
  reason: null;
};

export type UnavailableMeasure = {
  value: null;
  reason: string;
};

export type CaseMeasure<T> = AvailableMeasure<T> | UnavailableMeasure;

export type CaseMetricEventSummary = {
  action: CaseCommandName;
  count: number;
  firstOccurredAt: string;
  lastOccurredAt: string;
};

export type CaseMetricsSnapshot = {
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
    requestToTriageMinutes: UnavailableMeasure;
    triageToClinicalActionMinutes: UnavailableMeasure;
    delayAfterBookedAppointmentMinutes: UnavailableMeasure;
    continuityPreference: AvailableMeasure<ContinuityPreference>;
    assignmentPresent: CaseMeasure<boolean>;
    continuityAssignmentAchieved: CaseMeasure<boolean>;
    accessChannel: CaseMeasure<AccessChannel>;
    accessPreferencesRecorded: CaseMeasure<boolean>;
    callbackOrRescheduleRequestPresent: CaseMeasure<boolean>;
    appointmentRequestPresent: CaseMeasure<boolean>;
    repeatContactWithin7Days: UnavailableMeasure;
    repeatContactWithin14Days: UnavailableMeasure;
    routingAccuracy: UnavailableMeasure;
    missedAppointment: UnavailableMeasure;
    safetyIncident: UnavailableMeasure;
    staffWorkload: UnavailableMeasure;
    outcomesByAccessChannel: UnavailableMeasure;
    outcomesByAge: UnavailableMeasure;
    outcomesByDisability: UnavailableMeasure;
    outcomesByLanguage: UnavailableMeasure;
    outcomesByEthnicity: UnavailableMeasure;
    outcomesByDeprivation: UnavailableMeasure;
  };
  eventCounts: {
    total: number;
    byAction: Record<CaseCommandName, number>;
  };
};

type MetricEventRow = {
  command: string;
  event_count: number;
  first_occurred_at: string;
  last_occurred_at: string;
};

/**
 * Reads only aggregate operational fields. The query deliberately never selects
 * actor identifiers, command payloads, or before/after case snapshots.
 */
export async function loadCurrentJourneyMetricEvents(
  d1: D1Database,
  caseId: string,
): Promise<CaseMetricEventSummary[]> {
  const response = await d1
    .prepare(
      `WITH latest_reset AS (
         SELECT MAX(case_version) AS reset_version
         FROM case_audit_events
         WHERE case_id = ? AND command = 'reset_demo'
       )
       SELECT command,
              COUNT(*) AS event_count,
              MIN(occurred_at) AS first_occurred_at,
              MAX(occurred_at) AS last_occurred_at
       FROM case_audit_events
       WHERE case_id = ?
         AND case_version >= COALESCE((SELECT reset_version FROM latest_reset), 0)
       GROUP BY command
       ORDER BY MIN(case_version) ASC`,
    )
    .bind(caseId, caseId)
    .all<MetricEventRow>();

  return response.results.map(parseMetricEventRow);
}

export function deriveCaseMetrics(
  careCase: CaseAggregate,
  events: readonly CaseMetricEventSummary[],
): CaseMetricsSnapshot {
  const eventByAction = new Map(events.map((event) => [event.action, event]));
  const resetAt = eventByAction.get("reset_demo")?.firstOccurredAt;
  const journeyStartedAt = resetAt ?? careCase.createdAt;
  const checkInAt =
    eventByAction.get("check_in")?.firstOccurredAt ?? careCase.checkedInAt;
  const humanReviewAt =
    eventByAction.get("request_human_review")?.firstOccurredAt ??
    careCase.humanReview.requestedAt;
  const reviewStartedAt =
    eventByAction.get("start_review")?.firstOccurredAt ??
    careCase.reviewStartedAt;
  const completedAt =
    eventByAction.get("complete_waiting_room")?.lastOccurredAt ??
    careCase.completedAt;
  const optionalFields = careCase as CaseAggregate & Record<string, unknown>;

  const byAction = Object.fromEntries(
    CASE_COMMANDS.map((action) => [
      action,
      eventByAction.get(action)?.count ?? 0,
    ]),
  ) as Record<CaseCommandName, number>;

  return {
    schemaVersion: "case-metrics-v1",
    caseId: careCase.caseId,
    scope: "single-case-operational",
    asOf: careCase.updatedAt,
    currentJourneyStartedAt: journeyStartedAt,
    measures: {
      requestToCheckInMinutes: durationMeasure(
        journeyStartedAt,
        checkInAt,
        "The patient has not checked in during the current journey.",
      ),
      requestToHumanReviewMinutes: durationMeasure(
        journeyStartedAt,
        humanReviewAt,
        "No human-review request has been recorded during the current journey.",
      ),
      requestToReviewStartMinutes: durationMeasure(
        journeyStartedAt,
        reviewStartedAt,
        "Clinician review has not started during the current journey.",
      ),
      reviewToCompletionMinutes: durationMeasure(
        reviewStartedAt,
        completedAt,
        reviewStartedAt
          ? "The current clinician review has not been completed."
          : "Clinician review has not started, so review-to-completion time is unavailable.",
      ),
      declaredDelayMinutes:
        typeof careCase.delayMinutes === "number" &&
        Number.isInteger(careCase.delayMinutes) &&
        careCase.delayMinutes > 0
          ? available(careCase.delayMinutes)
          : unavailable("No operational delay is currently declared for this journey."),
      requestToTriageMinutes: unavailable(
        "The current case model has no triage state or triage timestamp.",
      ),
      triageToClinicalActionMinutes: unavailable(
        "The current case model has no triage timestamp or durable clinical-action outcome.",
      ),
      delayAfterBookedAppointmentMinutes: unavailable(
        "The case stores a response window, not a booked appointment time and actual contact time.",
      ),
      continuityPreference: available(careCase.continuityPreference),
      assignmentPresent: readAssignmentPresence(optionalFields),
      continuityAssignmentAchieved:
        readContinuityAchievement(optionalFields, careCase.continuityPreference),
      accessChannel: readAccessChannel(optionalFields),
      accessPreferencesRecorded: readAccessPreferencesRecorded(optionalFields),
      callbackOrRescheduleRequestPresent:
        readCallbackOrReschedulePresence(optionalFields),
      appointmentRequestPresent: readAppointmentRequestPresence(optionalFields),
      repeatContactWithin7Days: unavailable(
        "A single case has no linked follow-up contact history from which to calculate a 7-day rate.",
      ),
      repeatContactWithin14Days: unavailable(
        "A single case has no linked follow-up contact history from which to calculate a 14-day rate.",
      ),
      routingAccuracy: unavailable(
        "No verified routing decision or incorrect-routing outcome is stored for this case.",
      ),
      missedAppointment: unavailable(
        "The current operational state model has no missed-appointment or no-show outcome.",
      ),
      safetyIncident: unavailable(
        "Safety incidents are not stored as durable case events in the current operational model.",
      ),
      staffWorkload: unavailable(
        "Single-case operational events do not provide staffing, capacity or workload data.",
      ),
      outcomesByAccessChannel: unavailable(
        "No cohort outcomes or verified request-channel dimension are available.",
      ),
      outcomesByAge: unavailable(
        "No approved cohort age dimension is available to this endpoint.",
      ),
      outcomesByDisability: unavailable(
        "No approved disability dimension is available to this endpoint.",
      ),
      outcomesByLanguage: unavailable(
        "No approved language dimension is available to this endpoint.",
      ),
      outcomesByEthnicity: unavailable(
        "No approved ethnicity dimension is available to this endpoint.",
      ),
      outcomesByDeprivation: unavailable(
        "No approved deprivation dimension is available to this endpoint.",
      ),
    },
    eventCounts: {
      total: CASE_COMMANDS.reduce(
        (total, action) =>
          action === "reset_demo" ? total : total + byAction[action],
        0,
      ),
      byAction,
    },
  };
}

function parseMetricEventRow(row: MetricEventRow): CaseMetricEventSummary {
  if (
    !CASE_COMMANDS.includes(row.command as CaseCommandName) ||
    !Number.isSafeInteger(row.event_count) ||
    row.event_count < 1 ||
    !isIsoTimestamp(row.first_occurred_at) ||
    !isIsoTimestamp(row.last_occurred_at)
  ) {
    throw new CaseMetricsError(
      "INVALID_METRICS_EVENT",
      "The stored operational activity could not be measured safely.",
    );
  }

  return {
    action: row.command as CaseCommandName,
    count: row.event_count,
    firstOccurredAt: row.first_occurred_at,
    lastOccurredAt: row.last_occurred_at,
  };
}

function durationMeasure(
  start: string | null,
  end: string | null,
  missingReason: string,
): CaseMeasure<number> {
  if (!start || !end) return unavailable(missingReason);
  const startMs = Date.parse(start);
  const endMs = Date.parse(end);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
    return unavailable("A required operational timestamp is invalid.");
  }
  if (endMs < startMs) {
    return unavailable("The stored operational timestamps are out of order.");
  }
  return available(Math.round(((endMs - startMs) / MINUTE_MS) * 100) / 100);
}

function readAssignmentPresence(
  value: Record<string, unknown>,
): CaseMeasure<boolean> {
  const explicit = firstOwnValue(value, ["assignmentPresent"]);
  if (typeof explicit === "boolean") return available(explicit);

  const nestedAssignment = readRecord(value.clinicianAssignment);
  if (nestedAssignment && Object.hasOwn(nestedAssignment, "assignee")) {
    return available(
      typeof nestedAssignment.assignee === "string" &&
        nestedAssignment.assignee.trim().length > 0,
    );
  }

  const assignment = firstOwnEntry(value, [
    "assignedClinicianId",
    "assignedClinicianReference",
    "assignedTeamId",
    "assignedTeamReference",
    "assignedServiceId",
  ]);
  if (!assignment) {
    return unavailable(
      "The case stores a continuity preference but no assignment-presence field.",
    );
  }
  return available(
    typeof assignment.value === "string" && assignment.value.trim().length > 0,
  );
}

function readContinuityAchievement(
  value: Record<string, unknown>,
  preference: ContinuityPreference,
): CaseMeasure<boolean> {
  const explicit = firstOwnValue(value, [
    "continuityAssignmentAchieved",
    "continuityAchieved",
  ]);
  if (typeof explicit === "boolean") return available(explicit);

  const nestedAssignment = readRecord(value.clinicianAssignment);
  const assignee = nestedAssignment?.assignee;
  if (
    assignee === "synthetic-continuity-clinician" ||
    assignee === "synthetic-duty-clinician"
  ) {
    const assignedPreference =
      assignee === "synthetic-continuity-clinician" ? "usual-team" : "soonest";
    return available(assignedPreference === preference);
  }

  const assignedPreference = firstOwnValue(value, [
    "assignedContinuityPreference",
  ]);
  if (
    assignedPreference === "usual-team" ||
    assignedPreference === "soonest"
  ) {
    return available(assignedPreference === preference);
  }

  return unavailable(
    "The case stores a continuity preference but no verified assignment outcome.",
  );
}

function readAccessChannel(
  value: Record<string, unknown>,
): CaseMeasure<AccessChannel> {
  const channel = firstOwnValue(value, [
    "accessChannel",
    "requestChannel",
    "requestOriginChannel",
  ]);
  if (channel === undefined) {
    return unavailable(
      "The case does not store the channel through which the request entered the service.",
    );
  }
  return typeof channel === "string" &&
    ACCESS_CHANNELS.includes(channel as AccessChannel)
    ? available(channel as AccessChannel)
    : unavailable("The stored request channel is absent or unsupported.");
}

function readAccessPreferencesRecorded(
  value: Record<string, unknown>,
): CaseMeasure<boolean> {
  const accessPreferences = readRecord(value.accessPreferences);
  if (!accessPreferences) {
    return unavailable("The case has no structured access-preferences field.");
  }
  if (!Object.hasOwn(accessPreferences, "updatedAt")) {
    return unavailable(
      "The structured access preferences do not expose whether they were recorded.",
    );
  }
  return available(isIsoTimestamp(accessPreferences.updatedAt));
}

function readCallbackOrReschedulePresence(
  value: Record<string, unknown>,
): CaseMeasure<boolean> {
  const contactRequest = readRecord(value.contactRequest);
  if (!contactRequest) {
    return unavailable("The case has no callback or reschedule request field.");
  }
  if (contactRequest.status === "none") return available(false);
  if (
    (contactRequest.status === "requested" ||
      contactRequest.status === "acknowledged") &&
    (contactRequest.kind === "callback" || contactRequest.kind === "reschedule")
  ) {
    return available(true);
  }
  return unavailable("The stored callback or reschedule request is invalid.");
}

function readAppointmentRequestPresence(
  value: Record<string, unknown>,
): CaseMeasure<boolean> {
  const explicit = firstOwnValue(value, ["appointmentRequestPresent"]);
  if (typeof explicit === "boolean") return available(explicit);

  const contactRequest = readRecord(value.contactRequest);
  if (
    contactRequest?.status === "requested" ||
    contactRequest?.status === "acknowledged"
  ) {
    if (contactRequest.kind === "reschedule") return available(true);
    if (contactRequest.kind === "callback") {
      return unavailable(
        "A callback was requested, but that does not establish an appointment request.",
      );
    }
  }

  const reference = firstOwnEntry(value, [
    "appointmentRequestId",
    "appointmentReference",
    "invitationReference",
  ]);
  if (!reference) {
    return unavailable(
      "The case has no appointment-request presence or reference field.",
    );
  }
  return available(
    typeof reference.value === "string" && reference.value.trim().length > 0,
  );
}

function readRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function firstOwnValue(
  value: Record<string, unknown>,
  keys: readonly string[],
): unknown {
  return firstOwnEntry(value, keys)?.value;
}

function firstOwnEntry(
  value: Record<string, unknown>,
  keys: readonly string[],
): { key: string; value: unknown } | null {
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(value, key)) {
      return { key, value: value[key] };
    }
  }
  return null;
}

function isIsoTimestamp(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    Number.isFinite(Date.parse(value))
  );
}

function available<T>(value: T): AvailableMeasure<T> {
  return { value, reason: null };
}

function unavailable(reason: string): UnavailableMeasure {
  return { value: null, reason };
}

export class CaseMetricsError extends Error {
  public readonly code: "INVALID_METRICS_EVENT";

  constructor(code: "INVALID_METRICS_EVENT", message: string) {
    super(message);
    this.name = "CaseMetricsError";
    this.code = code;
  }
}
