# Phase 4.4: Onboarding Commands

**Status**: ✅ **COMPLETE** (2026-01-21)

## Overview

This phase implements Tauri commands for generating AI-powered onboarding documentation for databases. The command synthesizes schema information into comprehensive documentation to help new developers understand the database quickly.

## Commands Implemented

### `generate_onboarding_summary_command`

Generates complete onboarding documentation for a database workspace.

**Parameters**:

- `workspace_id: String` - The workspace identifier

**Returns**: `OnboardingSummary`

```rust
pub struct OnboardingSummary {
    pub documentation: String,
    pub cached: bool,
}
```

**Features**:

- Database overview generation
- Key entity identification
- Common pattern detection
- Exploration path suggestions
- Quick start guide creation
- Markdown-formatted output
- Fingerprint-based caching

---

## Implementation Details

### File Structure

**Files Created**:

- `src-tauri/src/commands/onboarding.rs` (99 lines) - Onboarding command implementation

**Files Modified**:

- `src-tauri/src/commands/mod.rs` - Module exports
- `src-tauri/src/lib.rs` - Command registration

### Documentation Generation Process

The command orchestrates the `OnboardingAgent` to generate comprehensive documentation:

1. **Connect to Database**: Establish connection to the workspace database
2. **Schema Analysis**: Run introspection service to analyze schema structure
3. **Fingerprint Generation**: Compute schema fingerprint for caching
4. **API Key Retrieval**: Get Vercel AI Gateway credentials from OS keychain
5. **LLM Provider Setup**: Initialize VercelAIGatewayProvider (Claude Sonnet 4.5)
6. **Documentation Generation**: Call `generate_full_onboarding()` method
7. **Return Results**: Return markdown documentation with cache status

### OnboardingAgent Integration

The command uses the `OnboardingAgent::generate_full_onboarding()` method which internally:

- Generates database overview
- Identifies key entities (high relationship count, central tables)
- Detects common patterns (soft deletes, audit timestamps, user tracking)
- Suggests exploration paths
- Creates quick start guide
- Formats everything as markdown

### Caching Strategy

- **Cache Key**: `onboarding:full:{workspace_id}`
- **Cache Duration**: Until schema fingerprint changes
- **Cache Hit**: Returns cached documentation immediately
- **Cache Miss**: Generates new documentation (15-30 seconds)

---

## Documentation Structure

The generated markdown documentation includes:

### 1. Database Overview

- Database name and type
- Total table count
- High-level purpose and domain
- Architecture patterns detected

### 2. Key Entities

- Most important tables
- Relationship counts
- Business importance scores
- Brief descriptions

### 3. Common Patterns

- Soft delete patterns (`deleted_at`, `is_deleted`)
- Audit timestamps (`created_at`, `updated_at`)
- User tracking (`created_by`, `updated_by`)
- Status/state management
- Junction tables for many-to-many relationships

### 4. Exploration Paths

- Recommended starting points
- Query examples
- Relationship traversal guides
- Common use cases

### 5. Quick Start Guide

- Prerequisites
- Initial exploration steps
- Common queries
- Important notes and gotchas

---

## Usage Examples

### Frontend TypeScript

```typescript
import { invoke } from "@tauri-apps/api/core";

// Generate onboarding documentation
const onboarding = await invoke("generate_onboarding_summary_command", {
  workspaceId: "workspace-123",
});

console.log("Documentation:", onboarding.documentation);
console.log("From cache:", onboarding.cached);

// Display in markdown viewer
const markdownViewer = document.getElementById("markdown-viewer");
markdownViewer.innerHTML = renderMarkdown(onboarding.documentation);
```

### Export to File

```typescript
import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";

async function exportOnboarding(workspaceId: string) {
  const onboarding = await invoke("generate_onboarding_summary_command", {
    workspaceId,
  });

  const filePath = await save({
    defaultPath: "database-onboarding.md",
    filters: [
      {
        name: "Markdown",
        extensions: ["md"],
      },
    ],
  });

  if (filePath) {
    await writeTextFile(filePath, onboarding.documentation);
  }
}
```

