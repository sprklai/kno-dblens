# MariaDB Testing Guide

MariaDB is a community-developed fork of MySQL with additional features like system-versioned tables, sequences, and invisible columns. This guide covers testing Kno with MariaDB.

## Overview

| Property       | Value                       |
| -------------- | --------------------------- |
| Base Type      | MySQL                       |
| Docker Support | Yes                         |
| Cloud Support  | Various providers           |
| Default Port   | 3306                        |
| SSL Required   | Optional (depends on setup) |

## Local Docker Testing

### Quick Start

```bash
cd dockertests

# Start MariaDB
./compose.sh mariadb up

# Check status
./compose.sh mariadb status

# View logs
./compose.sh mariadb logs

# Stop
./compose.sh mariadb down
```

### Connection Parameters

| Parameter | Value        |
| --------- | ------------ |
| Host      | `localhost`  |
| Port      | `3308`       |
| Database  | `testdb`     |
| Username  | `testuser`   |
| Password  | `testpass`   |
| SSL       | Not required |

### Connection String

```
mysql://testuser:testpass@localhost:3308/testdb
```

### Quick Connection Test

```bash
# Using MySQL client (MariaDB is MySQL-compatible)
mysql -h localhost -P 3308 -u testuser -ptestpass testdb

# Or using Docker exec
docker exec -it kno-mariadb-test mariadb -u testuser -ptestpass testdb
```

## Testing in Kno

1. Start Docker container: `./compose.sh mariadb up`
2. Open Kno → New Connection
3. Select **MariaDB**
4. Enter connection parameters:
   - Host: `localhost`
   - Port: `3308`
   - Database: `testdb`
   - Username: `testuser`
   - Password: `testpass`
5. Click **Test Connection**
6. Click **Create Workspace**

## Testing Scenarios

### Basic Connectivity

- [ ] Connect with individual parameters
- [ ] Connect with connection string
- [ ] Root user connection works

### Schema Discovery

- [ ] Tables are discovered
- [ ] Views are discovered
- [ ] Columns with types are listed
- [ ] Primary keys identified
- [ ] Foreign keys detected
- [ ] Indexes listed

### MariaDB-Specific Features

The test schema showcases MariaDB-unique features:

#### 1. System-Versioned Tables (Temporal Tables)

System-versioned tables automatically track row history.

```sql
-- Check which tables have system versioning
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'testdb'
AND system_versioning = 'YES';

-- Query current data
SELECT * FROM products;

-- Query historical data (if any changes made)
SELECT * FROM products FOR SYSTEM_TIME ALL;

-- Query as of specific time
SELECT * FROM products FOR SYSTEM_TIME AS OF TIMESTAMP '2024-01-01 00:00:00';
```

#### 2. Sequence Objects

MariaDB supports Oracle-style sequences.

```sql
-- List sequences
SELECT sequence_name FROM information_schema.sequences;

-- Get next value
SELECT NEXT VALUE FOR order_number_seq;

-- Check current value
SELECT current_value FROM information_schema.sequences
WHERE sequence_name = 'order_number_seq';
```

#### 3. Invisible Columns

Columns that don't appear in `SELECT *` but can be queried explicitly.

```sql
-- SELECT * hides invisible columns
SELECT * FROM customers LIMIT 1;

-- Explicit query shows invisible columns
SELECT id, email, first_name, legacy_customer_id, internal_score
FROM customers LIMIT 1;

-- Check which columns are invisible
SELECT column_name, extra
FROM information_schema.columns
WHERE table_name = 'customers'
AND extra LIKE '%INVISIBLE%';
```

#### 4. Virtual/Computed Columns

```sql
-- Virtual columns are calculated on read
SELECT id, subtotal, tax_rate, tax_amount, total_amount
FROM orders LIMIT 5;

-- Check computed column definitions
SELECT column_name, generation_expression, extra
FROM information_schema.columns
WHERE table_name = 'orders'
AND generation_expression IS NOT NULL;
```

## MariaDB vs MySQL Differences

| Feature           | MariaDB            | MySQL                  |
| ----------------- | ------------------ | ---------------------- |
| System Versioning | ✅ Native          | ❌ Not available       |
| Sequences         | ✅ Native          | ❌ Only AUTO_INCREMENT |
| Invisible Columns | ✅ Native          | ✅ MySQL 8.0+          |
| Virtual Columns   | ✅ Extended syntax | ✅ Basic support       |
| JSON              | ✅ JSON + longtext | ✅ Native JSON         |
| Engine Default    | InnoDB/Aria        | InnoDB                 |

## Sample Test Queries

```sql
-- Check MariaDB version
SELECT version();

-- List all tables
SHOW TABLES;

-- Show table with system versioning info
SHOW CREATE TABLE products\G

-- List sequences
SELECT * FROM information_schema.sequences;

-- Check invisible columns
SELECT table_name, column_name, extra
FROM information_schema.columns
WHERE table_schema = 'testdb' AND extra LIKE '%INVISIBLE%';

-- Check computed columns
SELECT table_name, column_name, generation_expression
FROM information_schema.columns
WHERE table_schema = 'testdb' AND generation_expression IS NOT NULL;
```

## Troubleshooting

### Docker Issues

| Issue                 | Solution                                |
| --------------------- | --------------------------------------- |
| Container won't start | Check logs: `./compose.sh mariadb logs` |
| Port 3308 in use      | Change port in docker-compose.yml       |
| Permission denied     | Check Docker daemon is running          |

### Connection Issues

| Issue            | Solution                                          |
| ---------------- | ------------------------------------------------- |
| Access denied    | Verify username/password                          |
| Host not allowed | Docker uses `testuser@'%'` which allows all hosts |
| Unknown database | Database `testdb` is auto-created                 |

### Common Errors

#### "Access denied for user"

- Verify password is correct
- Check user has permissions: `SHOW GRANTS FOR 'testuser'@'%';`

#### "Can't connect to server"

- Verify container is running: `docker ps`
- Check port mapping: `docker port kno-mariadb-test`

## Comparison with MySQL Testing

If testing both MariaDB and MySQL:

| Database | Port | Container        |
| -------- | ---- | ---------------- |
| MySQL    | 3307 | kno-mysql-test   |
| MariaDB  | 3308 | kno-mariadb-test |

Both can run simultaneously without conflicts.

## Related Documentation

- [MariaDB Documentation](https://mariadb.com/kb/en/documentation/)
- [TIER_1_TESTING_GUIDE.md](./TIER_1_TESTING_GUIDE.md) - Master testing guide
- [dockertests/README.md](../../../dockertests/README.md) - Docker testing guide
