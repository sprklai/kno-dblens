/**
 * Database Type Registry
 *
 * This module defines metadata for supported database types and provides
 * a centralized registry for database-agnostic connection handling.
 *
 * With this architecture, adding a new database type requires only:
 * 1. Backend: Implement DatabaseProvider trait
 * 2. Frontend: Add entry to DATABASE_REGISTRY
 *
 * The UI automatically adapts to the new database type with no code changes!
 */

/**
 * Supported database types
 */
export enum DatabaseType {
  SQLite = "SQLite",
  PostgreSQL = "PostgreSQL",
  MySQL = "MySQL",
  // Future databases can be added here without modifying UI code:
  // MongoDB = 'MongoDB',
  // Redis = 'Redis',
  // ClickHouse = 'ClickHouse',
}

/**
 * Connection method types (how to reach the database)
 */
export enum ConnectionMethodType {
  DirectTcp = "DirectTcp",
  SshTunnel = "SshTunnel",
  LocalFile = "LocalFile",
  // Future connection methods:
  // ConnectionPooler = 'ConnectionPooler',
  // CloudProxy = 'CloudProxy',
  // SslCertificate = 'SslCertificate',
}

/**
 * Connection field types
 */
export type ConnectionFieldType =
  | "text"
  | "number"
  | "password"
  | "boolean"
  | "file"
  | "select"
  | "textarea";

/**
 * A single field in a database connection form
 */
export interface ConnectionField {
  /** Field name (matches config key) */
  name: string;
  /** Human-readable label */
  label: string;
  /** Field type */
  type: ConnectionFieldType;
  /** Whether the field is required */
  required?: boolean;
  /** Default value */
  default?: any;
  /** Placeholder text */
  placeholder?: string;
  /** For select fields - list of options */
  options?: string[];
  /** For file fields - accepted file patterns */
  accept?: string;
  /** Helper text */
  helperText?: string;
  /** Validation regex (optional) */
  pattern?: string;
}

/**
 * Database capabilities
 */
export interface DatabaseCapabilities {
  /** Supports SSH tunneling */
  supportsSsh: boolean;
  /** Supports SSL/TLS */
  supportsSsl: boolean;
  /** Supports multiple concurrent connections */
  supportsMultipleConnections: boolean;
}

/**
 * Metadata for a database type
 */
export interface DatabaseTypeMetadata {
  /** Database type identifier */
  id: DatabaseType;
  /** Display name */
  displayName: string;
  /** Short description */
  description: string;
  /** Icon name (from lucide-react or similar) */
  icon: string;
  /** Default database port */
  defaultPort: number;
  /** Connection mode */
  connectionMode: "file" | "network";
  /** Available connection methods for this database */
  supportedConnectionMethods: ConnectionMethodType[];
  /** Fields required for this database */
  fields: ConnectionField[];
  /** What this database can do */
  capabilities: DatabaseCapabilities;
}

/**
 * Central registry of supported database types
 *
 * To add a new database:
 * 1. Add to DatabaseType enum
 * 2. Add entry to this registry
 * 3. Update backend types if needed
 *
 * That's it! The UI will automatically support the new database.
 */
