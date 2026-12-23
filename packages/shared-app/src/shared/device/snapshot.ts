import { DeviceInfo } from "@effect/ui-nativescript/Platform";
import type { DeviceInfoData } from "@effect/ui-nativescript/Platform";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Query } from "effect/ui";

const tracksScrollOn: Record<DeviceInfoData["platform"], boolean> = {
  android: true,
  ios: true,
  linux: false,
  macos: false,
  test: true,
  web: true,
  windows: false,
};

const SnapshotSchema = Schema.Struct({
  hostLabel: Schema.String,
  isNative: Schema.Boolean,
  latencyMs: Schema.Finite,
  locale: Schema.String,
  pointerCoarse: Schema.Boolean,
  status: Schema.String,
  timeZone: Schema.String,
  tracksScroll: Schema.Boolean,
  width: Schema.Finite,
});

export type Snapshot = typeof SnapshotSchema.Type;

export class FetchSnapshot extends Query.Service<FetchSnapshot>()(
  "app/FetchSnapshot",
  {
    args: { cycle: Schema.Finite },
    error: Schema.Never,
    staleTime: "30 seconds",
    success: SnapshotSchema,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const { info } = yield* DeviceInfo;

      const { locale, timeZone: zoneName } =
        new Intl.DateTimeFormat().resolvedOptions();

      const timeZone = zoneName ?? "UTC";

      return () =>
        Effect.gen(function* fetch() {
          yield* Effect.sleep("120 millis");

          return {
            hostLabel: info.model,
            isNative: info.isNative,
            latencyMs: info.isNative ? 14 : 22,
            locale,
            pointerCoarse: info.isNative
              ? false
              : globalThis.matchMedia("(pointer: coarse)").matches,
            status: info.isNative
              ? "Native UI Thread Healthy"
              : "Browser DOM Healthy",
            timeZone,
            tracksScroll: tracksScrollOn[info.platform],
            width: info.isNative ? 0 : globalThis.innerWidth || 0,
          };
        });
    })
  );
}
