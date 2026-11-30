import * as Output from "alchemy/Output";
import * as Effect from "effect/Effect";

import { TwitchApp } from "../app.ts";
import type { Conduit } from "./Conduit.ts";
import {
  conduitIdEnvName,
  eventSubPath,
  type EventSubConsumer,
  type SubscriptionType,
} from "./EventSource.ts";
import { makeConsumer } from "./EventSourceLive.ts";
import { subscriptions } from "./registry.ts";

/**
 * The conduit-level subscription manager: create and delete app-token
 * subscriptions on a conduit without going through an ingress consumer.
 *
 * Reads `TwitchApp` and binds the conduit id during init, then performs all
 * Helix calls at runtime. Provide `twitchAppLayerConfigFetch` (or another
 * `TwitchApp` layer) around the host.
 */
export const manage = (
  conduit: Pick<Conduit, "LogicalId" | "conduitId">,
): Effect.Effect<EventSubConsumer<SubscriptionType>, never, TwitchApp> =>
  Effect.gen(function* () {
    const app = yield* TwitchApp;
    const conduitId = yield* Output.named(
      conduit.conduitId,
      `${conduitIdEnvName(conduit)}_MANAGER`,
    );
    return makeConsumer<SubscriptionType>({
      app,
      conduit: conduit.LogicalId,
      path: eventSubPath(conduit),
      types: Object.keys(subscriptions) as ReadonlyArray<SubscriptionType>,
      conduitId,
    });
  });