export const DATABASE_REGISTRY: Record<DatabaseType, DatabaseTypeMetadata> = {
  [DatabaseType.SQLite]: {
    id: DatabaseType.SQLite,
    displayName: "SQLite",
    description: "Local file-based relational database",
    icon: "database",
    defaultPort: 0,
    connectionMode: "file",
    supportedConnectionMethods: [ConnectionMethodType.LocalFile],
    fields: [
      {
        name: "path",
        label: "Database File",
        type: "file",
        required: true,
        accept: ".sqlite,.db,.sqlite3",
        helperText: "Path to the SQLite database file",
      },
      {
        name: "read_only",
        label: "Read-Only Mode",
        type: "boolean",
        default: false,
        helperText: "Prevent accidental data modifications",
      },
    ],
    capabilities: {
      supportsSsh: false,
      supportsSsl: false,
      supportsMultipleConnections: false,
    },
  },

  [DatabaseType.PostgreSQL]: {
    id: DatabaseType.PostgreSQL,
    displayName: "PostgreSQL",
    description: "Enterprise-grade open-source relational database",
    icon: "database",
    defaultPort: 5432,
    connectionMode: "network",
    supportedConnectionMethods: [
      ConnectionMethodType.DirectTcp,
      ConnectionMethodType.SshTunnel,
    ],
    fields: [
      {
        name: "host",
        label: "Host",
        type: "text",
        required: true,
        placeholder: "localhost",
        helperText: "Database server hostname or IP address",
      },
      {
        name: "port",
        label: "Port",
        type: "number",
        default: 5432,
        helperText: "Database server port",
      },
      {
        name: "database",
        label: "Database",
        type: "text",
        required: true,
        helperText: "Name of the database to connect to",
      },
      {
        name: "username",
        label: "Username",
        type: "text",
        required: true,
        helperText: "Database user name",
      },
      {
        name: "password",
        label: "Password",
        type: "password",
        required: false,
        helperText: "Database password (stored in keyring)",
      },
      {
        name: "use_ssl",
        label: "Use SSL/TLS",
        type: "boolean",
        default: false,
        helperText: "Enable encrypted connection",
      },
    ],
    capabilities: {
      supportsSsh: true,
      supportsSsl: true,
      supportsMultipleConnections: true,
    },
  },

  [DatabaseType.MySQL]: {
    id: DatabaseType.MySQL,
    displayName: "MySQL",
    description: "Popular open-source relational database",
    icon: "database",
    defaultPort: 3306,
    connectionMode: "network",
    supportedConnectionMethods: [
      ConnectionMethodType.DirectTcp,
      ConnectionMethodType.SshTunnel,
    ],
    fields: [
      {
        name: "host",
        label: "Host",
        type: "text",
        required: true,
        placeholder: "localhost",
        helperText: "Database server hostname or IP address",
      },
      {
        name: "port",
        label: "Port",
        type: "number",
        default: 3306,
        helperText: "Database server port",
      },
      {
        name: "database",
        label: "Database",
        type: "text",
        required: true,
        helperText: "Name of the database to connect to",
      },
      {
        name: "username",
        label: "Username",
        type: "text",
        required: true,
        helperText: "Database user name",
      },
      {
        name: "password",
        label: "Password",
        type: "password",
        required: false,
        helperText: "Database password (stored in keyring)",
      },
      {
        name: "use_ssl",
        label: "Use SSL/TLS",
        type: "boolean",
        default: false,
        helperText: "Enable encrypted connection",
      },
    ],
    capabilities: {
      supportsSsh: true,
      supportsSsl: true,
      supportsMultipleConnections: true,
    },
  },

  // Example: Adding a future database type
  // [DatabaseType.MongoDB]: {
  //   id: DatabaseType.MongoDB,
  //   displayName: 'MongoDB',
  //   description: 'NoSQL document database',
  //   icon: 'database',
  //   defaultPort: 27017,
  //   connectionMode: 'network',
  //   supportedConnectionMethods: [
  //     ConnectionMethodType.DirectTcp,
  //     ConnectionMethodType.SshTunnel,
  //   ],
  //   fields: [
  //     { name: 'host', label: 'Host', type: 'text', required: true },
  //     { name: 'port', label: 'Port', type: 'number', default: 27017 },
  //     { name: 'database', label: 'Database', type: 'text', required: true },
  //     { name: 'username', label: 'Username', type: 'text', required: true },
  //     { name: 'password', label: 'Password', type: 'password', required: false },
  //     { name: 'authDatabase', label: 'Auth Database', type: 'text' },
  //     { name: 'authMechanism', label: 'Auth Mechanism', type: 'select',
  //       options: ['SCRAM-SHA-256', 'SCRAM-SHA-1', 'MONGODB-X509'] },
  //   ],
  //   capabilities: { supportsSsh: true, supportsSsl: true, supportsMultipleConnections: true },
  // },
};

/**
 * Get metadata for a database type
 */
export function getDatabaseTypeMetadata(
  dbType: DatabaseType
): DatabaseTypeMetadata {
  return DATABASE_REGISTRY[dbType];
}

/**
 * Get all supported database types
 */
export function getSupportedDatabaseTypes(): DatabaseType[] {
  return Object.keys(DATABASE_REGISTRY) as DatabaseType[];
}

/**
 * Get default port for a database type
 */
export function getDefaultPort(dbType: DatabaseType): number {
  return DATABASE_REGISTRY[dbType].defaultPort;
}

/**
 * Check if a database type supports a specific connection method
 */
export function supportsConnectionMethod(
  dbType: DatabaseType,
  method: ConnectionMethodType
): boolean {
  return DATABASE_REGISTRY[dbType].supportedConnectionMethods.includes(method);
}

/**
 * Check if a database type supports SSH tunneling
 */
export function supportsSshTunnel(dbType: DatabaseType): boolean {
  return DATABASE_REGISTRY[dbType].capabilities.supportsSsh;
}

/**
 * Check if a database type is file-based (vs network-based)
 */
export function isFileBased(dbType: DatabaseType): boolean {
  return DATABASE_REGISTRY[dbType].connectionMode === "file";
}

/**
 * Get connection fields for a database type
 */
export function getConnectionFields(dbType: DatabaseType): ConnectionField[] {
  return DATABASE_REGISTRY[dbType].fields;
}

/**
 * Get supported connection methods for a database type
 */
export function getSupportedConnectionMethods(
  dbType: DatabaseType
): ConnectionMethodType[] {
  return DATABASE_REGISTRY[dbType].supportedConnectionMethods;
}
