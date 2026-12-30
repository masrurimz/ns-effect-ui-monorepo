import {
  DatabaseError,
  FileSummarySchema,
  NotFound,
} from "@ns-effect-ui/domain";
import type { FileSummary, ScopeFilter } from "@ns-effect-ui/domain";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { Context, DateTime, Effect, Layer, Schema } from "effect";
import * as Arr from "effect/Array";
import { SecureRandom } from "effect/crypto";

import { scopeWhere } from "../access/scope-where.ts";
import { Database, currentTenantId } from "../database.ts";
import { files } from "./schema.ts";

const toDatabaseError = (cause: unknown) => new DatabaseError({ cause });

export interface FileDownload {
  readonly bytes: Uint8Array;
  readonly mime: string;
  readonly name: string;
}

export interface FilesRepoService {
  readonly createFile: (
    ownerId: string,
    input: {
      readonly bytes: Uint8Array;
      readonly ledgerPath: string;
      readonly mime: string;
      readonly name: string;
      readonly orgId: string;
    }
  ) => Effect.Effect<FileSummary, DatabaseError>;
  readonly deleteLocked: (
    before: readonly { id: string }[],
    scope: ScopeFilter
  ) => Effect.Effect<
    readonly { id: string; after: FileSummary }[],
    DatabaseError
  >;
  readonly downloadScoped: (
    id: string,
    scope: ScopeFilter
  ) => Effect.Effect<FileDownload, NotFound | DatabaseError>;
  readonly listScoped: (
    scope: ScopeFilter,
    projectId: string
  ) => Effect.Effect<readonly FileSummary[], DatabaseError>;
}

const decodeSummaries = (rows: readonly FileSummary[]) =>
  Schema.decodeEffect(Schema.Array(FileSummarySchema))(rows).pipe(
    Effect.mapError(toDatabaseError)
  );

const summaryColumns = {
  createdAt: files.createdAt,
  id: files.id,
  mime: files.mime,
  name: files.name,
  ownerId: files.ownerId,
  size: files.size,
};

export class FilesRepo extends Context.Service<FilesRepo, FilesRepoService>()(
  "db/FilesRepo"
) {
  static readonly layer = Layer.effect(
    FilesRepo,
    Effect.gen(function* makeFilesRepo() {
      const db = yield* Database;
      const random = yield* SecureRandom.SecureRandom;

      const listScoped = Effect.fn("db.listScoped")(function* listScoped(
        scope: ScopeFilter,
        projectId: string
      ) {
        const rows = yield* db
          .select(summaryColumns)
          .from(files)
          .where(and(eq(files.orgId, projectId), scopeWhere(files, scope)))
          .orderBy(desc(files.createdAt), asc(files.id));

        return yield* decodeSummaries(
          Arr.map(rows, (row) => ({
            canDelete: false,
            createdAt: DateTime.makeUnsafe(row.createdAt),
            id: row.id,
            mime: row.mime,
            name: row.name,
            ownerId: row.ownerId,
            size: row.size,
          }))
        );
      }, Effect.mapError(toDatabaseError));

      const createFile = Effect.fn("db.createFile")(function* createFile(
        ownerId: string,
        input: {
          readonly bytes: Uint8Array;
          readonly ledgerPath: string;
          readonly mime: string;
          readonly name: string;
          readonly orgId: string;
        }
      ) {
        const tenantId = yield* currentTenantId(db).pipe(
          Effect.mapError(toDatabaseError)
        );

        if (tenantId === undefined) {
          return yield* new DatabaseError({
            cause: new Error("tenant context missing"),
          });
        }

        const createdAt = yield* DateTime.now;

        const summary: FileSummary = {
          canDelete: false,
          createdAt,
          id: yield* random.uuidV7(),
          mime: input.mime,
          name: input.name,
          ownerId,
          size: input.bytes.byteLength,
        };

        const [decoded] = yield* decodeSummaries([summary]);

        if (decoded === undefined) {
          return yield* new DatabaseError({
            cause: new Error("created file missing after decode"),
          });
        }

        yield* db
          .insert(files)
          .values({
            bytes: Buffer.from(input.bytes),
            createdAt: DateTime.toDateUtc(createdAt),
            id: decoded.id,
            ledgerPath: input.ledgerPath,
            mime: decoded.mime,
            name: decoded.name,
            orgId: input.orgId,
            ownerId,
            size: decoded.size,
            tenantId,
            updatedAt: DateTime.toDateUtc(createdAt),
          })
          .pipe(Effect.mapError(toDatabaseError));

        return decoded;
      });

      const downloadScoped = Effect.fn("db.downloadScoped")(
        function* downloadScoped(id: string, scope: ScopeFilter) {
          const [row] = yield* db
            .select({
              bytes: files.bytes,
              mime: files.mime,
              name: files.name,
            })
            .from(files)
            .where(and(eq(files.id, id), scopeWhere(files, scope)))
            .limit(1);

          if (row === undefined) {
            return yield* new NotFound({ id, resourceType: "File" });
          }

          return row;
        },
        Effect.mapError(toDatabaseError)
      );

      const deleteLocked = Effect.fn("db.deleteLocked")(function* deleteLocked(
        before: readonly { id: string }[],
        scope: ScopeFilter
      ) {
        const ids = Arr.map(before, (item) => item.id);

        if (ids.length === 0) {
          return [];
        }

        const rows = yield* db
          .delete(files)
          .where(and(inArray(files.id, ids), scopeWhere(files, scope)))
          .returning(summaryColumns);

        const decoded = yield* decodeSummaries(
          Arr.map(rows, (row) => ({
            canDelete: false,
            createdAt: DateTime.makeUnsafe(row.createdAt),
            id: row.id,
            mime: row.mime,
            name: row.name,
            ownerId: row.ownerId,
            size: row.size,
          }))
        );

        return Arr.map(decoded, (summary) => ({
          after: summary,
          id: summary.id,
        }));
      }, Effect.mapError(toDatabaseError));

      return FilesRepo.of({
        createFile,
        deleteLocked,
        downloadScoped,
        listScoped,
      });
    })
  );
}
