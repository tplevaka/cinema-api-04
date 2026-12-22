import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import assert from "node:assert/strict";
const db = new PGlite();
const server = new PGLiteSocketServer({ db, host: "127.0.0.1", port: 35432 });
await server.start();
const env = {
  ...process.env,
  DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:35432/postgres",
  DB_POOL_SIZE: "1",
  PORT: "32749",
  JWT_SECRET: randomBytes(36).toString("hex"),
  ACCESS_MINUTES: "15",
  REFRESH_DAYS: "7",
  ADMIN_EMAIL: "admin@example.org",
  ADMIN_PASSWORD: randomBytes(18).toString("hex"),
};
const start = (file) =>
  spawn(process.execPath, ["dist/" + file + ".js"], {
    env,
    stdio: ["ignore", "ignore", "inherit"],
  });
const run = (args) =>
  new Promise((ok, no) =>
    spawn(process.execPath, args, { env, stdio: "inherit" }).on("exit", (c) =>
      c ? no(Error("migration")) : ok(),
    ),
  );
await run([
  "node_modules/typeorm/cli.js",
  "migration:run",
  "-d",
  "dist/database.js",
]);
for (let i = 0; i < 2; i++)
  await new Promise((ok, no) =>
    start("seed").on("exit", (c) => (c ? no(Error("seed")) : ok())),
  );
assert.equal(
  (await db.query("select count(*)::int n from showings")).rows[0].n,
  4,
);

const app = start("main");
const base = "http://127.0.0.1:32749";
try {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base + "/films")).ok) break;
    } catch {}
    await wait(100);
  }
  const raw = readFileSync("requests.http", "utf8").replaceAll("\r", "");
  const vars = { base },
    saved = {};
  for (const [, key, val] of raw.matchAll(/^@(\w+) = (.+)$/gm))
    if (key !== "base") vars[key] = val;
  const expand = (s) =>
    s.replace(/\{\{([^}]+)\}\}/g, (_, k) => {
      if (k.startsWith("$dotenv ")) return env[k.slice(8)];
      if (k.includes(".response."))
        return saved[k.split(".")[0]][k.split(".").at(-1)];
      return expand(vars[k]);
    });
  let n = 0;
  for (const chunk of raw.split("###").slice(1)) {
    const [head, body] = expand(chunk.trim()).split("\n\n");
    const [, method, url] = head.match(/^(GET|POST|DELETE|PATCH) (http.+)$/m);
    const authorization = head.match(/^Authorization: (.+)$/m)?.[1];
    const r = await fetch(url, {
      method,
      headers: {
        "content-type": "application/json",
        ...(authorization ? { authorization } : {}),
      },
      body,
    });
    const text = await r.text();
    assert.equal(
      r.status,
      parseInt(head),
      method + " " + url + " returned " + r.status,
    );
    assert(!/passwordHash|password_hash/.test(text));
    const name = head.match(/@name (\w+)/)?.[1];
    if (name) saved[name] = JSON.parse(text);
    if (url.endsWith("/auth/me") && r.ok)
      assert.equal(JSON.parse(text).role, "user");
    if (url.endsWith("/bookings/my") && r.ok)
      assert(JSON.parse(text)[0].showing.film);
    n++;
  }
  console.log(n, "requests passed");
} finally {
  app.kill();
  await server.stop();
  await db.close();
}
