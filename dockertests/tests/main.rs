//! Integration tests for DBLens
//!
//! Run with: cargo run -p dblens-integration-tests

mod integration_sqlite;
mod integration_postgresql;
mod integration_ssh;
mod integration_workspace;

fn main() {
    println!("Running DBLens integration tests...");
    println!();
    println!("Available test suites:");
    println!("  - SQLite integration tests");
    println!("  - PostgreSQL integration tests");
    println!("  - SSH tunnel integration tests");
    println!("  - Workspace management tests");
    println!();
    println!("Run tests with:");
    println!("  cd dockertests/tests");
    println!("  cargo test");
    println!();
    println!("Or run specific test suites:");
    println!("  cargo test --test integration_sqlite");
    println!("  cargo test --test integration_postgresql");
    println!("  cargo test --test integration_ssh -- --ignored");
    println!("  cargo test --test integration_workspace");
}
