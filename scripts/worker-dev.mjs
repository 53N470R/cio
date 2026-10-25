// workerd may lack macOS/Node's default CA trust roots. Supply public roots;
// TLS verification stays enabled. No credentials or private certificates are copied.
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import tls from "node:tls";
const env = { ...process.env };
let directory;
if (!env.NODE_EXTRA_CA_CERTS) {
  directory = mkdtempSync(join(tmpdir(), "atlas-ca-"));
  const path = join(directory, "roots.pem");
  writeFileSync(
    path,
    (tls.getCACertificates?.("default") ?? tls.rootCertificates).join("\n"),
  );
  env.NODE_EXTRA_CA_CERTS = path;
}
const child = spawn(
  process.execPath,
  [
    "node_modules/wrangler/bin/wrangler.js",
    "dev",
    "--env",
    "local",
    "--port",
    "8787",
    "--ip",
    "127.0.0.1",
  ],
  { stdio: "inherit", env },
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => child.kill(signal));
child.on("exit", (code) => {
  if (directory) rmSync(directory, { recursive: true, force: true });
  process.exit(code ?? 0);
});
