/**
 * The `services` option of `importService` (design D18, Labs): for each sibling export the export
 * calls, the folder of the application that imports it, typed from the generated registry's
 * `Relkit.ImportedFolders`. With one such folder the key is optional, with several it is required
 * and lists them, and with none it shows what to import.
 */
import type { ExportContract } from "./export-contract.types.js";
import type { Fit } from "./import-fit.types.js";

/** The folders whose import mounts the export `Service` of the package `Package`. */
type FoldersImporting<Package, Service, Folders> = {
  readonly [Folder in keyof Folders]: Folders[Folder] extends {
    readonly package: Package;
    readonly export: Service;
  }
    ? Folder
    : never;
}[keyof Folders] &
  string;

/** The rule of design D18 for one sibling: the folders that import it, with the message for none. */
type SiblingFit<Contract extends ExportContract, Sibling extends string, Folders> = Fit<
  FoldersImporting<Contract["package"]["name"], Sibling, Folders>,
  `${Contract["service"]} calls its sibling ${Sibling}. Import ${Sibling} from ${Contract["package"]["name"]} in a service folder of its own.`,
  never
>;

/** One folder per sibling the export calls, flattened so an editor prints the message for none. */
type ServicesMap<Contract extends ExportContract, Folders> =
  SiblingFolders<Contract, Folders> extends infer Map
    ? { readonly [Key in keyof Map]: Map[Key] }
    : never;

/** One folder per sibling the export calls: required for none or several, optional for one. */
type SiblingFolders<Contract extends ExportContract, Folders> = {
  readonly [
    Sibling in Contract["siblings"][number] as SiblingFit<
      Contract,
      Sibling,
      Folders
    >["required"] extends true
      ? Sibling
      : never
  ]: SiblingFit<Contract, Sibling, Folders>["value"];
} & {
  readonly [
    Sibling in Contract["siblings"][number] as SiblingFit<
      Contract,
      Sibling,
      Folders
    >["required"] extends true
      ? never
      : Sibling
  ]?: SiblingFit<Contract, Sibling, Folders>["value"];
};

/**
 * The services key of design D18: none without siblings, required when one sibling needs choosing.
 * An export whose contract does not name its siblings, such as one typed as a plain
 * `ExportContract`, takes any folder names; the check still reports a missing one.
 * @typeParam Contract - The export's contract.
 * @typeParam Folders - Each import's folder with its package and export.
 * @experimental
 */
export type ServicesKey<Contract extends ExportContract, Folders> = [
  Contract["siblings"][number],
] extends [never]
  ? {}
  : string extends Contract["siblings"][number]
    ? { readonly services?: { readonly [Sibling: string]: string } }
    : true extends {
          readonly [Sibling in Contract["siblings"][number]]: SiblingFit<
            Contract,
            Sibling,
            Folders
          >["required"];
        }[Contract["siblings"][number]]
      ? { readonly services: ServicesMap<Contract, Folders> }
      : { readonly services?: ServicesMap<Contract, Folders> };
