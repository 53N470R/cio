# Daily news trigger

Cloudflare uses its existing minute cron to dispatch the bounded GitHub ingestion workflow at 09:00 IST (03:30 UTC). It retries at 09:10 and 09:20 only when no active run or successful run since 09:00 exists. GitHub scheduled triggering remains a fallback. Fetching and parsing stay on GitHub; provider backoff, free run budgets and stored data remain unchanged.

Configure the encrypted Worker secret GITHUB_NEWS_TRIGGER_TOKEN with a fine-grained GitHub token restricted to 53N470R/cio and Actions read/write only (plus mandatory metadata read). Never commit the token. Rotate it before its expiration. Without the secret, dispatch is disabled and logs report the missing configuration. No HTTP endpoint exposes dispatch.

This targets a 09:00 start, not completion: runner queues and the bounded ingestion duration still apply. Article publication dates remain those supplied by publishers. Verify GitHub run status and ingestion timestamps separately.
