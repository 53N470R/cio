import { INGESTION_POLICY } from "../shared/ingestion-policy";
import type { Env } from "../shared/types";
import { ingest } from "./ingestion";
import { SOURCES } from "./providers";
const encoder = new TextEncoder();
async function key(secret: string) {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}
export async function ingestionSignature(secret: string, time: string) {
  const bytes = await crypto.subtle.sign(
    "HMAC",
    await key(secret),
    encoder.encode("cio-ingest:" + time),
  );
  return [...new Uint8Array(bytes)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
export async function validIngestionSignature(
  secret: string,
  time: string,
  signature: string,
  now = Date.now(),
) {
  if (
    !/^\d{13}$/.test(time) ||
    Math.abs(now - Number(time)) > 120000 ||
    !/^[a-f0-9]{64}$/.test(signature)
  )
    return false;
  return crypto.subtle.verify(
    "HMAC",
    await key(secret),
    Uint8Array.from(signature.match(/../g)!, (x) => parseInt(x, 16)),
    encoder.encode("cio-ingest:" + time),
  );
}
export async function sweepSources(env: Env) {
  if (!env.SELF || !env.TURSO_AUTH_TOKEN) return ingest(env);
  // Separate invocations keep each batch inside the free Worker's subrequest
  // budget. The coordinator advances immediately, without minute-long gaps.
  for (let i = 0; i < Math.min(30, Math.ceil(SOURCES.length / INGESTION_POLICY.scheduledSourcesPerRun) + 1); i++) {
    const time = String(Date.now());
    const response = await env.SELF.fetch(
      new Request("https://cio.internal/internal/ingest", {
        method: "POST",
        headers: {
          "X-CIO-Time": time,
          "X-CIO-Signature": await ingestionSignature(
            env.TURSO_AUTH_TOKEN,
            time,
          ),
        },
      }),
    );
    if (!response.ok) throw Error("Source sweep batch failed");
    const r = (await response.json()) as { checked: number; skipped: boolean; preparing?: boolean };
    if (r.preparing) continue;
    if (r.skipped || !r.checked) break;
  }
}
