/**
 * The type of one member of a mounted service (design D8, Labs), as the generated registry names it.
 * The members are properties of the mounted service only when it runs, so the registry reads their
 * types from the export: a member from the map its built declaration carries, and a hook, which
 * becomes a function of the service, from the schemas it declares.
 */
import type { FunctionDescriptor } from "../functions/function-descriptor.types.js";
import type { InferOutput, StandardSchemaV1 } from "../schema/standard-schema.types.js";
import type { ExportHook } from "./export-service.types.js";

/** The function a hook becomes: the hook's schemas under the application's own name. */
type HookFunction<Hook> =
  Hook extends ExportHook<infer Input, infer Output>
    ? FunctionDescriptor<
        string,
        InferOutput<Input>,
        InferOutput<Output>,
        {},
        readonly [],
        Input,
        Output
      >
    : UntypedMember;

/** A schema that takes and gives anything. */
type AnySchema = StandardSchemaV1<any, any>;

/**
 * A member whose type the export does not say. Its schemas take anything, because a client typed
 * from `any` itself has an input of `never`, which would refuse every call.
 */
interface UntypedMember extends Readonly<Record<string, any>> {
  readonly input: AnySchema;
  readonly output: AnySchema;
  readonly key: AnySchema;
  readonly value: AnySchema;
  readonly params: AnySchema;
  readonly events: Readonly<Record<string, AnySchema>>;
}

/** The members a built declaration carries, by `"<kind>:<word>"`; none in an earlier build. */
type MembersOf<Exported> = Exported extends { readonly "~members"?: infer Members }
  ? NonNullable<Members>
  : {};

/** The hooks an export declares, by word. */
type HooksOf<Exported> = Exported extends { readonly hooks: infer Hooks } ? Hooks : {};

/**
 * One member of a mounted service, typed from the export it mounts. A member that an earlier
 * `relkit build` left out of the declaration takes and gives anything, so an application that
 * imports such a package still type-checks.
 * @typeParam Exported - The built export, such as `typeof moyasar`.
 * @typeParam Key - The member's key: `"<kind>:<word>"`, or `"hook:<word>"` for a hook.
 * @example type Charge = ImportedMemberOf<typeof moyasar, "function:charge">;
 * @experimental
 */
export type ImportedMemberOf<Exported, Key extends string> = Key extends `hook:${infer Word}`
  ? Word extends keyof HooksOf<Exported>
    ? HookFunction<HooksOf<Exported>[Word]>
    : UntypedMember
  : Key extends keyof MembersOf<Exported>
    ? MembersOf<Exported>[Key]
    : UntypedMember;
