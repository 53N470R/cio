# Automatic English news display

News headlines and the excerpts already permitted by each feed are translated automatically into English. Nothing fetches full publisher articles. Explicit publisher restrictions against translated/rewritten content are honored; those cards retain original text with a restriction label. Cards show “Machine translated · Originally in Arabic” (or the detected language), with an expandable original. English-language originals stay unchanged. The detail page, related cards, search results, notifications and daily brief use the same stored translations.

Source-language metadata is retained from RSS/Atom and news sitemaps when supplied. Where missing, the translation model detects the language. Detection and machine translation can be wrong; originals and attribution remain available. Language is not publisher country.

Original article/event text, IDs, evidence, classification and investment totals are never replaced. Translations use SHA-256 keys over original headline and excerpt, shared across readers and identical content. Public text is sent to Cloudflare Workers AI; account credentials and private notebooks are never included.

`news_translations` is an additive cache/queue in the selected existing database. Migration 0010 defines it; API and scheduled ingestion initialize the same reviewed schema idempotently. Freshly imported content is queued during GitHub ingestion. Viewing older news queues its missing translation without a scan of the historical event table. An indexed queue and shared lease process at most 20 items each minute. Feed fetching remains daily at 09:00 IST. Translation does not fix source relevance or date/timezone issues.

Provider: Cloudflare-hosted `@cf/mistralai/mistral-small-3.1-24b-instruct`. Current official documentation: https://developers.cloudflare.com/workers-ai/models/mistral-small-3.1-24b-instruct/ . Free allowance and pricing: https://developers.cloudflare.com/workers-ai/platform/pricing/ . Use the existing Workers Free plan; do not enable paid Workers/AI overages.

Each inference reserves a conservative token-based estimate against an 8,000-neuron UTC-day budget (under Cloudflare's 10,000-neuron free allowance). Input is bounded by UTF-8 bytes, output by 4,096 tokens; both count toward the reservation. Other apps share Cloudflare's allowance, and provider quotas can be reached earlier. Quota errors stop translation calls until the next UTC day; ordinary failures retry later. Pending cards keep original text and explicitly say English translation is queued. This is automatic processing, not a promise that unlimited news or all historical records can be translated immediately for free. There is no new paid plan, external API key or translation dependency.

Invalid output, changed numeric tokens, invented excerpts, unrecognized language codes and unchanged non-English output are rejected. Good items in a partial batch can complete independently. Machine translation is never official verification or investment advice.

Deployment requires the Worker `AI` binding and `TRANSLATION_ENABLED=true` (included in Wrangler). The existing minute Cron runs the translation queue even when news ingestion runs in GitHub. If Workers AI is unavailable or its first-use setup requires account-owner acceptance, leave original news available and complete that account step before claiming translation is live. Set `TRANSLATION_ENABLED=false` to disable translation; existing news, notes and translations are retained.


## Reservation accounting and live updates (8 November 2026)

Completed AI requests now reconcile the conservative reservation against provider-reported prompt/completion tokens. Missing or invalid usage keeps the reservation; failures cannot bypass the 8,000-neuron internal daily guard. No publisher restrictions, evidence checks or account-wide free quotas are bypassed. Historical reservations cannot be inferred accurately from text and are not automatically reset.

Pending cards receive a translation key. Visible cards batch their keys into a read-only indexed lookup once per minute; completed translations replace headlines and excerpts automatically. This endpoint never starts AI work, and avoids rereading all source status and event statistics. Normal news ingestion cadence remains unchanged.

The authenticated account translation-status endpoint exposes only aggregate counts, the next eligible translation time and the internal daily counter for troubleshooting. It does not expose notebooks, credentials or unpublished account data.
