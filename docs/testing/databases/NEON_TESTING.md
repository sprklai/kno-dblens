# Neon Testing Guide

Neon is a serverless PostgreSQL platform with features like database branching, autoscaling, and automatic suspend. This guide covers testing Kno with Neon.

## Overview

| Property       | Value            |
| -------------- | ---------------- |
| Base Type      | PostgreSQL       |
| Docker Support | N/A (Cloud-only) |
| Cloud Support  | Yes              |
| Default Port   | 5432             |
| SSL Required   | Yes (always)     |

## Account Setup

### 1. Create Neon Account

1. Go to [neon.tech](https://neon.tech)
2. Sign up with GitHub, Google, or email
3. Create a new project

### 2. Get Connection Details

1. Open your project in the Neon Console
2. Go to **Dashboard** → **Connection Details**
3. Copy the connection string or individual parameters

### Connection String Format

```
postgresql://[user]:[password]@[endpoint].neon.tech/[database]?sslmode=require
```

Example:

```
postgresql://neondb_owner:abc123xyz@ep-cool-forest-123456.us-east-2.aws.neon.tech/neondb?sslmode=require
```

## Connection Parameters

| Parameter | Example Value                               | Notes                       |
| --------- | ------------------------------------------- | --------------------------- |
| Host      | `ep-xxx-xxx-123456.us-east-2.aws.neon.tech` | Unique endpoint per project |
| Port      | `5432`                                      | Standard PostgreSQL port    |
| Database  | `neondb`                                    | Default database name       |
| Username  | `neondb_owner`                              | Or custom role              |
| Password  | `[from console]`                            | Generated password          |
| SSL       | Required                                    | Always enable SSL           |

## Testing in Kno

### Option A: Connection String

1. Open Kno → New Connection
2. Select **Neon** from the database selector
3. Paste connection string in the "Connection String" field
4. Fields auto-populate
5. Click **Test Connection**
6. Click **Create Workspace**

### Option B: Manual Configuration

1. Open Kno → New Connection
2. Select **Neon**
3. Enter:
   - Host: `ep-xxx-xxx-123456.us-east-2.aws.neon.tech`
   - Port: `5432`
   - Database: `neondb`
   - Username: `neondb_owner`
   - Password: `[your password]`
   - SSL: ☑ Enabled
4. Click **Test Connection**
5. Click **Create Workspace**

## Testing Scenarios

### Basic Connectivity

- [ ] Connect with connection string
- [ ] Connect with individual parameters
- [ ] Verify SSL is enforced (connection fails without SSL)

### Schema Discovery

- [ ] Tables are discovered
- [ ] Views are discovered
- [ ] Columns with types are listed
- [ ] Primary keys are identified
- [ ] Foreign keys are detected

### Neon-Specific Features

- [ ] Connect to main branch
- [ ] Connect to feature branch (if created)
- [ ] Verify connection survives auto-suspend/resume

## Branch Testing

Neon supports database branches for development workflows.

### Create a Branch

1. In Neon Console → **Branches**
2. Click **Create Branch**
3. Name it (e.g., `dev` or `feature-xyz`)
4. Copy the branch-specific connection string

### Connect to Branch in Kno

Each branch has its own endpoint:

- Main: `ep-xxx-main-123456.us-east-2.aws.neon.tech`
- Dev: `ep-xxx-dev-789012.us-east-2.aws.neon.tech`

Test that Kno can connect to different branches independently.

## Troubleshooting

### "Connection timed out"

- Neon suspends idle databases after ~5 minutes
- First connection may take 2-3 seconds to wake up
- Increase connection timeout if needed

### "SSL required"

- Neon requires SSL for all connections
- Ensure SSL is enabled in Kno connection settings
- Connection string must include `?sslmode=require`

### "Password authentication failed"

- Password might have special characters that need URL encoding
- Copy password fresh from Neon Console
- Check you're using the correct branch credentials

### "Endpoint does not exist"

- Endpoint may have been deleted or renamed
- Verify endpoint in Neon Console
- Check if using correct branch endpoint

## Sample Test Queries

After connecting, verify with:

```sql
-- Check connection
SELECT version();

-- Neon-specific: Check compute endpoint
SELECT current_setting('neon.endpoint_id');

-- List tables
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public';
```

## Free Tier Limits

Neon's free tier includes:

- 1 project
- 10 branches
- 3 GB storage
- 191 compute hours/month

For testing purposes, this is typically sufficient.

## Related Documentation

- [Neon Documentation](https://neon.tech/docs)
- [TIER_1_TESTING_GUIDE.md](./TIER_1_TESTING_GUIDE.md) - Master testing guide
