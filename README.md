# Kno

> **Local-first AI-powered database comprehension.**
> Understand a new database in 30–90 minutes, not 3 days.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Tauri 2](https://img.shields.io/badge/Tauri-2-FFC131?logo=tauri&logoColor=white)](https://tauri.app)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![Rust 2024](https://img.shields.io/badge/Rust-2024-000000?logo=rust&logoColor=white)](https://www.rust-lang.org)
[![Platform: macOS · Windows · Linux](https://img.shields.io/badge/Platform-macOS%20%C2%B7%20Windows%20%C2%B7%20Linux-lightgrey)](#installation)

---

## Why Kno?

Onboarding to an unfamiliar database is slow, painful, and risky. The
schema is hundreds of tables, the naming is inconsistent, the comments
are missing, and the only way to find out what `txn_status_cd` actually
means is to ask someone.

Kno reads your schema (read-only — never writes), runs it through an
AI agent, and gives you:

- **A natural-language explanation of every table and column**, with
  evidence citations so you can verify each claim against the actual
  schema.
- **An inferred relationship graph** (explicit FKs + implicit naming-based
  relationships) so you can see how the data is connected.
- **An onboarding document** for the whole database: overview, key
  entities, exploration paths, and a quick-start guide.
- **Query explanations** for any SQL you paste in, plus structural and
  semantic diffs when you compare two queries.

Everything stays on your machine. The only network egress is the cloud
LLM call (and even that's optional).

## Features

**Connections**
- SQLite, PostgreSQL, MySQL/MariaDB, MongoDB, CockroachDB
- Local file / TCP / SSH tunnel (with OS-keyring-stored credentials)
- Read-only enforcement end to end — Kno cannot modify your database

**AI**
- Vercel AI Gateway with streaming (OpenAI, Anthropic, Google, xAI)
- 8 composable skills: Schema Explainer, Relationship Mapper,
  Query Explainer, Query Comparer, Collection Explainer, Query
  Optimizer, Security Audit, Onboarding Generator
- Per-workspace model and verbosity settings
- Two-tier cache: in-memory LRU + fingerprint-keyed persistent cache

**Privacy & storage**
- Local-first: schema metadata, explanations, annotations all stored
  locally
- OS keyring (Stronghold) for credentials — no plaintext on disk
- Zeroize for sensitive data in memory
- No telemetry. No analytics. No phone-home.

**UX**
- Schema explorer with relationship graph (ReactFlow)
- CodeMirror SQL editor with syntax highlighting and autocomplete
- Markdown export for any explanation
- Multi-window, file-based routing (TanStack Router)
- i18n-ready (English, French shipped; more on the way)

## Supported Databases

| Database    | Read | Schema Graph | SSH Tunnel | Status |
|-------------|:----:|:------------:|:----------:|--------|
| SQLite      | ✅   | ✅           | n/a        | stable |
| PostgreSQL  | ✅   | ✅           | ✅         | stable |
| MySQL       | ✅   | ✅           | ✅         | stable |
| MariaDB     | ✅   | ✅           | ✅         | stable |
| MongoDB     | ✅   | ✅           | ✅         | beta   |
| CockroachDB | ✅   | ✅           | ✅         | beta   |

## Installation

### Download

Pre-built binaries are available on the
[Releases](https://github.com/<your-org>/Kno/releases) page:

- **macOS** — `Kno_x.x.x_universal.dmg` (Apple Silicon + Intel, signed
  and notarized)
- **Windows** — `Kno_x.x.x_x64-setup.exe` or `Kno_x.x.x_x64_en-US.msi`
- **Linux** — `kno_x.x.x_amd64.deb` or `kno_x.x.x_amd64.AppImage`

### Build from source

Prerequisites:

- **Rust** 1.85+ (stable, edition 2024)
- **Node.js** 20+
- **pnpm** 10+
- Platform deps for Tauri — see <https://tauri.app/start/prerequisites/>

```bash
git clone https://github.com/<your-org>/Kno.git
cd Kno
pnpm install
pnpm tauri dev          # development
pnpm tauri build        # production build
```

## Quick Start

1. **Open Kno** and click **New Connection**.
2. **Pick your database** — SQLite file, or PostgreSQL/MySQL/MongoDB
   with host, port, and credentials. SSH tunnel is optional but
   supported.
3. **Browse the schema** in the explorer. Click any table to see its
   columns, indexes, and inferred role.
4. **Click "Explain"** on any table, column, or relationship for an
   AI-generated explanation with evidence.
5. **Open the Onboarding tab** for an AI-generated overview of the
   whole database.
6. **(Optional) Configure your AI provider** in Settings → AI. You can
   use a Vercel AI Gateway key, or the key you've already set via the
   in-app flow.

## Architecture

```mermaid
graph TB
  subgraph Frontend["Frontend (React 19 + TanStack Router)"]
    UI[UI Components]
    Store[Zustand Stores]
    Router[TanStack Router]
  end

  subgraph IPC["Tauri IPC (typed commands)"]
    DB[Database Cmds]
    Schema[Schema Cmds]
    Explain[Explanation Cmds]
    Onboard[Onboarding Cmds]
    LLM[LLM Cmds]
  end

  subgraph Backend["Backend (Rust + Diesel)"]
    Providers[Database Provider Layer<br/>SQLite · Postgres · MySQL · MongoDB · CockroachDB]
    Schema2[Schema Intelligence<br/>Introspection · Fingerprinting · Patterns]
    Skills[AI Skill System<br/>8 composable skills]
    Agents[AI Agents<br/>Schema · Relationship · Query · Onboarding]
    Cache[Cache Layer<br/>In-memory LRU + persistent]
    Storage[Storage<br/>Workspaces · Knowledge · Keyring]
  end

  subgraph External["External (opt-in)"]
    Vercel[Vercel AI Gateway]
    DBs[(User's Databases)]
  end

  Frontend <--> IPC
  IPC <--> Backend
  Providers <--> DBs
  Skills --> Agents
  Agents --> Cache
  Agents --> Vercel
  Cache <--> Storage
```

A deep dive is in [`docs/architecture/`](docs/architecture/).

## Configuration

Kno is zero-config to try out (point it at a local SQLite file and go).
A few knobs exist for production use:

- **AI provider key** — set in-app under Settings → AI, or via the
  `VERCEL_AI_GATEWAY_API_KEY` env var. The in-app setting takes
  precedence.
- **Per-workspace model** — different workspaces can use different
  models (e.g. a cheap model for day-to-day, a strong model for
  onboarding generation).
- **Cache management** — Settings → Cache lets you inspect and clear
  the explanation cache per workspace.
- **Privacy** — toggle "Send anonymized telemetry" (off by default,
  but we have no telemetry, so this is informational).

See [`.env.example`](.env.example) for the full set of environment
variables.

## Documentation

- [docs/](docs/) — architecture, database guides, features
- [CHANGELOG.md](CHANGELOG.md) — release notes
- [CONTRIBUTING.md](CONTRIBUTING.md) — how to contribute
- [SECURITY.md](SECURITY.md) — how to report vulnerabilities
- [LICENSE](LICENSE) — MIT

## Contributing

We welcome contributions of all sizes — typo fixes, new database
providers, AI skills, translations, docs. See
[CONTRIBUTING.md](CONTRIBUTING.md) for the dev setup and PR process,
and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) for community expectations.

The "good first issue" label on the issue tracker is a good starting
point. New database providers are particularly well-scoped work — see
the `DatabaseProvider` trait in
[`src-tauri/src/database/provider.rs`](src-tauri/src/database/provider.rs).

## Security & Privacy

- **Local-first** — schema metadata, explanations, and annotations
  stay on your machine
- **OS keyring** (Stronghold) for credentials — never plaintext on disk
- **Read-only** by design — Kno never sends DDL or DML to your database
- **No telemetry** — Kno does not phone home
- **Zeroize** for sensitive data in memory
- **CSP-locked Tauri shell** — see
  [`src-tauri/tauri.conf.json`](src-tauri/tauri.conf.json)

To report a vulnerability, see [SECURITY.md](SECURITY.md). **Do not
file public issues for security bugs.**

## License

MIT — see [LICENSE](LICENSE).

## Acknowledgments

Built on the shoulders of:

- [Tauri](https://tauri.app) — the desktop shell
- [Diesel](https://diesel.rs) — the ORM
- [React](https://react.dev), [TanStack Router](https://tanstack.com/router),
  [Zustand](https://github.com/pmndrs/zustand) — the frontend
- [Vercel AI SDK](https://sdk.vercel.ai) — the AI integration
- [ReactFlow](https://reactflow.dev) — the relationship graph
- [CodeMirror](https://codemirror.net) — the SQL editor
- The Rust, React, and TypeScript communities
