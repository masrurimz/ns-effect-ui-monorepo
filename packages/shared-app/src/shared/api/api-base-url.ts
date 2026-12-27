import * as Context from "effect/Context";
import * as Layer from "effect/Layer";
import * as Str from "effect/String";

export class ApiBaseUrl extends Context.Service<ApiBaseUrl, string>()(
  "shared/ApiBaseUrl"
) {
  static readonly layer = Layer.succeed(ApiBaseUrl, "");
}

export const normalizeApiBaseUrl = (url: string): string =>
  Str.endsWith(url, "/") ? Str.slice(url, 0, -1) : url;
