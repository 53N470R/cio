// Reference resources remain visible even where a public feed cannot be connected.
// Never include reference-only entries in the active ingestion/availability count.
export const REQUIRED_PUBLISHERS = [
  {
    name: "Bloomberg",
    domain: "bloomberg.com",
    website: "https://www.bloomberg.com",
    blocker: "Awaiting feed verification",
  },
  {
    name: "Financial Times",
    domain: "ft.com",
    website: "https://www.ft.com",
    blocker:
      "Reference only: FT prohibits feed archiving; historical ingestion requires permission",
  },
  {
    name: "The National (UAE)",
    domain: "thenationalnews.com",
    website: "https://www.thenationalnews.com/business/",
    blocker: "Reference only: public reuse requires publisher permission",
  },
  {
    name: "Zawya",
    domain: "zawya.com",
    website: "https://www.zawya.com/en/",
    blocker: "Reference only: no usable public publisher feed verified",
  },
  {
    name: "CNBC",
    domain: "cnbc.com",
    website: "https://www.cnbc.com",
    blocker: "Awaiting feed verification",
  },
  {"name": "Reuters", "domain": "reuters.com", "website": "https://www.reuters.com/", "blocker": "Reference only: authorized feed/API access has not been configured"},
  {"name": "BBC News", "domain": "bbc.co.uk", "website": "https://www.bbc.co.uk/news", "blocker": "No active public feed verified"},
  {"name": "CNN", "domain": "cnn.com", "website": "https://www.cnn.com", "blocker": "No active public feed verified"},
  {"name": "Associated Press", "domain": "apnews.com", "website": "https://apnews.com", "blocker": "No active public feed verified; licensed services are not connected"},
  {"name": "The Guardian", "domain": "theguardian.com", "website": "https://www.theguardian.com", "blocker": "No active public feed verified"},
  {"name": "Wall Street Journal", "domain": "wsj.com", "website": "https://www.wsj.com", "blocker": "No active public feed verified; paywalled content is not fetched"},
  {"name": "The Economist", "domain": "economist.com", "website": "https://www.economist.com", "blocker": "No active public feed verified; paywalled content is not fetched"},
  {"name": "Private Equity Wire", "domain": "privateequitywire.co.uk", "website": "https://www.privateequitywire.co.uk/", "blocker": "No active public feed verified"},
  {"name": "PEI Private Credit", "domain": "privatedebtinvestor.com", "website": "https://www.privatedebtinvestor.com/", "blocker": "Reference only: no public RSS feed verified on its official homepage"},
  {"name": "Family Wealth Report", "domain": "familywealthreport.com", "website": "https://www.familywealthreport.com/", "blocker": "Reference only: no public RSS feed verified on its official homepage"},
  {"name": "Family Capital", "domain": "famcap.com", "website": "https://www.famcap.com/", "blocker": "Reference only: no public RSS feed verified on its official homepage"},
  {"name": "Institutional Investor", "domain": "institutionalinvestor.com", "website": "https://www.institutionalinvestor.com/", "blocker": "Reference only: no public RSS feed verified on its official homepage"},
] as const;