---

## Example Output

````markdown
# Database Onboarding: E-Commerce Platform

## Overview

This SQLite database powers an e-commerce platform with 23 tables managing products, orders, customers, and inventory. The schema follows a normalized design with clear separation between transactional and reference data.

## Key Entities

### 1. **products** (Importance: 0.95)

Central table storing product catalog with 8 relationships. Links to categories, inventory, orders, and reviews.

### 2. **orders** (Importance: 0.92)

Transactional table tracking customer orders. Connected to customers, order_items, payments, and shipments.

### 3. **customers** (Importance: 0.88)

User accounts and profiles. Central to orders, reviews, wishlists, and addresses.

## Common Patterns

- **Audit Timestamps**: Most tables include `created_at` and `updated_at`
- **Soft Deletes**: Tables use `deleted_at` for soft deletion
- **Status Management**: Order and payment tables use status enums
- **Junction Tables**: Many-to-many relationships via linking tables

## Exploration Paths

### Path 1: Order Flow

1. Start with `customers` table
2. Follow to `orders` via `customer_id`
3. Explore `order_items` for line items
4. Check `payments` for payment status
5. Track `shipments` for delivery

### Path 2: Product Catalog

1. Browse `products` table
2. Check `categories` for organization
3. View `inventory` for stock levels
4. Read `reviews` for customer feedback

## Quick Start

### Prerequisites

- SQLite 3.x
- Read-only access recommended

### First Queries

```sql
-- View recent orders
SELECT * FROM orders
WHERE created_at > date('now', '-7 days')
ORDER BY created_at DESC;

-- Check product inventory
SELECT p.name, i.quantity, i.warehouse_location
FROM products p
JOIN inventory i ON p.id = i.product_id
WHERE i.quantity < 10;
```
````

### Important Notes

- All timestamps are in UTC
- Soft-deleted records have non-null `deleted_at`
- Order status: pending → processing → shipped → delivered

````

---

## Performance Considerations

- **First generation**: 15-30 seconds (LLM processing)
- **Cached retrieval**: < 100ms (database lookup)
- **Cache invalidation**: Automatic on schema changes
- **Documentation size**: Typically 2-5 KB markdown

---

## Error Handling

The command handles various error scenarios:

- **Connection failures**: Clear error message with workspace details
- **Missing API key**: Prompts user to configure Vercel AI Gateway credentials
- **LLM provider errors**: Includes retry logic with exponential backoff
- **Schema analysis failures**: Reports specific introspection errors

---

## Testing

### Manual Testing

1. Connect to a database workspace
2. Navigate to onboarding dashboard
3. Click "Generate Onboarding" button
4. Wait for documentation generation (15-30s)
5. Verify markdown formatting and content
6. Test export to file functionality
7. Reconnect and verify cached response

### Integration Testing

```rust
#[tokio::test]
async fn test_generate_onboarding_summary() {
    let pool = setup_test_pool();
    let workspace_id = create_test_workspace(&pool);

    let result = generate_onboarding_summary_command(
        workspace_id,
        State::from(pool)
    ).await;

    assert!(result.is_ok());
    let summary = result.unwrap();
    assert!(!summary.documentation.is_empty());
    assert!(summary.documentation.contains("# "));
}
````

---

## Future Enhancements

- [ ] Customizable documentation templates
- [ ] Multi-language support
- [ ] Interactive exploration guides
- [ ] Video tutorial generation
- [ ] Team collaboration features
- [ ] Documentation versioning
- [ ] Export to PDF/HTML formats

---

## Related Documentation

- [Phase 2.7: Onboarding Agent](PHASE_2.7_ONBOARDING_AGENT.md)
- [Phase 1.3: Schema Introspection Engine](PHASE_1.3_SCHEMA_INTROSPECTION_ENGINE.md)
- [Phase 1.6: Knowledge Store](PHASE_1.6_KNOWLEDGE_STORE.md)
