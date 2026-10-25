import type { InvestmentEvent } from "../shared/types";
export function organizationKey(name: string): string {
  const key = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(
      /(?:\s+(?:limited|ltd|inc|incorporated|plc|corp|corporation|llc|company|co|pjsc))+$/,
      "",
    );
  const aliases: Record<string, string> = {
    "abu dhabi investment authority": "adia",
    "abu dhabi investment authority adia": "adia",
    "mubadala investment": "mubadala",
    "abu dhabi developmental holding": "adq",
    "abu dhabi development holding": "adq",
    "public investment fund": "pif",
    "qatar investment authority": "qia",
  };
  return aliases[key] ?? key;
}
function parties(
  e: InvestmentEvent,
): { actor: string; target: string; family: string; stage: string } | null {
  const t = e.headline;
  let actor = "",
    target = "",
    family = "";
  if (e.capitalKind === "acquisition") {
    const passive = t.match(
      /^(.+?)\s+(?:(?:is|was)\s+)?acquired\s+by\s+(.+?)(?=\s+(?:for|to|from|with)\b|[;,]|$)/i,
    );
    const active = t.match(
      /^(.+?)\s+(?:(?:announces?\s+(?:its\s+|the\s+)?)|(?:has agreed to\s+)|(?:agrees to\s+))?(?:acquir(?:es?|ed|ing)|(?:completes?\s+)?acquisition of)\s+(.+?)(?=\s+(?:for|from|to|valued at|in a deal)\b|[;,]|$)/i,
    );
    if (passive) {
      target = passive[1];
      actor = passive[2];
    } else if (active) {
      actor = active[1];
      target = active[2];
    }
    family = "acquisition";
  } else if (
    ["project", "funding_round", "commitment"].includes(e.capitalKind)
  ) {
    const raised = t.match(
      /^(.+?)\s+(?:raises?|secures?)\s+.+?\s+(?:from|led by)\s+(.+?)(?=\s+(?:in|for|to)\b|[;,]|$)/i,
    );
    const invested = t.match(
      /^(.+?)\s+(?:invests?|commits?)\s+.+?\s+(?:in|to)\s+(.+?)(?=[;,]|$)/i,
    );
    if (raised) {
      target = raised[1];
      actor = raised[2];
    } else if (invested) {
      actor = invested[1];
      target = invested[2];
    }
    family = e.capitalKind === "commitment" ? "commitment" : "funding";
  }
  actor = organizationKey(actor);
  target = organizationKey(target);
  if (
    !actor ||
    !target ||
    actor === target ||
    target.length < 3 ||
    /^(?:global |international )?(?:infrastructure|energy|technology|ai|real estate|india|united states|europe|fund|investment)(?: program| projects?| sector| strategy| portfolio)?$/.test(
      target,
    )
  )
    return null;
  return {
    actor,
    target,
    family,
    stage:
      t
        .match(/\b(?:series\s+[a-f](?:\d)?|seed|pre-seed)\b/i)?.[0]
        .toLowerCase() ?? "",
  };
}
export function sameInvestment(
  a: InvestmentEvent,
  b: InvestmentEvent,
): boolean {
  if (
    !a.publishedAt ||
    !b.publishedAt ||
    Math.abs(Date.parse(a.publishedAt) - Date.parse(b.publishedAt)) >
      3 * 864e5 ||
    a.status !== b.status
  )
    return false;
  const x = parties(a),
    y = parties(b);
  if (
    !x ||
    !y ||
    x.actor !== y.actor ||
    x.target !== y.target ||
    x.family !== y.family ||
    (x.stage && y.stage && x.stage !== y.stage)
  )
    return false;
  if (a.amount === null || b.amount === null)
    return x.family === "acquisition" && a.amount === null && b.amount === null;
  if (
    !a.currency ||
    !b.currency ||
    a.currency !== b.currency ||
    a.amount !== b.amount ||
    a.amount <= 0
  )
    return false;
  if (
    [a, b].some(
      (e) =>
        !e.amountText ||
        !e.headline.includes(e.amountText) ||
        e.evidence.some(
          (v) => v.field === "amount" && v.reason?.startsWith("Multiple"),
        ),
    )
  )
    return false;
  return true;
}
