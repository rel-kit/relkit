import { Link } from "fumadocs-core/framework";
import { ArrowUpRight } from "lucide-react";
import system from "./landing-system.module.css";
import styles from "./landing-footer.module.css";

export function LandingFooter() {
  return (
    <footer className={`${system.frame} ${styles.footer}`}>
      <div className={styles.footerTop}>
        <Link className={styles.brand} href="/" aria-label="RelKit home">
          <svg width={28} height={28} aria-hidden="true">
            <use href="/logo.svg#relkit-mark" />
          </svg>
          RelKit
        </Link>
        <p>The TypeScript backend framework.</p>
        <nav aria-label="Footer navigation">
          <Link href="/docs">Docs</Link>
          <Link href="/docs/api/cli">CLI</Link>
          <Link href="/docs/api/app">API</Link>
          <Link href="/blog">Blog</Link>
          <a href="https://github.com/rel-kit/relkit">
            GitHub <ArrowUpRight size={12} aria-hidden="true" />
          </a>
        </nav>
      </div>
      <div className={styles.footerBottom}>
        <span>Built in the open. Built with TypeScript.</span>
        <a href="#">Back to top ↑</a>
      </div>
    </footer>
  );
}
