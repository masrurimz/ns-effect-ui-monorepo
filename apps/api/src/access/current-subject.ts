import { AccessRepo, Database } from "@ns-effect-ui/db";
import {
  CurrentUser,
  RequestedTenant,
  agentSubject,
  userSubject,
} from "@ns-effect-ui/domain";
import type { AccessSubject } from "@ns-effect-ui/domain";
import { Context, Effect, Option, Ref } from "effect";
import * as Arr from "effect/Array";
import { SecureRandom } from "effect/crypto";

import { DenialRecorder } from "./request-context.ts";
import type { DenialEntry } from "./request-context.ts";
import { selectTenant } from "./tenant-selection.ts";

export interface CurrentSubjectService {
  readonly subject: AccessSubject;
  readonly tenantId: string;
}

export class CurrentSubject extends Context.Service<
  CurrentSubject,
  CurrentSubjectService
>()("api/CurrentSubject") {}

const denialRecorder = (tenantId: string) =>
  Effect.gen(function* createDenialRecorder() {
    const repo = yield* AccessRepo;
    const db = yield* Database;
    const entries = yield* Ref.make<readonly DenialEntry[]>([]);

    return DenialRecorder.of({
      flush: Effect.gen(function* flushDenials() {
        const pending = yield* Ref.get(entries);

        yield* Ref.set(entries, []);

        if (pending.length === 0) {
          return;
        }

        yield* db.withTenant(
          tenantId,
          Effect.all(
            Arr.map(pending, (entry) =>
              repo.recordDecision({
                actChain: entry.actChain ?? [],
                action: entry.action,
                actorId: entry.actorId ?? entry.subjectId,
                after: entry.after ?? null,
                approvalId: entry.approvalId,
                before: entry.before ?? null,
                decision: entry.decision,
                id: SecureRandom.uuidV4Unsafe(),
                reasons: entry.reasons,
                resourceId: entry.resourceId,
                resourceType: entry.resourceType,
                subjectId: entry.subjectId,
              })
            )
          )
        );
      }),
      record: (entry) => Ref.update(entries, (list) => [...list, entry]),
    });
  });

export const currentSubject = (requestedTenant?: string) =>
  Effect.gen(function* resolveCurrentSubject() {
    const current = yield* CurrentUser;
    const repo = yield* AccessRepo;
    const members = yield* repo.loadTenantMembers(current.id);
    const tenantId = yield* selectTenant(members, requestedTenant);

    const db = yield* Database;

    const subject = yield* db.withTenant(
      tenantId,
      Effect.gen(function* loadSubject() {
        if (
          current.principalType === "Agent" &&
          current.agentId !== undefined
        ) {
          const [loaded] = yield* repo.loadSubjects([current.agentId]);

          if (loaded !== undefined) {
            return loaded;
          }

          return agentSubject(current.agentId, current.id);
        }

        const [loaded] = yield* repo.loadSubjects([current.id]);

        return loaded ?? userSubject(current.id);
      })
    );

    const recorder = yield* denialRecorder(tenantId);

    return {
      recorder,
      resolved: CurrentSubject.of({ subject, tenantId }),
    };
  });

export const withCurrentSubject = <A, E, R>(
  effect: Effect.Effect<A, E, R>,
  requestedTenant?: string
) =>
  Effect.gen(function* provideCurrentSubject() {
    const requested = yield* Effect.serviceOption(RequestedTenant);

    const headerTenant =
      requestedTenant ??
      (Option.isSome(requested)
        ? Option.getOrUndefined(requested.value)
        : undefined);

    const { recorder, resolved } = yield* currentSubject(headerTenant);

    const provided = Effect.provideService(
      Effect.provideService(effect, CurrentSubject, resolved),
      DenialRecorder,
      recorder
    );

    const exit = yield* Effect.exit(provided);

    yield* recorder.flush;

    return yield* exit;
  });
