import logoSvg from "../../public/logo.svg?raw";

// One mark on the page keeps the `relkit-mark` id (the header's), and this copy is decoration.
const markup = logoSvg
  .replace(' id="relkit-mark"', "")
  .replace('role="img" aria-label="RelKit"', 'aria-hidden="true" focusable="false"');

/**
 * The site mark from `public/logo.svg`, inlined so the first-render animation in
 * `app/logo-motion.css` can reach its parts; a `<use>` reference would hide them.
 * @returns The mark, sized and animated by the `hero-logo` class.
 */
export function HeroLogo() {
  return <span className="hero-logo" dangerouslySetInnerHTML={{ __html: markup }} />;
}
