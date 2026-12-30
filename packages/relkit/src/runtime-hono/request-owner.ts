/** Names the function, route or middleware a request was in when it failed. */
import type { Context } from "hono";
import type { HttpTriggerRegistration, RegistrationPlan } from "../graph/index.js";
import type { ResponseMode } from "./response-mapping.types.js";

/** Whose code a failed request or background work ran, and the file that declares it. */
export interface RequestOwner {
  readonly kind: "function" | "route" | "middleware" | "task";
  readonly id: string;
  /** Project-relative path of the declaration. */
  readonly file?: string;
  /** Finds the file of a function this code called, which can be the one that failed. */
  readonly functionFile?: (functionId: string) => string | undefined;
}

const REQUEST_OWNER = "relkitRequestOwner";

/**
 * Names the owner of a route: its function, or the route itself when it has its own handler.
 * @param trigger - The matched route.
 * @param plan - The registered functions with their files.
 * @returns The owner.
 */
export function routeOwner(trigger: HttpTriggerRegistration, plan: RegistrationPlan): RequestOwner {
  const { id, targetFunctionId, config, source } = trigger;
  const functionFile = functionFiles(plan);
  if (config.rawHandler === true) {
    return { kind: "route", id, file: source.file, functionFile };
  }

  const file = functionFile(targetFunctionId);

  return {
    kind: "function",
    id: targetFunctionId,
    functionFile,
    ...(file === undefined ? {} : { file }),
  };
}

/**
 * Names a middleware.
 * @param id - The middleware whose handler runs.
 * @param plan - The registered middleware with its files.
 * @returns The owner.
 */
export function middlewareOwner(id: string, plan: RegistrationPlan): RequestOwner {
  const node = plan.middlewares.find((candidate) => candidate.id === id);

  return {
    kind: "middleware",
    id,
    functionFile: functionFiles(plan),
    ...(node === undefined ? {} : { file: node.source.file }),
  };
}

function functionFiles({ functions }: RegistrationPlan) {
  return (id: string) => functions.find((node) => node.id === id)?.source.file;
}

/**
 * Names a request that reached no code of the application by its path. A path can hold an
 * identifier of a customer, so only development shows it.
 * @param path - The path of the request.
 * @param mode - The mode of the application.
 * @returns The owner, or undefined outside development.
 */
export function unmatchedOwner(
  path: string,
  mode: ResponseMode | undefined,
): RequestOwner | undefined {
  return mode === "development" ? { kind: "route", id: path } : undefined;
}

/**
 * Marks whose code runs from here on.
 * @param context - The request.
 * @param owner - The function, route or middleware.
 */
export function setRequestOwner(context: Context, owner: RequestOwner): void {
  context.set(REQUEST_OWNER, owner);
}

/**
 * Reads whose code ran last.
 * @param context - The request.
 * @returns The owner, or undefined before any code of the application ran.
 */
export function requestOwner(context: Context): RequestOwner | undefined {
  const owner: RequestOwner | undefined = context.get(REQUEST_OWNER);

  return owner;
}
