---
"relkit": patch
"@relkit/cli": patch
---

Fixed: a request that ends in the generic 500 writes one error record that names the function, route or middleware that failed. In development it adds the file and line of the throw, or each field that failed output validation with the type expected and received, never the value. The record prints above the line of the request. An error no function declares has `RELKIT_ERROR_UNDECLARED`, and a response that cannot be sent `RELKIT_RESPONSE_INVALID`. The response is unchanged.
