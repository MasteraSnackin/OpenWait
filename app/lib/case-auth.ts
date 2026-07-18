import type { ActorRole, CaseAggregate } from "./case-domain";
import { isDemoMode, readRuntimeString } from "./runtime-env";

const DEMO_ROLE_HEADER = "x-nextsignal-demo-role";
const AUTHENTICATED_EMAIL_HEADER = "oai-authenticated-user-email";

export type CaseActor = {
  role: ActorRole;
  email: string;
  isDemo: boolean;
};

export class CaseAuthError extends Error {
  public readonly status: 401 | 403 | 500;
  public readonly code:
    | "AUTHENTICATION_REQUIRED"
    | "ROLE_NOT_AUTHORISED"
    | "CASE_ACCESS_DENIED"
    | "AUTH_CONFIGURATION_INVALID";

  constructor(
    status: 401 | 403 | 500,
    code:
      | "AUTHENTICATION_REQUIRED"
      | "ROLE_NOT_AUTHORISED"
      | "CASE_ACCESS_DENIED"
      | "AUTH_CONFIGURATION_INVALID",
    message: string,
  ) {
    super(message);
    this.name = "CaseAuthError";
    this.status = status;
    this.code = code;
  }
}

export async function authenticateCaseActor(request: Request): Promise<CaseActor> {
  if (await isDemoMode()) return authenticateDemoActor(request);

  const email = normaliseEmail(
    request.headers.get(AUTHENTICATED_EMAIL_HEADER) ?? "",
  );
  if (!email) {
    throw new CaseAuthError(
      401,
      "AUTHENTICATION_REQUIRED",
      "An authenticated workspace user is required.",
    );
  }

  const [patientEmailConfig, clinicianEmailConfig] = await Promise.all([
    readRuntimeString("NEXTSIGNAL_PATIENT_EMAILS"),
    readRuntimeString("NEXTSIGNAL_CLINICIAN_EMAILS"),
  ]);
  const patientEmails = parseEmailAllowlist(patientEmailConfig);
  const clinicianEmails = parseEmailAllowlist(clinicianEmailConfig);
  const isPatient = patientEmails.has(email);
  const isClinician = clinicianEmails.has(email);

  if (isPatient && isClinician) {
    throw new CaseAuthError(
      500,
      "AUTH_CONFIGURATION_INVALID",
      "This account has conflicting patient and clinician roles.",
    );
  }
  if (!isPatient && !isClinician) {
    throw new CaseAuthError(
      403,
      "ROLE_NOT_AUTHORISED",
      "This account is not authorised for the case service.",
    );
  }

  return {
    role: isClinician ? "clinician" : "patient",
    email,
    isDemo: false,
  };
}

export function assertCaseAccess(actor: CaseActor, careCase: CaseAggregate) {
  if (
    actor.role === "patient" &&
    normaliseEmail(careCase.patientEmail) !== actor.email
  ) {
    throw new CaseAuthError(
      403,
      "CASE_ACCESS_DENIED",
      "The patient account is not authorised for this case.",
    );
  }
}

function authenticateDemoActor(request: Request): CaseActor {
  const requestedRole = request.headers.get(DEMO_ROLE_HEADER);
  if (requestedRole !== "patient" && requestedRole !== "clinician") {
    throw new CaseAuthError(
      401,
      "AUTHENTICATION_REQUIRED",
      `Demo requests require ${DEMO_ROLE_HEADER}: patient or clinician.`,
    );
  }

  return {
    role: requestedRole,
    email:
      requestedRole === "patient"
        ? "maya.chen@example.invalid"
        : "clinician@example.invalid",
    isDemo: true,
  };
}

function parseEmailAllowlist(value: string | undefined): Set<string> {
  if (!value) return new Set();
  return new Set(
    value
      .split(",")
      .map(normaliseEmail)
      .filter((entry) => entry.length > 0),
  );
}

function normaliseEmail(value: string): string {
  return value.trim().toLowerCase();
}
