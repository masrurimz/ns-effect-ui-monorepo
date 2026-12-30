import { Context } from "effect";
import type { Effect } from "effect";

export interface DenialEntry {
  readonly actChain?: readonly string[] | undefined;
  readonly actorId?: string | undefined;
  readonly action: string;
  readonly after?: unknown;
  readonly approvalId?: string | undefined;
  readonly before?: unknown;
  readonly decision: "allow" | "deny";
  readonly reasons: readonly string[];
  readonly resourceId: string | null;
  readonly resourceType: string;
  readonly subjectId: string;
}

export class DenialRecorder extends Context.Service<
  DenialRecorder,
  {
    readonly flush: Effect.Effect<void>;
    readonly record: (entry: DenialEntry) => Effect.Effect<void>;
  }
>()("api/DenialRecorder") {}
