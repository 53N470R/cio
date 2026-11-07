export const DOMAIN_GROUPS = [
  {
    label: "Overview",
    items: [
      ["command", "CIO Command Center"],
      ["global", "Global Intelligence"],
      ["gcc", "GCC Intelligence"],
      ["notifications", "Notifications"],
    ],
  },
  {
    label: "Institutional capital",
    items: [
      ["capital-flows", "Capital Flow Tracker"],
      ["family-offices", "Family Offices"],
      ["sovereign-wealth", "Sovereign Wealth Funds"],
      ["private-equity", "Private Equity"],
      ["venture-capital", "Venture Capital"],
      ["private-credit", "Private Credit"],
      ["deals", "Deal Radar"],
    ],
  },
  {
    label: "Strategic sectors",
    items: [
      ["oil-gas", "Oil & Gas"],
      ["energy-transition", "Energy Transition"],
      ["real-estate", "Real Estate"],
      ["infrastructure", "Infrastructure"],
      ["ai-technology", "AI & Technology"],
    ],
  },
  {
    label: "Markets",
    items: [
      ["macro", "Global Macro"],
      ["commodities-fx", "Commodities & FX"],
      ["public-markets", "Public Markets"],
      ["private-markets", "Private Markets"],
    ],
  },
  {
    label: "Research",
    items: [
      ["linkedin-family-offices", "LinkedIn · Family Offices"],
      ["brief", "CIO Daily Brief"],
      ["watchlists", "Watchlists"],
      ["saved", "Saved Intelligence"],
    ],
  },
  {
    label: "Administration",
    items: [
      ["sources", "Data Sources"],
      ["settings", "Settings"],
      ["health", "System Health"],
    ],
  },
] as const;
export const DOMAIN_NAMES: Record<string, string> = Object.fromEntries(
  DOMAIN_GROUPS.flatMap((g) => g.items.map(([id, name]) => [id, name])),
);
export const SECTOR_IDS = [
  "oil-gas",
  "energy-transition",
  "real-estate",
  "infrastructure",
  "ai-technology",
];
export const classificationRules: [string, RegExp][] = [
  [
    "gcc",
    /\b(saudi|uae|united arab emirates|abu dhabi|dubai|qatar|kuwait|bahrain|oman|gcc|adia|mubadala|adq|pif)\b/i,
  ],
  ["family-offices", /\bfamily(?: investment)? offic(?:e|es)\b/i],
  [
    "sovereign-wealth",
    /\b(sovereign wealth|sovereign fund|adia|mubadala|adq|public investment fund|qatar investment authority|kuwait investment authority|oman investment authority|emirates investment authority|qia|oia|pif|gic|temasek)\b/i,
  ],
  [
    "private-equity",
    /\b(private equity|growth equity|growth buyout|buyout|buy-out|leveraged buyout)\b/i,
  ],
  [
    "venture-capital",
    /\b(venture capital|series [a-f]|pre seed|seed funding|seed round|venture financing|funding round|startup|start up)\b/i,
  ],
  [
    "private-credit",
    /\b(private credit|private debt|unitranche|direct lending|debt financing|credit fund|senior secured|loan facility)\b/i,
  ],
  [
    "oil-gas",
    /\b(oil|natural gas|lng|petroleum|aramco|adnoc|refinery|brent|wti|opec)\b/i,
  ],
  [
    "energy-transition",
    /\b(renewable|solar|wind farm|hydrogen|energy transition|clean energy|battery storage)\b/i,
  ],
  [
    "real-estate",
    /\b(real estate|property portfolio|commercial property|logistics park|multifamily)\b/i,
  ],
  [
    "infrastructure",
    /\b(infrastructure|data cent(?:er|re)|railway|airport|seaport|power plant|transport project)\b/i,
  ],
  [
    "ai-technology",
    /\b(ai|artificial intelligence|semiconductor|technology|data cent(?:er|re)|computing|software)\b/i,
  ],
  [
    "macro",
    /\b(central bank|federal reserve|ecb|interest rate|inflation|monetary policy|gdp|fomc|economic outlook)\b/i,
  ],
  [
    "commodities-fx",
    /\b(commodity|commodities|foreign exchange|brent|wti|gold price|exchange rate|oil price)\b/i,
  ],
  ["private-markets", /\b(private markets?|private capital|private assets?|private funds?|unlisted investments?|private infrastructure|private real estate|private secondaries|gp led|lp led)\b/i],
  [
    "public-markets",
    /\b(stock market|equities|stock exchange|ipo|public offering|s&p 500|nasdaq|sensex|nifty|tadawul)\b/i,
  ],
];
