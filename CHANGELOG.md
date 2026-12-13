# Changelog

All notable changes to this project are documented in this file. The format
is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and
this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- A binding refusal with `E_SENDER_NOT_VERIFIED` is now reported as 403
  `sender_not_allowed` with that code in `provider_code`, not as 424
  `provider_error`. Cloudflare's documentation, read 4 December 2026,
  describes the code as "Sender address not allowed" and names it as the
  error for a From outside `allowed_sender_addresses`. The wording fallback
  stays, now reads the address-masked message at full length (so the dots
  in an address no longer cut a sentence short, and wording after the
  300-character reply limit still counts) and also matches exactly "email
  from <address> not allowed", the local `wrangler dev` simulator's
  refusal. The README now presents the per-binding
  `allowed_sender_addresses` list as the documented sender control (the
  documentation describes no account-level list), and the sample
  `wrangler.toml` shows it commented out with a placeholder (#5).

### Fixed

- Client: `wp signed-mail-gateway status` and `check` now refuse unknown
  flags and extra arguments with a parameter error and exit 1. They have no
  options, so WP-CLI had no synopsis to check and ignored them (#17).
- `npx wrangler dev --local` starts again. The entry module exported the
  string `NONCE_STORE_NAME`, and workerd refuses to boot when a named export
  is not a function or a class. It and `ROUTES` are now module-private, and
  a test (T69) checks every named export of the entry module (#9).
- Three Email Sending error codes that Cloudflare's documentation lists
  (page dated 30 November 2026) were unknown to the Worker and came back as
  502 `provider_error`, which the client read as `unknown` (may have been
  sent, no fallback). They now map by meaning:
  `E_SENDER_DOMAIN_NOT_CONFIGURED` gives 424 and `unavailable`,
  `E_RECIPIENT_PLAN_RESTRICTED` gives 403 and `unavailable`, and
  `E_EMAIL_SENDING_NOT_READY` gives 503 and `retry`. Their wording no
  longer turns them into `sender_not_allowed`.

## [0.1.0] - 2026-11-13

### Added

- Cloudflare Worker gateway with `/v1/send`, `/v1/batch` and `/v1/check`.
- HMAC-SHA256 signatures over timestamp, nonce and raw body, verified in
  constant time, with a current and a next secret for key rotation.
- Clock skew check (300 seconds by default) that reports the server time.
- Replay guard in a SQLite-backed Durable Object with an alarm sweep (and
  a small per-claim sweep).
- Sender domain map and enabled-domain switch over one account-level
  `send_email` binding; allowed From addresses are set in the Cloudflare
  dashboard. `sender_not_allowed` when the provider's error says so.
- Message validation, header allowlist pinned to Cloudflare's
  documentation, one-click unsubscribe check, provider error mapping with
  quota normalisation and address masking.
- Batch sending with bounded concurrency and per-message results.
- One privacy-safe JSON log line per request.
- WordPress client plugin: `pre_wp_mail` takeover that builds messages the
  way core does, one outcome classifier, a single safe fallback to the
  core path, core mail events, sender profiles, batch API, WP-CLI commands
  (`status`, `check`, `send-test`), a Site Health test and uninstall
  cleanup.
- A small built-in HTML to text converter for the text part, with no
  dependency.
- Shared test vectors in `test-vectors/v1.json`, used by both test suites,
  including a cross-half vector produced by the client's own encoder.

[Unreleased]: https://github.com/IndianOpinion/signed-mail-gateway/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/IndianOpinion/signed-mail-gateway/releases/tag/v0.1.0
