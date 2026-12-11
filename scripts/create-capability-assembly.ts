/**
 * Turns per-template creation measurements into capability entries, keeping only those that
 * measured the exact bytes being versioned. Versioning measures the default `minimal` template
 * itself and passes it in as the base; every other template comes from the measurement jobs'
 * `result.json` and reports. A template whose results are missing, unreadable, failed, or
 * measured another release, runtime or template bytes is left out with a reason, so an
 * assembly never fails the release: only the base measurement can.
 */
import { isDeepStrictEqual } from "node:util";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  CREATE_TEMPLATES,
  type CreateCapabilityEvidence,
  type CreateCapabilityIdentity,
  type CreateTemplate,
} from "create-relkit";
import type { NodeAssembly } from "./create-capability-node-summary.js";
import {
  failureReason,
  templateDigest,
  validateCreationReport,
} from "./release-create-evidence.js";

/** A template left out of the table, and why. */
export interface OmittedTemplate {
  readonly template: CreateTemplate;
  readonly reason: string;
}

/** One accepted template's reports, as the measurement wrote them. */
export interface AcceptedReports {
  readonly entry: CreateCapabilityEvidence;
  readonly fresh: string;
  readonly restart: string;
}

/** The table's entries, the reports behind the added ones, and the templates left out. */
export interface CapabilityAssembly {
  readonly entries: readonly CreateCapabilityEvidence[];
  readonly accepted: readonly AcceptedReports[];
  readonly omitted: readonly OmittedTemplate[];
  /** Entries and reports of the functional Node runs, when any ran. */
  readonly node?: NodeAssembly;
}

/**
 * Adds every measured template whose results match the versioned candidate to the base entry.
 * @param root - Repository root holding the versioned templates.
 * @param base - The entry versioning measured itself (the default `minimal` template).
 * @param results - Directory with one `<template>/result.json`, `fresh.json` and `restart.json` each.
 * @param identityFor - The running tool's identity for a template, as creation compares it.
 * @returns Entries in template order, base first among them; never rejects for a template's results.
 */
export async function assembleCapabilities(
  root: string,
  base: CreateCapabilityEvidence,
  results: string,
  identityFor: (template: CreateTemplate) => CreateCapabilityIdentity,
): Promise<CapabilityAssembly> {
  const accepted: AcceptedReports[] = [];
  const omitted: OmittedTemplate[] = [];
  for (const template of CREATE_TEMPLATES) {
    if (template === base.template) continue;
    try {
      accepted.push(await acceptTemplate(root, base, results, template, identityFor(template)));
    } catch (error) {
      omitted.push({ template, reason: failureReason(error) });
    }
  }
  const entries = CREATE_TEMPLATES.flatMap((template) => {
    if (template === base.template) return [base];
    return accepted.filter((item) => item.entry.template === template).map((item) => item.entry);
  });
  return { entries, accepted, omitted };
}

/**
 * Checks one template's recorded measurement against the candidate being versioned.
 * @returns The entry the table records and the reports it names.
 * @throws With the reason the template is left out.
 */
async function acceptTemplate(
  root: string,
  base: CreateCapabilityEvidence,
  results: string,
  template: CreateTemplate,
  identity: CreateCapabilityIdentity,
): Promise<AcceptedReports> {
  const directory = join(results, template);
  const text = await readFile(join(directory, "result.json"), "utf8").catch(() => {
    throw new Error("not measured: no result.json");
  });
  const result = parseResult(text);
  if (result.status !== "tested") throw new Error(`measurement failed: ${String(result.reason)}`);
  const release = identity.release;
  const entry: CreateCapabilityEvidence = {
    template,
    examples: base.examples,
    identity,
    templateDigest: await templateDigest(join(root, "templates/default/v1", template)),
    freshEvidence: `create-capabilities/${release}/${template}/fresh.json`,
    restartEvidence: `create-capabilities/${release}/${template}/restart.json`,
  };
  const measured = result.entry as Partial<CreateCapabilityEvidence> | undefined;
  if (!isDeepStrictEqual(measured?.identity, identity))
    throw new Error(
      `measured another candidate: ${JSON.stringify(measured?.identity)} is not ${JSON.stringify(identity)}`,
    );
  if (measured?.templateDigest !== entry.templateDigest)
    throw new Error(
      `measured other template bytes: digest ${String(measured?.templateDigest)} is not ${entry.templateDigest}`,
    );
  if (measured?.examples !== entry.examples) throw new Error("measured other example choices");
  const fresh = await readFile(join(directory, "fresh.json"), "utf8");
  const restart = await readFile(join(directory, "restart.json"), "utf8");
  validateCreationReport(JSON.parse(fresh), entry, "fresh");
  validateCreationReport(JSON.parse(restart), entry, "restart");
  return { entry, fresh, restart };
}

function parseResult(text: string): Record<string, unknown> {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    throw new Error(`unreadable result.json: ${failureReason(error)}`);
  }
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new Error("unreadable result.json: not an object");
  return value as Record<string, unknown>;
}

/** Reasons that mean a template or Node run was not measured at all. */
const NOT_MEASURED = /^not (?:measured: no result\.json|run: no report)$/u;

/** What certification prints about templates and Node runs left out of the table. */
export interface LeftOutNotices {
  /** One per left-out item that deserves attention. */
  readonly warnings: readonly string[];
  /** One plain line for items that were simply not measured, when nobody expected them. */
  readonly log?: string;
}

/**
 * Decides how loudly to report what the table leaves out. The Release version job expects the
 * verifying run's measurements (`RELKIT_CREATE_MEASUREMENTS=expected`), so anything missing there
 * warns; the pull request rehearsal provides none, so missing measurements are one plain line.
 * A measurement that was provided but rejected always warns.
 * @param leftOut - Templates and Node runs left out, with their reasons.
 * @param expected - Whether this run expected measurements to be provided.
 * @returns The warnings and the plain line to print.
 */
export function leftOutNotices(
  leftOut: readonly { readonly template: string; readonly reason: string }[],
  expected: boolean,
): LeftOutNotices {
  const message = (item: { template: string; reason: string }) =>
    `${item.template} is left out of the creation table: ${item.reason}`;
  if (expected) return { warnings: leftOut.map(message) };
  const missing = leftOut.filter((item) => NOT_MEASURED.test(item.reason));
  return {
    warnings: leftOut.filter((item) => !NOT_MEASURED.test(item.reason)).map(message),
    ...(missing.length === 0
      ? {}
      : {
          log: `No creation measurements were provided for ${missing.length} template runs; the table records the default template and any provided measurement.`,
        }),
  };
}
