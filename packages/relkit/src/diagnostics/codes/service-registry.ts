/**
 * Codes `relkit service diff` and `relkit service info` report when they read a contract from the
 * project's registry or the installed package (Labs).
 */
import type { DiagnosticCodeEntry } from "./codes.types.js";

/** The codes of `relkit service`, with what happened and the next step. */
export const serviceRegistryCodes = [
  {
    code: "RELKIT_SERVICE_REGISTRY_UNREACHABLE",
    title: "The package registry could not be reached",
    happened:
      "`relkit service diff` or `relkit service info` asked the project's registry for a package, and the request failed or the registry answered with an error. The registry comes from `npm_config_registry`, the project's `.npmrc`, the user's `.npmrc`, or `https://registry.npmjs.org/`. The message carries the registry's answer.",
    fix: "Check the network and the `registry=` line of `.npmrc`, then run the command again.",
  },
  {
    code: "RELKIT_SERVICE_REGISTRY_DENIED",
    title: "The package registry refused the login",
    happened:
      "The project's registry answered 401 or 403: it asks for a token, or the token it got may not read the package.",
    fix: "Add a line such as `//registry.example.com/:_authToken=${NPM_TOKEN}` for the registry's host to `.npmrc`, or renew the token, and check that it may read the package.",
  },
  {
    code: "RELKIT_SERVICE_REGISTRY_NOT_FOUND",
    title: "The registry has no such package or version",
    happened:
      "`relkit service diff` or `relkit service info` asked the project's registry for a version of a package, and the registry does not have it. The message lists the versions it has.",
    fix: "Pick a version the message lists, and check the package's name.",
  },
  {
    code: "RELKIT_SERVICE_REGISTRY_CONTRACT",
    title: "A published version has no RelKit contract",
    happened:
      "The tarball of the version has no `dist/contract.json`, or it is not valid JSON. `relkit build` writes that file for a package with an exported service, so the version was not built with it or exports no service.",
    fix: "Pick a version built with `relkit build`, or ask the package's author to publish one.",
  },
  {
    code: "RELKIT_SERVICE_CONTRACT_INVALID",
    title: "A service contract cannot be read",
    happened:
      "`relkit build` writes the contract of an exported service to `dist/contract.json` of the package. The installed package has no such file, or it is not valid JSON.",
    fix: "Install the package again. In the package's own project, run `relkit build` again.",
  },
  {
    code: "RELKIT_SERVICE_PROVENANCE_UNKNOWN",
    title: "Where a package was built is not known",
    happened:
      "RelKit looks up the provenance of an imported package in the registry. The version has no attestation, or the registry did not answer. This is a warning: the import is complete.",
    fix: "Check the package and its author yourself. Provenance says where a package was built, not that its code is safe.",
  },
  {
    code: "RELKIT_SERVICE_UNKNOWN",
    title: "The service to read is not found",
    happened:
      "`relkit service diff` or `relkit service info` was given a name that is not an imported service's folder (`src/services/<name>/service.ts` calling `importService`), not an exported service of the package in the current folder, and not an installed package. Or the package an import names is not installed, or an exported service has not been built yet.",
    fix: "Give an import's folder, an installed package, or `<package>@<version>` to read from the registry. In a package, run `relkit build` first.",
  },
  {
    code: "RELKIT_SERVICE_USAGE",
    title: "A relkit service command is missing an argument",
    happened:
      "`relkit service diff` needs a name and `--to <version>`, and `relkit service info` needs a package or an import's folder.",
    fix: "Run `relkit service diff <name> --to <version>` or `relkit service info <package>[@<version>]`.",
  },
] as const satisfies readonly DiagnosticCodeEntry[];
