# PlanetScale Testing Guide

PlanetScale is a serverless MySQL platform built on Vitess with features like database branching, non-blocking schema changes, and automatic scaling. This guide covers testing Kno with PlanetScale.

## Overview

| Property       | Value            |
| -------------- | ---------------- |
| Base Type      | MySQL            |
| Docker Support | N/A (Cloud-only) |
| Cloud Support  | Yes              |
| Default Port   | 3306             |
| SSL Required   | Yes (always)     |

## Account Setup

### 1. Create PlanetScale Account

1. Go to [planetscale.com](https://planetscale.com)
2. Sign up with GitHub, Google, or email
3. Create a new database

### 2. Create Branch Credentials

PlanetScale uses branch-based workflows:

1. Open your database in PlanetScale Console
2. Go to **Branches** → select branch (e.g., `main`)
3. Click **Connect**
4. Select **General** connection type
5. Copy connection string or parameters

### Connection String Format

```
mysql://[username]:[password]@[host]/[database]?ssl={"rejectUnauthorized":true}
```

Example:

```
mysql://abc123xyz:pscale_pw_xxxxx@aws.connect.psdb.cloud/my_database?ssl={"rejectUnauthorized":true}
```

## Connection Parameters

| Parameter | Value                    | Notes                   |
| --------- | ------------------------ | ----------------------- |
| Host      | `aws.connect.psdb.cloud` | Or region-specific host |
| Port      | `3306`                   | Standard MySQL port     |
| Database  | `[your database name]`   |                         |
| Username  | `[generated username]`   | Unique per branch       |
| Password  | `[generated password]`   | Unique per branch       |
| SSL       | Required                 | Always enable SSL       |

## Testing in Kno

### Option A: Connection String

1. Open Kno → New Connection
2. Select **PlanetScale** from the database selector
3. Paste connection string in the "Connection String" field
4. Fields auto-populate
5. Click **Test Connection**
6. Click **Create Workspace**

### Option B: Manual Configuration

1. Open Kno → New Connection
2. Select **PlanetScale**
3. Enter:
   - Host: `aws.connect.psdb.cloud`
   - Port: `3306`
   - Database: `[your database]`
   - Username: `[branch username]`
   - Password: `[branch password]`
   - SSL: ☑ Enabled
4. Click **Test Connection**
5. Click **Create Workspace**

## Testing Scenarios

### Basic Connectivity

- [ ] Connect with connection string
- [ ] Connect with individual parameters
- [ ] Verify SSL is enforced

### Schema Discovery

- [ ] Tables are discovered
- [ ] Views are discovered (if any)
- [ ] Columns with types are listed
- [ ] Primary keys identified
- [ ] Indexes listed

### PlanetScale Limitations

PlanetScale has some MySQL limitations due to Vitess:

| Feature           | Status  | Notes                             |
| ----------------- | ------- | --------------------------------- |
| Foreign Keys      | Limited | Not enforced, but can be declared |
| Stored Procedures | Limited | Some restrictions                 |
| Triggers          | Limited | Some restrictions                 |
| Full-text indexes | ✅      | Supported                         |
| JSON columns      | ✅      | Supported                         |

## Branch Testing

PlanetScale uses Git-like database branches.

### Create a Branch

1. In PlanetScale Console → **Branches**
2. Click **New branch**
3. Name it (e.g., `dev` or `feature-xyz`)
4. Generate new credentials for the branch

### Connect to Branch in Kno

Each branch has its own credentials:

1. Get branch-specific credentials from Console
2. Create new connection in Kno with branch credentials
3. Test independently from main branch

### Branch Workflow Testing

- [ ] Can connect to `main` branch
- [ ] Can connect to feature branch
- [ ] Schema differences visible between branches
- [ ] Can switch between branch connections

## Sample Test Queries

After connecting, verify with:

```sql
-- Check MySQL version (via Vitess)
SELECT version();

-- List tables
SHOW TABLES;

-- Check table structure
DESCRIBE [table_name];

-- Verify connection
SELECT 1;
```

## Troubleshooting

### "Access denied"

- Credentials are branch-specific
- Regenerate credentials in PlanetScale Console
- Verify using correct branch credentials

### "SSL connection error"

- PlanetScale requires SSL
- Ensure SSL is enabled in Kno
- Connection string must include SSL parameters

### "Unknown database"

- Database name must match exactly
- Check database name in PlanetScale Console

### "Connection refused"

- Check internet connectivity
- Verify PlanetScale service status
- Try different region endpoint if available

### "Too many connections"

- PlanetScale has connection limits per branch
- Close unused connections
- Use connection pooling if available

## PlanetScale-Specific Considerations

### No Foreign Key Enforcement

PlanetScale uses Vitess which doesn't enforce foreign keys at the database level:

```sql
-- Foreign keys can be declared for documentation
CREATE TABLE orders (
    id INT PRIMARY KEY,
    customer_id INT,
    FOREIGN KEY (customer_id) REFERENCES customers(id)
);

-- But enforcement is at application level
```

### Non-Blocking Schema Changes

PlanetScale handles schema changes differently:

1. Create a **deploy request** for schema changes
2. Changes are applied without locking tables
3. Schema changes are versioned with branches

### Connection Pooling

PlanetScale handles connection pooling at the platform level. Each connection string uses:

- Automatic retry logic
- Connection multiplexing
- Regional routing

## Free Tier Limits

PlanetScale's free tier (Hobby):

- 5 GB storage
- 1 billion row reads/month
- 10 million row writes/month
- 1 production branch
- 1 development branch

## Related Documentation

- [PlanetScale Documentation](https://planetscale.com/docs)
- [Vitess Compatibility](https://planetscale.com/docs/concepts/mysql-sharding-vitess)
- [TIER_1_TESTING_GUIDE.md](./TIER_1_TESTING_GUIDE.md) - Master testing guide
