# MongoDB Integration - Manual Testing Plan

This document provides a comprehensive manual testing checklist for the MongoDB integration in Kno/dblens.

## Prerequisites

### 1. Start Test Environment

```bash
# Navigate to dockertests directory
cd dockertests

# Start MongoDB with test data (uses compose.sh helper script)
./compose.sh mongodb up

# Verify container is running
docker ps | grep mongodb
# Expected: kno-mongodb-test container on port 27018

# View logs if needed
./compose.sh mongodb logs

# Check status
./compose.sh mongodb status
```

**Alternative: Direct docker-compose**

```bash
cd dockertests/mongodb
docker-compose up -d
docker-compose logs -f
```

### 2. Test Environment Details

**Docker Container:**

- Container Name: `kno-mongodb-test`
- Image: MongoDB 8

**Connection Parameters (for Kno app):**

| Parameter     | Value       |
| ------------- | ----------- |
| Host          | `localhost` |
| Port          | `27018`     |
| Database      | `testdb`    |
| Username      | `testuser`  |
| Password      | `testpass`  |
| Auth Database | `testdb`    |

**Connection String:**

```
mongodb://testuser:testpass@localhost:27018/testdb?authSource=testdb
```

### 3. Verify Test Data

Connect to MongoDB and verify collections exist:

```bash
# Connect using mongosh (MongoDB Shell)
docker exec -it kno-mongodb-test mongosh -u testuser -p testpass --authenticationDatabase testdb testdb

# Or connect directly from host (if mongosh installed locally)
mongosh "mongodb://testuser:testpass@localhost:27018/testdb?authSource=testdb"

# List collections
show collections

# Verify expected collections:
# - users
# - products
# - orders
# - logs (capped)
# - events (time-series)
# - mixed_schema
# - dbref_example
```

---

## Test Scenarios

### TC-1: Connection Setup

| Step | Action                                                                                                                | Expected Result                          |
| ---- | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| 1.1  | Launch the application                                                                                                | Application opens without errors         |
| 1.2  | Click "Add Connection" or "New Workspace"                                                                             | Connection dialog appears                |
| 1.3  | Select "MongoDB" from database type dropdown                                                                          | MongoDB connection form is displayed     |
| 1.4  | Enter connection details: host=`localhost`, port=`27018`, database=`testdb`, username=`testuser`, password=`testpass` | Form accepts all values                  |
| 1.5  | Click "Test Connection"                                                                                               | Success message: "Connection successful" |
| 1.6  | Click "Save" / "Connect"                                                                                              | Workspace is created and connected       |

### TC-2: Schema Tree - Collections View

| Step | Action                                        | Expected Result                                                                |
| ---- | --------------------------------------------- | ------------------------------------------------------------------------------ |
| 2.1  | With connected workspace, observe schema tree | Collections are listed (not tables)                                            |
| 2.2  | Verify all collections appear                 | Should see: users, products, orders, logs, events, mixed_schema, dbref_example |
| 2.3  | Expand a collection (click chevron)           | Fields are shown as children                                                   |
| 2.4  | Verify field metadata                         | Fields show type icons (string, object, array, etc.)                           |
| 2.5  | Click "Expand All" button                     | All collections expand to show fields                                          |
| 2.6  | Click "Collapse All" button                   | All collections collapse                                                       |

### TC-3: Collection Detail Panel

| Step | Action                           | Expected Result                                        |
| ---- | -------------------------------- | ------------------------------------------------------ |
| 3.1  | Click on "users" collection      | Detail panel opens on right side                       |
| 3.2  | Verify collection header         | Shows collection name, document count, collection type |
| 3.3  | Check "Fields" tab               | Lists all inferred fields with types                   |
| 3.4  | Verify \_id field                | Shows as ObjectId type, indexed                        |
| 3.5  | Check field presence percentages | Fields show 0-100% presence                            |
| 3.6  | Check "Indexes" tab              | Shows _id_ index as primary                            |
| 3.7  | Check "Sample" tab               | Shows sample JSON document                             |

### TC-4: Document Database Features

