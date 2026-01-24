# DBLens - Project Code Standards

## Project Overview

DBLens is a local-first desktop application for understanding databases using AI. Built with Tauri 2, it provides database comprehension and onboarding tools for SQLite, PostgreSQL, and MySQL.

**Tech Stack:**

- **Frontend**: React 19, TypeScript, Vite, TanStack Router, Zustand, Tailwind CSS 4
- **Backend**: Rust 2024, Tauri 2, Diesel ORM, Tokio async runtime
- **AI**: Vercel AI Gateway integration with streaming support

**Directory-Specific Guidelines:**

- See `src/CLAUDE.md` for frontend React/TypeScript standards
- See `src-tauri/CLAUDE.md` for backend Rust standards

---

## Frontend: Ultracite Code Standards

This project uses **Ultracite**, a zero-config Biome preset that enforces strict code quality standards through automated formatting and linting.

## Quick Reference

- **Format code**: `pnpm dlx ultracite fix`
- **Check for issues**: `pnpm dlx ultracite check`
- **Diagnose setup**: `pnpm dlx ultracite doctor`

Biome (the underlying engine) provides extremely fast Rust-based linting and formatting. Most issues are automatically fixable.

---

## Core Principles

Write code that is **accessible, performant, type-safe, and maintainable**. Focus on clarity and explicit intent over brevity.

### Type Safety & Explicitness

- Use explicit types for function parameters and return values when they enhance clarity
- Prefer `unknown` over `any` when the type is genuinely unknown
- Use const assertions (`as const`) for immutable values and literal types
- Leverage TypeScript's type narrowing instead of type assertions
- Use meaningful variable names instead of magic numbers - extract constants with descriptive names

### Modern JavaScript/TypeScript

- Use arrow functions for callbacks and short functions
- Prefer `for...of` loops over `.forEach()` and indexed `for` loops
- Use optional chaining (`?.`) and nullish coalescing (`??`) for safer property access
- Prefer template literals over string concatenation
- Use destructuring for object and array assignments
- Use `const` by default, `let` only when reassignment is needed, never `var`

### Async & Promises

- Always `await` promises in async functions - don't forget to use the return value
- Use `async/await` syntax instead of promise chains for better readability
- Handle errors appropriately in async code with try-catch blocks
- Don't use async functions as Promise executors

### React & JSX

- Use function components over class components
- Call hooks at the top level only, never conditionally
- Specify all dependencies in hook dependency arrays correctly
- Use the `key` prop for elements in iterables (prefer unique IDs over array indices)
- Nest children between opening and closing tags instead of passing as props
- Don't define components inside other components
- Use semantic HTML and ARIA attributes for accessibility:
  - Provide meaningful alt text for images
  - Use proper heading hierarchy
  - Add labels for form inputs
  - Include keyboard event handlers alongside mouse events
  - Use semantic elements (`<button>`, `<nav>`, etc.) instead of divs with roles

### Error Handling & Debugging

- Remove `console.log`, `debugger`, and `alert` statements from production code
- Throw `Error` objects with descriptive messages, not strings or other values
- Use `try-catch` blocks meaningfully - don't catch errors just to rethrow them
- Prefer early returns over nested conditionals for error cases

### Code Organization

- Keep functions focused and under reasonable cognitive complexity limits
- Extract complex conditions into well-named boolean variables
- Use early returns to reduce nesting
- Prefer simple conditionals over nested ternary operators
- Group related code together and separate concerns

### Security

- Add `rel="noopener"` when using `target="_blank"` on links
- Avoid `dangerouslySetInnerHTML` unless absolutely necessary
- Don't use `eval()` or assign directly to `document.cookie`
- Validate and sanitize user input

### Performance

- Avoid spread syntax in accumulators within loops
- Use top-level regex literals instead of creating them in loops
- Prefer specific imports over namespace imports
- Avoid barrel files (index files that re-export everything)
- Use proper image components (e.g., Next.js `<Image>`) over `<img>` tags

### Framework-Specific Guidance

**Next.js:**

- Use Next.js `<Image>` component for images
- Use `next/head` or App Router metadata API for head elements
- Use Server Components for async data fetching instead of async Client Components

**React 19+:**

