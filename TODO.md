# TODO - Kno Database Comprehension Tool

This file tracks pending tasks and future improvements for the Kno project.

**Last Updated**: 2025-01-25
**Status**: Sprint 1-3 Complete (12/12 tasks) - See [CODE_QUALITY_REPORT.md](docs/CODE_QUALITY_REPORT.md)

---

## Optional Future Work

### Code Quality Improvements

#### [Low Priority] Extract Magic Numbers to Constants

**File**: `src-tauri/src/services/introspection.rs`
**Lines**: 228, 242, 309

Extract hard-coded threshold values to named constants:

```rust
const JUNCTION_TABLE_FK_COUNT: usize = 2;
const JUNCTION_TABLE_MAX_COLUMNS: usize = 4;
```

**Impact**: Better code readability and maintainability

---

#### [Medium Priority] Split Large Files

| File                                        | Lines | Action                     |
| ------------------------------------------- | ----- | -------------------------- |
| `src-tauri/src/services/introspection.rs`   | 1,910 | Split into focused modules |
| `src-tauri/src/ai/agents/query_agent.rs`    | 1,170 | Reduce complexity          |
| `src/components/TableDetailPanel.tsx`       | 676   | Extract sub-components     |
| `src/components/ConnectionDialogSimple.tsx` | 595   | Extract form sections      |

---

#### [Low Priority] Standardize Error Message Formatting

**Files**: All database provider files

Create unified error message templates:

```rust
const ERR_FAILED_TO_QUERY: &str = "Failed to query tables: {}";
const ERR_CONNECTION_TEST_FAILED: &str = "Connection test failed: {}";
```

---

#### [Low Priority] Verify/Remove Unused Variable Warning

**File**: `src-tauri/src/database/providers/postgresql.rs`
**Line**: 291

Run `cargo clippy` to verify if this is a real issue or false positive.

---

### Design System & Components

#### [Low Priority] Create Shared UI Components

- `LoadingState` component
- `ErrorState` component
- `EmptyState` component

**Impact**: Consistent UX across the application

---

#### [Low Priority] Semantic Color Tokens

**Action**: Centralize color management in theme configuration

**Impact**: Better theme consistency and easier dark mode support

---

### Performance & Developer Experience

#### [Low Priority] Comprehensive Re-render Optimization

**Action**: Audit and optimize component re-renders using React DevTools Profiler

---

#### [Low Priority] Pre-commit Hooks for Code Quality

**Tools to consider**:

- `cargo-machete` for unused code detection
- Duplication detection in CI/CD
- Automated formatting checks

---

## Completed Work

### Sprint 1: Critical Issues ✅

1. ✅ Fix Missing `TableData` Import
2. ✅ Fix Generic Argument Errors in Schema Agent Tests
3. ✅ Fix setState During Render in Frontend
4. ✅ Verify unwrap() Fix in SQLite Provider

### Sprint 2: High Impact Issues ✅

5. ✅ Extract Shared `getVerbosity()` Utility
6. ✅ Extract Shared `extract_confidence()` Utility
7. ✅ Remove console.log Statements
8. ✅ Fix Type Safety - Replace `invoke<any>` with Proper Types
9. ✅ Create Shared Hook for API Key Fetching Pattern

### Sprint 3: Code Reduction ✅

10. ✅ Refactor Test Mocks - Single Shared MockProvider
11. ✅ Simplify Query Agent - Extract Helper Function
12. ✅ Add React.memo for Performance

**Total Code Reduction**: ~850 lines

---

## Task Priority Legend

- 🔴 **Critical**: Fix immediately (blocking compilation or runtime errors)
- 🟡 **Important**: Fix soon (affects code quality/maintainability)
- 🟢 **Low Priority**: Nice to have (improvements but not urgent)

---

**Related Documentation**:

- [CODE_QUALITY_REPORT.md](docs/CODE_QUALITY_REPORT.md) - Detailed code quality analysis
- [PLAN.md](PLAN.md) - Implementation roadmap
