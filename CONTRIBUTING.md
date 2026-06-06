# Contributing to Kno

Kno is open to small fixes and larger feature work, but they do not need the same process.

## Fast Path Contributions

These can go straight to a pull request:

- Documentation fixes
- Typo and copy edits
- Test improvements
- Small bug fixes with a clear reproduction
- Narrow UI polish that does not change architecture

If the change is small, you do not need a planning ceremony first. Open the PR, explain the problem, and keep the scope tight.

## Feature Work

For non-trivial features, architectural refactors, or behavior changes that affect multiple subsystems:

1. Open an issue or discussion first if the direction is not already obvious
2. Write a short plan before implementation
3. Add or update tests before landing behavior changes
4. Keep the implementation scoped to the approved plan

The goal is not bureaucracy. It is to avoid half-designed feature work in a repo that already spans backend (Rust + Tauri + Diesel), desktop (React 19 + TanStack Router), AI agents, and docs.

## Development Setup

### Prerequisites

- **Rust** 1.85+ (stable; edition 2024)
- **Node.js** 20+
- **pnpm** 10+ (the project uses pnpm workspaces)
- Platform dependencies for Tauri — see <https://tauri.app/start/prerequisites/>

### Clone and verify

```bash
git clone https://github.com/<your-username>/Kno.git
cd Kno

# Install JS deps
pnpm install

# Type-check, lint, and test the frontend
pnpm run check
pnpm run lint
pnpm test

# Type-check, lint, and test the backend
cd src-tauri
cargo check
cargo test --lib
cargo clippy -- -D warnings
cargo fmt --check
```

### Run the app

```bash
# From the repo root
pnpm tauri dev
```

This starts the Vite dev server and launches the Tauri shell.

## Pull Request Expectations

- One logical change per PR
- Tests for changed behavior when practical
- Documentation updates when user-facing behavior changes
- A clear description of the problem, change, and risk
- No unrelated cleanup mixed into the same PR

## Code Style

- **Frontend** — TypeScript, React 19, Biome via Ultracite. Run
  `pnpm run lint` and `pnpm exec ultracite fix` before committing.
- **Backend** — Rust, `cargo fmt` + `cargo clippy`. Follow
  the project conventions in [src-tauri/CLAUDE.md](src-tauri/CLAUDE.md).
- **PR titles** — Conventional Commits style is encouraged but not enforced
  (`feat:`, `fix:`, `docs:`, `chore:`).

## Good Ways to Help

- **Database providers** — adding a new SQL or NoSQL provider is well-scoped
  work; see the `DatabaseProvider` trait in
  `src-tauri/src/database/provider.rs`.
- **AI agents / skills** — extend the skill system in
  `src-tauri/src/ai/skills/`.
- **Frontend components** — see `src/components/`. TanStack Router owns
  routing, Zustand owns state.
- **Documentation** — tighten docs and examples so first-time users can
  get value faster.
- **Translations** — i18n is on the roadmap; once it's live we'll need
  every major language.

## Reporting Issues

- **Bugs**: use the bug report template and include exact reproduction
  steps, OS, Kno version, and logs.
- **Features**: focus on the user problem first, then propose a shape.
- **Security issues**: follow [SECURITY.md](SECURITY.md). Do not open a
  public issue.

## Code of Conduct

This project follows the [Contributor Covenant Code of Conduct](CODE_OF_CONDUCT.md).
