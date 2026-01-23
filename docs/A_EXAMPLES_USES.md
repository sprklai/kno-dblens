# DBLens: 15 Example Use Cases & Demo Scenarios

This document outlines 15 distinct ways **DBLens** can be used, ranging from daily developer utilities to high-level architectural overview. Each example includes a "Demo Flow" to help showcase the application's capabilities in a presentation or walkthrough.

---

## 1. The "Black Box" Rescue (Legacy Codebase Onboarding)

**Scenario:** You have just joined a project with a massive, undocumented SQLite database. Table names are cryptic (e.g., `tbl_01`, `x_ref`).
**Use Case:** Use the **Onboarding Agent** to analyze the schema. The AI reads the table structures and data samples to generate a comprehensive "Readme" for the database.
**Demo Flow:**

1. Connect to `legacy.db`.
2. Click **"Generate System Overview"**.
3. Watch as DBLens produces a Markdown document explaining that `tbl_01` is actually "Customer Orders" based on its columns and context.

## 2. The "Non-Technical" SQL Translator

**Scenario:** A product manager asks, "What does this report query actually do?" regarding a complex SQL block with 4 joins.
**Use Case:** Use the **Query Explanation Agent** to translate SQL into plain English.
**Demo Flow:**

1. Paste a rigid, complex SQL query into the Query Editor.
2. Click **"Explain"**.
3. DBLens outputs a paragraph: "This query fetches the top 5 users by spend in the last 30 days, excluding those who returned items."

## 3. Schema Drift Detection (The "Fingerprint" Check)

**Scenario:** The production database feels "off" compared to local development, but migrations claim they are synced.
**Use Case:** Use **Schema Fingerprinting** to detect subtle changes (column types, dropped indexes) that missed the migration logs.
**Demo Flow:**

1. Select "Local Workspace" -> View **Schema Fingerprint** (hash).
2. Select "Prod Copy Workspace" -> View **Schema Fingerprint**.
3. DBLens highlights the mismatch: "Constraint `fk_user_id` is missing in Target."

## 4. The "Relationship Detective"

**Scenario:** working with a database that relies on "soft relationships" (logical links without foreign key constraints) common in rapid prototypes or NoSQL-ish SQL patterns.
**Use Case:** The **Relationship Inference Agent** scans column names and data patterns to propose likely relationships.
**Demo Flow:**

1. Navigate to the **"Relationships"** tab.
2. DBLens alerts: "Inferred Relationship: `orders.c_id` likely references `customers.id` (Confidence: 95%)."
3. User clicks "Confirm" to add this edge to the internal Knowledge Graph without altering the physical schema.

## 5. Instant Documentation for Code Reviews

**Scenario:** You are submitting a PR that adds 3 new tables. The reviewer asks complexity questions.
**Use Case:** Generate a "Migration Impact Report" describing the new entities and their connectivity.
**Demo Flow:**

1. Run the migration locally.
2. Ask DBLens: "Summarize the changes in the latest schema version."
3. Copy-paste the AI-generated summary into the GitHub PR description.

## 6. Safe Production Querying

**Scenario:** You need to run a read-only query on a production replica but are terrified of accidentally writing `DELETE` or `UPDATE`.
**Use Case:** usage of the **Read-Only Enforcer** and **SQL Validation**.
**Demo Flow:**

1. Switch to "Production" Workspace (flagged Red).
2. Type `DELETE FROM users WHERE id = 1;`.
3. DBLens blocks execution _before_ sending it to the driver: "Operation Prohibited: Write commands are disabled in this workspace."

## 7. The New Hire "Knowledge Download"

**Scenario:** A new developer joins the team. Instead of scheduling a 2-hour call to explain the data model, you send them a DBLens Workspace file.
**Use Case:** Sharing pre-computed **Knowledge Cache** and annotations.
**Demo Flow:**

1. Export "Project Alpha" workspace from the lead dev's machine.
2. Import on the new hire's machine.
3. New hire immediately sees all table annotations, inferred relationships, and saved "Common Queries" without needing to re-index the DB.

## 8. GDPR/Privacy Audit Assistant

**Scenario:** Legal asks "Where do we store user email addresses and phone numbers across our 50 tables?"
**Use Case:** **Schema Interpretation** for semantic tagging.
**Demo Flow:**

1. Open the **Schema Explorer**.
2. Search/Ask: "Show tables containing PII."
3. DBLens highlights `users.email`, `orders.contact_info`, and the obscure `audit_log.payload` (detected via pattern matching).

## 9. API Endpoint Prototyping

**Scenario:** You need to build a user profile API but aren't sure what data is available.
**Use Case:** Prototyping JSON responses based on available schema data.
**Demo Flow:**

1. Select the `users` table and related `profiles` table.
2. Ask DBLens: "Draft a JSON response structure for a generic User Profile endpoint using these columns."
3. Receive a JSON template populated with dummy data based on the actual column types.

## 10. Debugging "Why is this NULL?"

**Scenario:** An application bug causes a field to be null unexpectedly.
**Use Case:** Semantic data exploration to find constraint violations or missed logic.
**Demo Flow:**

1. Query the problematic row.
2. Ask DBLens: "Why might `shipping_address_id` be null here?"
3. AI analyzes the schema/constraints and suggests: "This column is nullable, and no foreign key requires it. However, the `orders` table usually expects it to be filled for 'shipped' status items."

## 11. Migration Script "Sanity Check"

**Scenario:** You have a raw `.sql` migration file and want to verify it does what you think before running it.
**Use Case:** AI simulation/explanation of a migration script.
**Demo Flow:**

1. Paste the migration SQL into the editor.
2. Click **"Analyze Migration"**.
3. DBLens reports: "This script creates 1 table, alters column `status`, and—warning—drops the `archive` table which contains data."

## 12. "Natural Language" Query Construction

**Scenario:** You know _what_ you want ("Total sales by region last month") but forgot the exact logic for the `date` parsing function in SQLite.
**Use Case:** Text-to-SQL generation.
**Demo Flow:**

1. Type: "Show me total sales per region for code 'US' in Nov 2024."
2. DBLens generates the SQL: `SELECT region, SUM(amount) FROM sales WHERE country = 'US' AND date BETWEEN ...`
3. User edits and runs.

## 13. Workspace Context Switching

**Scenario:** a freelancer works on 3 different client projects (E-commerce, Medical, generic SaaS) simultaneously.
**Use Case:** Fast context switching with **Workspace Manager**.
**Demo Flow:**

1. Sidebar shows "Client A", "Client B", "Client C".
2. Click "Client B" -> The UI instantly transforms: Theme usage changes, open tabs restore, and the specific connection config loads securely from the Keychain.

## 14. Secure API Key Management Demo

**Scenario:** Demonstrating security compliance to a CTO.
**Use Case:** **Credential Store** integration.
**Demo Flow:**

1. Open Settings -> LLM Provider.
2. Show that the API Key field is empty/masked.
3. Open Terminal/Keychain Access app (OS level).
4. Show `dblens.service` entry. "We never store keys in plain text config files; they are encrypted by the OS."

## 15. The "Readme" Generator for Open Source

**Scenario:** You are publishing a dataset or SQLite demo on GitHub and need a README.
**Use Case:** Automated documentation generation.
**Demo Flow:**

1. Connect to the demo dataset.
2. Run **"Export Documentation to Markdown"**.
3. DBLens creates a `DB_DOCS.md` file with an Entity-Relationship Diagram (Mermaid.js syntax), table lists, and column descriptions ready to commit.
