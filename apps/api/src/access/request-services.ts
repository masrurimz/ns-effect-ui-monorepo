import { Access } from "@ns-effect-ui/contracts";
import {
  AccessRepo,
  AlertsRepo,
  Database,
  FilesRepo,
  InvoicesRepo,
  ProjectsRepo,
  TasksRepo,
  TeamRepo,
  WorkspaceRepo,
} from "@ns-effect-ui/db";
import { Context, Effect } from "effect";
import { SecureRandom } from "effect/crypto";

import { withCurrentSubject } from "./current-subject.ts";

const services = [
  Access,
  AccessRepo,
  AlertsRepo,
  Database,
  FilesRepo,
  InvoicesRepo,
  ProjectsRepo,
  TasksRepo,
  TeamRepo,
  WorkspaceRepo,
  SecureRandom.SecureRandom,
] as const;

export const requestServices = Effect.context<
  Context.Service.Identifier<(typeof services)[number]>
>().pipe(Effect.map(Context.pick(...services)));

export const subjectRunner = Effect.map(
  requestServices,
  (context) =>
    <A, E, R>(effect: Effect.Effect<A, E, R>) =>
      withCurrentSubject(effect).pipe(Effect.provideContext(context))
);