- Use ref as a prop instead of `React.forwardRef`

**Solid/Svelte/Vue/Qwik:**

- Use `class` and `for` attributes (not `className` or `htmlFor`)

---

## Testing

- Write assertions inside `it()` or `test()` blocks
- Avoid done callbacks in async tests - use async/await instead
- Don't use `.only` or `.skip` in committed code
- Keep test suites reasonably flat - avoid excessive `describe` nesting

## When Biome Can't Help

Biome's linter will catch most issues automatically. Focus your attention on:

1. **Business logic correctness** - Biome can't validate your algorithms
2. **Meaningful naming** - Use descriptive names for functions, variables, and types
3. **Architecture decisions** - Component structure, data flow, and API design
4. **Edge cases** - Handle boundary conditions and error states
5. **User experience** - Accessibility, performance, and usability considerations
6. **Documentation** - Add comments for complex logic, but prefer self-documenting code

---

Most formatting and common issues are automatically fixed by Biome. Run `pnpm dlx ultracite fix` before committing to ensure compliance.

---

## Project-Specific Standards

### Tauri IPC Commands

Commands are defined in `src-tauri/src/commands/` and invoked from the frontend using `invoke()` from `@tauri-apps/api/core`.

**Command Naming:** Use `*_command` suffix for all exported commands (e.g., `get_schema_metadata_command`).

**Error Handling:** All commands return `Result<T, String>` for consistent error propagation to the frontend.

```rust
#[tauri::command]
pub async fn get_schema_metadata_command(
    workspace_id: String,
    state: State<'_, ConnectionManager>,
) -> Result<SchemaSnapshot, String> {
    // Implementation
}
```

### Database Provider Pattern

All database providers implement the `DatabaseProvider` trait defined in `src-tauri/src/database/provider.rs`. This allows for consistent behavior across SQLite, PostgreSQL, and MySQL.

**Provider implementations:**

- `src-tauri/src/database/providers/sqlite.rs` - SQLite provider
- `src-tauri/src/database/providers/postgresql.rs` - PostgreSQL provider with SSH tunnel
- `src-tauri/src/database/providers/mysql.rs` - MySQL provider with SSH tunnel

### SSH Tunneling

Remote database connections use SSH tunnels via the `ssh2` crate. Configuration is handled in `src-tauri/src/database/ssh.rs` and the `SshTunnelConfig` type.

**Security:** SSH credentials are stored in the OS keyring, never in plain text.

### AI Integration

The AI layer uses the `LLMProvider` trait abstraction in `src-tauri/src/ai/`. The Vercel AI Gateway provider supports streaming responses via Server-Sent Events (SSE).

**Prompt templates** are defined in `src-tauri/src/ai/prompts/` for schema interpretation, query explanation, and onboarding documentation.

### State Management

Frontend state is managed with Zustand stores in `src/stores/`:

- `workspaceStore.ts` - Workspace and connection management
- `schemaStore.ts` - Schema metadata and search
- `explanationStore.ts` - AI explanations and caching
- `llmStore.ts` - AI provider configuration

### File-Based Routing

Frontend routes are defined in `src/routes/` using TanStack Router file-based conventions:

- `index.tsx` - Home/connection page
- `workspace.$id.tsx` - Workspace base route
- `workspace.$id.table.$table.tsx` - Table detail view
- `workspace.$id.query.tsx` - Query understanding
- `workspace.$id.onboarding.tsx` - Onboarding dashboard
- `settings.tsx` - App settings

---

## Development Workflow

1. **Frontend changes**: Edit files in `src/`, run `pnpm run dev`
2. **Backend changes**: Edit files in `src-tauri/`, run `pnpm run tauri dev`
3. **Database migrations**: Run from project root with `diesel migration run`
4. **Testing**: Run `pnpm run test` for frontend, `cargo test --lib` for backend

## Key Documentation

- [README.md](../README.md) - Project overview and quick start
- [PLAN.md](../PLAN.md) - Complete implementation plan
- [docs/](../docs/) - Phase-by-phase implementation docs
- [src/CLAUDE.md](src/CLAUDE.md) - Frontend code standards
- [src-tauri/CLAUDE.md](src-tauri/CLAUDE.md) - Backend code standards
