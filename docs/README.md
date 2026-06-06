# Kno — Documentation

This is the user-facing documentation for Kno. It complements the
top-level [README](../README.md) and [CONTRIBUTING.md](../CONTRIBUTING.md).

## Architecture

- [AI Multi-Provider Design](architecture/AI_MULTI_PROVIDER_DESIGN.md) — how
  the LLM provider abstraction and the Vercel AI Gateway fit together
- [Frontend Database-Agnostic Design](architecture/frontend-database-agnostic-design.md) —
  how the React layer treats database providers uniformly

## Databases

- [Database Connection Methods](database/DATABASE_CONNECTION_METHODS.md) —
  local, Docker, remote, and SSH-tunnel connections
- [Database Connection Problems](database/DATABASE_CONNECTION_PROBLEMS.md) —
  common issues and solutions
- [Testing Database Connections](database/TESTING_DATABASE_CONNECTIONS.md) —
  end-to-end testing procedures
- [Handling Giant Databases](database/GIANT_DATABASE_HANDLING.md) —
  strategies for very large schemas
- [PostgreSQL Support](database/PostgreSQL-Support.md) — Postgres specifics
- [MySQL SSL Fix](database/MySQL-SSL-Fix.md) — common MySQL TLS issue
- [MongoDB Connection Guide](database/MONGODB_CONNECTION_GUIDE.md) —
  MongoDB (and MongoDB-over-SRV) connection strings
- [MongoDB & Document Databases](database/MONGODB_DOCUMENT_DATABASES.md) —
  schema inference for document stores
- [MongoDB Manual Testing](MANUAL_TESTING_MONGODB.md) — manual test plan

## Features

- [AI Skill System](features/SKILL_SYSTEM.md) — modular, composable AI
  capabilities
- [Chat Functionality](features/CHAT_FUNCTIONALITY.md) — the database
  chat interface
- [Accessibility](features/accessibility/) — accessibility notes

## Security

- [Secure Storage](security/SECURE_STORAGE.md) — Stronghold + OS keyring
- [Keychain Migration](security/KEYCHAIN_MIGRATION.md) — credential store
  history

## Network

- [SSH Tunnel](network/SSH_TUNNEL.md) — connecting to databases over SSH

## Guides

- [Examples & Uses](guides/A_EXAMPLES_USES.md) — real-world scenarios
- [Connection Migration](guides/connection-migration.md) — moving from
  one database to another

## Build & Release

- [Build Optimizations](BUILD_OPTIMIZATIONS.md) — release profile and
  linker settings
- [Releasing Kno](RELEASING.md) — version management and the GitHub
  Actions release pipeline. **For maintainers only** — Apple Developer
  specifics for the original maintainer are in
  [`no_commit/apple-signing-setup.md`](../no_commit/apple-signing-setup.md)
  (gitignored).

## Internal / Maintainer Docs

The following are kept locally (gitignored) for the maintainer's own
reference; they're not part of the public docs:

- `no_commit/docs/phases/` — historical per-phase design notes
- `no_commit/docs/plans/` — future-feature plans and task breakdowns
- `no_commit/docs/changelog/` — changelog fragments before the public
  `CHANGELOG.md` was created
- `no_commit/docs/roadmap/` — short/long-term roadmap drafts
- `no_commit/docs/reports/`, `ui-fixes/`, `ux/`, `debugging/`,
  `testing/`, `implementation/` — internal logs and analyses
- `no_commit/docs/workspace-switching-*.md` — bug analysis and fix plan
  for the workspace switcher data-leak issue

If you fork Kno, you can ignore everything in `no_commit/`.
