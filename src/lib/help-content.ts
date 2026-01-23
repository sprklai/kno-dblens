/**
 * Contextual help content for different sections of the application
 */

export const HELP_CONTENT = {
  columns: `
### Understanding Columns

**Columns** define the structure of your table data. Each column has:

- **Name**: The identifier used in queries
- **Type**: The data type (TEXT, INTEGER, REAL, BLOB, etc.)
- **Constraints**: Rules like NOT NULL, UNIQUE, PRIMARY KEY
- **Default Values**: Automatic values when not specified

**Key Points:**
- Primary keys uniquely identify each row
- Foreign keys create relationships to other tables
- Nullable columns can contain NULL values
- Indexed columns improve query performance
  `,

  relationships: `
### Understanding Relationships

**Relationships** connect tables through foreign keys, enabling:

- **Outgoing**: This table references another table
- **Incoming**: Another table references this table

**Relationship Types:**
- **One-to-Many**: One record relates to multiple records
- **Many-to-One**: Multiple records relate to one record
- **One-to-One**: Single record to single record

**Navigation:**
Click on a related table to explore its structure and connections.
  `,

  statistics: `
### Understanding Statistics

**Table Statistics** provide insights into your data:

**Performance Metrics:**
- **Row Count**: Total number of records
- **Size**: Storage space used (KB/MB)
- **Last Modified**: Most recent change timestamp

**Schema Metrics:**
- **Columns**: Number of fields in the table
- **Indexes**: Performance optimization structures
- **Relationships**: Total foreign key connections

Use these metrics to monitor data growth and optimize queries.
  `,

  data: `
### Understanding Table Data

**Table Data** shows the actual content stored in the table:

**Features:**
- **Pagination**: Browse 50 rows at a time
- **Navigation**: Use Previous/Next buttons
- **NULL Values**: Displayed as empty/light gray

**Data Types:**
- Text shows as strings
- Numbers display as values
- Booleans show as true/false
- NULL values are clearly marked

**Performance:**
- Large tables load data in chunks
- Scroll to explore all rows
- Sort by column (coming soon)
  `,

  tableExplanation: `
### AI-Generated Table Explanation

This explanation is generated using AI to help you understand:

- **Purpose**: What this table is designed to store
- **Structure**: How the columns work together
- **Key Observations**: Important patterns and constraints
- **Confidence**: How certain the AI is about the analysis

**Note:** AI explanations are cached for performance. The analysis is based on:
- Column names and types
- Constraints and relationships
- Common database patterns
  `,

  onboarding: {
    welcome: `
# Welcome to DBLens! 👋

**DBLens** is your intelligent database exploration companion.

## Getting Started

1. **Connect**: Add your database connection
2. **Explore**: Browse tables and relationships
3. **Understand**: Get AI-powered explanations
4. **Query**: Run SQL queries with assistance

### Key Features

- 🔍 **Schema Explorer**: Visual table relationships
- 🤖 **AI Explanations**: Understand table purposes
- 📊 **Statistics**: Monitor data metrics
- 🔗 **Relationships**: Navigate foreign keys

**Tip**: Click "Explain Table" on any table to get AI-powered insights!
    `,

    schemaExplorer: `
### Schema Explorer Guide

The **Schema Explorer** helps you navigate your database structure:

**Left Panel**: Tree view of all tables
- Click to select a table
- Expand to see columns

**Right Panel**: Detailed table information
- **Columns Tab**: Field definitions
- **Relationships Tab**: Foreign key connections
- **Statistics Tab**: Data metrics

**Pro Tips:**
- Use the search to find tables quickly
- Click related tables to navigate
- Request AI explanations for complex tables
    `,

    firstConnection: `
### Your First Connection

To connect to a database:

1. Click **"New Connection"**
2. Choose your database type (SQLite, PostgreSQL, etc.)
3. Enter connection details
4. Test the connection
5. Save and explore!

**Supported Databases:**
- SQLite (file-based)
- PostgreSQL
- MySQL
- And more...

**Security**: Connection details are stored locally and encrypted.
    `,
  },
};
