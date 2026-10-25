import { readFileSync, readdirSync } from "node:fs";
import { parse, type ParseError } from "jsonc-parser";
import { productionConfigErrors } from "./production-config";
const syntax: ParseError[] = [];
const config = parse(readFileSync("wrangler.jsonc", "utf8"), syntax, {
  allowTrailingComma: true,
});
const errors = syntax.length
  ? ["wrangler.jsonc contains invalid JSONC."]
  : productionConfigErrors(
      config,
      readdirSync("migrations").filter((f) => f.endsWith(".sql")),
    );
if (errors.length) {
  console.error(
    "Production configuration is not ready:\n" +
      errors.map((e) => `- ${e}`).join("\n"),
  );
  process.exitCode = 1;
} else
  console.log(
    "Local production configuration passed. Encrypted Worker secrets/authentication, applied migrations, routes and Cron still require account-side verification. No external resources were changed.",
  );
