import { expect, layer } from "@effect/vitest";
import { Access } from "@ns-effect-ui/contracts";
import { AccessRepo } from "@ns-effect-ui/db";
import { TestPostgres } from "@ns-effect-ui/db/testing";
import { CurrentUser } from "@ns-effect-ui/domain";
import { Mailer } from "@ns-effect-ui/identity";
import { Cause, Deferred, Effect, Exit, Fiber, Layer } from "effect";
import { Digest, SecureRandom } from "effect/crypto";

import { AccessLive } from "../../src/access/access-live.ts";
import { withCurrentSubject } from "../../src/access/current-subject.ts";
import {
  auditRows,
  inTree,
  markDone,
  seedTree,
} from "../support/access-tree.ts";

const AccessLiveTest = AccessLive.pipe(
  Layer.provide(AccessRepo.layer),
  Layer.provide(SecureRandom.layerWebCrypto),
  Layer.provide(Digest.layerWebCrypto),
  Layer.provide(Mailer.layerTest([]))
);

const RequestServices = Layer.mergeAll(
  AccessRepo.layer,
  SecureRandom.layerWebCrypto,
  Digest.layerWebCrypto
);

layer(TestPostgres.layer, {
  excludeTestServices: true,
  timeout: "120 seconds",
})("denial flush on disconnect", (it) => {
  it.effect(
    "records a denial when the client disconnects mid-request",
    () =>
      inTree(
        Effect.gen(function* abortedDenial() {
          yield* seedTree;

          const recorded = yield* Deferred.make<undefined>();
          const block = yield* Deferred.make<undefined>();

          const handler = Effect.gen(function* deniedWrite() {
            const access = yield* Access;

            yield* Effect.flip(
              access.write(
                "task.toggle",
                { id: "task-east-other", type: "Task" },
                undefined,
                undefined,
                () => markDone("task-east-other")
              )
            );

            yield* Deferred.succeed(recorded, undefined);
            yield* Deferred.await(block);
          });

          const fiber = yield* Effect.forkChild(
            withCurrentSubject(Effect.provide(handler, AccessLiveTest)).pipe(
              Effect.provide(RequestServices),
              Effect.provideService(CurrentUser, { id: "eastmember" })
            )
          );

          yield* Deferred.await(recorded).pipe(Effect.timeout("30 seconds"));

          yield* Fiber.interrupt(fiber);

          const exit = yield* Effect.exit(Fiber.join(fiber));

          expect(Exit.isFailure(exit) && Cause.hasInterrupts(exit.cause)).toBe(
            true
          );

          expect(yield* auditRows).toEqual([
            {
              action: "task.toggle",
              decision: "deny",
              reasons: ["no_grant"],
              resourceId: "task-east-other",
              resourceType: "Task",
              subjectId: "eastmember",
            },
          ]);
        })
      ),
    60_000
  );
});
