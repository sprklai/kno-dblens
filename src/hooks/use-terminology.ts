/**
 * React hooks for accessing database terminology.
 *
 * These hooks provide paradigm-aware terminology for UI components,
 * automatically selecting appropriate terms based on the active workspace's
 * database type.
 */

import { useMemo } from "react";

import {
  type DatabaseParadigm,
  type Terminology,
  getTerminology,
} from "@/lib/terminology";
import { useSchemaStore } from "@/stores/schema-store";

/**
 * Get the full terminology object for the current database paradigm.
 *
 * @example
 * ```tsx
 * function MyComponent() {
 *   const t = useTerminology();
 *   return <h2>{t.container.plural}</h2>; // "Tables" or "Collections"
 * }
 * ```
 */
export function useTerminology(): Terminology {
  const paradigm = useSchemaStore((s) => s.schema?.paradigm);
  return useMemo(() => getTerminology(paradigm), [paradigm]);
}

/**
 * Get the current database paradigm.
 *
 * @returns The paradigm ("relational", "document", etc.) or undefined if no schema loaded
 */
export function useParadigm(): DatabaseParadigm | undefined {
  return useSchemaStore((s) => s.schema?.paradigm);
}

/**
 * Get the container term (Table/Collection/Bucket/etc.).
 *
 * @param plural - Whether to return plural form (default: false)
 * @example
 * ```tsx
 * const term = useContainerTerm(true); // "Tables" or "Collections"
 * ```
 */
export function useContainerTerm(plural = false): string {
  const t = useTerminology();
  return plural ? t.container.plural : t.container.singular;
}

/**
 * Get the item term (Row/Document/Entry/etc.).
 *
 * @param plural - Whether to return plural form (default: false)
 * @example
 * ```tsx
 * const term = useItemTerm(true); // "Rows" or "Documents"
 * ```
 */
export function useItemTerm(plural = false): string {
  const t = useTerminology();
  return plural ? t.item.plural : t.item.singular;
}

/**
 * Get the attribute term (Column/Field/Key/etc.).
 *
 * @param plural - Whether to return plural form (default: false)
 * @example
 * ```tsx
 * const term = useAttributeTerm(true); // "Columns" or "Fields"
 * ```
 */
export function useAttributeTerm(plural = false): string {
  const t = useTerminology();
  return plural ? t.attribute.plural : t.attribute.singular;
}

/**
 * Get the reference term (Foreign Key/Reference/Edge/etc.).
 *
 * @param plural - Whether to return plural form (default: false)
 * @example
 * ```tsx
 * const term = useReferenceTerm(true); // "Foreign Keys" or "References"
 * ```
 */
export function useReferenceTerm(plural = false): string {
  const t = useTerminology();
  return plural ? t.reference.plural : t.reference.singular;
}

/**
 * Get the constraint term (Constraint/Validation Rule/etc.).
 *
 * @param plural - Whether to return plural form (default: false)
 */
export function useConstraintTerm(plural = false): string {
  const t = useTerminology();
  return plural ? t.constraint.plural : t.constraint.singular;
}

/**
 * Get the schema term (Schema/Database/Namespace/etc.).
 *
 * @param plural - Whether to return plural form (default: false)
 */
export function useSchemaTerm(plural = false): string {
  const t = useTerminology();
  return plural ? t.schema.plural : t.schema.singular;
}

/**
 * Get the item count label (Row Count/Document Count/etc.).
 *
 * @example
 * ```tsx
 * const label = useItemCountLabel(); // "Row Count" or "Document Count"
 * ```
 */
export function useItemCountLabel(): string {
  const t = useTerminology();
  return t.itemCount;
}

/**
 * Get the action verb for query operations.
 *
 * @example
 * ```tsx
 * const verb = useQueryVerb(); // "Query" or "Find"
 * ```
 */
export function useQueryVerb(): string {
  const t = useTerminology();
  return t.actions.query;
}

/**
 * Get help text for containers.
 */
export function useContainerHelp(): string {
  const t = useTerminology();
  return t.help.containerDescription;
}

/**
 * Get help text for attributes.
 */
export function useAttributeHelp(): string {
  const t = useTerminology();
  return t.help.attributeDescription;
}

/**
 * Get help text for references.
 */
export function useReferenceHelp(): string {
  const t = useTerminology();
  return t.help.referenceDescription;
}

/**
 * Get empty state message for no containers.
 */
export function useNoContainersMessage(): string {
  const t = useTerminology();
  return t.help.noContainers;
}

/**
 * Get empty state message for no attributes.
 */
export function useNoAttributesMessage(): string {
  const t = useTerminology();
  return t.help.noAttributes;
}

/**
 * Get empty state message for no references.
 */
export function useNoReferencesMessage(): string {
  const t = useTerminology();
  return t.help.noReferences;
}
