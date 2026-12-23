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

export const browserViewport = () => {
  const width = globalThis.innerWidth || 0;

  return {
    pointerCoarse:
      width > 0 && globalThis.matchMedia("(pointer: coarse)").matches,
    width,
  };
};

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

          const viewport = info.isNative
            ? { pointerCoarse: false, width: 0 }
            : browserViewport();

          return {
            ...viewport,
            hostLabel: info.model,
            isNative: info.isNative,
            latencyMs: info.isNative ? 14 : 22,
            locale,
            status: info.isNative
              ? "Native UI Thread Healthy"
              : "Browser DOM Healthy",
            timeZone,
            tracksScroll: tracksScrollOn[info.platform],
          };
        });
    })
  );
}
