# Production news ingestion

The production Worker runs bounded feed ingestion directly against its bound D1 database on the existing minute cron. Feed checks and source sweeps use signed internal Worker requests; they do not depend on GitHub Actions or a Turso database credential. The independent daily currency refresh remains scheduled at 00:30 UTC.

Each ingestion batch respects feed-specific intervals, retries and the configured per-run budget. Unprocessed feeds remain due for later cron ticks. Article publication dates remain those supplied by publishers. Verify ingestion-run and source-fetch timestamps in `/api/health?compact=1` when authenticated or through the D1 database.
