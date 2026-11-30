# @brendonovich/alchemy-twitch

Twitch EventSub resources for [Alchemy](https://alchemy.run) v2, written with [Effect](https://effect.website) v4.

- `Twitch.EventSub.Conduit`: an EventSub conduit owned by your Twitch app.
- `Twitch.EventSub.manage`: creates and deletes the conduit's app-token subscriptions.
- `Twitch.EventSub.consume`: points the conduit at a Cloudflare Worker, verifies Twitch's signed webhook deliveries and hands you typed, decoded notifications.
- `Twitch.providers()`: the Alchemy providers for these resources.

## Install

```sh
pnpm add @brendonovich/alchemy-twitch alchemy @alchemy.run/cloudflare effect
```

## EventSub example

```ts
import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Effect from "effect/Effect";
import * as HttpServerResponse from "effect/http/HttpServerResponse";
import * as Twitch from "@brendonovich/alchemy-twitch";

export class Bot extends Cloudflare.Worker<Bot>()(
  "TwitchBot",
  { main: import.meta.url },
  Effect.gen(function* () {
    const conduit = yield* Twitch.EventSub.Conduit("BotConduit");
    const subscriptions = yield* Twitch.EventSub.manage(conduit, [
      "channel.follow",
      "stream.online",
    ]);
    yield* Twitch.EventSub.consume(
      conduit,
      ["channel.follow", "stream.online"],
      (event) => {
        switch (event.type) {
          case "channel.follow":
            return Effect.log(`${event.payload.user_login} followed`);
          case "stream.online":
            return Effect.log(`${event.payload.broadcaster_user_login} went live`);
        }
      },
    );

    return {
      // Subscribe a channel at runtime, e.g. from an OAuth callback.
      fetch: Effect.all([
        subscriptions.subscribe("channel.follow", { broadcaster_user_id: "123", moderator_user_id: "456" }),
        subscriptions.subscribe("stream.online", { broadcaster_user_id: "123" }),
      ]).pipe(Effect.as(HttpServerResponse.text("subscribed")), Effect.orDie),
    };
  }).pipe(
    Effect.provide(Twitch.EventSub.EventSubSourceLive),
    Effect.provide(Twitch.twitchAppLayerConfigFetch),
  ),
) {}
```

Add `Twitch.providers()` to your stack's providers, set `TWITCH_CLIENT_ID` and `TWITCH_CLIENT_SECRET`, and deploy. Deploying creates the conduit and points it at the Worker; the Worker verifies each delivery and calls your handler with a typed event. A fuller bot is in [`example/`](./example).

`manage(conduit, types)` is the subscription-side handle: it reads `TwitchApp` and binds the conduit id during init, then performs every Helix call at runtime. The `types` list only determines `subscriptions.scopes` for consent; it does not restrict `subscribe`. `consume` is the ingress side: it owns the shard, route, secret and handler. Subscriptions belong to the conduit, so they do not depend on a consumer or on where deliveries go.

### Notes

- Conduits are kept when the resource is destroyed, because deleting a conduit drops every subscription on it. A Twitch app can own at most five conduits; to manage one that already exists, use `Conduit("BotConduit", { adopt: { conduitId } })`.
- The user a condition names must have granted the topic's scopes. `subscriptions.scopes` lists every scope the managed topics need, and `Twitch.authorizeUrl({ clientId, redirectUri, scopes: subscriptions.scopes, state })` builds the Twitch consent link for them.
- `subscribe` succeeds with `created: false` if the subscription already exists. `unsubscribe` succeeds for ids Twitch doesn't know.
- Revocations are logged and acknowledged. A failing handler returns 500 so Twitch retries the delivery.

### Supported subscription types

Every type in [Twitch's EventSub reference](https://dev.twitch.tv/docs/eventsub/reference/) that can be delivered over a conduit, at its latest version (all of them except the webhook-only `drop.entitlement.grant`). `src/eventsub/schemas.ts` and `src/eventsub/subscriptions.ts` are generated from those docs with `pnpm generate`; each type's documented example payload is a test fixture.

Fields Twitch documents as enums decode any string, so new values don't reject an event.

### Without Alchemy

The webhook helpers work on their own. `Twitch.EventSub.decodeWebhook({ headers, body, secret })` checks the HMAC signature and the ten-minute timestamp window, then returns a `verification`, `notification` or `revocation` delivery. `Twitch.EventSub.decodeEvent(type, event)` decodes a notification payload.

## Development

```sh
pnpm install
pnpm typecheck
pnpm test
```
