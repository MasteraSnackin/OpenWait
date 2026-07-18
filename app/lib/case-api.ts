import {
  CASE_COMMANDS,
  ACCESSIBLE_FORMAT_REQUESTS,
  CONTACT_MODES,
  CONTACT_REQUEST_ACKNOWLEDGEMENT_OUTCOMES,
  CONTACT_REQUEST_KINDS,
  CONTACT_TIME_PREFERENCES,
  CONTINUITY_PREFERENCES,
  EVIDENCE_DECLINE_REASONS,
  HUMAN_REVIEW_REASONS,
  INTERPRETER_REQUESTS,
  MEDICATION_ADHERENCE_VALUES,
  MEDICATION_CONCERN_VALUES,
  SELECTED_SIGNALS,
  SUPPORT_MODE_PREFERENCES,
  SYNTHETIC_CLINICIAN_ASSIGNEES,
  VERIFICATION_CHANNEL_PREFERENCES,
  isEvidenceObservationForSignal,
  type CaseCommand,
  type CaseSnapshot,
} from "./case-domain";

const MAX_BODY_BYTES = 16 * 1024;
const CASE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/;

export type ParsedCaseCommandRequest = {
  caseId: string;
  expectedVersion: number;
  idempotencyKey: string;
  command: CaseCommand;
};

export type ApiValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; status: number; code: string; message: string };

export function parseCaseIdFromUrl(request: Request): ApiValidationResult<string> {
  const url = new URL(request.url);
  const keys = [...url.searchParams.keys()];
  if (keys.length !== 1 || keys[0] !== "caseId") {
    return invalid("INVALID_QUERY", "Exactly one caseId query parameter is required.");
  }
  const caseIds = url.searchParams.getAll("caseId");
  if (caseIds.length !== 1 || !CASE_ID_PATTERN.test(caseIds[0])) {
    return invalid("INVALID_CASE_ID", "caseId has an unsupported format.");
  }
  return { ok: true, value: caseIds[0] };
}

export async function parseCaseCommandRequest(
  request: Request,
): Promise<ApiValidationResult<ParsedCaseCommandRequest>> {
  const mediaType = request.headers
    .get("content-type")
    ?.split(";", 1)[0]
    .trim()
    .toLowerCase();
  if (mediaType !== "application/json") {
    return invalid(
      "UNSUPPORTED_MEDIA_TYPE",
      "Content-Type must be application/json.",
      415,
    );
  }

  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null) {
    const bytes = Number(declaredLength);
    if (!Number.isFinite(bytes) || bytes < 0) {
      return invalid("INVALID_CONTENT_LENGTH", "Content-Length is invalid.");
    }
    if (bytes > MAX_BODY_BYTES) {
      return invalid("REQUEST_TOO_LARGE", "Request body is too large.", 413);
    }
  }

  let buffer: ArrayBuffer;
  try {
    buffer = await request.arrayBuffer();
  } catch {
    return invalid("INVALID_REQUEST_BODY", "Request body could not be read.");
  }
  if (buffer.byteLength > MAX_BODY_BYTES) {
    return invalid("REQUEST_TOO_LARGE", "Request body is too large.", 413);
  }

  let value: unknown;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    value = JSON.parse(text) as unknown;
  } catch {
    return invalid("INVALID_JSON", "Request body must be valid JSON.");
  }

  if (!isRecord(value) || !hasExactKeys(value, [
    "caseId",
    "expectedVersion",
    "idempotencyKey",
    "command",
    "payload",
  ])) {
    return invalid(
      "INVALID_COMMAND_REQUEST",
      "Request body must contain only caseId, expectedVersion, idempotencyKey, command and payload.",
    );
  }
  if (typeof value.caseId !== "string" || !CASE_ID_PATTERN.test(value.caseId)) {
    return invalid("INVALID_CASE_ID", "caseId has an unsupported format.");
  }
  if (
    typeof value.expectedVersion !== "number" ||
    !Number.isInteger(value.expectedVersion) ||
    value.expectedVersion < 1 ||
    value.expectedVersion > 2_147_483_647
  ) {
    return invalid(
      "INVALID_EXPECTED_VERSION",
      "expectedVersion must be an integer between 1 and 2147483647.",
    );
  }
  if (
    typeof value.idempotencyKey !== "string" ||
    !IDEMPOTENCY_KEY_PATTERN.test(value.idempotencyKey)
  ) {
    return invalid(
      "INVALID_IDEMPOTENCY_KEY",
      "idempotencyKey must be 8 to 128 characters using letters, numbers, dot, underscore, colon or hyphen.",
    );
  }
  if (
    typeof value.command !== "string" ||
    !(CASE_COMMANDS as readonly string[]).includes(value.command)
  ) {
    return invalid("UNSUPPORTED_COMMAND", "command is not supported.");
  }
  if (!isRecord(value.payload)) {
    return invalid("INVALID_COMMAND_PAYLOAD", "payload must be an object.");
  }

  const command = parseCommandPayload(value.command, value.payload);
  if (!command.ok) return command;

  return {
    ok: true,
    value: {
      caseId: value.caseId,
      expectedVersion: value.expectedVersion,
      idempotencyKey: value.idempotencyKey,
      command: command.value,
    },
  };
}

