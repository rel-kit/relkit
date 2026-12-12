/**
 * Expands a template's element tree before the engine sees it: it calls each function component
 * with its props, as the engine would, so RelKit can read what the document asks for. It collects
 * the font families the tree names with CSS (`fontFamily`, or a `font-[Name]` class in `tw` or
 * `className`) and the `src` of every `<img>`. The engine then renders host elements only.
 */

/** What an expanded document names. */
export interface DocumentNeeds {
  readonly families: ReadonlySet<string>;
  readonly images: ReadonlySet<string>;
}

/** An expanded tree and what it names. */
export interface ExpandedDocument extends DocumentNeeds {
  readonly node: unknown;
}

const FRAGMENT = Symbol.for("react.fragment");
const MEMO = Symbol.for("react.memo");
const FORWARD_REF = Symbol.for("react.forward_ref");
const GENERIC_FAMILIES: ReadonlySet<string> = new Set([
  "serif",
  "sans-serif",
  "monospace",
  "cursive",
  "fantasy",
  "system-ui",
  "ui-serif",
  "ui-sans-serif",
  "ui-monospace",
  "ui-rounded",
  "emoji",
  "math",
  "fangsong",
  "inherit",
  "initial",
  "unset",
  "revert",
]);

interface Element {
  readonly $$typeof?: symbol;
  readonly type: unknown;
  readonly props: Readonly<Record<string, unknown>> | null;
  readonly key: unknown;
}

/**
 * Expands one element tree.
 * @param root - The element a template or its footer returns, or a component element.
 * @returns The tree of host elements, the families it names and the images it draws.
 */
export function expandDocument(root: unknown): ExpandedDocument {
  const families = new Set<string>();
  const images = new Set<string>();
  const node = expand(root, { families, images }, 0);
  return { node, families, images };
}

function expand(
  value: unknown,
  needs: { families: Set<string>; images: Set<string> },
  depth: number,
): unknown {
  if (depth > 500) throw new RangeError("A PDF template nests components more than 500 deep.");
  if (Array.isArray(value)) return value.map((child) => expand(child, needs, depth + 1));
  if (!isElement(value)) return value;
  const props = value.props ?? {};
  const type = value.type;
  if (typeof type === "function") return expand(call(type, props), needs, depth + 1);
  if (isObject(type) && type.$$typeof === MEMO)
    return expand({ ...value, type: type.type }, needs, depth + 1);
  if (isObject(type) && type.$$typeof === FORWARD_REF && typeof type.render === "function")
    return expand(type.render(props, null), needs, depth + 1);
  if (type === FRAGMENT) return expand(props.children, needs, depth + 1);
  if (typeof type !== "string") return value;
  collect(type, props, needs);
  const children =
    props.children === undefined ? undefined : expand(props.children, needs, depth + 1);
  return { ...value, props: children === undefined ? props : { ...props, children } };
}

function call(type: Function, props: Readonly<Record<string, unknown>>): unknown {
  // A class component has a render method on its prototype; the engine draws plain functions only.
  const prototype = (type as { prototype?: { render?: unknown } }).prototype;
  if (typeof prototype?.render === "function")
    throw new TypeError(`A PDF template uses the class component ${type.name}; use a function.`);
  return (type as (props: unknown) => unknown)(props);
}

function collect(
  type: string,
  props: Readonly<Record<string, unknown>>,
  needs: { families: Set<string>; images: Set<string> },
): void {
  const style = props.style;
  if (isObject(style) && typeof style.fontFamily === "string")
    for (const family of fontStack(style.fontFamily)) needs.families.add(family);
  for (const classes of [props.tw, props.className])
    if (typeof classes === "string")
      for (const family of classFamilies(classes)) needs.families.add(family);
  if (type === "img" && typeof props.src === "string") needs.images.add(props.src);
}

/**
 * The named families of a CSS `font-family` value, without quotes and generic keywords.
 * @param value - Such as `"Inter Tight", sans-serif`.
 * @returns Such as `["Inter Tight"]`.
 */
export function fontStack(value: string): readonly string[] {
  return value
    .split(",")
    .map((family) =>
      family
        .trim()
        .replace(/^(["'])(.*)\1$/, "$2")
        .trim(),
    )
    .filter((family) => family.length > 0 && !GENERIC_FAMILIES.has(family.toLowerCase()));
}

/** The families of `font-[Name]` classes; Tailwind writes a space as `_`. */
function classFamilies(classes: string): readonly string[] {
  return classes
    .split(/\s+/)
    .flatMap((name) => /^(?:[\w-]+:)*font-\[(.+)\]$/.exec(name)?.[1] ?? [])
    .filter((value) => !/^\d|^(?:length|number|weight):/.test(value))
    .flatMap((value) => fontStack(value.replaceAll("_", " ")));
}

function isElement(value: unknown): value is Element {
  return (
    isObject(value) && "type" in value && "props" in value && typeof value.$$typeof === "symbol"
  );
}

function isObject(value: unknown): value is Record<string, unknown> & { $$typeof?: unknown } {
  return value !== null && (typeof value === "object" || typeof value === "function");
}
