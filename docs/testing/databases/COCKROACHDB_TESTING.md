# CockroachDB Testing Guide

CockroachDB is a distributed SQL database that's PostgreSQL wire-compatible. This guide covers testing Kno with both local Docker and CockroachDB Cloud.

## Overview

| Property       | Value                   |
| -------------- | ----------------------- |
| Base Type      | PostgreSQL              |
| Docker Support | Yes                     |
| Cloud Support  | Yes (CockroachDB Cloud) |
| Default Port   | 26257                   |
| SSL Required   | Cloud: Yes, Docker: No  |

## Local Docker Testing

### Quick Start

```bash
cd dockertests

# Start CockroachDB
./compose.sh cockroachdb up

# Check status
./compose.sh cockroachdb status

# View logs
./compose.sh cockroachdb logs

# Stop
./compose.sh cockroachdb down
```

### Connection Parameters (Docker)

| Parameter | Value           |
| --------- | --------------- |
| Host      | `localhost`     |
| Port      | `26257`         |
| Database  | `testdb`        |
| Username  | `root`          |
| Password  | _(leave empty)_ |
| SSL       | Not required    |

> **Note:** Local Docker runs in insecure mode with the `root` user and no password.

### Connection String (Docker)

```
postgresql://root@localhost:26257/testdb?sslmode=disable
```

### Admin UI

CockroachDB includes a web-based admin UI:

- **URL**: http://localhost:8090
- **Features**:
  - Cluster overview
  - SQL activity monitor
  - Job tracking
  - Node metrics

## CockroachDB Cloud Testing

### Account Setup

1. Go to [cockroachlabs.cloud](https://cockroachlabs.cloud)
2. Sign up for a free Serverless cluster
3. Create a cluster in your preferred region

### Get Connection Details

1. Open your cluster in CockroachDB Cloud Console
2. Click **Connect**
3. Copy connection string or parameters

### Connection String Format (Cloud)

```
postgresql://[user]:[password]@[cluster].cockroachlabs.cloud:26257/[database]?sslmode=verify-full
```

Example:

```
postgresql://testuser:abc123xyz@free-tier.gcp-us-central1.cockroachlabs.cloud:26257/defaultdb?sslmode=verify-full
```

### Connection Parameters (Cloud)

| Parameter | Value                           |
| --------- | ------------------------------- |
| Host      | `[cluster].cockroachlabs.cloud` |
| Port      | `26257`                         |
| Database  | `defaultdb`                     |
| Username  | `[your username]`               |
| Password  | `[your password]`               |
| SSL       | Required                        |

## Testing in Kno

### Docker Testing

1. Start Docker container: `./compose.sh cockroachdb up`
2. Open Kno → New Connection
3. Select **CockroachDB**
4. Enter Docker parameters:
   - Host: `localhost`
   - Port: `26257`
   - Database: `testdb`
   - Username: `root`
   - Password: _(leave empty)_
5. Disable SSL
6. Click **Test Connection**
7. Click **Create Workspace**

> **Note**: CockroachDB Docker runs in insecure mode, so no password is required. The `testuser` is also created and can be used without a password.

### Cloud Testing

1. Open Kno → New Connection
2. Select **CockroachDB**
3. Paste connection string OR enter cloud parameters
4. Enable SSL
5. Click **Test Connection**
6. Click **Create Workspace**

## Testing Scenarios

### Basic Connectivity

- [ ] Connect to Docker instance (no SSL)
- [ ] Connect to Cloud instance (with SSL)
- [ ] Connection string parsing works

### Schema Discovery

- [ ] Tables are discovered
- [ ] Views are discovered
- [ ] Columns with types are listed
- [ ] Primary keys identified
- [ ] Foreign keys detected
- [ ] Indexes listed

### CockroachDB-Specific Features

The test schema includes CockroachDB-unique features:

#### Hash-Sharded Indexes

```sql
-- Check hash-sharded indexes exist
SELECT index_name, is_sharded
FROM [SHOW INDEXES FROM events]
WHERE is_sharded = true;
```

#### Inverted Indexes

```sql
-- Verify JSONB inverted index works
SELECT * FROM documents WHERE content @> '{"status": "published"}';

-- Verify array inverted index works
SELECT * FROM documents WHERE 'sql' = ANY(tags);
```

#### Computed Columns

```sql
-- Check virtual and stored computed columns
SELECT order_number, subtotal, tax_amount, total_amount
FROM orders LIMIT 5;
```

#### Spatial Data

```sql
-- Test spatial queries
SELECT name, ST_AsText(location)
FROM stores;
```

## Sample Test Queries

```sql
-- Check CockroachDB version
SELECT version();

-- List all tables
SHOW TABLES;

-- Check cluster settings
SHOW CLUSTER SETTING version;

-- View hash-sharded index details
SHOW INDEX FROM events;

-- Test JSONB inverted index
EXPLAIN SELECT * FROM documents WHERE content @> '{"status": "published"}';
```

## Troubleshooting

### Docker Issues

| Issue                 | Solution                                    |
| --------------------- | ------------------------------------------- |
| Container won't start | Check logs: `./compose.sh cockroachdb logs` |
| Port 26257 in use     | Change port in docker-compose.yml           |
| Init script fails     | Wait for healthcheck, then retry            |

### Cloud Issues

| Issue              | Solution                                              |
| ------------------ | ----------------------------------------------------- |
| SSL error          | Ensure SSL is enabled in connection settings          |
| Auth failed        | Verify username/password from Cloud Console           |
| Cluster sleeping   | Serverless clusters auto-pause; connection wakes them |
| Connection timeout | Check firewall, try from different network            |

### Common Errors

#### "pq: password authentication failed"

- Verify password from CockroachDB Cloud Console
- Check username format (may include cluster prefix)

#### "x509: certificate signed by unknown authority"

- Use `sslmode=verify-full` for cloud
- Or `sslmode=require` if certificate issues persist

#### "connection refused"

- Docker: Check if container is running
- Cloud: Check cluster status in Console

## Free Tier Limits (Cloud)

CockroachDB Serverless free tier:

- 5 GB storage
- 250M Request Units/month
- Unlimited serverless compute (within limits)

## Related Documentation

- [CockroachDB Documentation](https://www.cockroachlabs.com/docs/)
- [TIER_1_TESTING_GUIDE.md](./TIER_1_TESTING_GUIDE.md) - Master testing guide
- [dockertests/README.md](../../../dockertests/README.md) - Docker testing guide
