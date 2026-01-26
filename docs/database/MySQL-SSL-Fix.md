# MySQL SSL Configuration Fix

## Problem

MySQL connections through SSH tunnels were failing with error:
```
Failed to connect: Provider error: Failed to get test connection: 
Error occurred while creating a new object: error communicating with the server
```

## Root Cause

The `mysql_async` Rust crate uses different SSL URL parameters than expected:

**Incorrect:** `?ssl_mode=DISABLED` or `?ssl_mode=REQUIRED`
**Correct:** `?require_ssl=true` (or omit parameter for disabled)

## Solution

Update the MySQL provider to use the correct SSL parameter format:

```rust
// Configure SSL - mysql_async uses require_ssl parameter
if mysql_config.use_ssl {
    log::info!("Using TLS/SSL for connection");
    url.push_str("?require_ssl=true");
} else {
    log::info!("Using non-TLS connection");
    // Don't add require_ssl parameter (defaults to false)
}
```

## Technical Details

The `mysql_async` crate supports these SSL URL parameters:

- **`require_ssl`** (bool, defaults to `false`) - Requires SSL with default `SslOpts`
- **`verify_ca`** (bool, defaults to `false`) - Sets CA verification for SSL  
- **`verify_identity`** (bool, defaults to `false`) - Sets identity verification

### Example URL Formats

```rust
// Basic SSL via URL
let opts = Opts::from_url("mysql://localhost/db?require_ssl=true")?;

// With verification
let opts = Opts::from_url(
    "mysql://localhost/db?require_ssl=true&verify_ca=true&verify_identity=true"
)?;

// No SSL (default)
let opts = Opts::from_url("mysql://localhost/db")?;
```

## Testing

After the fix, MySQL connections work correctly:

```bash
# From SSH bastion, with SSL disabled (default)
mysql -h mysql -utestuser -ptestpass testdb --skip-ssl -e "SELECT 1"
# Output: 1

# With SSL enabled
mysql -h mysql -utestuser -ptestpass testdb --ssl=TRUE -e "SELECT 1"
# Output: 1
```

## Related Files

- `src-tauri/src/database/providers/mysql.rs` - MySQL provider implementation
- `docs/network/SSH_TUNNEL.md` - SSH tunneling documentation

## References

- [mysql_async documentation](https://docs.rs/mysql_async)
- [Stack Overflow: Unknown URL parameter ssl-mode](https://stackoverflow.com/questions/74627078/error-urlerror-unknown-url-parameter-ssl-mode-rust-mysql)
