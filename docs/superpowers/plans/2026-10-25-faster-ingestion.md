# Faster ingestion implementation

- [x] Add failing tests for D1 batch API-call accounting, a full 16-source invocation, cross-source deduplication, conditional metadata and seven-minute initial rotation.
- [x] Add shared scheduler policy; implement four concurrent fetches, bounded serialized persistence and batched health/log updates under the existing lease.
- [x] Update displayed cadence/docs and existing regression fixtures to match the policy; preserve source intervals and public access.
- [ ] Run targeted/full tests, production configuration check, one build and deployment dry-run; perform one focused review.
- [ ] Publish to GitHub main and verify Cloudflare automatic deployment plus actual scheduled throughput and errors.

Validation: 65 unit/integration tests pass, including 16 full feeds/640 unique articles within 50 D1 API calls, seven-cycle initial coverage, failure isolation, conditional validators, lease ownership/renewal and slow-fetch timing. Review identified same-URL/different-headline deduplication within combined input; canonical incoming identities and two regression cases now cover this. The initial typecheck exposed a mock database assertion, which was corrected before the successful production build. No paid resource, migration or authentication change.
