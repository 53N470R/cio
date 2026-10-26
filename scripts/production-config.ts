export function productionConfigErrors(
  config: any,
  migrations: string[],
): string[] {
  const errors: string[] = [];
  const vars = config.vars ?? {};
  if (vars.ENVIRONMENT !== "production")
    errors.push("Top-level ENVIRONMENT must be production.");
  if (vars.AUTH_MODE === "local")
    errors.push("Local authentication cannot be deployed to production.");
  if (vars.AUTH_MODE === "basic") {
    for (const secret of ["BASIC_AUTH_USERNAME", "BASIC_AUTH_PASSWORD"]) {
      if (!config.secrets?.required?.includes(secret))
        errors.push(`Declare required encrypted Worker secret ${secret}.`);
      if (secret in vars)
        errors.push(
          `${secret} must be an encrypted Worker secret, not a plaintext var.`,
        );
    }
  } else if (vars.AUTH_MODE !== "public") {
    if (
      vars.AUTH_MODE &&
      vars.AUTH_MODE !== "access" &&
      vars.AUTH_MODE !== "local"
    )
      errors.push("Unsupported production authentication mode.");
    if (
      !/^[-a-z0-9]+\.cloudflareaccess\.com$/.test(vars.ACCESS_TEAM_DOMAIN ?? "")
    )
      errors.push("Configure the real Cloudflare Access team domain.");
    if (!/^[a-f0-9]{64}$/i.test(vars.ACCESS_AUD ?? ""))
      errors.push(
        "Configure the 64-character Cloudflare Access application audience.",
      );
  }
  if (vars.AUTH_MODE === "public") {
    for (const name of [
      "API_RATE_LIMITER",
      "LOGIN_RATE_LIMITER",
      "NOTE_WRITE_LIMITER",
    ]) {
      const binding = config.ratelimits?.find((r: any) => r.name === name);
      if (
        !binding ||
        !/^\d+$/.test(binding.namespace_id ?? "") ||
        binding.simple?.period !== 60 ||
        !Number.isInteger(binding.simple?.limit) ||
        binding.simple.limit < 1 ||
        binding.simple.limit > 120
      )
        errors.push(`Configure the native ${name} abuse-protection binding.`);
    }
  }
  if (
    vars.DATABASE_PROVIDER &&
    !["d1", "turso"].includes(vars.DATABASE_PROVIDER)
  )
    errors.push("Unsupported database provider.");
  if (vars.DATABASE_PROVIDER === "turso") {
    if (
      !/^libsql:\/\/[-a-z0-9.]+\.turso\.io\/?$/i.test(
        vars.TURSO_DATABASE_URL ?? "",
      )
    )
      errors.push("Configure the Turso database URL.");
    if (!config.secrets?.required?.includes("TURSO_AUTH_TOKEN"))
      errors.push("Declare required encrypted Worker secret TURSO_AUTH_TOKEN.");
    if ("TURSO_AUTH_TOKEN" in vars)
      errors.push("TURSO_AUTH_TOKEN must be an encrypted Worker secret.");
  }
  const db = config.d1_databases?.find((d: any) => d.binding === "DB");
  if (
    !db ||
    !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(
      db.database_id ?? "",
    ) ||
    /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(db.database_id)
  )
    errors.push(
      "Replace the production D1 database_id placeholder with the existing account database ID.",
    );
  if (db?.migrations_dir !== "migrations" || !migrations.length)
    errors.push("Versioned D1 migrations must be present in migrations/.");
  if (config.assets?.run_worker_first !== true)
    errors.push(
      "The Worker must authorize requests before serving application assets.",
    );
  if (!config.triggers?.crons?.includes("* * * * *"))
    errors.push("The one-minute scheduled ingestion trigger is missing.");
  return errors;
}
