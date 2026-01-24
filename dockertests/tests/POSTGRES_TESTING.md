# PostgreSQL Testing Guide

This guide covers how to set up and test PostgreSQL connections for dblens.

## Docker Setup

The PostgreSQL test container is configured in `docker-compose-postgres.yml`.

### Connection Parameters

| Field    | Value                                               |
| -------- | --------------------------------------------------- |
| Host     | `localhost`                                         |
| Port     | **5433** (not 5432 - this is the host port mapping) |
| Database | `test_introspection`                                |
| Username | `testuser`                                          |
| Password | `testpass`                                          |

**Important Note:** The container maps port 5432 inside the container to port **5433** on the host. Always use port 5433 when connecting from the host machine.

### Starting the Container

```bash
cd /home/rakesh/RD/NSRTech/Tauri/dblens/src-tauri/tests
docker-compose -f docker-compose-postgres.yml up -d
```

### Stopping the Container

```bash
cd /home/rakesh/RD/NSRTech/Tauri/dblens/src-tauri/tests
docker-compose -f docker-compose-postgres.yml down
```

### Viewing Logs

```bash
docker-compose -f docker-compose-postgres.yml logs -f postgres-test
```

## Verifying the Connection

### From Inside the Container

```bash
docker exec dblens-postgres-test psql -U testuser -d test_introspection -c "SELECT 1;"
```

### From the Host Machine

```bash
psql -h localhost -p 5433 -U testuser -d test_introspection -c "SELECT 1;"
```

Expected output:

```
 ?column?
----------
        1
(1 row)
```

## Test Database Schema

The test database (`test_introspection`) includes the following tables:

| Table               | Description                                               |
| ------------------- | --------------------------------------------------------- |
| `users`             | User accounts with authentication and soft delete support |
| `posts`             | Blog posts with status workflow                           |
| `comments`          | Comments on posts with approval workflow                  |
| `roles`             | User roles for access control                             |
| `user_roles`        | Junction table linking users to roles                     |
| `tags`              | Content tags for categorization                           |
| `post_tags`         | Junction table linking posts to tags                      |
| `settings`          | Application configuration settings                        |
| `feature_flags`     | Feature toggle flags                                      |
| `audit_logs`        | Audit trail for data changes                              |
| `user_activity_log` | User activity tracking                                    |

The schema is defined in `postgres/init-postgres.sql` and includes:

- Transactional tables with timestamps and soft deletes
- Junction tables for many-to-many relationships
- Foreign key constraints
- Indexes for performance
- Sample data for testing

## Connecting from dblens

1. Build the application:

   ```bash
   cd /home/rakesh/RD/NSRTech/Tauri/dblens
   cargo build
   ```

2. Start the dblens application and open the connection dialog

3. Select **PostgreSQL** as the database type

4. Enter the following connection details:
   - **Workspace Name**: `PostgreSQL Test` (or any name you prefer)
   - **Host**: `localhost`
   - **Port**: `5433`
   - **Database**: `test_introspection`
   - **Username**: `testuser`
   - **Password**: `testpass`

5. Click **Test Connection** to verify the connection works

6. Click **Connect** to create the workspace

## Debug Logging

The PostgreSQL provider includes comprehensive debug logging. When you test a connection, check the terminal output for:

- Original connection parameters (host, port, database, username)
- Whether SSL/SSH is enabled
- Effective connection parameters (after SSH tunnel resolution)
- Connection pool creation status
- Detailed error messages with connection details

Example log output:

```
INFO PostgreSQL connection attempt:
INFO   Host: localhost
INFO   Port: 5433
INFO   Database: test_introspection
INFO   Username: testuser
INFO   Password: ***
INFO   SSL: false
INFO   SSH Tunnel: false
INFO Effective connection parameters:
INFO   Effective Host: localhost
INFO   Effective Port: 5433
INFO Creating connection pool...
INFO Using non-TLS connection
INFO Connection pool created successfully
INFO Attempting to get test connection from pool...
INFO Executing test query SELECT 1...
INFO Test query successful
INFO Connected to PostgreSQL database at localhost:5433/test_introspection
```

## Troubleshooting

### Connection Refused

1. Verify the container is running:

   ```bash
   docker ps | grep dblens-postgres-test
   ```

2. Check the port mapping:

   ```bash
   docker port dblens-postgres-test
   ```

   Expected output: `5432/tcp -> 0.0.0.0:5433`

3. Ensure you're using port **5433**, not 5432

### Connection Timeout

1. Check if the container is healthy:

   ```bash
   docker inspect dblens-postgres-test | grep -A 5 Health
   ```

2. Restart the container:
   ```bash
   docker-compose -f docker-compose-postgres.yml restart
   ```

### Authentication Failed

Verify the credentials match those in `docker-compose-postgres.yml`:

- Username: `testuser`
- Password: `testpass`
- Database: `test_introspection`

### Database Not Found

The database is created automatically by the init script. If it's missing:

1. Remove the container and volume:

   ```bash
   docker-compose -f docker-compose-postgres.yml down -v
   ```

2. Start it again:
   ```bash
   docker-compose -f docker-compose-postgres.yml up -d
   ```

## Running Integration Tests

```bash
cd /home/rakesh/RD/NSRTech/Tauri/dblens/src-tauri
cargo test --test integration_postgresql
```
