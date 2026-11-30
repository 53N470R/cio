# Quota-independent translation

The existing Cloudflare translation provider remains a fallback. The offline job processes existing pending public headlines/excerpts using Meta's MIT-licensed M2M100 418M model, quantized with CTranslate2. Original news text and attribution remain unchanged.

The GitHub job starts after a successful daily news refresh and can be started manually. Its first setup change also triggers a backfill. It uses the existing approved CIO_INGESTION_TOKEN, exclusively in the database step, with no new credential or paid translation API. The Python inference subprocess does not receive that database token.

Each run is capped at 15 minutes including setup, 11 minutes of translation, and 2,000 pending records. Validated results are checkpointed every eight records. The existing numeric-evidence and English-output checks apply; rejected, uncertain-language and unsupported-language items remain pending for the fallback. The Cloudflare budget ledger is never reset or increased. Future Cloudflare retry dates do not block the independent local engine.

The model cache contains only public model files and the Python environment. The job checks trusted main-branch workflow completion before using credentials and serializes backfills. GitHub runner availability and account-wide free Actions minutes still apply; this is not an unlimited-resource promise.

Model: https://huggingface.co/facebook/m2m100_418M (MIT), fixed revision 55c2e61. Engine: https://opennmt.net/CTranslate2/guides/transformers.html#m2m-100 . The engine translates locally without external inference requests or remote repository code execution.
