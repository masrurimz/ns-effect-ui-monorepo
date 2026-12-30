import { Access } from "@ns-effect-ui/contracts";
import { AccessRepo, Database, WorkspaceRepo } from "@ns-effect-ui/db";
import type { DatabaseError, UpdateWorkspace } from "@ns-effect-ui/domain";
import { Effect } from "effect";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";

import { CurrentSubject } from "../access/current-subject.ts";

const dieDatabaseError = (error: DatabaseError) => Effect.die(error);

export const getHandler = Effect.fn("workspace.get")(
  function* getWorkspace() {
    const access = yield* Access;
    const db = yield* Database;
    const workspaceRepo = yield* WorkspaceRepo;
    const { tenantId } = yield* CurrentSubject;

    return yield* db.withTenant(
      tenantId,
      Effect.gen(function* loadView() {
        const summary = yield* workspaceRepo.loadSummary(tenantId, "");

        if (summary === null) {
          return yield* Effect.die(new Error("workspace org missing"));
        }

        const decisions = yield* access.allowed([
          {
            action: "project.create",
            ref: { hierarchy: "ledger", id: tenantId, type: "Org" },
          },
          {
            action: "org.update",
            ref: { hierarchy: "ledger", id: tenantId, type: "Org" },
          },
        ]);

        const [createProject, update] = decisions;

        return {
          can: {
            createProject: createProject?.allowed ?? false,
            update: update?.allowed ?? false,
          },
          hue: summary.hue,
          name: summary.name,
          tenantId,
        };
      })
    );
  },
  Effect.catchTag("DatabaseError", dieDatabaseError)
);

export const updateHandler = Effect.fn("workspace.update")(
  function* updateWorkspace(input: UpdateWorkspace) {
    const access = yield* Access;
    const accessRepo = yield* AccessRepo;
    const workspaceRepo = yield* WorkspaceRepo;
    const { subject, tenantId } = yield* CurrentSubject;

    return yield* access.write(
      "org.update",
      { hierarchy: "ledger", id: tenantId, type: "Org" },
      undefined,
      input,
      (resource, payload) =>
        Effect.gen(function* applyUpdate() {
          const updated = yield* workspaceRepo.updateOrg(resource.id, payload);
          const seats = yield* accessRepo.loadSeats(subject.id);

          const mine = Option.getOrUndefined(
            Arr.findFirst(seats, (seat) => seat.orgId === resource.id)
          );

          const { hue, name } = updated;

          return {
            hue,
            name,
            roleKey: mine?.role ?? "",
            tenantId,
          };
        })
    );
  },
  Effect.catchTag("DatabaseError", dieDatabaseError)
);
