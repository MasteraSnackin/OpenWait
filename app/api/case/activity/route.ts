import { caseErrorResponse, parseCaseIdFromUrl } from "@/app/lib/case-api";
import { authenticateCaseActor, CaseAuthError } from "@/app/lib/case-auth";
import {
  CaseStoreError,
  prepareCaseRepository,
} from "@/app/lib/case-store";
import { RuntimeBindingError } from "@/app/lib/runtime-env";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  try {
    const actor = await authenticateCaseActor(request);
    if (actor.role !== "clinician") {
      throw new CaseAuthError(
        403,
        "ROLE_NOT_AUTHORISED",
        "Clinician access is required for case activity.",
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

    const activity = await repository.listRecentActivity(parsedCaseId.value);
    return Response.json(
      { activity },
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
      "The case service could not read the activity safely.",
    );
  }
  return caseErrorResponse(
    500,
    "INTERNAL_ERROR",
    "The case service could not complete the request.",
  );
}
