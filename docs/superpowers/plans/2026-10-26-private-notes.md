# Private Notes Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans for inline execution and one independent final review.

**Goal:** Three fixed accounts with private cloud-saved notes, persistent cookies and logout.
**Architecture:** Worker cookie sessions and owner-scoped notes in the existing database; a React account provider coordinates profile and editor. Public news and scheduled ingestion are unchanged.
**Tech Stack:** Hono, Web Crypto, SQLite/libSQL, React, existing CSS and test tools. No new dependency.
**Spec:** docs/superpowers/specs/2026-10-26-private-notes-design.md

## Global Constraints

Exactly jayesh, jatin and strr; user-provided passwords accepted, stored as salted hashes only. No signup. Keep public news, source catalogue and scheduler unchanged. Long-lived cookie sessions must be revocable; browser deletion/expiry can end a session. Legacy unowned browser notes are preserved but not auto-assigned.

## Review Focus

Unauthenticated or forged cookies must never read/write notes. Different accounts and stale requests must not share content. Private responses must never enter the public edge cache. Logout must revoke the server token and clear tabs. Failed saves/conflicting edits must remain visible and never appear saved.

## Tasks

- [x] Write failing real-SQL HTTP tests for login failure, allowlisted accounts, cookie flags, persistence, forged sessions, rate limits, CSRF, note ownership, stale-owner writes, conflicts and logout revocation.
- [x] Add additive migration and bounded schema initialization; implement server-only hashed account configuration, sessions, private endpoints and main-router integration. Run targeted tests.
- [x] Add account provider/profile login and server-backed Notes editor with autosave, explicit save/conflict handling, safe logout flush and cross-tab invalidation. Browser-test three-account isolation, logout, reload persistence and no signup.
- [x] Run full suite and production build, obtain independent security review, fix real findings, publish only relevant files to main and verify deployed account isolation without logging plaintext passwords or tokens.

Ruling: the detailed user request settles the account/session behavior; continue within their existing authorization without an additional design approval round. Implementation remains in the existing working directory and preserves unrelated published changes.

## Notebook and production-hardening extension

- [x] Independent titled note pages, tabs, title search, expand editor, deletion, bounded metadata list and atomic per-account 100-page cap.
- [x] Native edge request budgets before SQL, durable login guessing limit, strict public query validation, isolation headers and dependency audit.
- [x] Owner-scoped memory-only draft recovery after cross-tab account changes and global unsaved-close warning.
- [x] Verify account isolation, autosave/logout and reload persistence; full tests, production build, deploy and live checks. Cookie header persistence is verified; browser retention/eviction can shorten the requested lifetime.
