import type { StandardSchemaV1 } from "relkit/schema";
import type { TestRuntime } from "./runtime.js";

/** Native function-backed HTTP route and its declared exposure/validation contract. */
export type TestFunctionRoute = {
  readonly method: string;
  readonly path: string;
  readonly request: unknown;
  readonly target: Parameters<TestRuntime["invoke"]>[0] & {
    readonly input: StandardSchemaV1;
    readonly output: StandardSchemaV1;
    readonly errors?: readonly {
      readonly id: string;
      readonly data: StandardSchemaV1;
      readonly http?: { readonly status: number };
    }[];
  };
  readonly responses: readonly {
    readonly kind?: string;
    readonly id?: string;
    readonly status?: number;
    readonly errorId?: string;
  }[];
  /** The route's `response` option, applied to successful responses. */
  readonly response?: (output: never) => unknown;
  readonly auth?: "required";
};

/** Raw native HTTP route preserving its original handler and method contract. */
export type TestRawRoute = {
  /** `ALL`, or the one HTTP method a route map's raw entry serves. */
  readonly method: "ALL" | "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";
  readonly path: string;
  readonly handler: (request: Request) => Response | Promise<Response>;
  readonly auth?: { readonly kind: "better-auth" };
};

/** Supported native function or raw HTTP route declaration. */
export type TestRoute = TestFunctionRoute | TestRawRoute;

/** Native authored route descriptor accepted by application HTTP wiring. */
export type AuthoredRoute = Omit<TestFunctionRoute, "method" | "path" | "request" | "responses"> & {
  readonly accept?: "application/json" | "multipart/form-data";
  readonly request?: unknown;
  readonly responses?: TestFunctionRoute["responses"];
  readonly successStatus?: number;
  readonly response?: (output: never) => unknown;
  readonly auth?: "required";
};
