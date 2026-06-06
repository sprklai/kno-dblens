import { ERDPanel } from "@/components/ERDPanel";
import { useSchemaStore } from "@/stores/schema-store";

import { DocumentERDPanel } from "./DocumentERDPanel";

/**
 * ERDDispatcher routes to the appropriate ERD panel based on database paradigm.
 *
 * - For relational databases (SQLite, PostgreSQL, MySQL): Uses the existing ERDPanel
 * - For document databases (MongoDB): Uses the new DocumentERDPanel
 *
 * This dispatcher ensures complete separation between the two ERD implementations
 * while providing a single integration point for the workspace route.
 */
export function ERDDispatcher() {
  const schema = useSchemaStore((state) => state.schema);

  // Route to document ERD for document paradigm
  if (schema?.paradigm === "document") {
    return <DocumentERDPanel />;
  }

  // Default to relational ERD (existing implementation)
  return <ERDPanel />;
}
