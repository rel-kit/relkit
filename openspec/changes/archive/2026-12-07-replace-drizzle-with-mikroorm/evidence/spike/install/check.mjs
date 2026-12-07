// Loads both RelKit stand-ins and reports whether they share one @mikro-orm/core, and lists *.node addons.
import { readdirSync, statSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
const core = await import("relkit-spike-core");
const pg = await import("relkit-spike-postgres");
const copies = new Set(); const addons = [];
const walk = (dir, depth = 0) => {
  if (depth > 12) return;
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    let st; try { st = statSync(path); } catch { continue; }
    if (st.isDirectory()) walk(path, depth + 1);
    else if (name.endsWith(".node")) addons.push(path);
    else if (name === "package.json" && dir.endsWith(join("@mikro-orm", "core"))) copies.add(realpathSync(dir));
  }
};
walk("node_modules");
const manifest = JSON.parse(readFileSync("package.json", "utf8"));
console.log(JSON.stringify({
  sameMikroOrmClass: core.MikroORM === pg.MikroORM,
  coreCopiesOnDisk: copies.size,
  nativeAddons: addons,
  manifestNamesMikroOrm: Object.keys({ ...manifest.dependencies, ...manifest.devDependencies }).some((n) => n.startsWith("@mikro-orm/")),
}));
