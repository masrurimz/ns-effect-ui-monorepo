import type { Option } from "effect";
import { Context } from "effect";

export class RequestedTenant extends Context.Service<
  RequestedTenant,
  Option.Option<string>
>()("domain/RequestedTenant") {}
