# Kno Docker Test Environments

This directory contains Docker Compose configurations for testing Kno with various databases.

**Table of Contents**

- [Overview](#overview)
- [Mode 1: Direct Access Testing](#mode-1-direct-access-testing)
  - [Quick Start](#quick-start)
  - [Connection Parameters](#connection-parameters)
  - [Database-Specific Guides](#database-specific-guides)
- [Mode 2: SSH Tunnel Testing](#mode-2-ssh-tunnel-testing)
  - [Quick Start](#quick-start-1)
  - [Step-by-Step Setup](#step-by-step-setup)
  - [Connection Parameters](#connection-parameters-1)
  - [Database-Specific Guides](#database-specific-guides-1)
  - [SSH Authentication Methods](#ssh-authentication-methods)
- [Mode 3: MongoDB Testing](#mode-3-mongodb-testing)
  - [Quick Start](#quick-start-2)
  - [Connection Parameters](#connection-parameters-2)
  - [Using MongoDB Shell](#using-mongodb-shell)
  - [Sample Queries](#sample-queries)
- [Mode 4: Supabase Testing](#mode-4-supabase-testing)
  - [Supabase Local (Docker)](#supabase-local-docker)
  - [Supabase Cloud](#supabase-cloud)
  - [Connection Modes Explained](#connection-modes-explained)
  - [Step-by-Step: Connect in Kno](#step-by-step-connect-in-kno-1)
- [Testing Integration](#testing-integration)
- [Troubleshooting](#troubleshooting)
  - [Port Conflicts](#port-conflicts)
  - [SSH Host Key Verification Failed](#ssh-host-key-verification-failed)
  - [SSH Permission Denied](#ssh-permission-denied)
  - [SSH Connection Refused](#ssh-connection-refused)
  - [Database Connection Fails](#database-connection-fails)
  - [Hostname Not Found](#hostname-not-found-could-not-translate-host-name)
  - [Health Checks](#health-checks)
- [Clean Up](#clean-up)

## Overview

There are two distinct testing environments that can run **simultaneously** (they use different container names and ports):

| Feature | Direct Access Mode | SSH Tunnel Mode |
| -------- | ------------------ | --------------- |
| **Use Case** | Quick local testing | SSH connection testing |
| **Command** | `./compose.sh <db> up` | `docker-compose -f docker-compose-ssh.yml up -d` |
| **PostgreSQL Container** | `kno-postgres-test` | `kno-postgres` |
| **MySQL Container** | `kno-mysql-test` | `kno-mysql` |
| **MongoDB Container** | `kno-mongodb-test` | - |
| **PostgreSQL Port** | 5433 | 5434 |
| **MySQL Port** | 3307 | 3308 |
| **MongoDB Port** | 27018 | - |
| **Database Name** | `testdb` | `testdb` |
| **SSH Bastion** | None | `kno-ssh-bastion` (port 2222) |
| **Credentials** | `testuser`/`testpass` | `testuser`/`testpass` |
| **Can Run Together** | Yes (with SSH) | Yes (with Direct) |

**Key Point**: Both environments are completely isolated and can run simultaneously without conflicts.

---

## Mode 1: Direct Access Testing

Quick local testing without SSH. Databases are directly accessible on localhost ports.

> **Note**: In Direct Access mode, databases are accessible on `localhost` using the exposed ports (5433 for PostgreSQL, 3307 for MySQL).

### Quick Start

```bash
# Start individual databases
./compose.sh postgres up    # Start PostgreSQL on port 5433
./compose.sh mysql up       # Start MySQL on port 3307
./compose.sh mongodb up     # Start MongoDB on port 27018
./compose.sh sqlite up      # Start SQLite (generates db file)

# Start all at once
./compose.sh all up

# Stop databases
./compose.sh postgres down
./compose.sh mysql down
./compose.sh mongodb down
./compose.sh sqlite down
./compose.sh all down
```

### Connection Parameters

| Database | Host | Port | Database Name | Username | Password |
| -------- | ---- | ---- | ------------- | -------- | -------- |
| PostgreSQL | localhost | 5433 | testdb | testuser | testpass |
| MySQL | localhost | 3307 | testdb | testuser | testpass |
| MongoDB | localhost | 27018 | testdb | testuser | testpass |
| SQLite | - | - | testdb.db | - | - |

#### Quick Connection Test

```bash
# PostgreSQL
psql -h localhost -p 5433 -U testuser -d testdb
# Password: testpass

# MySQL
mysql -h localhost -P 3307 -u testuser -p testdb
# Password: testpass

# MongoDB
mongosh "mongodb://testuser:testpass@localhost:27018/testdb?authSource=testdb"

# SQLite (file location)
sqlite3 sqlite/test-data/testdb.db
```

### Database-Specific Guides

#### PostgreSQL (Direct Access)

```bash
./compose.sh postgres up      # Start kno-postgres-test on port 5433
./compose.sh postgres down    # Stop
./compose.sh postgres logs    # View logs
./compose.sh postgres status  # Check status
```

#### MySQL (Direct Access)

```bash
./compose.sh mysql up         # Start kno-mysql-test on port 3307
./compose.sh mysql down       # Stop
./compose.sh mysql logs       # View logs
./compose.sh mysql status     # Check status
```

#### MongoDB (Direct Access)

```bash
./compose.sh mongodb up       # Start kno-mongodb-test on port 27018
./compose.sh mongodb down     # Stop
./compose.sh mongodb logs     # View logs
./compose.sh mongodb status   # Check status
```

#### SQLite (Direct Access)

```bash
./compose.sh sqlite up        # Generate test database file
./compose.sh sqlite down      # Stop container
```

Database file: `sqlite/test-data/testdb.db`

---

## Mode 2: SSH Tunnel Testing

Testing databases accessible through an SSH bastion host. Simulates real-world remote database scenarios.

> **IMPORTANT**: In SSH Tunnel mode, databases use internal Docker hostnames (`postgres`, `mysql`) that only work from within the SSH bastion session or through SSH tunnels. These hostnames will NOT work from your host machine.

### Quick Start

```bash
# Start SSH environment
docker-compose -f docker-compose-ssh.yml up -d

# Test SSH connection
ssh -p 2222 kno@localhost
# Password: password

# Stop SSH environment
docker-compose -f docker-compose-ssh.yml down
```

### Step-by-Step Setup

#### 1. Start the SSH Environment

```bash
cd dockertests
docker-compose -f docker-compose-ssh.yml up -d
```

This starts three containers:
- `kno-ssh-bastion` - SSH bastion host on port 2222
- `kno-postgres` - PostgreSQL on port 5434 (internal port 5432)
- `kno-mysql` - MySQL on port 3308 (internal port 3306)

#### 2. Verify Containers Are Running

```bash
docker-compose -f docker-compose-ssh.yml ps
```

Expected output:
```
NAME                STATUS              PORTS
kno-ssh-bastion     running (healthy)   0.0.0.0:2222->22/tcp
kno-postgres        running (healthy)   0.0.0.0:5434->5432/tcp
kno-mysql           running (healthy)   0.0.0.0:3308->3306/tcp
```

#### 3. Test SSH Connection

```bash
# Clear old host key if needed
ssh-keygen -f "/home/$USER/.ssh/known_hosts" -R "[localhost]:2222" 2>/dev/null || true

# Test password authentication
ssh -p 2222 kno@localhost
# Password: password
```

#### 4. Test Database Access Through SSH

Once connected to the SSH bastion, you can access databases:

```bash
# FROM WITHIN SSH SESSION (not from your host!)
psql -h postgres -U testuser -d testdb
# Password: testpass

mysql -h mysql -u testuser -p testdb
# Password: testpass
```

> **Note**: The hostnames `postgres` and `mysql` only work from within the SSH bastion session because they are Docker internal hostnames.

#### 5. Create SSH Tunnel (Optional)

For applications that need a local port:

```bash
# Create tunnel to PostgreSQL
ssh -f -N -L 5434:postgres:5432 -p 2222 kno@localhost

# Connect through the tunnel
psql -h localhost -p 5434 -U testuser -d testdb
# Password: testpass

# Kill the tunnel when done
pkill -f "5434:postgres:5432"

# Create tunnel to MySQL
ssh -f -N -L 3308:mysql:3306 -p 2222 kno@localhost
mysql -h localhost -P 3308 -u testuser -p testdb
pkill -f "3308:mysql:3306"
```

#### 6. Stop the SSH Environment

```bash
docker-compose -f docker-compose-ssh.yml down

# Or remove volumes (deletes database data)
docker-compose -f docker-compose-ssh.yml down -v
```

### Connection Parameters

#### SSH Bastion Host

| Parameter | Value |
| --------- | ----- |
| SSH Host | localhost |
| SSH Port | 2222 |
| SSH Username | kno |
| SSH Password | password |

#### Databases Behind SSH Tunnel

| Database | Database Host | Database Port | Database Name | Username | Password |
| -------- | ------------- | ------------- | ------------- | -------- | -------- |
| PostgreSQL | postgres | 5432 | testdb | testuser | testpass |
| MySQL | mysql | 3306 | testdb | testuser | testpass |

> **CRITICAL**: When connecting through SSH tunnel, use the **internal hostname** (`postgres` or `mysql`), not `localhost`. These hostnames only work from within the SSH bastion session or through SSH tunnels. The SSH tunnel handles the routing between the internal hostnames and your local ports.

### Database-Specific Guides

#### PostgreSQL via SSH Tunnel

**Connection Settings:**

| Setting | Value |
| ------- | ----- |
| SSH Host | localhost |
| SSH Port | 2222 |
| SSH Username | kno |
| SSH Password | password |
| Database Host | postgres |
| Database Port | 5432 |
| Database Name | testdb |
| Database User | testuser |
| Database Password | testpass |

**Command Line Testing:**

```bash
# FROM YOUR HOST: Start SSH environment
docker-compose -f docker-compose-ssh.yml up -d

# FROM YOUR HOST: Connect to SSH
ssh -p 2222 kno@localhost
# Password: password

# FROM WITHIN SSH SESSION: Connect to PostgreSQL
psql -h postgres -U testuser -d testdb
# Password: testpass

# OR FROM YOUR HOST: Create tunnel and connect from host
ssh -f -N -L 5434:postgres:5432 -p 2222 kno@localhost
psql -h localhost -p 5434 -U testuser -d testdb
pkill -f "5434:postgres:5432"
```

#### MySQL via SSH Tunnel

**Connection Settings:**

| Setting | Value |
| ------- | ----- |
| SSH Host | localhost |
| SSH Port | 2222 |
| SSH Username | kno |
| SSH Password | password |
| Database Host | mysql |
| Database Port | 3306 |
| Database Name | testdb |
| Database User | testuser |
| Database Password | testpass |

**Command Line Testing:**

```bash
# FROM YOUR HOST: Start SSH environment
docker-compose -f docker-compose-ssh.yml up -d

# FROM YOUR HOST: Connect to SSH
ssh -p 2222 kno@localhost

# FROM WITHIN SSH SESSION: Connect to MySQL
mysql -h mysql -u testuser -p testdb
# Password: testpass

# OR FROM YOUR HOST: Create tunnel
ssh -f -N -L 3308:mysql:3306 -p 2222 kno@localhost
mysql -h localhost -P 3308 -u testuser -p testdb
pkill -f "3308:mysql:3306"
```

### SSH Authentication Methods

#### Password Authentication (Recommended for Testing)

```bash
ssh -p 2222 kno@localhost
# Password: password
```

#### Private Key Authentication

```bash
# Key without passphrase
ssh -p 2222 -i ssh-keys/id_rsa_test kno@localhost

# Key with passphrase
ssh -p 2222 -i ssh-keys/testpassphrase kno@localhost
# Passphrase: testpassphrase
```

#### Skip Host Key Checking (For Testing Only)

```bash
ssh -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -p 2222 kno@localhost
```

---

## Mode 3: MongoDB Testing

MongoDB NoSQL database testing environment. Uses the same credential pattern as other databases for consistency.

> **Note**: MongoDB is a document database, so the schema is more flexible than relational databases. The test data mirrors the same entities (users, posts, comments, etc.) but uses MongoDB's document model.

### Quick Start

```bash
# Start MongoDB on port 27018
./compose.sh mongodb up

# Check status
./compose.sh mongodb status

# View logs
./compose.sh mongodb logs

# Stop MongoDB
./compose.sh mongodb down

# Clean up (removes data)
./compose.sh mongodb clean
```

### Connection Parameters

| Parameter | Value |
|-----------|-------|
| Host | `localhost` |
| Port | `27018` |
| Database | `testdb` |
| Username | `testuser` |
| Password | `testpass` |
| Auth Database | `testdb` |

#### Connection String

```
mongodb://testuser:testpass@localhost:27018/testdb?authSource=testdb
```

### Using MongoDB Shell

```bash
# Connect using mongosh
mongosh "mongodb://testuser:testpass@localhost:27018/testdb?authSource=testdb"

# Or step by step
mongosh --host localhost --port 27018 -u testuser -p testpass --authenticationDatabase testdb testdb
```

### Sample Queries

Once connected, you can run these queries to explore the test data:

```javascript
// List all collections
show collections

// Count documents in each collection
db.users.countDocuments()
db.posts.countDocuments()
db.comments.countDocuments()

// Find all users
db.users.find().pretty()

// Find active users
db.users.find({ isActive: true })

// Find published posts
db.posts.find({ status: 'published' })

// Find posts by a specific user
db.posts.find({ userId: ObjectId('000000000000000000000001') })

// Aggregate: count posts per user
db.posts.aggregate([
  { $group: { _id: '$userId', count: { $sum: 1 } } }
])

// Find approved comments with user lookup
db.comments.aggregate([
  { $match: { isApproved: true } },
  { $lookup: {
      from: 'users',
      localField: 'userId',
      foreignField: '_id',
      as: 'user'
  }},
  { $unwind: '$user' },
  { $project: { content: 1, 'user.username': 1 } }
])
```

### Collections Overview

| Collection | Description | Document Count |
|------------|-------------|----------------|
| `users` | User accounts with auth and soft delete | 4 |
| `roles` | User roles (admin, editor, viewer) | 3 |
| `user_roles` | Junction: users to roles | 3 |
| `posts` | Blog posts with status workflow | 4 |
| `tags` | Content tags | 3 |
| `post_tags` | Junction: posts to tags | 4 |
| `comments` | Comments on posts | 4 |
| `settings` | Key-value configuration | 4 |
| `feature_flags` | Feature toggles | 3 |
| `audit_logs` | Audit trail for changes | 4 |
| `user_activity_log` | User activity tracking | 5 |
| `products` | Products with embedded reviews (embedded documents) | 3 |
| `orders` | Orders with references to users/products (manual refs) | 3 |
| `logs` | Application logs (capped collection, 10MB max) | 5 |
| `events` | Time-series events (MongoDB 5.0+ time-series) | 5 |
| `mixed_schema` | Documents with heterogeneous schemas | 4 |
| `dbref_example` | Documents using DBRef format | 2 |

### MongoDB-Specific Test Features

The MongoDB test data includes advanced features for testing schema inference and relationship detection:

#### Embedded Documents (`products`)

Products contain embedded `reviews` arrays, demonstrating nested document patterns:

```javascript
{
  name: "Laptop Pro",
  reviews: [
    { userId: ObjectId(...), rating: 5, comment: "Great!", date: ISODate(...) },
    { userId: ObjectId(...), rating: 4, comment: "Good value", date: ISODate(...) }
  ]
}
```

#### Manual References (`orders`)

Orders reference users and products via ObjectId fields, simulating normalized data:

```javascript
{
  userId: ObjectId("000000000000000000000001"),  // Reference to users collection
  items: [
    { productId: ObjectId(...), quantity: 1, price: 999.99 }  // Reference to products
  ],
  status: "completed"
}
```

#### Capped Collection (`logs`)

Fixed-size collection for high-throughput logging scenarios:

```javascript
db.createCollection("logs", { capped: true, size: 10485760, max: 10000 })
```

#### Time-Series Collection (`events`)

MongoDB 5.0+ time-series collection for temporal data:

```javascript
db.createCollection("events", {
  timeseries: {
    timeField: "timestamp",
    metaField: "metadata",
    granularity: "seconds"
  }
})
```

#### Heterogeneous Schema (`mixed_schema`)

Documents with varying field types and structures for schema inference testing:

```javascript
// Document 1: value is a string
{ type: "text", value: "hello" }

// Document 2: value is a number
{ type: "number", value: 42 }

// Document 3: value is an object with extra_field
{ type: "object", value: { nested: true }, extra_field: "only here" }
```

#### DBRef Format (`dbref_example`)

Documents using MongoDB's DBRef convention:

```javascript
{
  name: "Reference Example",
  linkedUser: { $ref: "users", $id: ObjectId("000000000000000000000001") }
}
```

### Sample Queries (Advanced)

Additional queries for testing MongoDB-specific features:

```javascript
// Find products with high ratings (embedded documents)
db.products.find({ "reviews.rating": { $gte: 4 } })

// Aggregate: average rating per product
db.products.aggregate([
  { $unwind: "$reviews" },
  { $group: { _id: "$_id", avgRating: { $avg: "$reviews.rating" } } }
])

// Find orders and lookup user details (manual references)
db.orders.aggregate([
  { $lookup: {
      from: "users",
      localField: "userId",
      foreignField: "_id",
      as: "customer"
  }},
  { $unwind: "$customer" },
  { $project: { "customer.username": 1, total: 1, status: 1 } }
])

// Query capped logs collection
db.logs.find().sort({ $natural: -1 }).limit(10)

// Query time-series events by time range
db.events.find({
  timestamp: {
    $gte: ISODate("2024-01-01T00:00:00Z"),
    $lt: ISODate("2024-01-02T00:00:00Z")
  }
})

// Analyze mixed schema field types
db.mixed_schema.aggregate([
  { $group: { _id: { $type: "$value" }, count: { $sum: 1 } } }
])

// Resolve DBRef manually
var ref = db.dbref_example.findOne().linkedUser;
db[ref.$ref].findOne({ _id: ref.$id })
```

---

## Mode 4: Supabase Testing

Supabase is an open-source Firebase alternative built on PostgreSQL. Kno supports connecting to both local Supabase instances (Docker) and Supabase Cloud.

### Supabase Local (Docker)

For local development, Supabase provides a Docker-based setup that runs the entire Supabase stack locally.

#### Quick Start

```bash
# Install Supabase CLI (if not installed)
npm install -g supabase

# Initialize a new Supabase project
mkdir my-supabase-project && cd my-supabase-project
supabase init

# Start Supabase locally
supabase start
```

After starting, you'll see output like:

```
Started supabase local development setup.

         API URL: http://127.0.0.1:54321
     GraphQL URL: http://127.0.0.1:54321/graphql/v1
          DB URL: postgresql://postgres:postgres@127.0.0.1:54322/postgres
      Studio URL: http://127.0.0.1:54323
    Inbucket URL: http://127.0.0.1:54324
```

#### Connection Parameters (Local)

| Parameter | Value |
|-----------|-------|
| Host | `127.0.0.1` |
| Port | `54322` (default Supabase local port) |
| Database | `postgres` |
| Username | `postgres` |
| Password | `postgres` |
| SSL | **OFF** (not required for local) |

#### Connection String (Local)

```
postgresql://postgres:postgres@127.0.0.1:54322/postgres
```

#### Stop Local Supabase

```bash
supabase stop
```

---

### Supabase Cloud

Supabase Cloud provides hosted PostgreSQL databases with three connection modes.

#### Getting Your Connection String

1. Go to [Supabase Dashboard](https://supabase.com/dashboard)
2. Select your project
3. Navigate to **Settings** → **Database**
4. Copy the connection string from the **Connection string** section

#### Connection Modes

| Mode | Port | Best For | Connection Limit |
|------|------|----------|------------------|
| **Direct** | 5432 | Migrations, long-running queries, schema changes | Lower (project limit) |
| **Pooler Session** | 6543 | Web apps, persistent connections | Higher (pooled) |
| **Pooler Transaction** | 5433 | Serverless, edge functions, short-lived connections | Highest (stateless) |

#### Connection String Formats

**Direct Connection (IPv4):**
```
postgresql://postgres:[PASSWORD]@db.[PROJECT-REF].supabase.co:5432/postgres
```

**Pooler - Session Mode (Recommended for most apps):**
```
postgres://postgres.[PROJECT-REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres
```

**Pooler - Transaction Mode (For serverless):**
```
postgres://postgres.[PROJECT-REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:5433/postgres
```

#### Connection Parameters (Cloud)

| Parameter | Direct | Pooler Session | Pooler Transaction |
|-----------|--------|----------------|-------------------|
| Host | `db.[PROJECT].supabase.co` | `aws-0-[REGION].pooler.supabase.com` | `aws-0-[REGION].pooler.supabase.com` |
| Port | `5432` | `6543` | `5433` |
| Database | `postgres` | `postgres` | `postgres` |
| Username | `postgres` | `postgres.[PROJECT]` | `postgres.[PROJECT]` |
| Password | Your database password | Your database password | Your database password |
| SSL | **ON** (required) | **ON** (required) | **ON** (required) |

---

### Connection Modes Explained

#### Direct Connection (Port 5432)

- Connects directly to your PostgreSQL database
- Best for: migrations, schema changes, long-running queries
- Lower connection limit (based on your plan)
- Use when you need full PostgreSQL features

#### Pooler Session Mode (Port 6543)

- Uses Supavisor connection pooler
- Maintains session state across queries
- Best for: traditional web applications
- Higher connection limit through pooling
- **Recommended for most use cases**

#### Pooler Transaction Mode (Port 5433)

- Uses Supavisor with transaction-level pooling
- Connection released after each transaction
- Best for: serverless functions, edge computing
- Highest throughput, but no session state
- Some PostgreSQL features may not work (e.g., prepared statements)

---

### Step-by-Step: Connect in Kno

#### Option A: Using Connection String (Fastest)

1. Open Kno and click **"New Connection"**
2. Select **"Supabase"** from the database selector
3. Paste your connection string in the **"Connection String"** field
4. Fields will auto-fill automatically
5. Click **"Test Connection"** to verify
6. Click **"Create Workspace"** to save

#### Option B: Manual Configuration

1. Open Kno and click **"New Connection"**
2. Select **"Supabase"** from the database selector
3. Choose your **Connection Mode**:
   - `direct` - for migrations and long queries
   - `pooler-session` - for web apps (recommended)
   - `pooler-transaction` - for serverless
4. Fill in the fields:

   **For Local Supabase:**
   | Field | Value |
   |-------|-------|
   | Host | `127.0.0.1` |
   | Port | `54322` |
   | Database | `postgres` |
   | Username | `postgres` |
   | Password | `postgres` |
   | SSL | ☐ OFF |

   **For Supabase Cloud (Direct):**
   | Field | Value |
   |-------|-------|
   | Host | `db.[PROJECT].supabase.co` |
   | Port | `5432` |
   | Database | `postgres` |
   | Username | `postgres` |
   | Password | Your database password |
   | SSL | ☑ ON |

   **For Supabase Cloud (Pooler Session):**
   | Field | Value |
   |-------|-------|
   | Host | `aws-0-[REGION].pooler.supabase.com` |
   | Port | `6543` |
   | Database | `postgres` |
   | Username | `postgres.[PROJECT]` |
   | Password | Your database password |
   | SSL | ☑ ON |

5. Click **"Test Connection"** to verify
6. Click **"Create Workspace"** to save

#### Troubleshooting Supabase Connections

| Issue | Solution |
|-------|----------|
| "SSL required" error | Enable SSL in connection settings (required for cloud) |
| "Password authentication failed" | Verify password in Supabase Dashboard → Settings → Database |
| "Connection refused" (local) | Ensure `supabase start` is running |
| "Timeout" on cloud | Check if your IP is allowed in Database Settings |
| Port confusion | Direct=5432, Session=6543, Transaction=5433 |

---

## Testing Integration

### SSH Tunnel Tests

```bash
# Start SSH test environment
docker-compose -f docker-compose-ssh.yml up -d

# Run SSH integration tests
cargo test -p kno-integration-tests integration_ssh -- --ignored

# Cleanup
docker-compose -f docker-compose-ssh.yml down
```

### Direct Access Tests

```bash
# Start required database
./compose.sh postgres up

# Run integration tests
cargo test -p kno-integration-tests integration_postgresql

# Cleanup
./compose.sh postgres down
```

For complete testing documentation, see [tests/README.md](tests/README.md).

---

## Troubleshooting

### Port Conflicts

If ports are already in use, modify the port mappings in the appropriate `docker-compose.yml`:

```yaml
ports:
  - "5433:5432" # Change 5433 to another port if needed
```

### SSH Host Key Verification Failed

If you see `WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED`:

```bash
# Remove the old host key
ssh-keygen -f "/home/$USER/.ssh/known_hosts" -R "[localhost]:2222"

# Try connecting again
ssh -p 2222 kno@localhost
```

### SSH Permission Denied

```bash
# Verify container is running
docker ps --filter name=kno-ssh

# Check if password auth is enabled
docker exec kno-ssh-bastion cat /etc/ssh/sshd_config.d/password-auth.conf
# Should show: PasswordAuthentication yes

# If password auth is missing, rebuild:
docker-compose -f docker-compose-ssh.yml up -d --build --force-recreate ssh-bastion
```

### SSH Connection Refused

```bash
# Check SSH container logs
docker logs kno-ssh-bastion

# Verify SSH is listening
docker exec kno-ssh-bastion netstat -tuln | grep 22
```

### Database Connection Fails

```bash
# Check database logs
docker logs kno-postgres-test
docker logs kno-mysql-test

# Test from SSH bastion
ssh -p 2222 kno@localhost
# Then: psql -h postgres -U testuser -d testdb
```

**Note: If you get "database does not exist" error:**

This can happen if you have an existing Docker volume with old data. Clean up and start fresh:

```bash
# For direct access mode
cd postgres
docker-compose down -v         # Remove volumes
docker-compose up -d             # Start fresh with testdb

# Or use the helper script
./compose.sh postgres clean    # Removes volumes
./compose.sh postgres up       # Starts fresh
```

### Hostname Not Found (could not translate host name)

If you get errors like:
- `could not translate host name "postgres" to address: Name or service not known`
- `Unknown MySQL server host 'mysql' (-2)`

**Problem**: You're trying to connect using Docker internal hostnames from your host machine. These hostnames (`postgres`, `mysql`) only work within the Docker network.

**Solution**: Use one of these approaches:

1. **For Direct Access Mode**: Use `localhost` with the exposed ports
   ```bash
   # PostgreSQL (port 5433)
   psql -h localhost -p 5433 -U testuser -d testdb

   # MySQL (port 3307)
   mysql -h localhost -P 3307 -u testuser -p testdb
   ```

2. **For SSH Tunnel Mode**: First SSH into the bastion, then use internal hostnames
   ```bash
   # Step 1: Connect to SSH bastion from your host
   ssh -p 2222 kno@localhost
   # Password: password

   # Step 2: From within SSH session, use internal hostnames
   psql -h postgres -U testuser -d testdb
   mysql -h mysql -u testuser -p testdb
   ```

3. **Or create SSH tunnels** to forward ports to your host:
   ```bash
   # Create tunnel to PostgreSQL
   ssh -f -N -L 5434:postgres:5432 -p 2222 kno@localhost
   # Then connect: psql -h localhost -p 5434 -U testuser -d testdb
   ```

### Health Checks

```bash
# SSH environment
docker-compose -f docker-compose-ssh.yml ps

# Direct access
./compose.sh postgres status
./compose.sh mysql status
```

---

## Clean Up

Remove all containers and volumes:

```bash
# SSH environment
docker-compose -f docker-compose-ssh.yml down -v

# Direct access databases
./compose.sh postgres clean
./compose.sh mysql clean
./compose.sh mongodb clean
./compose.sh sqlite clean

# Or clean all at once
./compose.sh all clean
```
