---
"@relkit/cli": minor
---

In production, the server now accepts a `POST`, `PUT`, `PATCH` or `DELETE` that has no `Origin`, no `Referer`, no `Sec-Fetch-Site` and no cookie, as webhook providers send it. Before, it answered `403` `origin-denied`. This holds for every route, `/mcp` and auth paths included. That `403` never replaced access control, since any script can send an `Origin`: a route that must not be public needs `auth` or a signature check, and both run as before. Browsers and WebSocket connections still need an allowed origin.
