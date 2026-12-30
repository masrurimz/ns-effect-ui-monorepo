import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { Digest, Mac, SecureRandom } from "effect/crypto";
import * as Hex from "effect/encoding/Hex";
import * as Rec from "effect/Record";

const secret = "test-secret-for-fixed-hash";

const fixedInputs = ["user@example.com", "agt_fixedtoken123", ""] as const;

describe("crypto hashes match the previous hand-written code", () => {
  it.effect("hmacSha256 hex matches the recorded values", () =>
    Effect.gen(function* hmacCases() {
      const mac = yield* Mac.Mac;

      const key = yield* Mac.key(
        Mac.hmacSha256,
        new TextEncoder().encode(secret)
      );

      const values = yield* Effect.forEach(fixedInputs, (value) =>
        mac
          .sign(key, new TextEncoder().encode(value))
          .pipe(
            Effect.map((signature) => [value, Hex.encode(signature)] as const)
          )
      );

      expect(Rec.fromEntries(values)).toEqual({
        "": "edac6faa8d6aee16de65c3a43c73a171f3b8347df615cc38ea81632b191ce308",
        agt_fixedtoken123:
          "943f91504877538f51c11fc321757fdc711f85a48df1a10e7fe5c2c02c25f3d3",
        "user@example.com":
          "6196f6df8a8496f3504b00d31ad0d47d5ce1bff455518fa197a0108b08ac39e0",
      });
    }).pipe(
      Effect.provide(
        Mac.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto))
      )
    )
  );

  it.effect("sha256 hex matches the recorded values", () =>
    Effect.gen(function* digestCases() {
      const digestService = yield* Digest.Digest;

      const values = yield* Effect.forEach(fixedInputs, (value) =>
        digestService
          .digestHex(Digest.sha256, new TextEncoder().encode(value))
          .pipe(Effect.map((hex) => [value, hex] as const))
      );

      expect(Rec.fromEntries(values)).toEqual({
        "": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
        agt_fixedtoken123:
          "94988d2163ee21daea8a122efd53c9fbd6d0b1c25dcd8a143e4839bd23c498ef",
        "user@example.com":
          "b4c9a289323b21a01c3e940f150eb9b8c542587f1abfd8f0e1cc1ffc5e475514",
      });
    }).pipe(Effect.provide(Digest.layerWebCrypto))
  );
});
