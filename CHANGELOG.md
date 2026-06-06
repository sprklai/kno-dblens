# Changelog

All notable changes to Kno will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Open source release prep: community files, no_commit/ for internal docs,
  refreshed .gitignore

## [0.1.0] - 2026-06-05

First public release.

### Added
- **Database providers**: SQLite, PostgreSQL, MySQL/MariaDB, MongoDB,
  CockroachDB (with SSH tunnel support for the network databases)
- **Schema intelligence**: introspection, SHA-256 fingerprinting, change
  detection, pattern recognition
- **AI skill system**: 8 modular skills (Schema Explainer, Relationship Mapper,
  Query Explainer, Query Comparer, Collection Explainer, Query Optimizer,
  Security Audit, Onboarding Generator) with composable execution
- **AI integration**: Vercel AI Gateway with streaming, supporting OpenAI,
  Anthropic, Google, and xAI models
- **Frontend**: connection management, schema explorer with relationship graph,
  explanation panel with evidence citations, query understanding (CodeMirror
  editor), onboarding dashboard, settings, state management (Zustand),
  file-based routing (TanStack Router)
- **Storage**: local workspace manager, knowledge store, OS keyring-backed
  credential store (Stronghold), explanation cache with fingerprint-based
  invalidation
- **IPC commands**: database, schema, explanation, onboarding, knowledge, and
  LLM command sets
- **Security**: read-only mode enforcement, zeroize for sensitive data,
  CSP-locked Tauri config, OS keyring for SSH passwords and passphrases
- **Internationalization**: i18n scaffold (English, French) — full translation
  pass planned

### Notes
- macOS builds are signed and notarized by the original maintainer's Apple
  Developer account. Forks and downstream maintainers should update
  `signingIdentity` in `src-tauri/tauri.conf.json` and the related GitHub
  Actions secrets. See `docs/RELEASING.md` for details.

[Unreleased]: https://github.com/<your-org>/Kno/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/<your-org>/Kno/releases/tag/v0.1.0
