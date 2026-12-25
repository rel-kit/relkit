# Adapter sheet: Web Push

Status: prepared, not built. The push contract cannot carry it yet: see "Contract additions". Build it from
this sheet and `templates/push-provider-starter`, following the guide "Author a push adapter". When the
adapter ships, delete this sheet: its facts move into the adapter's tests and its documentation page.

Web Push has no provider account. The server signs with its own key pair and calls the push service of each
browser: Google's, Mozilla's, Apple's or Microsoft's.

## Names

| Item                     | Value                                                                                             |
| ------------------------ | ------------------------------------------------------------------------------------------------- |
| Package                  | `@relkit/web-push`                                                                                |
| Factory                  | `webPush()`                                                                                       |
| Adapter id               | `web-push`                                                                                        |
| Variables                | `WEB_PUSH_PUBLIC_KEY`, `WEB_PUSH_PRIVATE_KEY` (secret), `WEB_PUSH_SUBJECT`                        |
| Option for each variable | `publicKey`, `privateKey` (a secret environment binding), `subject` (a `mailto:` or `https:` URL) |
| Other options            | `appUrl`, `timeout`                                                                               |
| `provider` fields        | those of the browser's notification, such as `icon`, `badge`, `tag` and `actions`                 |

## Contract additions

| Addition                | Why                                                                                                                                                                                  |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A third kind of address | A browser's subscription is an `endpoint` and two keys, `p256dh` and `auth`. `token` and `fid` hold one text. The device table, its registration input and `addresses` each need it. |

## The endpoint is an address a user writes

The server calls whatever URL a client registered. Without a check, a user registers an address inside your
network and the server calls it: a request forgery. Check at registration and again before each call.

- `https:` only, on the default port, with no user or password in the URL.
- The host is on this list, compared as a whole or as a dot and the suffix, never with `includes`:

| Browser | Host                                |
| ------- | ----------------------------------- |
| Chrome  | `fcm.googleapis.com`                |
| Firefox | `updates.push.services.mozilla.com` |
| Safari  | `*.push.apple.com`                  |
| Edge    | `*.notify.windows.com`              |

- `redirect: "manual"`: a redirect leaves the list. Treat one as `refused`, scope `message`.
- The endpoint is a secret: whoever has it and the keys can write to that browser. It never goes into a
  reason, a log or a span.
- The list changes with the browsers. Keep it in one file, with its source and the date.

## The key pair

One pair, for the life of the app. A subscription belongs to the public key it was made with.

- Lose or change the private key, and every subscription is dead. Every browser has to subscribe again, on a
  visit of its user.
- Back it up outside the server, before the first subscription. The page says so first.
- Development, staging and production each have their own pair.

## Endpoint and authentication

- `POST` to the subscription's `endpoint`.
- `Authorization: vapid t=<JWT>, k=<public key>`. The JWT is ES256: `aud` is the endpoint's origin, `exp` at
  most 24 hours ahead, `sub` the subject. Keep one per origin; Apple asks for a new one at most once an hour.
- The body is encrypted for the subscription with `Content-Encoding: aes128gcm`, in one record. WebCrypto has
  all it needs: P-256 ECDH, HKDF with SHA-256, AES-128-GCM.

## Fields of send

| RelKit field                               | Web Push                                                                                  |
| ------------------------------------------ | ----------------------------------------------------------------------------------------- |
| `title`, `body`, `url`, `imageUrl`, `data` | JSON in the encrypted body. The app's service worker shows it.                            |
| `urgency`                                  | header `Urgency`: `low`, `normal`, `high`                                                 |
| `collapseKey`                              | header `Topic`, 32 characters of URL-safe Base64 at most, a hash of any other; also `tag` |
| `ttl`                                      | header `TTL`, in seconds. Required.                                                       |
| the idempotency key                        | none. In the body, for the service worker to drop a repeat.                               |
| `localized`                                | none: each device gets its own language                                                   |
| ID returned                                | none                                                                                      |

`Topic` replaces only a push that still waits. `tag` replaces one on the screen.

| Answer                   | Outcome                                       |
| ------------------------ | --------------------------------------------- |
| 201, 202                 | `accepted`                                    |
| 404, 410                 | `gone`: the subscription has ended            |
| 400, 413, a redirect     | `refused`, scope `message`                    |
| 401, 403                 | `refused`, scope `message`: see "Known traps" |
| 429 (`Retry-After`), 5xx | `retry`                                       |

## Capabilities

| Capability  | Declared                         | Endpoint                           |
| ----------- | -------------------------------- | ---------------------------------- |
| `targets`   | `"device"`, with the new address | the subscription's                 |
| `audiences` | no                               | none: one call per browser         |
| `groups`    | no                               | none                               |
| `languages` | no                               | none                               |
| `cancel`    | no                               | none that every push service has   |
| `forget`    | no                               | none: RelKit's own row is the last |
| `identity`  | no                               | none                               |

## Limits

- 3,993 bytes of text before encryption. RelKit's own limit for a user is 3,000.

## Known traps

- A 401 or a 403 can be the one subscription, made with an older public key, and not the pair. A connection
  that rests for it stops everybody's pushes, so it is refused for the message. A wrong key shows at the
  start: check there that the private key belongs to the public one.
- A 201 says that the push service took it, not that a browser showed it.
- Safari takes the permission away from a site whose pushes show nothing. The service worker always shows one.
- A 404 from Apple also means a wrong path. The path is the browser's own, so the subscription is useless
  either way.

## Sources

All read on 25 December 2026.

- The protocol: https://www.rfc-editor.org/rfc/rfc8030
- Encryption: https://www.rfc-editor.org/rfc/rfc8291
- VAPID: https://www.rfc-editor.org/rfc/rfc8292
- Apple: https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers
- Microsoft: https://learn.microsoft.com/en-us/windows/apps/develop/notifications/push-notifications/wns-overview
- The hosts in use: https://github.com/pushpad/known-push-services
- The subscription: https://developer.mozilla.org/en-US/docs/Web/API/PushSubscription

## Acceptance checks

- The push conformance suite, with the capabilities above declared.
- Encryption against the test vector of RFC 8291, section 5, and the JWT against a WebCrypto check.
- An endpoint of `http:`, `localhost`, a private address, `fcm.googleapis.com.example.com` and
  `examplepush.apple.com` is refused at registration and before a call; a redirect is not followed.
- A private key that does not belong to the public key stops the start and names both variables.
- No reason, error or log holds the endpoint, `p256dh`, `auth` or the private key.
- The page opens with the backup of the key pair.
