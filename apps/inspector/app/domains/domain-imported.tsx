/**
 * The service page's sections for an imported service and for a service's own middleware (design
 * D26, Labs): the package and export, each requirement's entry, variable names, hooks and props;
 * then each owned middleware with the paths that mount it, or "not mounted".
 */
import { CodeBlock } from "../../components/blocks/code-block";
import { DetailList } from "../../components/blocks/details";
import { Section } from "../../components/blocks/section";
import type { ImportedServiceView, OwnedMiddlewareView } from "../../lib/imported-service";
import { Count, EntityList, Quiet } from "./catalog-kit";

/**
 * What an imported service brings.
 * @param props - The import's view.
 * @returns The "Imported" section.
 * @experimental
 */
export function ImportedSection({ imported }: { readonly imported: ImportedServiceView }) {
  const none = "none";
  return (
    <Section id="domain-imported" title="Imported" description="From a package; read-only here">
      <DetailList
        columns={2}
        items={[
          { label: "Package", value: imported.source, mono: true, copy: imported.source },
          { label: "Export", value: imported.export, mono: true },
          { label: "Bound to", value: lines(imported.bindings, none), mono: true },
          { label: "Variables", value: lines(imported.variables, none), mono: true },
          {
            label: "Hooks",
            value: lines(
              imported.hooks.map((hook) => `${hook.word} · ${hook.by}`),
              none,
            ),
            mono: true,
          },
        ]}
      />
      {Object.keys(imported.props).length === 0 ? null : (
        <div className="mt-4">
          <CodeBlock value={imported.props} label="props" maxHeight="16rem" />
        </div>
      )}
    </Section>
  );
}

/**
 * The middleware a service owns.
 * @param props - Each owned middleware with its mounts.
 * @returns The "Middleware" section; nothing when the service owns none.
 * @experimental
 */
export function OwnedMiddlewareSection({
  middleware,
}: {
  readonly middleware: readonly OwnedMiddlewareView[];
}) {
  if (middleware.length === 0) return null;
  return (
    <Section
      id="domain-middleware"
      title="Middleware"
      description="Runs only where a middleware file mounts it"
      actions={<Count value={middleware.length} />}
      flush
    >
      <EntityList
        empty="No middleware."
        rows={middleware.map((item) => ({
          key: item.id,
          href: `/middlewares/${encodeURIComponent(item.id)}`,
          title: item.id,
          trailing: (
            <Quiet>{item.mounts.length === 0 ? "not mounted" : item.mounts.join(", ")}</Quiet>
          ),
        }))}
      />
    </Section>
  );
}

/** One line per item, or the empty text. */
function lines(items: readonly string[], empty: string) {
  if (items.length === 0) return empty;
  return (
    <span className="flex flex-col gap-0.5">
      {items.map((item, index) => (
        <span key={`${index}-${item}`}>{item}</span>
      ))}
    </span>
  );
}
