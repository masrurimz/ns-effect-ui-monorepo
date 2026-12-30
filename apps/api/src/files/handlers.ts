import { Access } from "@ns-effect-ui/contracts";
import { Database, FilesRepo } from "@ns-effect-ui/db";
import type { DownloadFile, UploadFile } from "@ns-effect-ui/domain";
import {
  CurrentUser,
  DatabaseError,
  FileTooLarge,
  Forbidden,
  MAX_FILE_BYTES,
  model,
} from "@ns-effect-ui/domain";
import { Effect } from "effect";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";

import { CurrentSubject } from "../access/current-subject.ts";

const dieDatabaseError = (error: DatabaseError) => Effect.die(error);

export const listHandler = Effect.fn("files.list")(
  function* listHandler(input: { readonly projectId: string }) {
    const access = yield* Access;
    const db = yield* Database;
    const repo = yield* FilesRepo;
    const { tenantId } = yield* CurrentSubject;

    yield* access.require("project.read", {
      id: input.projectId,
      type: "Project",
    });

    return yield* db.withTenant(
      tenantId,
      Effect.gen(function* listScoped() {
        const scope = yield* access.filter("file.read");

        const listed = yield* repo.listScoped(scope, input.projectId);

        const [canUploadDecision] = yield* access.allowed([
          {
            action: "file.create",
            ref: { id: input.projectId, type: "Org" },
          },
        ]);

        const canDeleteItems = Arr.map(listed, (file) => ({
          action: "file.delete" as const,
          ref: { id: file.id, type: "File" as const },
        }));

        const canDeleteDecisions =
          canDeleteItems.length === 0
            ? []
            : yield* access.allowed(canDeleteItems);

        const byFileId = new Map(
          Arr.map(
            Arr.zip(canDeleteItems, canDeleteDecisions),
            ([item, decision]) => [item.ref.id, decision.allowed]
          )
        );

        return {
          canUpload: canUploadDecision?.allowed ?? false,
          files: Arr.map(listed, (file) => ({
            ...file,
            canDelete: byFileId.get(file.id) ?? false,
          })),
        };
      })
    );
  },
  Effect.catchTag("DatabaseError", dieDatabaseError)
);

export const uploadHandler = Effect.fn("files.upload")(
  function* uploadHandler(input: UploadFile) {
    if (input.bytes.byteLength > MAX_FILE_BYTES) {
      return yield* new FileTooLarge({ size: input.bytes.byteLength });
    }

    const access = yield* Access;
    const repo = yield* FilesRepo;
    const subject = yield* CurrentUser;

    yield* access.require("project.read", {
      id: input.projectId,
      type: "Project",
    });

    const { hierarchy } = model.config.actions["file.create"];

    return yield* access.write(
      "file.create",
      { hierarchy, id: input.projectId, type: "Org" },
      undefined,
      input,
      (resource, payload) =>
        Effect.gen(function* createOnOrg() {
          const placement = Option.getOrUndefined(
            Arr.findFirst(
              resource.placements,
              (item) => item.hierarchy === hierarchy
            )
          );

          if (placement === undefined) {
            return yield* new DatabaseError({
              cause: new Error("file create hierarchy missing"),
            });
          }

          return yield* repo.createFile(subject.id, {
            bytes: payload.bytes,
            ledgerPath: placement.path,
            mime: payload.mime,
            name: payload.name,
            orgId: resource.id,
          });
        })
    );
  },
  Effect.catchTag("DatabaseError", dieDatabaseError)
);

export const downloadHandler = Effect.fn("files.download")(
  function* downloadHandler(id: string) {
    const access = yield* Access;
    const db = yield* Database;
    const repo = yield* FilesRepo;
    const { tenantId } = yield* CurrentSubject;

    yield* access.require("file.read", { id, type: "File" });

    const scope = yield* access.filter("file.read");

    const file = yield* db.withTenant(tenantId, repo.downloadScoped(id, scope));

    const download: DownloadFile = {
      bytes: file.bytes,
      mime: "application/octet-stream",
      name: file.name,
    };

    return download;
  },
  Effect.catchTag("DatabaseError", dieDatabaseError)
);

export const deleteHandler = Effect.fn("files.delete")(
  function* deleteHandler(id: string) {
    const access = yield* Access;
    const repo = yield* FilesRepo;

    yield* access.require("file.read", { id, type: "File" });

    const scope = yield* access.filter("file.delete");

    const changed = yield* access.writeMany(
      "file.delete",
      { ids: [id] },
      undefined,
      {},
      (before) => repo.deleteLocked(before, scope)
    );

    if (changed.length === 0) {
      return yield* new Forbidden({
        decisionId: "file.delete",
        message: "Forbidden",
        rules: [`file:${id}`],
      });
    }

    return true;
  },
  Effect.catchTag("DatabaseError", dieDatabaseError)
);
