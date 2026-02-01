# Tier 1 Database Testing Guide

This guide covers testing all Tier 1 databases in Kno, including both Docker-based local testing and cloud service testing.

## Database Support Matrix

| Database        | Base Type  | Docker | Cloud | Status          |
| --------------- | ---------- | ------ | ----- | --------------- |
| SQLite          | -          | Yes    | N/A   | Implemented     |
| PostgreSQL      | -          | Yes    | Yes   | Implemented     |
| MySQL           | -          | Yes    | Yes   | Implemented     |
| MongoDB         | -          | Yes    | Yes   | Implemented     |
| Supabase        | PostgreSQL | Yes    | Yes   | Implemented     |
| **Neon**        | PostgreSQL | N/A    | Yes   | **Implemented** |
| **CockroachDB** | PostgreSQL | Yes    | Yes   | **Implemented** |
| **MariaDB**     | MySQL      | Yes    | N/A   | **Implemented** |
| **PlanetScale** | MySQL      | N/A    | Yes   | **Implemented** |

## Quick Start Commands

### Docker-Based Databases

```bash
cd dockertests

# PostgreSQL Family
./compose.sh postgres up           # PostgreSQL on port 5433
./compose.sh cockroachdb up        # CockroachDB on port 26257

# MySQL Family
./compose.sh mysql up              # MySQL on port 3307
./compose.sh mariadb up            # MariaDB on port 3308

# Document Databases
./compose.sh mongodb up            # MongoDB on port 27018

# Local Databases
./compose.sh sqlite up             # Creates test SQLite file

# Start all
./compose.sh all up
```

### Cloud-Only Databases

The following databases require cloud accounts:

- **Neon** - See [NEON_TESTING.md](./NEON_TESTING.md)
- **PlanetScale** - See [PLANETSCALE_TESTING.md](./PLANETSCALE_TESTING.md)
- **CockroachDB Cloud** - See [COCKROACHDB_TESTING.md](./COCKROACHDB_TESTING.md)

## Connection Parameters Quick Reference

### Docker Databases

| Database    | Host      | Port  | Database | Username | Password                  |
| ----------- | --------- | ----- | -------- | -------- | ------------------------- |
| PostgreSQL  | localhost | 5433  | testdb   | testuser | testpass                  |
| MySQL       | localhost | 3307  | testdb   | testuser | testpass                  |
| MongoDB     | localhost | 27018 | testdb   | testuser | testpass                  |
| MariaDB     | localhost | 3308  | testdb   | testuser | testpass                  |
| CockroachDB | localhost | 26257 | testdb   | root     | _(empty - insecure mode)_ |

> **Note**: CockroachDB Docker runs in insecure mode for local development convenience. No password is required.

### Cloud Databases

| Database          | Default Port   | SSL Required | Notes                             |
| ----------------- | -------------- | ------------ | --------------------------------- |
| Neon              | 5432           | Yes          | Cloud-only, serverless PostgreSQL |
| CockroachDB Cloud | 26257          | Yes          | Can also test locally via Docker  |
| PlanetScale       | 3306           | Yes          | Cloud-only, serverless MySQL      |
| Supabase Cloud    | 5432/6543/5433 | Yes          | Multiple connection modes         |

## Manual Testing Checklist

### For Each Database Type

- [ ] **Connection**: Can connect with valid credentials
- [ ] **Schema Discovery**: Tables, views, columns are discovered
- [ ] **Relationships**: Foreign keys are detected
- [ ] **Data Types**: Column types are correctly mapped
- [ ] **Indexes**: Index information is retrieved
- [ ] **SSL/TLS**: Secure connections work (when applicable)
- [ ] **Connection String**: Parsing works correctly
- [ ] **Error Handling**: Invalid credentials show clear error

### Database-Specific Features

#### PostgreSQL Family (PostgreSQL, Neon, CockroachDB, Supabase)

- [ ] Views are listed
- [ ] Materialized views (where supported)
- [ ] JSONB columns recognized
- [ ] Array columns recognized
- [ ] Computed columns (CockroachDB)

#### MySQL Family (MySQL, MariaDB, PlanetScale)

- [ ] Views are listed
- [ ] ENUM/SET columns recognized
- [ ] JSON columns recognized
- [ ] Virtual columns (MariaDB)

## Architecture Notes

### How Database Variants Work

Kno uses a `baseType` field in the database registry to route variant databases to their parent providers:

```
Neon        →  baseType: PostgreSQL  →  PostgreSQL Provider
CockroachDB →  baseType: PostgreSQL  →  PostgreSQL Provider
MariaDB     →  baseType: MySQL       →  MySQL Provider
PlanetScale →  baseType: MySQL       →  MySQL Provider
```

This means:

- **No backend changes needed** for new PostgreSQL/MySQL-compatible databases
- The frontend handles variant-specific connection fields (ports, SSL defaults)
- Schema introspection uses the base provider's implementation

### Adding New Database Variants

To add a new PostgreSQL or MySQL compatible database:

1. Add entry to `src/types/database-registry.ts` with `baseType`
2. Add icon to `src/lib/icons/database-icons.ts`
3. Done! The backend automatically routes to the correct provider.

## Troubleshooting

### Common Issues

| Issue                 | Solution                                           |
| --------------------- | -------------------------------------------------- |
| Connection refused    | Check if Docker container is running: `docker ps`  |
| Authentication failed | Verify username/password match test credentials    |
| SSL required          | Enable SSL for cloud databases (Neon, PlanetScale) |
| Port in use           | Check for conflicts: `lsof -i :PORT`               |
| Schema not loading    | Verify database name is correct                    |

### Checking Docker Container Status

```bash
# All containers
docker ps

# Specific database logs
./compose.sh postgres logs
./compose.sh mariadb logs
./compose.sh cockroachdb logs
```

### Network Connectivity Tests

```bash
# PostgreSQL family
psql -h localhost -p 5433 -U testuser -d testdb -c "SELECT 1"
psql -h localhost -p 26257 -U testuser -d testdb -c "SELECT 1"

# MySQL family
mysql -h localhost -P 3307 -u testuser -ptestpass testdb -e "SELECT 1"
mysql -h localhost -P 3308 -u testuser -ptestpass testdb -e "SELECT 1"

# MongoDB
mongosh "mongodb://testuser:testpass@localhost:27018/testdb?authSource=testdb" --eval "db.runCommand({ping:1})"
```

## Related Documentation

- [NEON_TESTING.md](./NEON_TESTING.md) - Neon cloud testing
- [COCKROACHDB_TESTING.md](./COCKROACHDB_TESTING.md) - CockroachDB testing (Docker + Cloud)
- [MARIADB_TESTING.md](./MARIADB_TESTING.md) - MariaDB Docker testing
- [PLANETSCALE_TESTING.md](./PLANETSCALE_TESTING.md) - PlanetScale cloud testing
- [dockertests/README.md](../../../dockertests/README.md) - Full Docker testing guide
