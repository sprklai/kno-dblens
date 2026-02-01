# Kno Docker Test Environments

This directory contains Docker Compose configurations for testing Kno with various databases.

**Table of Contents**

- [Kno Docker Test Environments](#kno-docker-test-environments)
  - [Overview](#overview)
    - [Database Test Data Themes](#database-test-data-themes)
  - [Mode 1: Direct Access Testing](#mode-1-direct-access-testing)
    - [Quick Start](#quick-start)
    - [Connection Parameters](#connection-parameters)
      - [Quick Connection Test](#quick-connection-test)
    - [Database-Specific Guides](#database-specific-guides)
      - [PostgreSQL (Direct Access)](#postgresql-direct-access)
      - [MySQL (Direct Access)](#mysql-direct-access)
      - [MongoDB (Direct Access)](#mongodb-direct-access)
      - [SQLite (Direct Access)](#sqlite-direct-access)
  - [Mode 2: SSH Tunnel Testing](#mode-2-ssh-tunnel-testing)
    - [Quick Start](#quick-start-1)
    - [Step-by-Step Setup](#step-by-step-setup)
      - [1. Start the SSH Environment](#1-start-the-ssh-environment)
      - [2. Verify Containers Are Running](#2-verify-containers-are-running)
      - [3. Test SSH Connection](#3-test-ssh-connection)
      - [4. Test Database Access Through SSH](#4-test-database-access-through-ssh)
      - [5. Create SSH Tunnel (Optional)](#5-create-ssh-tunnel-optional)
      - [6. Stop the SSH Environment](#6-stop-the-ssh-environment)
    - [Connection Parameters](#connection-parameters-1)
      - [SSH Bastion Host](#ssh-bastion-host)
      - [Databases Behind SSH Tunnel](#databases-behind-ssh-tunnel)
    - [Database-Specific Guides](#database-specific-guides-1)
      - [PostgreSQL via SSH Tunnel](#postgresql-via-ssh-tunnel)
      - [MySQL via SSH Tunnel](#mysql-via-ssh-tunnel)
    - [SSH Authentication Methods](#ssh-authentication-methods)
      - [Password Authentication (Recommended for Testing)](#password-authentication-recommended-for-testing)
      - [Private Key Authentication](#private-key-authentication)
      - [Skip Host Key Checking (For Testing Only)](#skip-host-key-checking-for-testing-only)
  - [Mode 3: MongoDB Testing](#mode-3-mongodb-testing)
    - [Quick Start](#quick-start-2)
    - [Connection Parameters](#connection-parameters-2)
      - [Connection String](#connection-string)
    - [Using MongoDB Shell](#using-mongodb-shell)
    - [Sample Queries](#sample-queries)
    - [Collections Overview](#collections-overview)
    - [MongoDB-Specific Test Features](#mongodb-specific-test-features)
      - [Embedded Documents (`vehicles`)](#embedded-documents-vehicles)
      - [Manual References (`sales`)](#manual-references-sales)
      - [Capped Collection (`inventory_history`)](#capped-collection-inventory_history)
      - [Time-Series Collection (`market_prices`)](#time-series-collection-market_prices)
      - [Heterogeneous Schema (`mixed_data`)](#heterogeneous-schema-mixed_data)
      - [DBRef Format (`dbref_vehicles`)](#dbref-format-dbref_vehicles)
    - [Sample Queries (Advanced)](#sample-queries-advanced)
  - [Mode 4: Supabase Testing](#mode-4-supabase-testing)
    - [Supabase Local (Docker)](#supabase-local-docker)
      - [Quick Start](#quick-start-3)
      - [Connection Parameters (Local)](#connection-parameters-local)
      - [Connection String (Local)](#connection-string-local)
      - [Stop Local Supabase](#stop-local-supabase)
    - [Supabase Cloud](#supabase-cloud)
      - [Getting Your Connection String](#getting-your-connection-string)
      - [Connection Modes](#connection-modes)
      - [Connection String Formats](#connection-string-formats)
      - [Connection Parameters (Cloud)](#connection-parameters-cloud)
    - [Connection Modes Explained](#connection-modes-explained)
      - [Direct Connection (Port 5432)](#direct-connection-port-5432)
      - [Pooler Session Mode (Port 6543)](#pooler-session-mode-port-6543)
      - [Pooler Transaction Mode (Port 5433)](#pooler-transaction-mode-port-5433)
    - [Step-by-Step: Connect in Kno](#step-by-step-connect-in-kno)
      - [Option A: Using Connection String (Fastest)](#option-a-using-connection-string-fastest)
      - [Option B: Manual Configuration](#option-b-manual-configuration)
      - [Troubleshooting Supabase Connections](#troubleshooting-supabase-connections)
  - [Mode 5: MariaDB Testing](#mode-5-mariadb-testing)
    - [Quick Start {#quick-start-mariadb}](#quick-start-quick-start-mariadb)
    - [Connection Parameters {#connection-parameters-mariadb}](#connection-parameters-connection-parameters-mariadb)
      - [Connection String](#connection-string-1)
      - [Quick Connection Test](#quick-connection-test-1)
    - [MariaDB-Specific Features {#mariadb-specific-features}](#mariadb-specific-features-mariadb-specific-features)
      - [1. System-Versioned Tables (Temporal Tables)](#1-system-versioned-tables-temporal-tables)
      - [2. Sequence Objects](#2-sequence-objects)
      - [3. Invisible Columns](#3-invisible-columns)
      - [4. Virtual/Computed Columns](#4-virtualcomputed-columns)
  - [Mode 6: CockroachDB Testing](#mode-6-cockroachdb-testing)
    - [Quick Start {#quick-start-cockroachdb}](#quick-start-quick-start-cockroachdb)
    - [Connection Parameters {#connection-parameters-cockroachdb}](#connection-parameters-connection-parameters-cockroachdb)
      - [Connection String](#connection-string-2)
      - [Quick Connection Test](#quick-connection-test-2)
    - [Admin UI {#admin-ui}](#admin-ui-admin-ui)
    - [CockroachDB-Specific Features {#cockroachdb-specific-features}](#cockroachdb-specific-features-cockroachdb-specific-features)
      - [1. Hash-Sharded Indexes](#1-hash-sharded-indexes)
      - [2. Inverted Indexes for JSONB](#2-inverted-indexes-for-jsonb)
      - [3. Computed Columns](#3-computed-columns)
      - [4. Spatial Data Types](#4-spatial-data-types)
  - [Testing Integration](#testing-integration)
    - [SSH Tunnel Tests](#ssh-tunnel-tests)
    - [Direct Access Tests](#direct-access-tests)
  - [Troubleshooting](#troubleshooting)
    - [Port Conflicts](#port-conflicts)
    - [SSH Host Key Verification Failed](#ssh-host-key-verification-failed)
    - [SSH Permission Denied](#ssh-permission-denied)
    - [SSH Connection Refused](#ssh-connection-refused)
    - [Database Connection Fails](#database-connection-fails)
    - [Hostname Not Found (could not translate host name)](#hostname-not-found-could-not-translate-host-name)
    - [Health Checks](#health-checks)
  - [Clean Up](#clean-up)

## Overview

There are two distinct testing environments that can run **simultaneously** (they use different container names and ports):

| Feature | Direct Access Mode | SSH Tunnel Mode |
| -------- | ------------------ | --------------- |
| **Use Case** | Quick local testing | SSH connection testing |
| **Command** | `./compose.sh <db> up`  or `docker compose -f docker-compose.yml up -d` | `docker compose -f docker-compose-ssh.yml up -d` |
| **PostgreSQL Container** | `kno-postgres-test` | `kno-postgres` |
| **MySQL Container** | `kno-mysql-test` | `kno-mysql` |
| **MongoDB Container** | `kno-mongodb-test` | - |
| **MariaDB Container** | `kno-mariadb-test` | - |
| **CockroachDB Container** | `kno-cockroachdb-test` | - |
| **PostgreSQL Port** | 5433 | 5434 |
| **MySQL Port** | 3307 | 3308 |
| **MongoDB Port** | 27018 | - |
| **MariaDB Port** | 3308 | - |
| **CockroachDB Port** | 26257 | - |
| **Database Name** | `testdb` | `testdb` |
| **SSH Bastion** | None | `kno-ssh-bastion` (port 2222) |
| **Credentials** | `testuser`/`testpass` | `testuser`/`testpass` |
| **Can Run Together** | Yes (with SSH) | Yes (with Direct) |

**Key Point**: Both environments are completely isolated and can run simultaneously without conflicts.

### Database Test Data Themes

Each database has uniquely themed test data to make exploration and testing more realistic:

| Database | Theme | Description |
|----------|-------|-------------|
| PostgreSQL | Blog/CMS | Posts, authors, comments, tags - content management |
| MySQL | Automotive/Dealership | Vehicles, customers, sales, inventory |
| MongoDB | Toronto Car Sales | Dealerships, vehicles, customers, sales (NoSQL document structures) |
| MariaDB | IT Help Desk | Tickets, agents, departments, SLAs - support ticketing system |
| CockroachDB | Marketing & Advertising | Campaigns, ads, leads, analytics - ad platform |
| SQLite | Simple Blog | Basic posts and users |

> **Note**: CockroachDB runs in insecure mode (no password required) for local Docker testing. Use `root` user or `testuser` without a password.

---

## Mode 1: Direct Access Testing

Quick local testing without SSH. Databases are directly accessible on localhost ports.

> **Note**: In Direct Access mode, databases are accessible on `localhost` using the exposed ports (5433 for PostgreSQL, 3307 for MySQL).

### Quick Start

```bash
# Start individual databases
./compose.sh postgres up      # Start PostgreSQL on port 5433
./compose.sh mysql up         # Start MySQL on port 3307
./compose.sh mongodb up       # Start MongoDB on port 27018
./compose.sh sqlite up        # Start SQLite (generates db file)
./compose.sh mariadb up       # Start MariaDB on port 3308
./compose.sh cockroachdb up   # Start CockroachDB on port 26257

# Start all at once
./compose.sh all up

# Stop databases
./compose.sh postgres down
./compose.sh mysql down
./compose.sh mongodb down
./compose.sh sqlite down
./compose.sh mariadb down
./compose.sh cockroachdb down
./compose.sh all down
```

### Connection Parameters

| Database | Host | Port | Database Name | Username | Password |
| -------- | ---- | ---- | ------------- | -------- | -------- |
| PostgreSQL | localhost | 5433 | testdb | testuser | testpass |
| MySQL | localhost | 3307 | testdb | testuser | testpass |
| MongoDB | localhost | 27018 | testdb | testuser | testpass |
| SQLite | - | - | testdb.db | - | - |
| MariaDB | localhost | 3308 | testdb | testuser | testpass |
| CockroachDB | localhost | 26257 | testdb | root | *(empty)* |

> **Note**: CockroachDB local Docker runs in insecure mode. Use `root` user with no password, or `testuser` with no password.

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
docker compose -f docker-compose-ssh.yml up -d

# Test SSH connection
ssh -p 2222 kno@localhost
# Password: password

# Stop SSH environment
docker compose -f docker-compose-ssh.yml down
```

### Step-by-Step Setup

#### 1. Start the SSH Environment

```bash
cd dockertests
docker compose -f docker-compose-ssh.yml up -d
```

This starts three containers:
- `kno-ssh-bastion` - SSH bastion host on port 2222
- `kno-postgres` - PostgreSQL on port 5434 (internal port 5432)
- `kno-mysql` - MySQL on port 3308 (internal port 3306)

#### 2. Verify Containers Are Running

```bash
docker compose -f docker-compose-ssh.yml ps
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
docker compose -f docker-compose-ssh.yml down

# Or remove volumes (deletes database data)
docker compose -f docker-compose-ssh.yml down -v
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
docker compose -f docker-compose-ssh.yml up -d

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
docker compose -f docker-compose-ssh.yml up -d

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

MongoDB NoSQL database testing environment using a **Toronto Car Sales** dataset. This provides realistic automotive dealership data for testing schema inference, relationships, and MongoDB-specific features.

> **Note**: The test data simulates a multi-dealership car sales operation in Toronto with dealerships, salespeople, customers, vehicles, sales transactions, test drives, service records, and reviews.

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

Once connected, you can run these queries to explore the Toronto car sales data:

```javascript
// List all collections
show collections

// Count documents in each collection
db.dealerships.countDocuments()   // 4 dealerships
db.vehicles.countDocuments()      // 7 vehicles
db.customers.countDocuments()     // 5 customers
db.sales.countDocuments()         // 3 sales

// Find all dealerships
db.dealerships.find().pretty()

// Find dealerships by neighborhood
db.dealerships.find({ "address.neighborhood": "North York" })

// Find available vehicles
db.vehicles.find({ status: "available" }).pretty()

// Find vehicles by make
db.vehicles.find({ make: "Honda" })

// Find electric/hybrid vehicles
db.vehicles.find({ "specs.fuelType": { $in: ["Electric", "Hybrid", "Plug-in Hybrid"] } })

// Find vehicles under $50,000
db.vehicles.find({ "price.listPrice": { $lt: 50000 } })

// Aggregate: count vehicles per dealership
db.vehicles.aggregate([
  { $group: { _id: "$dealershipId", count: { $sum: 1 } } },
  { $lookup: { from: "dealerships", localField: "_id", foreignField: "_id", as: "dealership" } },
  { $unwind: "$dealership" },
  { $project: { dealershipName: "$dealership.name", count: 1 } }
])

// Find sales with customer details
db.sales.aggregate([
  { $lookup: { from: "customers", localField: "customerId", foreignField: "_id", as: "customer" } },
  { $lookup: { from: "salespeople", localField: "salespersonId", foreignField: "_id", as: "salesperson" } },
  { $unwind: "$customer" },
  { $unwind: "$salesperson" },
  { $project: {
      status: 1,
      saleDate: 1,
      "pricing.totalPrice": 1,
      customerName: { $concat: ["$customer.firstName", " ", "$customer.lastName"] },
      salespersonName: { $concat: ["$salesperson.firstName", " ", "$salesperson.lastName"] }
  }}
])
```

### Collections Overview

| Collection | Description | Document Count |
|------------|-------------|----------------|
| `dealerships` | Toronto car dealerships (North York, Scarborough, Etobicoke, Downtown) | 4 |
| `salespeople` | Sales staff with commission rates and specializations | 6 |
| `customers` | Customers in the GTA area with addresses | 5 |
| `vehicles` | Vehicle inventory with embedded specs, features, and pricing | 7 |
| `sales` | Sales transactions with pricing, financing, and trade-in details | 3 |
| `test_drives` | Test drive appointments with feedback | 4 |
| `service_records` | Vehicle service/maintenance history | 2 |
| `customer_reviews` | Dealership and salesperson reviews | 3 |
| `settings` | Key-value configuration (HST rate, admin fees, etc.) | 4 |
| `audit_log` | Audit trail for changes | 4 |
| `inventory_history` | Price and status changes (capped collection, 10MB max) | 5 |
| `market_prices` | GTA market price tracking (time-series collection) | 6 |
| `mixed_data` | Heterogeneous documents (leads, appraisals, campaigns) | 6 |
| `dbref_vehicles` | Featured vehicles using DBRef format | 2 |

### MongoDB-Specific Test Features

The MongoDB test data includes advanced features for testing schema inference and relationship detection:

#### Embedded Documents (`vehicles`)

Vehicles contain deeply embedded specs, features, and pricing:

```javascript
{
  vin: "5UXCR6C55N9K12345",
  make: "BMW",
  model: "X5 xDrive40i",
  price: {
    msrp: 82500.00,
    listPrice: 84995.00,
    invoice: 78000.00,
    freight: 2395.00
  },
  specs: {
    engine: "3.0L TwinPower Turbo I6",
    horsepower: 335,
    fuelEconomy: { city: 12.4, highway: 9.2, combined: 10.9, unit: "L/100km" }
  },
  features: ["Panoramic Sunroof", "Harman Kardon Sound", "Heads-Up Display"],
  photos: [
    { url: "/images/bmw-x5-white-front.jpg", isPrimary: true }
  ]
}
```

#### Manual References (`sales`)

Sales reference customers, salespeople, vehicles, and dealerships:

```javascript
{
  vehicleId: ObjectId("000000000000000000000306"),
  customerId: ObjectId("000000000000000000000202"),
  salespersonId: ObjectId("000000000000000000000103"),
  dealershipId: ObjectId("000000000000000000000002"),
  pricing: {
    vehiclePrice: 28995.00,
    tradeIn: { vehicleDescription: "2019 Honda Fit EX", value: 3500.00 },
    addOns: [{ name: "Extended Warranty", price: 1899.00 }],
    hst: 3496.22,
    totalPrice: 30390.22
  },
  financing: {
    type: "loan",
    lender: "Honda Financial Services",
    term: 60,
    apr: 4.99,
    monthlyPayment: 478.53
  }
}
```

#### Capped Collection (`inventory_history`)

Fixed-size collection for tracking price changes and status updates:

```javascript
db.createCollection("inventory_history", { capped: true, size: 10485760, max: 50000 })

// Sample document
{
  vin: "5UXCR6C55N9K12345",
  event: "price_change",
  previousPrice: 86995.00,
  newPrice: 84995.00,
  reason: "Seasonal promotion",
  timestamp: ISODate("2024-09-01T09:00:00Z")
}
```

#### Time-Series Collection (`market_prices`)

MongoDB 5.0+ time-series collection for GTA market price tracking:

```javascript
db.createCollection("market_prices", {
  timeseries: {
    timeField: "timestamp",
    metaField: "vehicle",
    granularity: "hours"
  }
})

// Sample document
{
  timestamp: ISODate("2024-10-01T00:00:00Z"),
  vehicle: { make: "Toyota", model: "RAV4", year: 2024, trim: "XLE" },
  averagePrice: 42500.00,
  lowestPrice: 39995.00,
  highestPrice: 45990.00,
  listingsCount: 156,
  region: "GTA"
}
```

#### Heterogeneous Schema (`mixed_data`)

Documents with varying structures for schema inference testing:

```javascript
// Lead document
{ docType: "lead", source: "website", customerName: "John Smith",
  interestedIn: { make: "BMW", model: "X5" } }

// Appraisal document
{ docType: "appraisal", vin: "1HGBH41JXMN109186", make: "Honda",
  appraisedValue: 24500.00, deductions: [...] }

// Campaign document
{ docType: "campaign", name: "Fall Clearance Event 2024",
  discountPercentage: 5, channels: ["email", "social_media"] }

// Configuration document (no docType)
{ key: "business_hours", value: { monday: { open: "09:00", close: "21:00" } } }
```

#### DBRef Format (`dbref_vehicles`)

Documents using MongoDB's DBRef convention for featured vehicles:

```javascript
{
  name: "Featured Vehicle of the Week",
  vehicle: {
    $ref: "vehicles",
    $id: ObjectId("000000000000000000000305"),
    $db: "testdb"
  },
  spotlightText: "Experience the future of driving with the Tesla Model Y Long Range!"
}
```

### Sample Queries (Advanced)

Additional queries for testing MongoDB-specific features:

```javascript
// Find vehicles with high fuel efficiency (embedded documents)
db.vehicles.find({ "specs.fuelEconomy.combined": { $lt: 8 } })

// Aggregate: total sales by dealership
db.sales.aggregate([
  { $group: { _id: "$dealershipId", totalSales: { $sum: "$pricing.totalPrice" }, count: { $sum: 1 } } },
  { $lookup: { from: "dealerships", localField: "_id", foreignField: "_id", as: "dealership" } },
  { $unwind: "$dealership" },
  { $project: { dealershipName: "$dealership.name", totalSales: 1, count: 1 } },
  { $sort: { totalSales: -1 } }
])

// Find test drives with customer and vehicle info
db.test_drives.aggregate([
  { $match: { status: "completed" } },
  { $lookup: { from: "customers", localField: "customerId", foreignField: "_id", as: "customer" } },
  { $lookup: { from: "vehicles", localField: "vehicleId", foreignField: "_id", as: "vehicle" } },
  { $unwind: "$customer" },
  { $unwind: "$vehicle" },
  { $project: {
      customerName: { $concat: ["$customer.firstName", " ", "$customer.lastName"] },
      vehicle: { $concat: ["$vehicle.make", " ", "$vehicle.model"] },
      "feedback.overallRating": 1,
      "feedback.comments": 1
  }}
])

// Query capped inventory history
db.inventory_history.find().sort({ $natural: -1 }).limit(10)

// Query time-series market prices
db.market_prices.find({
  "vehicle.make": "Toyota",
  timestamp: { $gte: ISODate("2024-10-01T00:00:00Z") }
})

// Analyze mixed_data document types
db.mixed_data.aggregate([
  { $group: { _id: "$docType", count: { $sum: 1 } } }
])

// Resolve DBRef manually
var ref = db.dbref_vehicles.findOne().vehicle;
db[ref.$ref].findOne({ _id: ref.$id })

// Find salespeople with their dealership info
db.salespeople.aggregate([
  { $match: { isActive: true } },
  { $lookup: { from: "dealerships", localField: "dealershipId", foreignField: "_id", as: "dealership" } },
  { $unwind: "$dealership" },
  { $project: {
      name: { $concat: ["$firstName", " ", "$lastName"] },
      email: 1,
      specializations: 1,
      dealershipName: "$dealership.name",
      "dealership.address.neighborhood": 1
  }}
])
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

## Mode 5: MariaDB Testing

MariaDB is a community-developed fork of MySQL with additional features like system-versioned tables, sequences, and invisible columns.

### Quick Start {#quick-start-mariadb}

```bash
# Start MariaDB on port 3308
./compose.sh mariadb up

# Check status
./compose.sh mariadb status

# View logs
./compose.sh mariadb logs

# Stop MariaDB
./compose.sh mariadb down

# Clean up (removes data)
./compose.sh mariadb clean
```

### Connection Parameters {#connection-parameters-mariadb}

| Parameter | Value |
|-----------|-------|
| Host | `localhost` |
| Port | `3308` |
| Database | `testdb` |
| Username | `testuser` |
| Password | `testpass` |

#### Connection String

```
mysql://testuser:testpass@localhost:3308/testdb
```

#### Quick Connection Test

```bash
# Using MySQL client (MariaDB is MySQL-compatible)
mysql -h localhost -P 3308 -u testuser -p testdb
# Password: testpass
```

### MariaDB-Specific Features {#mariadb-specific-features}

The test schema showcases MariaDB-unique features:

#### 1. System-Versioned Tables (Temporal Tables)

```sql
-- Tables with WITH SYSTEM VERSIONING automatically track row history
CREATE TABLE products (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255),
    price DECIMAL(10,2)
) WITH SYSTEM VERSIONING;

-- Query historical data
SELECT * FROM products FOR SYSTEM_TIME AS OF '2024-01-01 00:00:00';
SELECT * FROM products FOR SYSTEM_TIME BETWEEN '2024-01-01' AND '2024-12-31';
SELECT * FROM products FOR SYSTEM_TIME ALL;
```

#### 2. Sequence Objects

```sql
-- Oracle-style sequences (not just AUTO_INCREMENT)
CREATE SEQUENCE order_number_seq
    START WITH 10000
    INCREMENT BY 1
    CYCLE
    CACHE 20;

-- Use in queries
SELECT NEXT VALUE FOR order_number_seq;
```

#### 3. Invisible Columns

```sql
-- Columns that don't appear in SELECT * but can be queried explicitly
CREATE TABLE customers (
    id INT PRIMARY KEY,
    email VARCHAR(255),
    legacy_id VARCHAR(50) INVISIBLE  -- Hidden from SELECT *
);

-- Query invisible columns explicitly
SELECT id, email, legacy_id FROM customers;
```

#### 4. Virtual/Computed Columns

```sql
-- Both stored and virtual computed columns
CREATE TABLE orders (
    subtotal DECIMAL(12,2),
    tax_rate DECIMAL(5,4),
    -- Virtual (calculated on read)
    tax_amount DECIMAL(12,2) AS (subtotal * tax_rate) VIRTUAL,
    -- Stored (persisted to disk)
    order_year INT AS (YEAR(order_date)) STORED
);
```

---

## Mode 6: CockroachDB Testing

CockroachDB is a distributed SQL database with PostgreSQL wire compatibility. It offers unique features for horizontal scaling and geo-distribution.

### Quick Start {#quick-start-cockroachdb}

```bash
# Start CockroachDB on port 26257
./compose.sh cockroachdb up

# Check status
./compose.sh cockroachdb status

# View logs
./compose.sh cockroachdb logs

# Stop CockroachDB
./compose.sh cockroachdb down

# Clean up (removes data)
./compose.sh cockroachdb clean
```

### Connection Parameters {#connection-parameters-cockroachdb}

| Parameter | Value |
|-----------|-------|
| Host | `localhost` |
| Port | `26257` |
| Database | `testdb` |
| Username | `root` |
| Password | *(leave empty)* |
| SSL | Not required for local Docker |

> **Note:** Local Docker runs in insecure mode with the `root` user and no password.

#### Connection String

```
postgresql://root@localhost:26257/testdb?sslmode=disable
```

#### Quick Connection Test

```bash
# Using psql (CockroachDB is PostgreSQL-compatible)
psql -h localhost -p 26257 -U root -d testdb
# No password needed (insecure mode)

# Or using CockroachDB client
docker exec -it kno-cockroachdb-test cockroach sql --insecure --database=testdb
```

### Admin UI {#admin-ui}

CockroachDB includes a web-based admin UI for monitoring:

- **URL**: http://localhost:8090
- **Features**: Cluster overview, SQL activity, jobs, node metrics

### CockroachDB-Specific Features {#cockroachdb-specific-features}

The test schema showcases CockroachDB-unique features:

#### 1. Hash-Sharded Indexes

```sql
-- For high-throughput sequential write workloads
CREATE TABLE events (
    id UUID PRIMARY KEY,
    created_at TIMESTAMPTZ,
    -- Hash-sharded index distributes writes across ranges
    INDEX idx_events_created_at (created_at) USING HASH WITH (bucket_count = 8)
);
```

#### 2. Inverted Indexes for JSONB

```sql
-- Efficient queries on JSON document contents
CREATE TABLE documents (
    id UUID PRIMARY KEY,
    content JSONB,
    tags STRING[],
    -- Inverted indexes for fast JSONB and array queries
    INVERTED INDEX idx_content (content),
    INVERTED INDEX idx_tags (tags)
);

-- Query using inverted index
SELECT * FROM documents WHERE content @> '{"status": "published"}';
SELECT * FROM documents WHERE 'database' = ANY(tags);
```

#### 3. Computed Columns

```sql
-- Both stored and virtual computed columns
CREATE TABLE orders (
    subtotal DECIMAL(12,2),
    tax_rate DECIMAL(5,4),
    -- Virtual (calculated on read)
    tax_amount DECIMAL(12,2) AS (subtotal * tax_rate) VIRTUAL,
    -- Stored (persisted)
    order_year INT AS (EXTRACT(YEAR FROM order_date)::INT) STORED
);
```

#### 4. Spatial Data Types

```sql
-- PostGIS-compatible spatial data
CREATE TABLE stores (
    id UUID PRIMARY KEY,
    name VARCHAR(255),
    -- Spatial columns
    location GEOMETRY(POINT, 4326),
    service_area GEOMETRY(POLYGON, 4326),
    -- Spatial indexes
    INDEX idx_location (location) USING GIST
);

-- Spatial queries
SELECT name, ST_Distance(location, ST_GeomFromText('POINT(-79.4 43.7)', 4326)) AS distance
FROM stores ORDER BY distance LIMIT 5;
```

---

## Testing Integration

### SSH Tunnel Tests

```bash
# Start SSH test environment
docker compose -f docker-compose-ssh.yml up -d

# Run SSH integration tests
cargo test -p kno-integration-tests integration_ssh -- --ignored

# Cleanup
docker compose -f docker-compose-ssh.yml down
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
docker compose -f docker-compose-ssh.yml up -d --build --force-recreate ssh-bastion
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
docker compose down -v           # Remove volumes
docker compose up -d             # Start fresh with testdb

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
docker compose -f docker-compose-ssh.yml ps

# Direct access
./compose.sh postgres status
./compose.sh mysql status
```

---

## Clean Up

Remove all containers and volumes:

```bash
# SSH environment
docker compose -f docker-compose-ssh.yml down -v

# Direct access databases
./compose.sh postgres clean
./compose.sh mysql clean
./compose.sh mongodb clean
./compose.sh sqlite clean

# Or clean all at once
./compose.sh all clean
```
