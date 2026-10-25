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
] as const;
