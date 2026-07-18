import { caseErrorResponse, parseCaseIdFromUrl } from "@/app/lib/case-api";
import {
  assertCaseAccess,
  authenticateCaseActor,
  CaseAuthError,
} from "@/app/lib/case-auth";
import {
  CaseMetricsError,
  deriveCaseMetrics,
  loadCurrentJourneyMetricEvents,
} from "@/app/lib/case-metrics";
import { CaseStoreError, prepareCaseRepository } from "@/app/lib/case-store";
import { getD1Binding, RuntimeBindingError } from "@/app/lib/runtime-env";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  try {
    const actor = await authenticateCaseActor(request);
    if (actor.role !== "clinician") {
      throw new CaseAuthError(
        403,
        "ROLE_NOT_AUTHORISED",
        "Clinician access is required for case metrics.",
      );
    }

    const parsedCaseId = parseCaseIdFromUrl(request);
    if (!parsedCaseId.ok) {
      return caseErrorResponse(
        parsedCaseId.status,
        parsedCaseId.code,
        parsedCaseId.message,
      );
    }

    const repository = await prepareCaseRepository();
    const careCase = await repository.getCase(parsedCaseId.value);
    if (!careCase) {
      return caseErrorResponse(
        404,
        "CASE_NOT_FOUND",
        "The requested case was not found.",
      );
    }
    assertCaseAccess(actor, careCase);

    const d1 = await getD1Binding();
    const events = await loadCurrentJourneyMetricEvents(
      d1,
      parsedCaseId.value,
    );
    const metrics = deriveCaseMetrics(careCase, events);

    return Response.json(
      { metrics },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return routeErrorResponse(error);
  }
}

function routeErrorResponse(error: unknown): Response {
  if (error instanceof CaseAuthError) {
    return caseErrorResponse(error.status, error.code, error.message);
  }
  if (error instanceof RuntimeBindingError) {
    return caseErrorResponse(503, "CASE_SERVICE_UNAVAILABLE", error.message);
  }
  if (error instanceof CaseStoreError) {
    return caseErrorResponse(
      500,
      "CASE_STORE_ERROR",
      "The case service could not read the stored case safely.",
    );
  }
  if (error instanceof CaseMetricsError) {
    return caseErrorResponse(
      500,
      "CASE_METRICS_ERROR",
      "The case service could not derive operational metrics safely.",
    );
  }
  return caseErrorResponse(
    500,
    "INTERNAL_ERROR",
    "The case service could not complete the request.",
  );
}
