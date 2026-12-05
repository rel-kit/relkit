/** 0.5: the second SQLite writer in another process (a second server instance), with busy_timeout. */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { openOrm, isBun } from "./orm.ts";
import { User } from "./entities.ts";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const [, script, role, file, journal] = process.argv;
if (role === "child") {
  const orm = await openOrm("sqlite", { dbName: file } as never);
  await orm.em.getConnection().execute("pragma busy_timeout = 5000");
  const started = performance.now();
  const outcome = await orm.em.fork().transactional((tx) => tx.insert(User, { email: "child@example.com" } as never)).then(() => "ok", (e) => String(e.message));
  console.log(JSON.stringify({ outcome, waitedMs: Math.round(performance.now() - started) }));
  await orm.close(true);
} else {
  const path = join(mkdtempSync(join(tmpdir(), "spike-")), "db.sqlite");
  const orm = await openOrm("sqlite", { dbName: path } as never);
  await orm.schema.create();
  if (role === "wal") await orm.em.getConnection().execute("pragma journal_mode = wal");
  const child = spawn(process.execPath, [script!, "child", path], { stdio: ["ignore", "pipe", "ignore"] });
  let output = ""; child.stdout.on("data", (d) => (output += d));
  const exited = new Promise((r) => child.on("exit", r));
  await orm.em.fork().transactional(async (tx) => { await tx.insert(User, { email: "parent@example.com" } as never); await sleep(1500); });
  await exited;
  console.log(JSON.stringify({ runtime: isBun ? "bun" : `node ${process.version}`, journal: role === "wal" ? "wal" : "delete", parentHeldMs: 1500, child: JSON.parse(output.trim().split("\n").pop()!), rows: await orm.em.fork().count(User) }));
  await orm.close(true);
}
