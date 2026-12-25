import { Effect, FiberSet, Layer } from "effect";

export const oracleBridge = <ROut, E, RIn>(
  services: Layer.Layer<ROut, E, RIn>
) => {
  const started =
    Promise.withResolvers<
      <A, E2>(effect: Effect.Effect<A, E2, ROut>) => Promise<A>
    >();

  const layer = Layer.effectDiscard(
    Effect.gen(function* startBridge() {
      started.resolve(yield* FiberSet.makeRuntimePromise<ROut>());
    })
  ).pipe(Layer.provideMerge(services));

  const run = <A, E2>(effect: Effect.Effect<A, E2, ROut>): Promise<A> =>
    started.promise.then((runPromise) => runPromise(effect));

  return { layer, run };
};