| Step | Action                       | Expected Result                              |
| ---- | ---------------------------- | -------------------------------------------- |
| 4.1  | Select "products" collection | Detail panel shows product schema            |
| 4.2  | Verify embedded documents    | "reviews" field shows as embedded array      |
| 4.3  | Check array statistics       | reviews.avg_length, reviews.min_length shown |
| 4.4  | Select "logs" collection     | Shows as "Capped" collection type            |
| 4.5  | Verify capped metadata       | Max size and max documents shown             |
| 4.6  | Select "events" collection   | Should show as Time-Series (if MongoDB 5.0+) |

### TC-5: Schema Inference

| Step | Action                           | Expected Result                           |
| ---- | -------------------------------- | ----------------------------------------- |
| 5.1  | Select "mixed_schema" collection | Detail panel opens                        |
| 5.2  | Check schema inference stats     | Shows documents sampled, confidence score |
| 5.3  | Verify multiple types per field  | Some fields show multiple BSON types      |
| 5.4  | Check "is_consistent" flag       | Should show as inconsistent (false)       |
| 5.5  | Verify optional fields           | Fields with <100% presence shown          |

### TC-6: Relationship Detection

| Step | Action                                  | Expected Result                           |
| ---- | --------------------------------------- | ----------------------------------------- |
| 6.1  | Navigate to "Relationships" or ERD view | Relationship diagram/list appears         |
| 6.2  | Check orders → users relationship       | Manual reference relationship shown       |
| 6.3  | Check orders → products relationship    | Array reference relationship shown        |
| 6.4  | Verify embedded relationships           | products.reviews shows as embedded        |
| 6.5  | Check dbref_example                     | DBRef relationships detected              |
| 6.6  | Verify relationship confidence scores   | Higher confidence for consistent patterns |

### TC-7: Data Browser

| Step | Action                    | Expected Result                         |
| ---- | ------------------------- | --------------------------------------- |
| 7.1  | Select "users" collection | Data browser shows documents            |
| 7.2  | Verify JSON display       | Documents shown in readable JSON format |
| 7.3  | Check pagination          | "Next" / "Previous" buttons work        |
| 7.4  | Verify document count     | Total count matches header              |
| 7.5  | Check nested data display | Embedded documents expandable/visible   |
| 7.6  | Verify ObjectId display   | ObjectIds shown as strings              |

### TC-8: Refresh and Caching

| Step | Action                                | Expected Result                   |
| ---- | ------------------------------------- | --------------------------------- |
| 8.1  | Click "Refresh" button in schema tree | Schema reloads from database      |
| 8.2  | Disconnect and reconnect              | Cached schema loads quickly       |
| 8.3  | Check cache indicator                 | Shows "Cached" with timestamp     |
| 8.4  | Verify stale indicator                | Shows "Stale" if cache > 24 hours |
| 8.5  | Click refresh when cache shown        | Fresh data loaded, cache updated  |

### TC-9: Error Handling

| Step | Action                       | Expected Result                                               |
| ---- | ---------------------------- | ------------------------------------------------------------- |
| 9.1  | Stop MongoDB container       | `./compose.sh mongodb down` or `docker stop kno-mongodb-test` |
| 9.2  | Try to refresh schema        | Error message: "Connection failed" or similar                 |
| 9.3  | Verify cached data available | Previous schema still visible (if cached)                     |
| 9.4  | Start MongoDB container      | `./compose.sh mongodb up` or `docker start kno-mongodb-test`  |
| 9.5  | Click "Retry" or refresh     | Connection restored, schema loads                             |

### TC-10: SSH Tunnel (Advanced)

| Step | Action                                        | Expected Result                           |
| ---- | --------------------------------------------- | ----------------------------------------- |
| 10.1 | Create new connection with SSH tunnel         | SSH configuration form appears            |
| 10.2 | Enter SSH details (host, port, username, key) | Form validates input                      |
| 10.3 | Test connection                               | SSH tunnel established, MongoDB connected |
| 10.4 | Verify schema loads                           | Same functionality as direct connection   |

---

## Edge Cases

### EC-1: Empty Collection