export async function fingerprintCommand(command: CaseCommand): Promise<string> {
  const encoded = new TextEncoder().encode(
    JSON.stringify({ command: command.command, payload: command.payload }),
  );
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export function caseJsonResponse(
  careCase: CaseSnapshot,
  options: { replayed?: boolean } = {},
): Response {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (options.replayed) headers.set("Idempotency-Replayed", "true");
  return Response.json({ case: careCase }, { status: 200, headers });
}

export function caseErrorResponse(
  status: number,
  code: string,
  message: string,
  careCase?: CaseSnapshot,
): Response {
  return Response.json(
    {
      error: { code, message },
      ...(careCase ? { case: careCase } : {}),
    },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function parseCommandPayload(
  command: string,
  payload: Record<string, unknown>,
): ApiValidationResult<CaseCommand> {
  switch (command) {
    case "set_preferences": {
      if (!hasExactKeys(payload, ["continuityPreference", "contactMode"])) {
        return invalid(
          "INVALID_COMMAND_PAYLOAD",
          "set_preferences requires only continuityPreference and contactMode.",
        );
      }
      if (!isAllowed(payload.continuityPreference, CONTINUITY_PREFERENCES)) {
        return invalid(
          "INVALID_CONTINUITY_PREFERENCE",
          "continuityPreference must be usual-team or soonest.",
        );
      }
      if (!isAllowed(payload.contactMode, CONTACT_MODES)) {
        return invalid(
          "INVALID_CONTACT_MODE",
          "contactMode must be video or phone.",
        );
      }
      return {
        ok: true,
        value: {
          command,
          payload: {
            continuityPreference: payload.continuityPreference,
            contactMode: payload.contactMode,
          },
        },
      };
    }

    case "request_human_review": {
      if (!hasExactKeys(payload, ["reason"]) || !isAllowed(payload.reason, HUMAN_REVIEW_REASONS)) {
        return invalid(
          "INVALID_HUMAN_REVIEW_REASON",
          "reason must be one of the supported closed human-review reasons.",
        );
      }
      return {
        ok: true,
        value: { command, payload: { reason: payload.reason } },
      };
    }

    case "record_evidence_received": {
      const hasValidKeys =
        hasExactKeys(payload, ["selectedSignal"]) ||
        hasExactKeys(payload, ["selectedSignal", "observation"]);
      if (!hasValidKeys || !isAllowed(payload.selectedSignal, SELECTED_SIGNALS)) {
        return invalid(
          "INVALID_SELECTED_SIGNAL",
          "Evidence receipt requires a supported selectedSignal and, optionally, one compact observation.",
        );
      }
      if (
        payload.observation !== undefined &&
        !isEvidenceObservationForSignal(
          payload.observation,
          payload.selectedSignal,
        )
      ) {
        return invalid(
          "INVALID_EVIDENCE_OBSERVATION",
          "observation is invalid for the selected signal.",
        );
      }
      return {
        ok: true,
        value: {
          command,
          payload: {
            selectedSignal: payload.selectedSignal,
            ...(payload.observation !== undefined
              ? { observation: payload.observation }
              : {}),
          },
        },
      };
    }

    case "decline_evidence": {
      if (
        !hasExactKeys(payload, ["selectedSignal", "reason"]) ||
        !isAllowed(payload.selectedSignal, SELECTED_SIGNALS) ||
        !isAllowed(payload.reason, EVIDENCE_DECLINE_REASONS)
      ) {
        return invalid(
          "INVALID_EVIDENCE_DECLINE",
          "Evidence decline requires a supported selectedSignal and closed reason.",
        );
      }
      return {
        ok: true,
        value: {
          command,
          payload: {
            selectedSignal: payload.selectedSignal,
            reason: payload.reason,
          },
        },
      };
    }

    case "record_medication_check": {
      if (
        !hasExactKeys(payload, ["adherence", "concern"]) ||
        !isAllowed(payload.adherence, MEDICATION_ADHERENCE_VALUES) ||
        !isAllowed(payload.concern, MEDICATION_CONCERN_VALUES)
      ) {
        return invalid(
          "INVALID_MEDICATION_CHECK",
          "Medication check requires supported adherence and concern values.",
        );
      }
      return {
        ok: true,
        value: {
          command,
          payload: { adherence: payload.adherence, concern: payload.concern },
        },
      };
    }

    case "request_callback_or_reschedule": {
      if (
        !hasExactKeys(payload, ["kind", "timePreference"]) ||
        !isAllowed(payload.kind, CONTACT_REQUEST_KINDS) ||
        !isAllowed(payload.timePreference, CONTACT_TIME_PREFERENCES)
      ) {
        return invalid(
          "INVALID_CONTACT_REQUEST",
          "Contact request requires a supported kind and time preference.",
        );
      }
      return {
        ok: true,
        value: {
          command,
          payload: {
            kind: payload.kind,
            timePreference: payload.timePreference,
          },
        },
      };
    }

    case "acknowledge_contact_request": {
      if (
        !hasExactKeys(payload, ["outcome"]) ||
        !isAllowed(
          payload.outcome,
          CONTACT_REQUEST_ACKNOWLEDGEMENT_OUTCOMES,
        )
      ) {
        return invalid(
          "INVALID_CONTACT_ACKNOWLEDGEMENT",
          "Contact acknowledgement requires a supported non-fulfilment outcome.",
        );
      }
      return {
        ok: true,
        value: { command, payload: { outcome: payload.outcome } },
      };
    }

    case "set_access_preferences": {
      if (
        !hasExactKeys(payload, [
          "supportMode",
          "interpreterRequest",
          "accessibleFormatRequest",
          "verificationChannelPreference",
        ]) ||
        !isAllowed(payload.supportMode, SUPPORT_MODE_PREFERENCES) ||
        !isAllowed(payload.interpreterRequest, INTERPRETER_REQUESTS) ||
        !isAllowed(
          payload.accessibleFormatRequest,
          ACCESSIBLE_FORMAT_REQUESTS,
        ) ||
        !isAllowed(
          payload.verificationChannelPreference,
          VERIFICATION_CHANNEL_PREFERENCES,
        )
      ) {
        return invalid(
          "INVALID_ACCESS_PREFERENCES",
          "Access preferences must use the supported closed request values.",
        );
      }
      return {
        ok: true,
        value: {
          command,
          payload: {
            supportMode: payload.supportMode,
            interpreterRequest: payload.interpreterRequest,
            accessibleFormatRequest: payload.accessibleFormatRequest,
            verificationChannelPreference:
              payload.verificationChannelPreference,
          },
        },
      };
    }

    case "send_delay": {
      if (
        !hasExactKeys(payload, ["delayMinutes"]) ||
        typeof payload.delayMinutes !== "number" ||
        !Number.isInteger(payload.delayMinutes) ||
        payload.delayMinutes < 5 ||
        payload.delayMinutes > 120
      ) {
        return invalid(
          "INVALID_DELAY_MINUTES",
          "delayMinutes must be an integer between 5 and 120.",
        );
      }
      return {
        ok: true,
        value: { command, payload: { delayMinutes: payload.delayMinutes } },
      };
    }

    case "assign_clinician": {
      if (
        !hasExactKeys(payload, ["assignee"]) ||
        !isAllowed(payload.assignee, SYNTHETIC_CLINICIAN_ASSIGNEES)
      ) {
        return invalid(
          "INVALID_CLINICIAN_ASSIGNEE",
          "assignee must be a supported synthetic clinician assignment.",
        );
      }
      return {
        ok: true,
        value: { command, payload: { assignee: payload.assignee } },
      };
    }

    case "check_in":
    case "start_review":
    case "complete_waiting_room":
    case "reset_demo": {
      if (!hasExactKeys(payload, [])) {
        return invalid(
          "INVALID_COMMAND_PAYLOAD",
          `${command} requires an empty payload.`,
        );
      }
      return { ok: true, value: { command, payload: {} } } as ApiValidationResult<CaseCommand>;
    }

    default:
      return invalid("UNSUPPORTED_COMMAND", "command is not supported.");
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, expected: string[]) {
  const keys = Object.keys(value);
  return keys.length === expected.length && expected.every((key) => keys.includes(key));
}

function isAllowed<const T extends readonly string[]>(
  value: unknown,
  allowed: T,
): value is T[number] {
  return typeof value === "string" && (allowed as readonly string[]).includes(value);
}

function invalid<T>(
  code: string,
  message: string,
  status = 400,
): ApiValidationResult<T> {
  return { ok: false, status, code, message };
}
