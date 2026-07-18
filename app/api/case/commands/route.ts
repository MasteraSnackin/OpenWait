import {
  caseErrorResponse,
  caseJsonResponse,
  fingerprintCommand,
  parseCaseCommandRequest,
} from "@/app/lib/case-api";
import { authenticateCaseActor, CaseAuthError } from "@/app/lib/case-auth";
import { executeCaseCommand } from "@/app/lib/case-service";
import { CaseStoreError, prepareCaseRepository } from "@/app/lib/case-store";
import { RuntimeBindingError } from "@/app/lib/runtime-env";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  try {
    const actor = await authenticateCaseActor(request);
    const parsed = await parseCaseCommandRequest(request);
    if (!parsed.ok) {
      return caseErrorResponse(
        parsed.status,
        parsed.code,
        parsed.message,
      );
    }

    const repository = await prepareCaseRepository();
    const requestFingerprint = await fingerprintCommand(parsed.value.command);
    const result = await executeCaseCommand(repository, {
      ...parsed.value,
      requestFingerprint,
      actor,
      now: new Date().toISOString(),
    });

    if (!result.ok) {
      return caseErrorResponse(
        result.status,
        result.code,
        result.message,
        result.case,
      );
    }
    return caseJsonResponse(result.case, { replayed: result.replayed });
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
      "The case service could not persist this action safely.",
    );
  }
  return caseErrorResponse(
    500,
    "INTERNAL_ERROR",
    "The case service could not complete the request.",
  );
}