| Step   | Action                             | Expected Result                     |
| ------ | ---------------------------------- | ----------------------------------- |
| EC-1.1 | Create empty collection in mongosh | `db.createCollection("empty_test")` |
| EC-1.2 | Refresh schema                     | Empty collection appears in tree    |
| EC-1.3 | Select empty collection            | Shows 0 documents, no fields        |
| EC-1.4 | Check schema inference             | Confidence = 0, no fields inferred  |

### EC-2: Very Large Collection

| Step   | Action                                        | Expected Result                            |
| ------ | --------------------------------------------- | ------------------------------------------ |
| EC-2.1 | Insert 10,000+ documents into test collection | Use mongosh script                         |
| EC-2.2 | Load schema                                   | Schema loads with sampling (not full scan) |
| EC-2.3 | Verify performance                            | < 5 seconds for schema inference           |
| EC-2.4 | Check sample document                         | Sample shown from random selection         |

### EC-3: Special Characters in Names

| Step   | Action                                   | Expected Result                             |
| ------ | ---------------------------------------- | ------------------------------------------- |
| EC-3.1 | Create collection with special chars     | `db.createCollection("test-collection.v2")` |
| EC-3.2 | Refresh schema                           | Collection appears correctly                |
| EC-3.3 | Insert document with special field names | Fields with dots, hyphens visible           |

### EC-4: Binary Data

| Step   | Action                            | Expected Result                 |
| ------ | --------------------------------- | ------------------------------- |
| EC-4.1 | Insert document with Binary field | BinData type                    |
| EC-4.2 | View in data browser              | Shows as BinData type indicator |
| EC-4.3 | Check field type in schema        | BinData BSON type detected      |

---

## Performance Benchmarks

| Metric                    | Target | How to Measure                                   |
| ------------------------- | ------ | ------------------------------------------------ |
| Connection time           | < 3s   | Time from "Connect" click to schema tree visible |
| Schema load (small DB)    | < 2s   | Time to load schema for < 10 collections         |
| Schema load (medium DB)   | < 5s   | Time to load schema for 10-50 collections        |
| Document query (100 docs) | < 1s   | Time to display first page of results            |
| Relationship detection    | < 3s   | Time for relationship analysis to complete       |

---

## Cleanup

```bash
# Using compose.sh helper (recommended)
cd dockertests
./compose.sh mongodb down      # Stop container
./compose.sh mongodb clean     # Stop and remove volumes (clears all data)

# Or using docker-compose directly
cd dockertests/mongodb
docker-compose down            # Stop container
docker-compose down -v         # Stop and remove volumes
```

---

## Bug Reporting Template

When reporting issues, include:

```markdown
**Environment:**

- OS: [e.g., Windows 11, macOS 14, Ubuntu 22.04]
- App Version: [e.g., 0.1.0]
- MongoDB Version: [e.g., 7.0]

**Steps to Reproduce:**

1. [First step]
2. [Second step]
3. [...]

**Expected Behavior:**
[What should happen]

**Actual Behavior:**
[What actually happened]

**Screenshots/Logs:**
[Attach if relevant]

**Additional Context:**
[Any other information]
```

---

## Test Results Summary

| Test Category           | Pass | Fail | Skip | Notes |
| ----------------------- | ---- | ---- | ---- | ----- |
| TC-1: Connection        |      |      |      |       |
| TC-2: Schema Tree       |      |      |      |       |
| TC-3: Detail Panel      |      |      |      |       |
| TC-4: Document Features |      |      |      |       |
| TC-5: Schema Inference  |      |      |      |       |
| TC-6: Relationships     |      |      |      |       |
| TC-7: Data Browser      |      |      |      |       |
| TC-8: Caching           |      |      |      |       |
| TC-9: Error Handling    |      |      |      |       |
| TC-10: SSH Tunnel       |      |      |      |       |
| Edge Cases              |      |      |      |       |

**Tester:** **\*\***\_\_\_\_**\*\***
**Date:** **\*\***\_\_\_\_**\*\***
**Build:** **\*\***\_\_\_\_**\*\***
