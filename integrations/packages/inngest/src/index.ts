import {
  defineConnectionContract,
  defineIntegrationReference,
  defineLocalRecipeReference,
  defineProviderAdapter,
  defineProviderBehavior,
  defineProviderCapability,
  defineProviderFeature,
  isBindingValueRef,
  type BindingValueRef,
  type ProviderAdapter,
  type ProviderBehavior,
  type ProviderConnectionValues,
} from "relkit/provider";
import {
  serializeJobsServiceOptions,
  validateJobsServiceOptions,
  type JobsServiceBehavior,
  type JobsServiceOptions,
} from "relkit/jobs";

const job = defineProviderCapability("job");
const durable = defineProviderFeature(job, "durable");
const retryable = defineProviderFeature(job, "retryable");
const observation = defineProviderFeature(job, "observation");
const progress = defineProviderFeature(job, "progress");
const schedules = defineProviderFeature(job, "native-scheduling");
const integration = defineIntegrationReference("inngest");
const localRecipe = defineLocalRecipeReference(integration, "inngest-docker", 2);
const connectionContract = defineConnectionContract({
  appId: { required: false, authoredValue: "fallback", default: "relkit" },
  baseUrl: { required: true, authoredValue: "fallback" },
  eventKey: { required: false, sensitive: true, authoredValue: "fallback" },
  signingKey: { required: false, sensitive: true, authoredValue: "fallback" },
  serveOrigin: { required: false, authoredValue: "fallback" },
  appVersion: { required: false, authoredValue: "fallback", default: "relkit" },
});

type SecretReference = BindingValueRef<string, string, "secret-string">;
type TextReference = BindingValueRef<string, string, "string">;

/** @experimental */
export interface InngestOptions extends JobsServiceOptions {
  readonly appId?: string;
  readonly baseUrl?: string | URL | TextReference;
  readonly eventKey?: SecretReference;
  readonly signingKey?: SecretReference;
  readonly serveOrigin?: string | URL | TextReference;
  readonly appVersion?: string;
  readonly native?: Readonly<Record<string, import("relkit/contracts").JsonValue>>;
}

/** @experimental */
export type InngestBehavior = JobsServiceBehavior;
/** @experimental */
export type InngestAdapter<Options extends InngestOptions = InngestOptions> = ProviderAdapter<
  typeof job,
  "inngest",
  ProviderConnectionValues,
  ProviderBehavior<InngestBehavior>
>;

/** @experimental */
export const inngestIntegration = integration;
/** @experimental */
export const inngestConnectionContract = connectionContract;
/** @experimental */
export const inngestLocalRecipe = localRecipe;

/** The variables an entry of `providers` reads for the fields no option gives, with no key
 * prefix. `INNGEST_BASE_URL` is required. @experimental */
export const inngestVariables = {
  baseUrl: { name: "INNGEST_BASE_URL", type: "string" },
  eventKey: { name: "INNGEST_EVENT_KEY", type: "secret-string" },
  signingKey: { name: "INNGEST_SIGNING_KEY", type: "secret-string" },
  serveOrigin: { name: "INNGEST_SERVE_ORIGIN", type: "string" },
} as const;

/** Defines an Inngest job service for `providers` without importing the SDK. Without options it
 * reads `INNGEST_BASE_URL`, `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY` and `INNGEST_SERVE_ORIGIN`;
 * the address has no default. @experimental */
export function inngest<const Options extends InngestOptions = InngestOptions>(
  options: Options = {} as Options,
): InngestAdapter<Options> {
  assertOptions(options);
  return defineProviderAdapter({
    integration,
    capability: job,
    adapterId: "inngest",
    connectionContract,
    connection: {
      ...(options.appId === undefined ? {} : { appId: options.appId }),
      ...(options.baseUrl === undefined ? {} : { baseUrl: urlValue(options.baseUrl) }),
      ...(options.eventKey === undefined ? {} : { eventKey: options.eventKey }),
      ...(options.signingKey === undefined ? {} : { signingKey: options.signingKey }),
      ...(options.serveOrigin === undefined ? {} : { serveOrigin: urlValue(options.serveOrigin) }),
      ...(options.appVersion === undefined ? {} : { appVersion: options.appVersion }),
    },
    behavior: defineProviderBehavior(serializeJobsServiceOptions(options, options.native)),
    features: [durable, retryable, observation, progress, schedules],
    localRecipe,
    variables: inngestVariables,
  }) as InngestAdapter<Options>;
}

function assertOptions(options: InngestOptions): void {
  if (options === null || typeof options !== "object" || Array.isArray(options))
    throw new TypeError("Inngest options must be an object");
  validateJobsServiceOptions(options);
  const keys = new Set([
    "appId",
    "baseUrl",
    "eventKey",
    "signingKey",
    "serveOrigin",
    "appVersion",
    "native",
    "limits",
    "workers",
    "observation",
    "maxElapsed",
    "hookTimeout",
    "shutdownGrace",
  ]);
  for (const key of Object.keys(options))
    if (!keys.has(key)) throw new TypeError(`Unknown Inngest option "${key}"`);
  for (const [name, value] of [
    ["appId", options.appId],
    ["appVersion", options.appVersion],
  ] as const)
    if (value !== undefined && (typeof value !== "string" || value.trim() === ""))
      throw new TypeError(`Inngest ${name} is invalid`);
  for (const [name, value] of [
    ["eventKey", options.eventKey],
    ["signingKey", options.signingKey],
  ] as const)
    if (
      value !== undefined &&
      (!isBindingValueRef(value) || value.type !== "secret-string" || !value.sensitive)
    )
      throw new TypeError(`Inngest ${name} must be a named secret binding value`);
  urlValue(options.baseUrl);
  urlValue(options.serveOrigin);
}

function urlValue(value: undefined): undefined;
function urlValue(value: string | URL | TextReference): string | TextReference;
function urlValue(
  value: string | URL | TextReference | undefined,
): string | TextReference | undefined;
function urlValue(
  value: string | URL | TextReference | undefined,
): string | TextReference | undefined {
  if (value === undefined || isBindingValueRef(value)) return value;
  const url = value instanceof URL ? value : new URL(value);
  if (url.protocol !== "http:" && url.protocol !== "https:")
    throw new TypeError("Inngest URL must use http or https");
  return url.toString();
}
