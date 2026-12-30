import type { AccessSubject } from "@ns-effect-ui/domain";
import { Context } from "effect";

export interface CurrentSubjectService {
  readonly subject: AccessSubject;
  readonly tenantId: string;
}

/** @effect-leakable-service */
export class CurrentSubject extends Context.Service<
  CurrentSubject,
  CurrentSubjectService
>()("contracts/CurrentSubject") {}
