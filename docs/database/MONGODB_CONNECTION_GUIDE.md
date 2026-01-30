# MongoDB Connection Guide

This guide covers connecting to MongoDB databases in Kno, including configuration options, SSH tunneling, and troubleshooting.

**Table of Contents**

- [Overview](#overview)
- [Connection Methods](#connection-methods)
- [Connection Setup](#connection-setup)
- [Connection String Formats](#connection-string-formats)
- [SSH Tunnel Setup](#ssh-tunnel-setup)
- [TLS/SSL Configuration](#tlsssl-configuration)
- [Authentication Methods](#authentication-methods)
- [Schema Inference](#schema-inference)
- [Relationship Detection](#relationship-detection)
- [Troubleshooting](#troubleshooting)
- [Security Best Practices](#security-best-practices)

---

## Overview

MongoDB is a document-oriented NoSQL database that stores data in flexible, JSON-like documents called BSON. Unlike relational databases with fixed schemas, MongoDB allows for:

- **Flexible schemas**: Documents in the same collection can have different fields
- **Embedded documents**: Nested objects within documents
- **Array fields**: Arrays of values or sub-documents
- **Dynamic typing**: Fields can hold different types across documents

Kno provides intelligent schema inference to understand your MongoDB data and detect relationships between collections.

---

## Connection Methods

Kno supports two connection methods for MongoDB:

| Method         | Use Case                             | Ports           |
| -------------- | ------------------------------------ | --------------- |
| **Direct TCP** | Local or network-accessible MongoDB  | 27017 (default) |
| **SSH Tunnel** | Remote MongoDB behind a bastion host | Any (tunneled)  |

---

## Connection Setup

### Step 1: Open New Connection Dialog

1. Launch Kno
2. Click **"Add Connection"** or **"New Workspace"**
3. Select the **"MongoDB"** tab

### Step 2: Enter Connection Details

| Field              | Description                                   | Example                          |
| ------------------ | --------------------------------------------- | -------------------------------- |
| **Host**           | MongoDB server hostname or IP                 | `localhost`, `mongo.example.com` |
| **Port**           | MongoDB server port                           | `27017`                          |
| **Database**       | Name of the database to connect to            | `myapp_production`               |
| **Username**       | MongoDB username (optional for local dev)     | `appuser`                        |
| **Password**       | MongoDB password (stored in keyring)          | `••••••••`                       |
| **Auth Mechanism** | Authentication method                         | `SCRAM-SHA-256`                  |
| **Auth Database**  | Database for authentication (usually `admin`) | `admin`                          |
| **Use TLS**        | Enable encrypted connection                   | ☑                                |

### Step 3: Test and Connect

1. Click **"Test Connection"** to verify settings
2. If successful, click **"Create Workspace"**
3. Kno will connect and begin schema inference

---

## Connection String Formats

MongoDB supports two connection string formats:

### Standard Format

```
mongodb://[username:password@]host1[:port1][,host2[:port2],...]/database[?options]
```

**Examples:**

```bash
# Local development (no auth)
mongodb://localhost:27017/myapp

# With authentication
mongodb://myuser:mypassword@localhost:27017/myapp?authSource=admin

# Replica set
mongodb://host1:27017,host2:27017,host3:27017/myapp?replicaSet=rs0

# With TLS
mongodb://myuser:mypassword@mongo.example.com:27017/myapp?tls=true
```

### SRV Format (DNS Seedlist)

```
mongodb+srv://[username:password@]cluster.example.com/database[?options]
```

**Examples:**

```bash
# MongoDB Atlas
mongodb+srv://myuser:mypassword@cluster0.abc123.mongodb.net/myapp

# With additional options
mongodb+srv://myuser:mypassword@cluster0.abc123.mongodb.net/myapp?retryWrites=true&w=majority
```

### Common Connection Options

| Option                        | Description                 | Example                            |
| ----------------------------- | --------------------------- | ---------------------------------- |
| `authSource`                  | Database for authentication | `authSource=admin`                 |
| `replicaSet`                  | Replica set name            | `replicaSet=rs0`                   |
| `tls`                         | Enable TLS                  | `tls=true`                         |
| `tlsAllowInvalidCertificates` | Skip certificate validation | `tlsAllowInvalidCertificates=true` |
| `connectTimeoutMS`            | Connection timeout          | `connectTimeoutMS=10000`           |
| `serverSelectionTimeoutMS`    | Server selection timeout    | `serverSelectionTimeoutMS=30000`   |
| `authMechanism`               | Authentication mechanism    | `authMechanism=SCRAM-SHA-256`      |

---

## SSH Tunnel Setup

For MongoDB servers behind a firewall or bastion host, use SSH tunneling.

### Configuration

| Field               | Description                           | Example               |
| ------------------- | ------------------------------------- | --------------------- |
| **SSH Host**        | Bastion/jump server hostname          | `bastion.example.com` |
| **SSH Port**        | SSH port                              | `22`                  |
| **SSH Username**    | SSH login username                    | `devops`              |
| **SSH Auth Method** | Password or Private Key               | `Private Key`         |
| **SSH Private Key** | Path to private key file              | `~/.ssh/id_rsa`       |
| **SSH Passphrase**  | Private key passphrase (if encrypted) | `••••••••`            |

### How It Works

1. Kno establishes an SSH connection to the bastion host
2. Creates a local tunnel forwarding to the MongoDB port
3. Connects to MongoDB through the tunnel

```
Your Machine                 Bastion Host                 MongoDB
    │                            │                            │
    │──── SSH (port 22) ────────►│                            │
    │                            │──── TCP (port 27017) ─────►│
    │◄───────────────────────────│◄───────────────────────────│
    │           Encrypted tunnel                               │
```

### Example: MongoDB Behind SSH

**Scenario**: MongoDB running on `mongo-internal:27017`, accessible only from bastion at `bastion.example.com`.

| Setting       | Value                         |
| ------------- | ----------------------------- |
| SSH Host      | `bastion.example.com`         |
| SSH Port      | `22`                          |
| SSH Username  | `devops`                      |
| SSH Auth      | Private Key (`~/.ssh/id_rsa`) |
| Database Host | `mongo-internal`              |
| Database Port | `27017`                       |
| Database      | `production`                  |
| Username      | `appuser`                     |
| Password      | `(stored in keyring)`         |

---

## TLS/SSL Configuration

For production MongoDB deployments, TLS is strongly recommended.

### Enabling TLS

1. Check **"Use TLS/SSL"** in connection settings
2. For self-signed certificates, configure certificate options

### Certificate Options

| Option                        | Description                                |
| ----------------------------- | ------------------------------------------ |
| `tls=true`                    | Enable TLS encryption                      |
| `tlsCAFile`                   | Path to CA certificate file                |
| `tlsCertificateKeyFile`       | Client certificate and key file            |
| `tlsAllowInvalidCertificates` | Accept invalid certificates (testing only) |
| `tlsAllowInvalidHostnames`    | Accept mismatched hostnames (testing only) |

### MongoDB Atlas TLS

MongoDB Atlas automatically uses TLS. No additional configuration needed beyond the connection string.

---

## Authentication Methods

Kno supports multiple MongoDB authentication mechanisms:

| Mechanism         | Description                   | Use Case                   |
| ----------------- | ----------------------------- | -------------------------- |
| **SCRAM-SHA-256** | Default, secure password auth | Modern MongoDB (4.0+)      |
| **SCRAM-SHA-1**   | Legacy password auth          | Older MongoDB versions     |
| **MONGODB-X509**  | Client certificate auth       | High-security environments |
| **GSSAPI**        | Kerberos authentication       | Enterprise/AD environments |
| **PLAIN**         | LDAP authentication           | Enterprise with LDAP       |

### SCRAM Authentication (Default)

Most common authentication method. Username and password are verified against the auth database (usually `admin`).

```
# Connection string with SCRAM
mongodb://user:password@host:27017/mydb?authSource=admin&authMechanism=SCRAM-SHA-256
```

### X.509 Certificate Authentication

For environments requiring client certificates:

```
mongodb://host:27017/mydb?authMechanism=MONGODB-X509&tls=true&tlsCertificateKeyFile=/path/to/cert.pem
```

---

## Schema Inference

Since MongoDB is schema-less, Kno uses intelligent schema inference to understand your data.

### How It Works

1. **Document Sampling**: Kno samples up to 100 documents per collection
2. **Field Detection**: Identifies all unique fields across sampled documents
3. **Type Analysis**: Detects BSON types for each field
4. **Presence Calculation**: Calculates what percentage of documents contain each field
5. **Pattern Detection**: Identifies common patterns (email, URL, ObjectId references)

### Schema Inference Results

| Metric                | Description                                 |
| --------------------- | ------------------------------------------- |
| **Confidence Score**  | How representative the sample is (0-100%)   |
| **Is Consistent**     | Whether all documents share the same schema |
| **Documents Sampled** | Number of documents analyzed                |
| **Document Types**    | Distinct schema patterns detected           |

### Field Metadata

For each field, Kno provides:

- **Data Types**: All BSON types observed (e.g., String, Int32, ObjectId)
- **Presence %**: How many documents contain this field
- **Is Indexed**: Whether the field has an index
- **Is Array**: Whether the field contains arrays
- **Is Embedded**: Whether the field contains sub-documents
- **Reference Target**: If the field appears to reference another collection

### Supported BSON Types

| Type              | Icon  | Description          |
| ----------------- | ----- | -------------------- |
| String            | `"A"` | Text data            |
| Int32/Int64       | `#`   | Integer numbers      |
| Double/Decimal128 | `#.#` | Decimal numbers      |
| Boolean           | `✓/✗` | True/false values    |
| ObjectId          | `🔗`  | MongoDB document IDs |
| Date              | `📅`  | Date/time values     |
| Array             | `[ ]` | Lists of values      |
| Object            | `{ }` | Embedded documents   |
| Null              | `∅`   | Null values          |
| BinData           | `📦`  | Binary data          |

---

## Relationship Detection

Kno automatically detects relationships between collections.

### Relationship Types

| Type                 | Description                                   | Example                                 |
| -------------------- | --------------------------------------------- | --------------------------------------- |
| **Manual Reference** | ObjectId field referencing another collection | `userId` → `users._id`                  |
| **DBRef**            | Explicit `$ref`/`$id` reference format        | `{ $ref: "users", $id: ObjectId(...) }` |
| **Embedded**         | Sub-documents within a document               | `order.items[]`                         |
| **Array Reference**  | Array of ObjectIds                            | `tagIds: [ObjectId(...), ...]`          |

### Detection Patterns

Kno identifies references by analyzing:

1. **Field naming conventions**: `userId`, `user_id`, `authorId`
2. **ObjectId values**: Fields containing ObjectId types
3. **DBRef structures**: Standard MongoDB reference format
4. **Collection name matching**: Pluralization patterns (e.g., `userId` → `users`)

### Confidence Scoring

Relationship confidence is based on:

- **Naming match**: How well field name matches collection name
- **Type consistency**: Percentage of documents with valid ObjectIds
- **Reference validation**: Whether referenced documents exist

---

## Troubleshooting

### Connection Errors

| Error                            | Cause                                         | Solution                                          |
| -------------------------------- | --------------------------------------------- | ------------------------------------------------- |
| `Authentication failed`          | Wrong credentials                             | Verify username, password, and auth database      |
| `Connection refused`             | MongoDB not running or wrong port             | Check MongoDB is running and port is correct      |
| `No servers available`           | Network issue or replica set misconfiguration | Check network connectivity and replica set config |
| `SSL handshake failed`           | TLS configuration mismatch                    | Verify TLS settings and certificates              |
| `Command failed: not authorized` | Insufficient permissions                      | User needs appropriate database roles             |

### SSH Tunnel Errors

| Error                           | Cause                               | Solution                                  |
| ------------------------------- | ----------------------------------- | ----------------------------------------- |
| `SSH connection refused`        | SSH service not running             | Verify SSH service on bastion host        |
| `Permission denied (publickey)` | Wrong SSH key or permissions        | Check key path and file permissions (600) |
| `Host key verification failed`  | Changed host key                    | Update known_hosts or clear old entry     |
| `Tunnel connection failed`      | MongoDB not accessible from bastion | Verify MongoDB is reachable from SSH host |

### Schema Inference Issues

| Issue                | Cause                               | Solution                    |
| -------------------- | ----------------------------------- | --------------------------- |
| Low confidence score | Too few documents                   | Add more sample data        |
| Missing fields       | Fields only in un-sampled documents | Increase sample size        |
| Wrong type detection | Mixed types in field                | Review field usage patterns |

### Performance Tips

- **Large collections**: Schema inference samples, so performance should be consistent
- **Many collections**: Initial load may be slower; consider connecting to specific databases
- **Complex documents**: Deeply nested documents may show simplified structure

---

## Security Best Practices

### Authentication

1. **Use strong passwords**: At least 16 characters with mixed case, numbers, and symbols
2. **Enable authentication**: Never run MongoDB without authentication in production
3. **Use SCRAM-SHA-256**: Prefer modern authentication mechanisms
4. **Rotate credentials**: Change passwords regularly

### Network Security

1. **Enable TLS**: Always use encrypted connections in production
2. **Use SSH tunnels**: For databases behind firewalls
3. **Bind to specific interfaces**: Don't expose MongoDB to 0.0.0.0
4. **Use VPN/VPC**: Keep MongoDB within private networks

### Access Control

1. **Principle of least privilege**: Grant only necessary permissions
2. **Separate read-only users**: Use read-only accounts for exploration
3. **Database-specific roles**: Don't use root/admin accounts for applications
4. **Audit access**: Monitor and log database access

### Kno Security

1. **Keyring storage**: Passwords are stored in the OS keyring, not in plain text
2. **No password logging**: Kno never logs credentials
3. **Secure connections**: TLS and SSH tunnels protect data in transit
4. **Read-only mode**: Use for exploration without modification risk

---

## Quick Reference

### Common Connection Strings

```bash
# Local development
mongodb://localhost:27017/myapp

# With auth (admin database)
mongodb://user:pass@localhost:27017/myapp?authSource=admin

# MongoDB Atlas
mongodb+srv://user:pass@cluster.mongodb.net/myapp

# Replica set
mongodb://host1,host2,host3/myapp?replicaSet=rs0

# TLS enabled
mongodb://user:pass@host:27017/myapp?tls=true&authSource=admin
```

### Default Ports

| Service | Port  |
| ------- | ----- |
| MongoDB | 27017 |
| SSH     | 22    |

### Test Environment (Docker)

```bash
# Start test MongoDB
cd dockertests/mongodb
docker-compose up -d

# Connection details
Host: localhost
Port: 27018
Database: testdb
Username: testuser
Password: testpass
Auth Database: testdb
```
