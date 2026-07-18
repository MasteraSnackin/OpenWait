import { assertCaseAccess, type CaseActor } from "./case-auth";
import {
  applyCaseCommand,
  CaseDomainError,
  toCaseSnapshot,
  type CaseCommand,
  type CaseSnapshot,
} from "./case-domain";
import type { CaseRepository, CommandReplay } from "./case-store";

export type ExecuteCaseCommandInput = {
  caseId: string;
  expectedVersion: number;
  idempotencyKey: string;
  requestFingerprint: string;
  command: CaseCommand;
  actor: CaseActor;
  now: string;
};

export type ExecuteCaseCommandResult =
  | { ok: true; case: CaseSnapshot; replayed: boolean }
  | {
      ok: false;
      status: 403 | 404 | 409 | 500;
      code: string;
      message: string;
      case?: CaseSnapshot;
    };

export async function executeCaseCommand(
  repository: CaseRepository,
  input: ExecuteCaseCommandInput,
): Promise<ExecuteCaseCommandResult> {
  const replay = await repository.findCommandReplay(
    input.caseId,
    input.idempotencyKey,
  );
  if (replay) return replayResult(replay, input);

  const current = await repository.getCase(input.caseId);
  if (!current) {
    return {
      ok: false,
      status: 404,
      code: "CASE_NOT_FOUND",
      message: "The requested case was not found.",
    };
  }
  assertCaseAccess(input.actor, current);

  if (current.version !== input.expectedVersion) {
    return versionConflict(toCaseSnapshot(current));
  }

  let next;
  try {
    next = applyCaseCommand(current, input.command, {
      actorRole: input.actor.role,
      now: input.now,
      demoMode: input.actor.isDemo,
    });
  } catch (error) {
    if (!(error instanceof CaseDomainError)) throw error;
    return {
      ok: false,
      status: error.code === "INVALID_TRANSITION" ? 409 : error.code === "INVALID_CASE_STATE" ? 500 : 403,
      code: error.code,
      message: error.message,
      case: toCaseSnapshot(current),
    };
  }

  try {
    const committed = await repository.commitCommand({
      current,
      next,
      actorRole: input.actor.role,
      actorEmail: input.actor.email,
      command: input.command,
      requestFingerprint: input.requestFingerprint,
      idempotencyKey: input.idempotencyKey,
      occurredAt: input.now,
    });
    if (committed) {
      return { ok: true, case: toCaseSnapshot(next), replayed: false };
    }

    const racedReplay = await repository.findCommandReplay(
      input.caseId,
      input.idempotencyKey,
    );
    if (racedReplay) return replayResult(racedReplay, input);
  } catch (error) {
    const racedReplay = await repository.findCommandReplay(
      input.caseId,
      input.idempotencyKey,
    );
    if (racedReplay) return replayResult(racedReplay, input);
    throw error;
  }

  const latest = await repository.getCase(input.caseId);
  return latest
    ? versionConflict(toCaseSnapshot(latest))
    : {
        ok: false,
        status: 404,
        code: "CASE_NOT_FOUND",
        message: "The requested case was not found.",
      };
}

function replayResult(
  replay: CommandReplay,
  input: ExecuteCaseCommandInput,
): ExecuteCaseCommandResult {
  if (
    replay.actorRole !== input.actor.role ||
    replay.actorEmail !== input.actor.email ||
    replay.command !== input.command.command ||
    replay.requestFingerprint !== input.requestFingerprint
  ) {
    return {
      ok: false,
      status: 409,
      code: "IDEMPOTENCY_KEY_REUSED",
      message: "This idempotency key was already used for a different command.",
    };
  }
  return { ok: true, case: replay.case, replayed: true };
}

function versionConflict(careCase: CaseSnapshot): ExecuteCaseCommandResult {
  return {
    ok: false,
    status: 409,
    code: "VERSION_CONFLICT",
    message: "The case changed. Refresh it before trying this action again.",
    case: careCase,
  };
}
