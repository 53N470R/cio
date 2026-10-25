import { test } from "node:test";
import assert from "node:assert/strict";
import { authenticate } from "../worker/auth";
import worker from "../worker/index";
import type { Env } from "../shared/types";
import { productionConfigErrors } from "../scripts/production-config";
const env = {
  ENVIRONMENT: "production",
  AUTH_MODE: "basic",
  BASIC_AUTH_USERNAME: "researcher",
  BASIC_AUTH_PASSWORD: "synthetic-test-password-12345",
} as Env;
const request = (
  user = "researcher",
  password = "synthetic-test-password-12345",
  protocol = "https:",
) =>
  new Request(`${protocol}//cio.example.com/`, {
    headers: { Authorization: `Basic ${btoa(`${user}:${password}`)}` },
  });
test("basic authentication requires HTTPS, strong configured secrets and correct credentials", async () => {
  assert.ok(await authenticate(request(), env));
  assert.equal(await authenticate(request("other"), env), null);
  assert.equal(await authenticate(request("researcher", "wrong"), env), null);
  assert.equal(
    await authenticate(
      request("researcher", "synthetic-test-password-12345", "http:"),
      env,
    ),
    null,
  );
  assert.equal(
    await authenticate(request(), { ...env, BASIC_AUTH_PASSWORD: undefined }),
    null,
  );
  assert.equal(
    await authenticate(request(), { ...env, BASIC_AUTH_PASSWORD: "short" }),
    null,
  );
  assert.equal(
    await authenticate(
      new Request("https://cio.example.com/", {
        headers: { Authorization: "Basic ???" },
      }),
      env,
    ),
    null,
  );
});
test("protected shell issues a browser challenge and never falls back to public access", async () => {
  const response = await worker.fetch(
    new Request("https://cio.example.com/"),
    env,
    {} as ExecutionContext,
  );
  assert.equal(response.status, 401);
  assert.match(response.headers.get("www-authenticate") ?? "", /^Basic /);
  assert.equal(response.headers.get("cache-control"), "no-store");
});
test("basic-mode preflight requires declared secrets and rejects plaintext credentials", () => {
  const config: any = {
    vars: { ENVIRONMENT: "production", AUTH_MODE: "basic" },
    secrets: { required: ["BASIC_AUTH_USERNAME", "BASIC_AUTH_PASSWORD"] },
    assets: { run_worker_first: true },
    triggers: { crons: ["* * * * *"] },
    d1_databases: [
      {
        binding: "DB",
        database_id: "8f3be44a-0237-46fd-991d-323fb244d215",
        migrations_dir: "migrations",
      },
    ],
  };
  assert.deepEqual(productionConfigErrors(config, ["0001_atlas.sql"]), []);
  assert.ok(
    productionConfigErrors({ ...config, secrets: {} }, ["0001_atlas.sql"])
      .length,
  );
  config.vars.BASIC_AUTH_PASSWORD = "unsafe-public-config";
  assert.ok(productionConfigErrors(config, ["0001_atlas.sql"]).length);
});

test("HTTP requests redirect to HTTPS without inviting plaintext credential submission", async () => {
  const response = await worker.fetch(
    new Request("http://cio.example.com/private?x=1"),
    env,
    {} as ExecutionContext,
  );
  assert.equal(response.status, 308);
  assert.equal(
    response.headers.get("location"),
    "https://cio.example.com/private?x=1",
  );
  assert.equal(response.headers.has("www-authenticate"), false);
});
