---
"relkit": minor
"@relkit/cli": minor
---

A route takes `request: http.override({ sku: http.query("sku") })`, which maps the listed input fields and infers every other field as a route without `request` does; a key that is not an input field is a type error.
